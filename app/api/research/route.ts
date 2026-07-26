import { Agent, run, webSearchTool } from '@openai/agents'
import { NextResponse } from 'next/server'
import { z } from 'zod'

export const runtime = 'nodejs'
export const maxDuration = 60

const RequestSchema = z.object({
  request: z.string().min(10).max(2000)
})

const TripSpecSchema = z.object({
  origin: z.string(),
  destination: z.string(),
  departureDate: z.string(),
  returnDate: z.string(),
  hotelCheckIn: z.string(),
  hotelCheckOut: z.string(),
  nights: z.number().int().nonnegative(),
  adults: z.number().int().positive(),
  children: z.number().int().nonnegative(),
  rooms: z.number().int().positive(),
  budgetAmount: z.number().nonnegative().nullable(),
  budgetCurrency: z.string().nullable(),
  maxStops: z.number().int().nonnegative().nullable(),
  baggageRequired: z.boolean(),
  minimumHotelStars: z.number().int().min(1).max(5).nullable(),
  locationRequirement: z.string().nullable(),
  assumedYear: z.boolean(),
  ambiguityWarning: z.string().nullable()
})

const ConstraintCheckSchema = z.object({
  label: z.string(),
  status: z.enum(['pass', 'fail', 'unknown']),
  detail: z.string()
})

const PriceBreakdownSchema = z.object({
  amount: z.number().nonnegative().nullable(),
  currency: z.string().nullable(),
  basis: z.enum(['total', 'per_person', 'per_room', 'per_night', 'unknown']),
  includesTaxes: z.enum(['yes', 'no', 'unknown']),
  includesBaggage: z.enum(['yes', 'no', 'unknown']),
  verifiedTotalAmount: z.number().nonnegative().nullable(),
  unverifiedCosts: z.array(z.string()).max(6)
})

const SourceSchema = z.object({
  name: z.string(),
  url: z.string(),
  supports: z.string(),
  checkedAt: z.string()
})

const TravelResultSchema = z.object({
  title: z.string(),
  category: z.enum(['flight', 'hotel', 'package', 'insight']),
  verificationLevel: z.enum(['verified', 'partial', 'indicative']),
  summary: z.string(),
  whyItMatters: z.string(),
  pros: z.array(z.string()).max(4),
  cons: z.array(z.string()).max(4),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  nightsCovered: z.number().int().nonnegative().nullable(),
  travellersCovered: z.number().int().nonnegative().nullable(),
  roomsCovered: z.number().int().nonnegative().nullable(),
  stops: z.number().int().nonnegative().nullable(),
  hotelStars: z.number().min(1).max(5).nullable(),
  price: PriceBreakdownSchema,
  constraints: z.array(ConstraintCheckSchema).max(12),
  sources: z.array(SourceSchema).min(1).max(6),
  confidence: z.enum(['high', 'medium', 'low']),
  matchesHardConstraints: z.boolean(),
  rejectionReason: z.string().nullable()
})

const TravelReportSchema = z.object({
  headline: z.string(),
  overview: z.string(),
  tripSpec: TripSpecSchema,
  hardConstraints: z.array(z.string()).max(12),
  preferences: z.array(z.string()).max(10),
  assumptions: z.array(z.string()).max(8),
  results: z.array(TravelResultSchema).min(1).max(12),
  recommendation: z.string(),
  nextChecks: z.array(z.string()).max(8),
  searchedAt: z.string()
})

type TravelReport = z.infer<typeof TravelReportSchema>
type TravelResult = z.infer<typeof TravelResultSchema>
type TripSpec = z.infer<typeof TripSpecSchema>

function isoDate(value: string | null | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? null : date
}

function nightsBetween(start: string | null | undefined, end: string | null | undefined) {
  const from = isoDate(start)
  const to = isoDate(end)
  if (!from || !to) return null
  const nights = Math.round((to.getTime() - from.getTime()) / 86_400_000)
  return nights >= 0 ? nights : null
}

function sameDate(left: string | null | undefined, right: string | null | undefined) {
  return Boolean(left && right && left === right)
}

function dedupeChecks(checks: TravelResult['constraints']) {
  return Array.from(new Map(checks.map((item) => [item.label.toLowerCase(), item])).values())
}

