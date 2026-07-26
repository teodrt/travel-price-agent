import { Agent, run, webSearchTool } from '@openai/agents'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { computeDeterministicScore, nightsBetween, normalizeCurrency, sameDate, timelineIssues } from '../../../lib/travel-rules'

export const runtime = 'nodejs'
export const maxDuration = 60

const DecisionModeSchema = z.enum(['best_value', 'cheapest', 'comfort', 'best_hotel', 'lowest_risk'])
const ProfileSchema = z.object({
  homeAirport: z.string().nullable(), preferredAirlines: z.array(z.string()).max(8), avoidedAirlines: z.array(z.string()).max(8),
  avoidEarlyFlights: z.boolean(), avoidSelfTransfer: z.boolean(), preferFreeCancellation: z.boolean(),
  minimumHotelRating: z.number().min(0).max(10).nullable(), preferredAreas: z.array(z.string()).max(8)
})
const ClarificationSchema = z.object({ type: z.enum(['blocking', 'assumption', 'scenario']), question: z.string(), reason: z.string() })
const TripSpecSchema = z.object({
  origin: z.string(), destination: z.string(), departureDate: z.string(), returnDate: z.string(),
  hotelCheckIn: z.string(), hotelCheckOut: z.string(), nights: z.number().int().nonnegative(),
  adults: z.number().int().positive(), children: z.number().int().nonnegative(), rooms: z.number().int().positive(),
  budgetAmount: z.number().nonnegative().nullable(), budgetCurrency: z.string().nullable(),
  maxStops: z.number().int().nonnegative().nullable(), baggageRequired: z.boolean(),
  minimumHotelStars: z.number().min(1).max(5).nullable(), locationRequirement: z.string().nullable(),
  dateFlexibilityDays: z.number().int().nonnegative(), assumedYear: z.boolean(), ambiguityWarning: z.string().nullable(),
  blockingQuestions: z.array(z.string()).max(6), clarifications: z.array(ClarificationSchema).max(8),
  hardConstraints: z.array(z.string()).max(14), preferences: z.array(z.string()).max(12)
})
const InterpretRequestSchema = z.object({ action: z.literal('interpret'), request: z.string().min(10).max(2500) })
const ResearchRequestSchema = z.object({ action: z.literal('research'), request: z.string().min(10).max(2500), tripSpec: TripSpecSchema, decisionMode: DecisionModeSchema, profile: ProfileSchema })
const CheckSchema = z.object({ label: z.string(), status: z.enum(['pass', 'fail', 'unknown']), detail: z.string() })
const SourceSchema = z.object({ name: z.string(), url: z.string(), supports: z.string(), checkedAt: z.string() })
const ProviderStatusSchema = z.object({ provider: z.string(), status: z.enum(['completed', 'partial', 'failed']), detail: z.string() })
const PriceSchema = z.object({ amount: z.number().nonnegative().nullable(), currency: z.string().nullable(), basis: z.enum(['total', 'per_person', 'per_room', 'per_night', 'unknown']), includesTaxes: z.enum(['yes', 'no', 'unknown']), includesBaggage: z.enum(['yes', 'no', 'unknown']), verifiedTotalAmount: z.number().nonnegative().nullable(), unverifiedCosts: z.array(z.string()).max(8) })
const ResultSchema = z.object({
  title: z.string(), category: z.enum(['flight', 'hotel', 'package', 'insight']), scenario: z.enum(['best_value', 'cheapest', 'comfort', 'best_hotel', 'lowest_risk', 'other']),
  verificationLevel: z.enum(['verified', 'partial', 'indicative']), summary: z.string(), whyItMatters: z.string(), opportunityCost: z.string(), counterfactual: z.string(),
  pros: z.array(z.string()).max(5), cons: z.array(z.string()).max(5), startDate: z.string().nullable(), endDate: z.string().nullable(),
  nightsCovered: z.number().int().nonnegative().nullable(), travellersCovered: z.number().int().nonnegative().nullable(), roomsCovered: z.number().int().nonnegative().nullable(),
  stops: z.number().int().nonnegative().nullable(), durationMinutes: z.number().int().nonnegative().nullable(), hotelStars: z.number().min(1).max(5).nullable(), hotelRating: z.number().min(0).max(10).nullable(),
  locationScore: z.number().min(0).max(100).nullable(), flexibilityScore: z.number().min(0).max(100).nullable(), selfTransfer: z.boolean().nullable(), airportChange: z.boolean().nullable(), overnightLayover: z.boolean().nullable(),
  price: PriceSchema, constraints: z.array(CheckSchema).max(16), timelineWarnings: z.array(z.string()).max(8), sources: z.array(SourceSchema).min(1).max(8), confidence: z.enum(['high', 'medium', 'low']),
  matchesHardConstraints: z.boolean(), rejectionReason: z.string().nullable(), score: z.number().min(0).max(100)
})
const ReportSchema = z.object({ headline: z.string(), overview: z.string(), tripSpec: TripSpecSchema, results: z.array(ResultSchema).min(1).max(12), recommendation: z.string(), decisionExplanation: z.string(), nextChecks: z.array(z.string()).max(10), providerStatuses: z.array(ProviderStatusSchema).max(10), searchedAt: z.string(), execution: z.object({ maxTurns: z.number().int(), maxResults: z.number().int(), note: z.string() }) })

