import { Agent, run, webSearchTool } from '@openai/agents'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { friendlyAgentError, sanitizeSources, todayISO } from '../../../lib/agent-safety'
import { prepareBookingIntents } from '../../../lib/booking-intent'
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
  origin: z.string(), destination: z.string(), departureDate: z.string(), returnDate: z.string(), hotelCheckIn: z.string(), hotelCheckOut: z.string(),
  nights: z.number().int().nonnegative(), adults: z.number().int().positive(), children: z.number().int().nonnegative(), rooms: z.number().int().positive(),
  budgetAmount: z.number().nonnegative().nullable(), budgetCurrency: z.string().nullable(), maxStops: z.number().int().nonnegative().nullable(), baggageRequired: z.boolean(),
  minimumHotelStars: z.number().min(1).max(5).nullable(), locationRequirement: z.string().nullable(), dateFlexibilityDays: z.number().int().nonnegative(),
  assumedYear: z.boolean(), ambiguityWarning: z.string().nullable(), blockingQuestions: z.array(z.string()).max(6), clarifications: z.array(ClarificationSchema).max(8),
  hardConstraints: z.array(z.string()).max(14), preferences: z.array(z.string()).max(12)
})
const CheckSchema = z.object({ label: z.string(), status: z.enum(['pass', 'fail', 'unknown']), detail: z.string() })
const SourceSchema = z.object({ name: z.string(), url: z.string(), supports: z.string(), checkedAt: z.string() })
const ProviderStatusSchema = z.object({ provider: z.string(), status: z.enum(['completed', 'partial', 'failed']), detail: z.string() })
const PriceSchema = z.object({ amount: z.number().nonnegative().nullable(), currency: z.string().nullable(), basis: z.enum(['total', 'per_person', 'per_room', 'per_night', 'unknown']), includesTaxes: z.enum(['yes', 'no', 'unknown']), includesBaggage: z.enum(['yes', 'no', 'unknown']), verifiedTotalAmount: z.number().nonnegative().nullable(), unverifiedCosts: z.array(z.string()).max(8) })
const ResultSchema = z.object({
  title: z.string(), category: z.enum(['flight', 'hotel', 'package', 'insight']), scenario: z.enum(['best_value', 'cheapest', 'comfort', 'best_hotel', 'lowest_risk', 'other']),
  verificationLevel: z.enum(['verified', 'partial', 'indicative']), summary: z.string(), whyItMatters: z.string(), opportunityCost: z.string(), counterfactual: z.string(),
  pros: z.array(z.string()).max(5), cons: z.array(z.string()).max(5), startDate: z.string().nullable(), endDate: z.string().nullable(), nightsCovered: z.number().int().nonnegative().nullable(),
  travellersCovered: z.number().int().nonnegative().nullable(), roomsCovered: z.number().int().nonnegative().nullable(), stops: z.number().int().nonnegative().nullable(), durationMinutes: z.number().int().nonnegative().nullable(),
  hotelStars: z.number().min(1).max(5).nullable(), hotelRating: z.number().min(0).max(10).nullable(), locationScore: z.number().min(0).max(100).nullable(), flexibilityScore: z.number().min(0).max(100).nullable(),
  selfTransfer: z.boolean().nullable(), airportChange: z.boolean().nullable(), overnightLayover: z.boolean().nullable(), price: PriceSchema, constraints: z.array(CheckSchema).max(16),
  timelineWarnings: z.array(z.string()).max(8), sources: z.array(SourceSchema).min(1).max(8), confidence: z.enum(['high', 'medium', 'low']), matchesHardConstraints: z.boolean(), rejectionReason: z.string().nullable(), score: z.number().min(0).max(100)
})
const ReportSchema = z.object({ headline: z.string(), overview: z.string(), tripSpec: TripSpecSchema, results: z.array(ResultSchema).min(1).max(12), recommendation: z.string(), decisionExplanation: z.string(), nextChecks: z.array(z.string()).max(10), providerStatuses: z.array(ProviderStatusSchema).max(10), searchedAt: z.string(), execution: z.object({ maxTurns: z.number().int(), maxResults: z.number().int(), note: z.string() }) })
const BookingLinkSchema = z.object({
  label: z.string(),
  url: z.string(),
  component: z.enum(['flight', 'hotel', 'package', 'other']),
  provider: z.string(),
  propertyName: z.string().nullable(),
  productId: z.string().nullable(),
  expiresAt: z.string().nullable(),
})
const ContinueSchema = z.object({ state: z.enum(['bookable', 'not_yet_released', 'needs_confirmation', 'unavailable']), title: z.string(), message: z.string(), practicalNextStep: z.string(), confirmed: z.array(z.string()).max(8), unresolved: z.array(z.string()).max(8), bookingLinks: z.array(BookingLinkSchema).max(6), canBenchmark: z.boolean(), benchmarkSuggestion: z.string().nullable(), checkedAt: z.string() })
const BenchmarkSchema = z.object({ headline: z.string(), summary: z.string(), comparableDates: z.string(), estimatedRange: z.string(), caveats: z.array(z.string()).max(6), sources: z.array(SourceSchema).min(1).max(8), checkedAt: z.string() })