function validateResult(result: TravelResult, trip: TripSpec): TravelResult {
  if (result.category === 'insight') {
    return {
      ...result,
      matchesHardConstraints: false,
      verificationLevel: 'indicative',
      rejectionReason: result.rejectionReason || 'Informazione orientativa, non un’offerta completa prenotabile.'
    }
  }

  const checks: TravelResult['constraints'] = []
  const failures: string[] = []
  const totalTravellers = trip.adults + trip.children

  const requiresHotelCoverage = result.category === 'hotel' || result.category === 'package'
  const requiresFlightCoverage = result.category === 'flight' || result.category === 'package'

  if (requiresHotelCoverage) {
    const exactDates = sameDate(result.startDate, trip.hotelCheckIn) && sameDate(result.endDate, trip.hotelCheckOut)
    const calculatedNights = nightsBetween(result.startDate, result.endDate)
    const exactNights = result.nightsCovered === trip.nights && calculatedNights === trip.nights
    checks.push({
      label: 'Soggiorno completo',
      status: exactDates && exactNights ? 'pass' : result.startDate && result.endDate ? 'fail' : 'unknown',
      detail: exactDates && exactNights
        ? `${trip.nights} notti, dal ${trip.hotelCheckIn} al ${trip.hotelCheckOut}`
        : 'Le date o il numero di notti non coincidono esattamente con il soggiorno richiesto.'
    })
    if (!exactDates || !exactNights) failures.push(`soggiorno non verificato per tutte le ${trip.nights} notti`)
  }

  if (requiresFlightCoverage) {
    const exactFlights = sameDate(result.startDate, trip.departureDate) && sameDate(result.endDate, trip.returnDate)
    checks.push({
      label: 'Date dei voli',
      status: exactFlights ? 'pass' : result.startDate && result.endDate ? 'fail' : 'unknown',
      detail: exactFlights ? `${trip.departureDate} – ${trip.returnDate}` : 'Andata e ritorno non coincidono esattamente con le date richieste.'
    })
    if (!exactFlights) failures.push('date dei voli non verificate')
  }

  const travellersMatch = result.travellersCovered === totalTravellers
  checks.push({
    label: 'Viaggiatori',
    status: travellersMatch ? 'pass' : result.travellersCovered === null ? 'unknown' : 'fail',
    detail: travellersMatch ? `${totalTravellers} viaggiatori` : `Richiesti ${totalTravellers}; copertura non confermata.`
  })
  if (!travellersMatch) failures.push('numero di viaggiatori non verificato')

  if (requiresHotelCoverage) {
    const roomsMatch = result.roomsCovered === trip.rooms
    checks.push({
      label: 'Camere',
      status: roomsMatch ? 'pass' : result.roomsCovered === null ? 'unknown' : 'fail',
      detail: roomsMatch ? `${trip.rooms} camera/e` : `Richieste ${trip.rooms}; copertura non confermata.`
    })
    if (!roomsMatch) failures.push('numero di camere non verificato')
  }

  if (trip.maxStops !== null && requiresFlightCoverage) {
    const stopsMatch = result.stops !== null && result.stops <= trip.maxStops
    checks.push({
      label: 'Scali massimi',
      status: stopsMatch ? 'pass' : result.stops === null ? 'unknown' : 'fail',
      detail: stopsMatch ? `${result.stops} scalo/i, massimo ${trip.maxStops}` : `Massimo consentito: ${trip.maxStops}; dato non conforme o non verificato.`
    })
    if (!stopsMatch) failures.push('numero di scali non verificato o superiore al massimo')
  }

  if (trip.minimumHotelStars !== null && requiresHotelCoverage) {
    const starsMatch = result.hotelStars !== null && result.hotelStars >= trip.minimumHotelStars
    checks.push({
      label: 'Categoria hotel',
      status: starsMatch ? 'pass' : result.hotelStars === null ? 'unknown' : 'fail',
      detail: starsMatch ? `${result.hotelStars} stelle` : `Minimo richiesto: ${trip.minimumHotelStars} stelle.`
    })
    if (!starsMatch) failures.push('categoria hotel non verificata')
  }

  if (trip.baggageRequired && requiresFlightCoverage) {
    const baggageMatch = result.price.includesBaggage === 'yes'
    checks.push({
      label: 'Bagaglio incluso',
      status: baggageMatch ? 'pass' : result.price.includesBaggage === 'no' ? 'fail' : 'unknown',
      detail: baggageMatch ? 'Incluso nel prezzo verificato.' : 'Inclusione del bagaglio non confermata.'
    })
    if (!baggageMatch) failures.push('bagaglio obbligatorio non verificato')
  }

  const hasComparableTotal = result.price.verifiedTotalAmount !== null &&
    result.price.currency !== null &&
    result.price.basis === 'total'

  if (trip.budgetAmount !== null && trip.budgetCurrency) {
    const sameCurrency = result.price.currency === trip.budgetCurrency
    const withinBudget = hasComparableTotal && sameCurrency && result.price.verifiedTotalAmount! <= trip.budgetAmount
    checks.push({
      label: 'Budget',
      status: withinBudget ? 'pass' : hasComparableTotal && sameCurrency ? 'fail' : 'unknown',
      detail: withinBudget
        ? `${result.price.verifiedTotalAmount} ${trip.budgetCurrency} su ${trip.budgetAmount} ${trip.budgetCurrency}`
        : 'Totale completo e confrontabile con il budget non verificato.'
    })
    if (!withinBudget) failures.push('totale completo entro budget non verificato')
  }

  const allChecksPass = checks.length > 0 && checks.every((item) => item.status === 'pass')
  const verified = allChecksPass && result.sources.length > 0 && hasComparableTotal

  return {
    ...result,
    constraints: dedupeChecks(checks),
    matchesHardConstraints: allChecksPass,
    verificationLevel: verified ? 'verified' : allChecksPass ? 'partial' : 'indicative',
    confidence: verified ? result.confidence : allChecksPass ? 'medium' : 'low',
    rejectionReason: allChecksPass ? null : failures.join('; ')
  }
}

