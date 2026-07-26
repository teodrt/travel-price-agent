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
const CheckSchema = z.object({ label: z.string(), status: z.enum(['pass', 'fail', 'unknown']), detail: z.string() })
const SourceSchema = z.object({ name: z.string(), url: z.string().url(), supports: z.string(), checkedAt: z.string() })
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

const BookingLinkSchema = z.object({ label: z.string(), url: z.string().url(), component: z.enum(['flight', 'hotel', 'package', 'other']) })
const ContinueSchema = z.object({
  state: z.enum(['bookable', 'not_yet_released', 'needs_confirmation', 'unavailable']),
  title: z.string(), message: z.string(), practicalNextStep: z.string(), confirmed: z.array(z.string()).max(8), unresolved: z.array(z.string()).max(8),
  bookingLinks: z.array(BookingLinkSchema).max(6), canBenchmark: z.boolean(), benchmarkSuggestion: z.string().nullable(), checkedAt: z.string()
})
const BenchmarkSchema = z.object({ headline: z.string(), summary: z.string(), comparableDates: z.string(), estimatedRange: z.string(), caveats: z.array(z.string()).max(6), sources: z.array(SourceSchema).min(1).max(8), checkedAt: z.string() })

const interpreter = new Agent({
  name: 'Travel Request Interpreter',
  instructions: `Convert an Italian travel request into an exact structured trip specification. Use ISO dates. Today is 2026-07-26. If a year is omitted, choose the next plausible future occurrence and clearly mark it as an assumption. Ask blocking questions only when proceeding would materially distort the trip. Never present an assumption as user-confirmed. Write concise Italian.`,
  outputType: TripSpecSchema
})
const searchTool = webSearchTool({ searchContextSize: 'high', userLocation: { type: 'approximate', country: 'ES', city: 'Barcelona', region: 'Catalonia' } })
const researcher = new Agent({
  name: 'Decision-Aware Travel Researcher',
  instructions: `Act as a travel adviser. Research meaningfully different options for the confirmed trip and selected decision mode. Never invent live prices, availability or dates. Generic snippets are evidence, not bookable quotes. Distinguish option quality from evidence confidence. Explain each trade-off in plain concise Italian. Keep technical audit language secondary.`,
  tools: [searchTool], outputType: ReportSchema
})
const continuationAgent = new Agent({
  name: 'Travel Continuation Adviser',
  instructions: `The traveller has selected one option and wants to continue, not receive a dead-end verification report. Determine the real lifecycle state: bookable, not_yet_released, needs_confirmation, or unavailable. Search the exact dates and components. Only return booking links that genuinely help continue with the selected option; never label a generic homepage as a confirmed booking link. If dates are not yet sold, keep the choice active, explain this briefly, and propose useful next actions such as saving it locally, refining it now, or benchmarking a comparable currently bookable trip. Do not claim monitoring or future notification exists. Write helpful concise Italian.`,
  tools: [searchTool], outputType: ContinueSchema
})
const benchmarkAgent = new Agent({
  name: 'Comparable Trip Benchmark',
  instructions: `Find a currently bookable, genuinely comparable date window for the selected trip: same origin, destination, trip length, traveller count and similar hotel area/quality. This is a benchmark, not a quote for the requested dates. Give an evidence-based price range only when sources support it and state caveats. Write concise Italian.`,
  tools: [searchTool], outputType: BenchmarkSchema
})