type TripSpec = z.infer<typeof TripSpecSchema>
type Result = z.infer<typeof ResultSchema>
type Report = z.infer<typeof ReportSchema>
type DecisionMode = z.infer<typeof DecisionModeSchema>

const interpreter = new Agent({
  name: 'Travel Request Interpreter',
  instructions: `Convert an Italian travel request into an exact structured trip specification. Use ISO dates. Today is 2026-07-26.
If a year is omitted, select the next plausible future occurrence and flag assumedYear. Calculate nights exactly.
Separate hard constraints from preferences. Ask a blocking question only when proceeding would materially distort the trip. Use an explicit assumption for reversible details and a scenario when comparing alternatives is more useful than asking. Never phrase an assumption as if the user already confirmed it. Write concise Italian.`,
  outputType: TripSpecSchema
})

const researcher = new Agent({
  name: 'Decision-Aware Travel Researcher',
  instructions: `Act as a travel adviser, not a database report. Research the confirmed trip and optimize for the supplied decision mode and traveller profile.
Create meaningfully different scenarios. Never invent live prices or dates. A source snippet is evidence, not a bookable quote.
For each option first state what is genuinely known, then what remains to be confirmed. Explain the practical trade-off in plain Italian.
Do not call a candidate bad merely because evidence is incomplete. Distinguish option quality from confidence in the evidence.
Complete packages must cover all dates, travellers, rooms and mandatory costs. Identify self-transfers, airport changes, baggage, taxes and timing risks.
Keep provider and audit language out of the main recommendation. Include it in structured fields for transparency. Write concise Italian.`,
  tools: [webSearchTool({ searchContextSize: 'high', userLocation: { type: 'approximate', country: 'ES', city: 'Barcelona', region: 'Catalonia' } })],
  outputType: ReportSchema
})

