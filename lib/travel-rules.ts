export type CheckStatus = 'pass' | 'fail' | 'unknown'

export type ScoreInputs = {
  hardConstraintsPass: boolean
  verificationLevel: 'verified' | 'partial' | 'indicative'
  totalAmount: number | null
  budgetAmount: number | null
  durationMinutes: number | null
  stops: number | null
  hotelRating: number | null
  locationScore: number | null
  flexibilityScore: number | null
  dataConfidence: 'high' | 'medium' | 'low'
  selfTransfer: boolean | null
}

export function parseIsoDate(value: string | null | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? null : date
}

export function nightsBetween(start: string | null | undefined, end: string | null | undefined) {
  const from = parseIsoDate(start)
  const to = parseIsoDate(end)
  if (!from || !to) return null
  const nights = Math.round((to.getTime() - from.getTime()) / 86_400_000)
  return nights >= 0 ? nights : null
}

export function sameDate(left: string | null | undefined, right: string | null | undefined) {
  return Boolean(left && right && left === right)
}

export function timelineIssues(input: {
  requestedDeparture: string
  requestedReturn: string
  requestedCheckIn: string
  requestedCheckOut: string
  resultStart: string | null
  resultEnd: string | null
  category: 'flight' | 'hotel' | 'package' | 'insight'
  overnightLayover: boolean | null
  airportChange: boolean | null
  selfTransfer: boolean | null
}) {
  const issues: string[] = []
  if ((input.category === 'flight' || input.category === 'package') &&
      (!sameDate(input.resultStart, input.requestedDeparture) || !sameDate(input.resultEnd, input.requestedReturn))) {
    issues.push('Le date di andata e ritorno non coincidono con quelle richieste.')
  }
  if ((input.category === 'hotel' || input.category === 'package') &&
      (!sameDate(input.resultStart, input.requestedCheckIn) || !sameDate(input.resultEnd, input.requestedCheckOut))) {
    issues.push('Il soggiorno non copre esattamente check-in e check-out richiesti.')
  }
  if (input.overnightLayover) issues.push('È presente uno scalo notturno che può richiedere una sistemazione aggiuntiva.')
  if (input.airportChange) issues.push('È presente un cambio aeroporto con tempi e costi da verificare.')
  if (input.selfTransfer) issues.push('La coincidenza è un self-transfer e non è protetta come un unico biglietto.')
  return issues
}

function confidencePoints(value: ScoreInputs['dataConfidence']) {
  return value === 'high' ? 100 : value === 'medium' ? 60 : 25
}

export function computeDeterministicScore(input: ScoreInputs) {
  if (!input.hardConstraintsPass) return 0

  const verification = input.verificationLevel === 'verified' ? 100 : input.verificationLevel === 'partial' ? 55 : 15
  const price = input.totalAmount !== null && input.budgetAmount
    ? Math.max(0, Math.min(100, 120 - (input.totalAmount / input.budgetAmount) * 100))
    : 35
  const duration = input.durationMinutes === null ? 45 : Math.max(0, 100 - input.durationMinutes / 30)
  const stops = input.stops === null ? 45 : Math.max(0, 100 - input.stops * 35)
  const hotel = input.hotelRating === null ? 50 : Math.max(0, Math.min(100, input.hotelRating * 10))
  const location = input.locationScore ?? 50
  const flexibility = input.flexibilityScore ?? 40
  const confidence = confidencePoints(input.dataConfidence)
  const selfTransferPenalty = input.selfTransfer === true ? 20 : 0

  const score =
    price * 0.30 +
    duration * 0.15 +
    stops * 0.10 +
    hotel * 0.10 +
    location * 0.10 +
    flexibility * 0.10 +
    verification * 0.10 +
    confidence * 0.05 -
    selfTransferPenalty

  return Math.max(0, Math.min(100, Math.round(score)))
}

export function normalizeCurrency(value: string | null) {
  return value ? value.trim().toUpperCase() : null
}