type TripSpec = z.infer<typeof TripSpecSchema>
type Result = z.infer<typeof ResultSchema>
type Report = z.infer<typeof ReportSchema>
type DecisionMode = z.infer<typeof DecisionModeSchema>

const currentDate = todayISO()
const searchTool = webSearchTool({ searchContextSize: 'high', userLocation: { type: 'approximate', country: 'ES', city: 'Barcelona', region: 'Catalonia' } })
const interpreter = new Agent({ name: 'Travel Request Interpreter', instructions: `Convert an Italian travel request into an exact structured trip specification. Today is ${currentDate}. Use ISO dates and calculate nights exactly. If a year is omitted, choose the next plausible future occurrence and mark it as an assumption. Ask a blocking question only when proceeding would materially distort the trip. Never present an assumption as user-confirmed. Write concise Italian.`, outputType: TripSpecSchema })
const researcher = new Agent({ name: 'Decision-Aware Travel Researcher', instructions: `Act as a travel adviser. Research meaningfully different options for the confirmed trip and selected decision mode. Never invent live prices, availability or dates. Generic snippets are evidence, not bookable quotes. Distinguish option quality from evidence confidence. Explain each trade-off in concise Italian. Keep technical audit language secondary. Every URL must be an absolute http or https URL.`, tools: [searchTool], outputType: ReportSchema })
const continuationAgent = new Agent({ name: 'Travel Continuation Adviser', instructions: `The traveller selected one option and expects Atlas to perform the verification work. Determine the real state: bookable, not_yet_released, needs_confirmation, or unavailable. Search exact dates and components. Never turn missing price or availability evidence into a task for the traveller and never tell them to verify it themselves. The unresolved array contains evidence limitations Atlas encountered, written as factual limits with a reason, not a user checklist. The practicalNextStep must describe a concrete action Atlas can take next. bookingLinks are evidence candidates for deterministic server validation, never proof that an offer is bookable and never model-authored fallback search URLs. Prioritize, when evidenced: the selected Booking.com property page, the hotel's official booking engine, the operating airline's contextual booking page, an Expedia property URL carrying its property ID, or a Skyscanner itinerary deep link. For each candidate use the correct component, include provider and the exact selected hotel in propertyName; include productId only when visible in provider evidence, otherwise null; include expiresAt only when explicitly known, otherwise null. Prefer URLs that already contain the selected property or itinerary, dates, occupancy/passengers and rooms. Never return a generic homepage and never substitute a room name, historical hotel name, or nearby property for the selected hotel. The server will independently create generic multi-provider searches, so do not invent them. If dates are not sold, keep the choice active and propose an Atlas-led refinement or benchmark. Do not claim future monitoring exists. Write concise Italian.`, tools: [searchTool], outputType: ContinueSchema })
const benchmarkAgent = new Agent({ name: 'Comparable Trip Benchmark', instructions: `Find a currently bookable comparable window: same origin, destination, length, travellers and similar hotel area or quality. This is a benchmark, not a quote for requested dates. Give a range only when evidence supports it. Every source URL must be absolute http/https. Write concise Italian.`, tools: [searchTool], outputType: BenchmarkSchema })