function auditReport(report: TravelReport): TravelReport {
  const calculatedNights = nightsBetween(report.tripSpec.hotelCheckIn, report.tripSpec.hotelCheckOut)
  const tripSpec = {
    ...report.tripSpec,
    nights: calculatedNights ?? report.tripSpec.nights
  }

  const validatedResults = report.results
    .map((item) => validateResult(item, tripSpec))
    .sort((a, b) => {
      const level = { verified: 0, partial: 1, indicative: 2 }
      return level[a.verificationLevel] - level[b.verificationLevel]
    })

  const valid = validatedResults.filter((item) => item.matchesHardConstraints && item.category !== 'insight')
  const verified = valid.filter((item) => item.verificationLevel === 'verified')

  const recommendation = verified.length > 0
    ? report.recommendation
    : valid.length > 0
      ? `Sono emerse opzioni compatibili con i vincoli, ma nessuna ha ancora un totale completamente verificato e confrontabile. ${report.recommendation}`
      : `Non è stata verificata alcuna soluzione completa che rispetti tutti i vincoli. Non prenotare basandoti sulle opzioni indicative mostrate.`

  return {
    ...report,
    tripSpec,
    results: validatedResults,
    recommendation
  }
}

const agent = new Agent({
  name: 'Autonomous Travel Researcher',
  instructions: `You are a rigorous autonomous travel research agent for an Italian user based in Spain.

Your workflow has four mandatory phases: interpret, research, verify, rank.

1. INTERPRET
- Convert the request into tripSpec before searching.
- Use ISO dates YYYY-MM-DD. If the year is omitted, choose the next plausible future occurrence, set assumedYear=true, and explain it in ambiguityWarning and assumptions.
- Calculate hotel nights exactly as check-out minus check-in.
- Separate hard constraints from preferences. Every explicit requirement is mandatory unless clearly described as a preference.

2. RESEARCH
- Use web search repeatedly and consult multiple independent public sources.
- Search official airline/hotel pages, metasearch results and practical sources as relevant.
- Never invent prices, availability, dates, traveller counts, baggage, stops, stars, taxes or cancellation terms.
- A generic “from” price is indicative only.
- Capture every source supporting each result, with what it supports and the current checkedAt time.

3. VERIFY
- An offer is verified only when exact dates, full stay, correct travellers/rooms and a comparable total price are explicitly supported.
- Hotel/package results must cover every requested night. Partial stays are invalid.
- Flights/packages must cover both requested travel dates.
- Distinguish price basis: total, per person, per room, per night, or unknown.
- verifiedTotalAmount may be set only for a complete total for the requested travellers and full requested stay.
- Mark taxes and baggage as yes/no/unknown. List unverified costs.
- Use verificationLevel verified only when all hard constraints and the total are verified; partial for compatible but incomplete evidence; indicative for generic or mismatching evidence.
- Never describe a partial or indicative result as bookable or as the winner.

4. RANK
- Rank verified valid options first, then partial compatible options, then indicative evidence.
- Recommendation must use only results that satisfy every hard constraint.
- If none qualify, explicitly state that no complete valid solution was verified.
- Do a final audit for exact dates, nights, travellers, rooms, stops, stars, baggage, currency, total and duplicates.

Write all user-facing text in Italian. Every source URL must be a complete absolute HTTP or HTTPS URL. searchedAt and source checkedAt must be ISO-8601 timestamps. The final output must strictly match the schema.`,
  tools: [
    webSearchTool({
      searchContextSize: 'high',
      userLocation: {
        type: 'approximate',
        country: 'ES',
        city: 'Barcelona',
        region: 'Catalonia'
      }
    })
  ],
  outputType: TravelReportSchema
})

export async function POST(request: Request) {
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(
      { error: 'Manca OPENAI_API_KEY nelle variabili di ambiente di Vercel.' },
      { status: 503 }
    )
  }

  try {
    const body = RequestSchema.parse(await request.json())
    const result = await run(agent, body.request, { maxTurns: 12 })

    if (!result.finalOutput) {
      throw new Error('L’agente non ha prodotto un risultato.')
    }

    return NextResponse.json(auditReport(result.finalOutput))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Errore sconosciuto'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
