import { DecisionMode, TravelProfile, TravelResult } from './travel-types'

export const DEFAULT_REQUEST =
  'Weekend a dicembre da Barcellona a Londra con hotel vicino Piccadilly, volo e hotel inclusi.'

export const DEFAULT_PROFILE: TravelProfile = {
  homeAirport: 'BCN',
  preferredAirlines: [],
  avoidedAirlines: [],
  avoidEarlyFlights: false,
  avoidSelfTransfer: true,
  preferFreeCancellation: true,
  minimumHotelRating: 8,
  preferredAreas: [],
}

export const DECISION_MODES: { id: DecisionMode; title: string; subtitle: string }[] = [
  { id: 'best_value', title: 'Miglior valore', subtitle: 'Prezzo, comfort e qualità' },
  { id: 'cheapest', title: 'Più economico', subtitle: 'Riduce il totale' },
  { id: 'comfort', title: 'Più comodo', subtitle: 'Meno tempo e attriti' },
  { id: 'best_hotel', title: 'Hotel migliore', subtitle: 'Rating e posizione' },
  { id: 'lowest_risk', title: 'Meno rischi', subtitle: 'Più solidità' },
]

export const SCENARIO_LABELS: Record<TravelResult['scenario'], string> = {
  best_value: 'Miglior equilibrio',
  cheapest: 'Risparmio massimo',
  comfort: 'Comfort',
  best_hotel: 'Hotel migliore',
  lowest_risk: 'Rischio minimo',
  other: 'Alternativa',
}

export const REQUEST_EXAMPLES = [
  'Tokyo · 8 notti · €2.800',
  'New York · 5 notti · €2.000',
  'Weekend europeo · sotto €600',
]

export function formatMoney(amount: number | null, currency: string | null) {
  if (amount === null) return null
  try {
    return currency
      ? new Intl.NumberFormat('it-IT', {
          style: 'currency',
          currency,
          maximumFractionDigits: 0,
        }).format(amount)
      : String(amount)
  } catch {
    return `${amount} ${currency || ''}`.trim()
  }
}

export function formatDate(value: string) {
  const parsed = new Date(`${value}T00:00:00`)
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' }).format(parsed)
}

export function resultConfidence(result: TravelResult) {
  const passed = result.constraints.filter((check) => check.status === 'pass').length
  return Math.round(
    ((result.constraints.length ? passed / result.constraints.length : 0) * 0.65
      + Math.min(result.sources.length, 3) / 3 * 0.35) * 100,
  )
}

export function resultQuality(result: TravelResult) {
  return Math.max(
    20,
    Math.min(
      95,
      Math.round(
        ((result.hotelRating ?? 7) / 10) * 35
          + ((result.locationScore ?? 60) / 100) * 25
          + (result.selfTransfer ? 5 : 20)
          + (result.stops === null ? 8 : Math.max(0, 15 - result.stops * 5)),
      ),
    ),
  )
}