function check(label: string, status: 'pass' | 'fail' | 'unknown', detail: string) { return { label, status, detail } }
function validate(result: Result, trip: TripSpec): Result {
  if (result.category === 'insight') return { ...result, score: 0, matchesHardConstraints: false, verificationLevel: 'indicative', rejectionReason: result.rejectionReason || 'Informazione orientativa.' }
  const checks: Result['constraints'] = []; const failures: string[] = []
  const totalTravellers = trip.adults + trip.children
  const hotel = result.category === 'hotel' || result.category === 'package'; const flight = result.category === 'flight' || result.category === 'package'
  if (hotel) { const exact = sameDate(result.startDate, trip.hotelCheckIn) && sameDate(result.endDate, trip.hotelCheckOut) && result.nightsCovered === trip.nights && nightsBetween(result.startDate, result.endDate) === trip.nights; checks.push(check('Soggiorno completo', exact ? 'pass' : result.startDate && result.endDate ? 'fail' : 'unknown', exact ? `${trip.nights} notti complete` : `Da confermare per ${trip.nights} notti esatte.`)); if (!exact) failures.push('soggiorno completo') }
  if (flight) { const exact = sameDate(result.startDate, trip.departureDate) && sameDate(result.endDate, trip.returnDate); checks.push(check('Andata e ritorno', exact ? 'pass' : result.startDate && result.endDate ? 'fail' : 'unknown', exact ? `${trip.departureDate} – ${trip.returnDate}` : 'Date esatte da confermare.')); if (!exact) failures.push('date dei voli') }
  const travellers = result.travellersCovered === totalTravellers; checks.push(check('Viaggiatori', travellers ? 'pass' : result.travellersCovered === null ? 'unknown' : 'fail', travellers ? `${totalTravellers} persone` : `Copertura per ${totalTravellers} persone da confermare.`)); if (!travellers) failures.push('numero di viaggiatori')
  if (hotel) { const rooms = result.roomsCovered === trip.rooms; checks.push(check('Camere', rooms ? 'pass' : result.roomsCovered === null ? 'unknown' : 'fail', rooms ? `${trip.rooms} camera/e` : `${trip.rooms} camera/e da confermare.`)); if (!rooms) failures.push('camere') }
  if (flight && trip.maxStops !== null) { const ok = result.stops !== null && result.stops <= trip.maxStops; checks.push(check('Scali', ok ? 'pass' : result.stops === null ? 'unknown' : 'fail', ok ? `${result.stops} su massimo ${trip.maxStops}` : `Massimo ${trip.maxStops}, da verificare.`)); if (!ok) failures.push('numero di scali') }
  if (hotel && trip.minimumHotelStars !== null) { const ok = result.hotelStars !== null && result.hotelStars >= trip.minimumHotelStars; checks.push(check('Categoria hotel', ok ? 'pass' : result.hotelStars === null ? 'unknown' : 'fail', ok ? `${result.hotelStars} stelle` : `Minimo ${trip.minimumHotelStars} stelle da verificare.`)); if (!ok) failures.push('categoria hotel') }
  if (flight && trip.baggageRequired) { const ok = result.price.includesBaggage === 'yes'; checks.push(check('Bagaglio', ok ? 'pass' : result.price.includesBaggage === 'no' ? 'fail' : 'unknown', ok ? 'Incluso' : 'Inclusione da confermare.')); if (!ok) failures.push('bagaglio') }
  const resultCurrency = normalizeCurrency(result.price.currency); const tripCurrency = normalizeCurrency(trip.budgetCurrency)
  const comparable = result.price.basis === 'total' && result.price.verifiedTotalAmount !== null && resultCurrency !== null
  if (trip.budgetAmount !== null && tripCurrency) { const within = comparable && resultCurrency === tripCurrency && result.price.verifiedTotalAmount! <= trip.budgetAmount; checks.push(check('Budget totale', within ? 'pass' : comparable && resultCurrency === tripCurrency ? 'fail' : 'unknown', within ? `${result.price.verifiedTotalAmount} ${tripCurrency} su ${trip.budgetAmount}` : 'Totale reale da confermare.')); if (!within) failures.push('totale entro budget') }
  const warnings = timelineIssues({ requestedDeparture: trip.departureDate, requestedReturn: trip.returnDate, requestedCheckIn: trip.hotelCheckIn, requestedCheckOut: trip.hotelCheckOut, resultStart: result.startDate, resultEnd: result.endDate, category: result.category, overnightLayover: result.overnightLayover, airportChange: result.airportChange, selfTransfer: result.selfTransfer })
  const hardPass = checks.length > 0 && checks.every((item) => item.status === 'pass'); const verified = hardPass && comparable && result.sources.length > 0
  const score = computeDeterministicScore({ hardConstraintsPass: hardPass, verificationLevel: verified ? 'verified' : hardPass ? 'partial' : 'indicative', totalAmount: result.price.verifiedTotalAmount, budgetAmount: trip.budgetAmount, durationMinutes: result.durationMinutes, stops: result.stops, hotelRating: result.hotelRating, locationScore: result.locationScore, flexibilityScore: result.flexibilityScore, dataConfidence: result.confidence, selfTransfer: result.selfTransfer })
  return { ...result, constraints: checks, timelineWarnings: warnings, matchesHardConstraints: hardPass, verificationLevel: verified ? 'verified' : hardPass ? 'partial' : 'indicative', score, confidence: verified ? result.confidence : hardPass ? 'medium' : 'low', rejectionReason: hardPass ? null : `Da confermare: ${failures.join(', ')}` }
}

