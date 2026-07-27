import type { BookingIntent, BookingTrip } from '../booking-types'

const PLACE_CODES: Record<string, string> = {
  amsterdam: 'ams',
  barcelona: 'bcn',
  berlino: 'berl',
  berlin: 'berl',
  londra: 'lond',
  london: 'lond',
  lisbona: 'lis',
  lisbon: 'lis',
  madrid: 'madr',
  milano: 'mila',
  milan: 'mila',
  'new york': 'nyca',
  parigi: 'pari',
  paris: 'pari',
  roma: 'rome',
  rome: 'rome',
}

function placeCode(value: string) {
  const normalized = value.trim().toLowerCase()
  const explicitIata = value.match(/(?:^|[\s(])([A-Z]{3})(?:$|[\s)])/)
  if (explicitIata) return explicitIata[1].toLowerCase()
  return PLACE_CODES[normalized] ?? null
}

function compactDate(value: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return match ? `${match[1].slice(2)}${match[2]}${match[3]}` : null
}

export function buildSkyscannerFlightIntent(
  trip: BookingTrip,
  preparedAt: string,
): BookingIntent | null {
  const origin = placeCode(trip.origin)
  const destination = placeCode(trip.destination)
  const outbound = compactDate(trip.departureDate)
  const inbound = compactDate(trip.returnDate)
  if (!origin || !destination || !outbound || !inbound) return null

  const url = new URL(
    `https://www.skyscanner.com/transport/flights/${origin}/${destination}/${outbound}/${inbound}/`,
  )
  url.searchParams.set('adultsv2', String(trip.adults))
  url.searchParams.set('childrenv2', String(trip.children))
  url.searchParams.set('cabinclass', 'economy')
  url.searchParams.set('rtn', '1')
  if (trip.maxStops === 0) url.searchParams.set('stops', '!oneStop,!twoPlusStops')

  return {
    id: 'skyscanner-flight-search',
    label: `Confronta ${trip.origin}–${trip.destination} su Skyscanner`,
    provider: 'Skyscanner',
    component: 'flight',
    actionability: 'prefilled_search',
    url: url.toString(),
    propertyId: null,
    propertyName: null,
    preservedFields: [
      'Rotta',
      'Date',
      'Passeggeri',
      ...(trip.maxStops === 0 ? ['Solo voli diretti'] : []),
    ],
    remainingSteps: trip.children > 0
      ? ['Confermare l’età dei minori', 'Scegliere il volo e pagare']
      : ['Scegliere il volo e pagare'],
    preparedAt,
    expiresAt: null,
  }
}