function check(label: string, status: 'pass' | 'fail' | 'unknown', detail: string) { return { label, status, detail } }
function validate(result: Result, trip: TripSpec): Result {
  if (result.category === 'insight') return { ...result, sources: sanitizeSources(result.sources), score: 0, matchesHardConstraints: false, verificationLevel: 'indicative', rejectionReason: 'Informazione orientativa.' }
  const checks: Result['constraints'] = []; const missing: string[] = []; const totalTravellers = trip.adults + trip.children
  const hotel = result.category === 'hotel' || result.category === 'package'; const flight = result.category === 'flight' || result.category === 'package'
  if (hotel) { const ok = sameDate(result.startDate, trip.hotelCheckIn) && sameDate(result.endDate, trip.hotelCheckOut) && result.nightsCovered === trip.nights; checks.push(check('Soggiorno completo', ok ? 'pass' : result.startDate ? 'fail' : 'unknown', ok ? `${trip.nights} notti complete` : 'Date e notti da confermare')); if (!ok) missing.push('soggiorno completo') }
  if (flight) { const ok = sameDate(result.startDate, trip.departureDate) && sameDate(result.endDate, trip.returnDate); checks.push(check('Andata e ritorno', ok ? 'pass' : result.startDate ? 'fail' : 'unknown', ok ? `${trip.departureDate} – ${trip.returnDate}` : 'Date esatte da confermare')); if (!ok) missing.push('date dei voli') }
  const travellers = result.travellersCovered === totalTravellers; checks.push(check('Viaggiatori', travellers ? 'pass' : result.travellersCovered === null ? 'unknown' : 'fail', travellers ? `${totalTravellers} persone` : 'Numero persone da confermare')); if (!travellers) missing.push('viaggiatori')
  if (hotel) { const rooms = result.roomsCovered === trip.rooms; checks.push(check('Camere', rooms ? 'pass' : result.roomsCovered === null ? 'unknown' : 'fail', rooms ? `${trip.rooms} camera/e` : 'Camere da confermare')); if (!rooms) missing.push('camere') }
  if (flight && trip.maxStops !== null) { const ok = result.stops !== null && result.stops <= trip.maxStops; checks.push(check('Scali', ok ? 'pass' : result.stops === null ? 'unknown' : 'fail', ok ? `${result.stops} su massimo ${trip.maxStops}` : 'Scali da verificare')); if (!ok) missing.push('scali') }
  if (flight && trip.baggageRequired) { const ok = result.price.includesBaggage === 'yes'; checks.push(check('Bagaglio', ok ? 'pass' : result.price.includesBaggage === 'no' ? 'fail' : 'unknown', ok ? 'Incluso' : 'Da confermare')); if (!ok) missing.push('bagaglio') }
  const rc = normalizeCurrency(result.price.currency), tc = normalizeCurrency(trip.budgetCurrency); const comparable = result.price.basis === 'total' && result.price.verifiedTotalAmount !== null && rc !== null
  if (trip.budgetAmount !== null && tc) { const ok = comparable && rc === tc && result.price.verifiedTotalAmount! <= trip.budgetAmount; checks.push(check('Budget totale', ok ? 'pass' : comparable && rc === tc ? 'fail' : 'unknown', ok ? `${result.price.verifiedTotalAmount} ${tc}` : 'Totale reale da confermare')); if (!ok) missing.push('totale entro budget') }
  const warnings = timelineIssues({ requestedDeparture: trip.departureDate, requestedReturn: trip.returnDate, requestedCheckIn: trip.hotelCheckIn, requestedCheckOut: trip.hotelCheckOut, resultStart: result.startDate, resultEnd: result.endDate, category: result.category, overnightLayover: result.overnightLayover, airportChange: result.airportChange, selfTransfer: result.selfTransfer })
  const hardPass = checks.length > 0 && checks.every((item) => item.status === 'pass'); const verified = hardPass && comparable
  const score = computeDeterministicScore({ hardConstraintsPass: hardPass, verificationLevel: verified ? 'verified' : hardPass ? 'partial' : 'indicative', totalAmount: result.price.verifiedTotalAmount, budgetAmount: trip.budgetAmount, durationMinutes: result.durationMinutes, stops: result.stops, hotelRating: result.hotelRating, locationScore: result.locationScore, flexibilityScore: result.flexibilityScore, dataConfidence: result.confidence, selfTransfer: result.selfTransfer })
  return { ...result, sources: sanitizeSources(result.sources), constraints: checks, timelineWarnings: warnings, matchesHardConstraints: hardPass, verificationLevel: verified ? 'verified' : hardPass ? 'partial' : 'indicative', score, rejectionReason: hardPass ? null : `Da confermare: ${missing.join(', ')}` }
}
function evidenceScore(result: Result) { const pass = result.constraints.filter((item) => item.status === 'pass').length; return Math.round(((result.constraints.length ? pass / result.constraints.length : 0) * .7 + Math.min(result.sources.length, 3) / 3 * .3) * 100) }
function modeScore(result: Result, mode: DecisionMode) { const base = result.score * .6 + evidenceScore(result) * .4; const price = result.price.verifiedTotalAmount; if (mode === 'cheapest') return base + (price === null ? -15 : Math.max(0, 35 - price / 100)); if (mode === 'comfort') return base + (result.selfTransfer ? -20 : 8); if (mode === 'best_hotel') return base + (result.hotelRating ?? 0) * 3 + (result.locationScore ?? 0) * .1; if (mode === 'lowest_risk') return base + evidenceScore(result) * .25 + (result.selfTransfer ? -25 : 8); return base }
function audit(report: Report, trip: TripSpec, mode: DecisionMode): Report { const fixed = { ...trip, nights: nightsBetween(trip.hotelCheckIn, trip.hotelCheckOut) ?? trip.nights }; const results = report.results.map((item) => validate(item, fixed)).sort((a, b) => modeScore(b, mode) - modeScore(a, mode)); const best = results.find((item) => item.matchesHardConstraints && item.category !== 'insight') ?? results.find((item) => item.category !== 'insight'); const second = results.find((item) => item !== best && item.category !== 'insight'); return { ...report, tripSpec: fixed, results, recommendation: best ? `Partirei da ${best.title}. ${best.whyItMatters}` : 'Non ho ancora una pista utile.', decisionExplanation: best ? `${best.counterfactual}${second ? ` Alternativa: ${second.title}.` : ''}` : 'Servono dati migliori.', execution: { maxTurns: 10, maxResults: 12, note: 'Ricerca e ranking personalizzati; prezzi da riconfermare prima del pagamento.' } } }