type TripSpec = z.infer<typeof TripSpecSchema>; type Result = z.infer<typeof ResultSchema>; type Report = z.infer<typeof ReportSchema>; type DecisionMode = z.infer<typeof DecisionModeSchema>
function check(label: string, status: 'pass' | 'fail' | 'unknown', detail: string) { return { label, status, detail } }
function validate(result: Result, trip: TripSpec): Result {
  if (result.category === 'insight') return { ...result, score: 0, matchesHardConstraints: false, verificationLevel: 'indicative', rejectionReason: 'Informazione orientativa.' }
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
  const hardPass = checks.length > 0 && checks.every(x => x.status === 'pass'); const verified = hardPass && comparable
  const score = computeDeterministicScore({ hardConstraintsPass: hardPass, verificationLevel: verified ? 'verified' : hardPass ? 'partial' : 'indicative', totalAmount: result.price.verifiedTotalAmount, budgetAmount: trip.budgetAmount, durationMinutes: result.durationMinutes, stops: result.stops, hotelRating: result.hotelRating, locationScore: result.locationScore, flexibilityScore: result.flexibilityScore, dataConfidence: result.confidence, selfTransfer: result.selfTransfer })
  return { ...result, constraints: checks, timelineWarnings: warnings, matchesHardConstraints: hardPass, verificationLevel: verified ? 'verified' : hardPass ? 'partial' : 'indicative', score, rejectionReason: hardPass ? null : `Da confermare: ${missing.join(', ')}` }
}
function evidenceScore(r: Result) { const pass = r.constraints.filter(x => x.status === 'pass').length; return Math.round(((r.constraints.length ? pass / r.constraints.length : 0) * .7 + Math.min(r.sources.length, 3) / 3 * .3) * 100) }
function modeScore(r: Result, mode: DecisionMode) { const base = r.score * .6 + evidenceScore(r) * .4; const price = r.price.verifiedTotalAmount; if (mode === 'cheapest') return base + (price === null ? -15 : Math.max(0, 35 - price / 100)); if (mode === 'comfort') return base + (r.selfTransfer ? -20 : 8); if (mode === 'best_hotel') return base + (r.hotelRating ?? 0) * 3 + (r.locationScore ?? 0) * .1; if (mode === 'lowest_risk') return base + evidenceScore(r) * .25 + (r.selfTransfer ? -25 : 8); return base }
function audit(report: Report, trip: TripSpec, mode: DecisionMode): Report { const fixed = { ...trip, nights: nightsBetween(trip.hotelCheckIn, trip.hotelCheckOut) ?? trip.nights }; const results = report.results.map(x => validate(x, fixed)).sort((a, b) => modeScore(b, mode) - modeScore(a, mode)); const best = results.find(x => x.matchesHardConstraints && x.category !== 'insight') ?? results.find(x => x.category !== 'insight'); const second = results.find(x => x !== best && x.category !== 'insight'); return { ...report, tripSpec: fixed, results, recommendation: best ? `Partirei da ${best.title}. ${best.whyItMatters}` : 'Non ho ancora una pista utile.', decisionExplanation: best ? `${best.counterfactual}${second ? ` Alternativa: ${second.title}.` : ''}` : 'Servono dati migliori.', execution: { maxTurns: 10, maxResults: 12, note: 'Ricerca e ranking personalizzati; prezzi da riconfermare prima del pagamento.' } } }

export async function POST(request: Request) {
  if (!process.env.OPENAI_API_KEY) return NextResponse.json({ error: 'Manca OPENAI_API_KEY.' }, { status: 503 })
  try {
    const raw = await request.json()
    if (raw.action === 'interpret') { const body = z.object({ action: z.literal('interpret'), request: z.string().min(10).max(2500) }).parse(raw); const out = await run(interpreter, body.request, { maxTurns: 3 }); if (!out.finalOutput) throw new Error('Interpretazione non riuscita.'); return NextResponse.json({ ...out.finalOutput, nights: nightsBetween(out.finalOutput.hotelCheckIn, out.finalOutput.hotelCheckOut) ?? out.finalOutput.nights }) }
    if (raw.action === 'research') { const body = z.object({ action: z.literal('research'), request: z.string(), tripSpec: TripSpecSchema, decisionMode: DecisionModeSchema, profile: ProfileSchema }).parse(raw); if (body.tripSpec.blockingQuestions.length) return NextResponse.json({ error: 'Completa prima le informazioni essenziali.' }, { status: 422 }); const prompt = `Richiesta: ${body.request}\nSpecifica: ${JSON.stringify(body.tripSpec)}\nModalità: ${body.decisionMode}\nProfilo: ${JSON.stringify(body.profile)}`; const out = await run(researcher, prompt, { maxTurns: 10 }); if (!out.finalOutput) throw new Error('Ricerca non riuscita.'); return NextResponse.json(audit(out.finalOutput, body.tripSpec, body.decisionMode)) }
    if (raw.action === 'continue' || raw.action === 'verify') { const body = z.object({ action: z.enum(['continue', 'verify']), request: z.string(), tripSpec: TripSpecSchema, selected: ResultSchema, profile: ProfileSchema }).parse(raw); const prompt = `Richiesta originale: ${body.request}\nViaggio: ${JSON.stringify(body.tripSpec)}\nOpzione scelta: ${JSON.stringify(body.selected)}\nProfilo: ${JSON.stringify(body.profile)}\nL'utente vuole continuare con questa scelta.`; const out = await run(continuationAgent, prompt, { maxTurns: 8 }); if (!out.finalOutput) throw new Error('Impossibile continuare la verifica.'); return NextResponse.json(out.finalOutput) }
    if (raw.action === 'benchmark') { const body = z.object({ action: z.literal('benchmark'), request: z.string(), tripSpec: TripSpecSchema, selected: ResultSchema }).parse(raw); const out = await run(benchmarkAgent, `Richiesta: ${body.request}\nViaggio richiesto: ${JSON.stringify(body.tripSpec)}\nOpzione scelta: ${JSON.stringify(body.selected)}`, { maxTurns: 8 }); if (!out.finalOutput) throw new Error('Benchmark non riuscito.'); return NextResponse.json(out.finalOutput) }
    return NextResponse.json({ error: 'Azione non supportata.' }, { status: 400 })
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Errore sconosciuto' }, { status: 400 }) }
}