function evidenceScore(result: Result) {
  const pass = result.constraints.filter((item) => item.status === 'pass').length
  const known = result.constraints.length ? pass / result.constraints.length : 0
  const sourceFactor = Math.min(result.sources.length, 3) / 3
  const verification = result.verificationLevel === 'verified' ? 1 : result.verificationLevel === 'partial' ? .65 : .3
  return Math.round((known * .5 + sourceFactor * .2 + verification * .3) * 100)
}
function optionScore(result: Result) {
  const hotel = ((result.hotelRating ?? 7) / 10) * 25 + ((result.locationScore ?? 60) / 100) * 20
  const journey = result.selfTransfer ? 3 : 15
  const stops = result.stops === null ? 6 : Math.max(0, 12 - result.stops * 5)
  const narrative = Math.min(18, result.pros.length * 4 + (result.whyItMatters ? 6 : 0))
  return Math.max(20, Math.min(95, Math.round(hotel + journey + stops + narrative)))
}
function modeScore(result: Result, mode: DecisionMode) {
  const evidence = evidenceScore(result); const quality = optionScore(result); const price = result.price.verifiedTotalAmount
  const base = quality * .65 + evidence * .35
  if (mode === 'cheapest') return base + (price === null ? -15 : Math.max(0, 35 - price / 100))
  if (mode === 'comfort') return base + (result.durationMinutes ? Math.max(0, 25 - result.durationMinutes / 90) : 0) + (result.selfTransfer ? -18 : 8)
  if (mode === 'best_hotel') return base + (result.hotelRating ?? 0) * 3 + (result.hotelStars ?? 0) * 3 + (result.locationScore ?? 0) * .12
  if (mode === 'lowest_risk') return base + evidence * .25 + (result.selfTransfer ? -25 : 8) + (result.airportChange ? -15 : 0) + (result.overnightLayover ? -12 : 0)
  return base
}

function audit(report: Report, confirmed: TripSpec, mode: DecisionMode): Report {
  const tripSpec = { ...confirmed, nights: nightsBetween(confirmed.hotelCheckIn, confirmed.hotelCheckOut) ?? confirmed.nights }
  const results = report.results.map((item) => validate(item, tripSpec)).sort((a, b) => modeScore(b, mode) - modeScore(a, mode))
  const complete = results.filter((item) => item.matchesHardConstraints && item.category !== 'insight')
  const promising = results.filter((item) => item.category !== 'insight')
  const best = complete[0] ?? promising[0]
  const runnerUp = (complete.length ? complete : promising).find((item) => item !== best)
  const completeCount = complete.length
  return { ...report, tripSpec, results,
    recommendation: best ? completeCount > 0 ? `La soluzione più solida è ${best.title}. ${report.recommendation}` : `Non ho ancora un prezzo completo prenotabile, ma ${best.title} è la pista più promettente. Prima di sceglierla devo confermare ${best.rejectionReason?.replace('Da confermare: ', '') || 'prezzo e disponibilità'}.` : 'La ricerca non ha prodotto una pista abbastanza concreta da consigliare.',
    decisionExplanation: best ? `${best.counterfactual}${runnerUp ? ` Rispetto a ${runnerUp.title}, il compromesso principale è: ${runnerUp.opportunityCost}` : ''}` : 'Servono dati più precisi per confrontare le opzioni.',
    overview: completeCount > 0 ? report.overview : `Ho trovato ${promising.length} combinazioni potenzialmente utili, ma nessuna è ancora verificata in ogni dettaglio. Le ordino per utilità e ti mostro chiaramente cosa sappiamo e cosa manca.`,
    execution: { maxTurns: 10, maxResults: 12, note: 'Qualità dell’opzione e affidabilità delle prove sono valutate separatamente. Le fonti tecniche restano disponibili nei dettagli.' } }
}

export async function POST(request: Request) {
  if (!process.env.OPENAI_API_KEY) return NextResponse.json({ error: 'Manca OPENAI_API_KEY nelle variabili di Vercel.' }, { status: 503 })
  try {
    const raw = await request.json()
    if (raw.action === 'interpret') { const body = InterpretRequestSchema.parse(raw); const result = await run(interpreter, body.request, { maxTurns: 3 }); if (!result.finalOutput) throw new Error('Interpretazione non riuscita.'); return NextResponse.json({ ...result.finalOutput, nights: nightsBetween(result.finalOutput.hotelCheckIn, result.finalOutput.hotelCheckOut) ?? result.finalOutput.nights }) }
    const body = ResearchRequestSchema.parse(raw)
    if (body.tripSpec.blockingQuestions.length > 0) return NextResponse.json({ error: 'Completa prima le informazioni essenziali.' }, { status: 422 })
    const prompt = `Richiesta originale:\n${body.request}\n\nSpecifica confermata:\n${JSON.stringify(body.tripSpec)}\n\nModalità decisionale: ${body.decisionMode}\nProfilo viaggiatore: ${JSON.stringify(body.profile)}`
    const result = await run(researcher, prompt, { maxTurns: 10 }); if (!result.finalOutput) throw new Error('L’agente non ha prodotto risultati.')
    return NextResponse.json(audit(result.finalOutput, body.tripSpec, body.decisionMode))
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Errore sconosciuto' }, { status: 400 }) }
}