async function runWithRetry(agent: any, prompt: string, maxTurns: number): Promise<any> {
  let lastError: unknown
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try { const output = await run(agent, prompt, { maxTurns }); if (!output.finalOutput) throw new Error('L’agente non ha prodotto una risposta completa.'); return output.finalOutput }
    catch (error) { lastError = error }
  }
  throw lastError
}

export async function POST(request: Request) {
  if (!process.env.OPENAI_API_KEY) return NextResponse.json({ error: 'Atlas non è configurato: manca OPENAI_API_KEY.' }, { status: 503 })
  try {
    const raw = await request.json()
    if (raw.action === 'interpret') {
      const body = z.object({ action: z.literal('interpret'), request: z.string().min(10).max(2500) }).parse(raw)
      const output = await runWithRetry(interpreter, body.request, 3) as z.infer<typeof TripSpecSchema>
      return NextResponse.json({ ...output, nights: nightsBetween(output.hotelCheckIn, output.hotelCheckOut) ?? output.nights })
    }
    if (raw.action === 'research') {
      const body = z.object({ action: z.literal('research'), request: z.string().min(10).max(2500), tripSpec: TripSpecSchema, decisionMode: DecisionModeSchema, profile: ProfileSchema }).parse(raw)
      if (body.tripSpec.blockingQuestions.length) return NextResponse.json({ error: 'Completa prima le informazioni essenziali.' }, { status: 422 })
      const prompt = `Richiesta: ${body.request}\nSpecifica: ${JSON.stringify(body.tripSpec)}\nModalità: ${body.decisionMode}\nProfilo: ${JSON.stringify(body.profile)}`
      const output = await runWithRetry(researcher, prompt, 10) as Report
      return NextResponse.json(audit(output, body.tripSpec, body.decisionMode))
    }
    if (raw.action === 'continue' || raw.action === 'verify') {
      const body = z.object({ action: z.enum(['continue', 'verify']), request: z.string(), tripSpec: TripSpecSchema, selected: ResultSchema, profile: ProfileSchema }).parse(raw)
      const prompt = `Richiesta originale: ${body.request}\nViaggio: ${JSON.stringify(body.tripSpec)}\nOpzione scelta: ${JSON.stringify(body.selected)}\nProfilo: ${JSON.stringify(body.profile)}\nL'utente vuole continuare con questa scelta.`
      const output = await runWithRetry(continuationAgent, prompt, 8) as z.infer<typeof ContinueSchema>
      const bookingIntents = prepareBookingIntents({
        candidates: output.bookingLinks,
        trip: body.tripSpec,
        selected: body.selected,
        preparedAt: new Date().toISOString(),
      })
      const bookingLinks = bookingIntents.map(({ label, url, component }) => ({
        label,
        url,
        component,
      }))
      const hasCheckout = bookingIntents.some((intent) => intent.actionability === 'checkout')
      const state = output.state === 'bookable' && !hasCheckout
        ? 'needs_confirmation'
        : output.state
      return NextResponse.json({ ...output, state, bookingLinks, bookingIntents })
    }
    if (raw.action === 'benchmark') {
      const body = z.object({ action: z.literal('benchmark'), request: z.string(), tripSpec: TripSpecSchema, selected: ResultSchema }).parse(raw)
      const output = await runWithRetry(benchmarkAgent, `Richiesta: ${body.request}\nViaggio richiesto: ${JSON.stringify(body.tripSpec)}\nOpzione scelta: ${JSON.stringify(body.selected)}`, 8) as z.infer<typeof BenchmarkSchema>
      return NextResponse.json({ ...output, sources: sanitizeSources(output.sources) })
    }
    return NextResponse.json({ error: 'Azione non supportata.' }, { status: 400 })
  } catch (error) {
    console.error('Atlas research error', error)
    return NextResponse.json({ error: friendlyAgentError(error) }, { status: 400 })
  }
}
