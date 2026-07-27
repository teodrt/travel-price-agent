import type {
  BookingCandidate,
  BookingIntent,
  BookingTrip,
} from '../booking-types'
import { isBookingHost } from './booking'
import { isExpediaHost } from './expedia'

function parseHttpUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url : null
  } catch {
    return null
  }
}

function isAggregator(hostname: string) {
  return isBookingHost(hostname)
    || isExpediaHost(hostname)
    || /(^|\.)google\.[a-z.]+$/i.test(hostname)
    || /(^|\.)skyscanner\.[a-z.]+$/i.test(hostname)
}

function isExpired(expiresAt: string | null | undefined, preparedAt: string) {
  if (!expiresAt) return false
  const expiry = Date.parse(expiresAt)
  return Number.isNaN(expiry) || expiry <= Date.parse(preparedAt)
}

function normalized(value: string) {
  return decodeURIComponent(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ')
}

function routeIsEncoded(url: URL, trip: BookingTrip) {
  const text = normalized(url.toString())
  const origin = normalized(trip.origin).trim()
  const destination = normalized(trip.destination).trim()
  return origin.length >= 3
    && destination.length >= 3
    && text.includes(origin)
    && text.includes(destination)
}

function passengerCountIsEncoded(url: URL, trip: BookingTrip) {
  const passengers = trip.adults + trip.children
  return Array.from(url.searchParams.entries()).some(([key, value]) => (
    /(adult|child|passenger|traveller|traveler|pax|guest)/i.test(key)
    && value.split(',').some((entry) => Number(entry) === passengers
      || Number(entry) === trip.adults
      || Number(entry) === trip.children)
  ))
}

export function buildOfficialFlightIntent(
  candidate: BookingCandidate,
  trip: BookingTrip,
  preparedAt: string,
): BookingIntent | null {
  if (candidate.component !== 'flight') return null
  const url = parseHttpUrl(candidate.url)
  if (
    !url
    || isAggregator(url.hostname)
    || isExpired(candidate.expiresAt, preparedAt)
    || (url.pathname === '/' && url.searchParams.size === 0)
  ) return null

  const rawText = decodeURIComponent(url.toString()).toLowerCase()
  const text = normalized(url.toString())
  if (
    !rawText.includes(trip.departureDate.toLowerCase())
    || !rawText.includes(trip.returnDate.toLowerCase())
    || !routeIsEncoded(url, trip)
    || !passengerCountIsEncoded(url, trip)
  ) return null

  const productId = candidate.productId?.trim() || null
  const exactItinerary = Boolean(productId && text.includes(normalized(productId).trim()))
  return {
    id: `official-flight-${url.hostname}`,
    label: candidate.label,
    provider: candidate.provider?.trim() || url.hostname.replace(/^www\./, ''),
    component: 'flight',
    actionability: exactItinerary ? 'exact_itinerary' : 'prefilled_search',
    url: url.toString(),
    propertyId: productId,
    propertyName: null,
    preservedFields: [
      exactItinerary ? 'Itinerario selezionato' : 'Ricerca volo',
      'Rotta',
      'Date',
      'Passeggeri',
    ],
    remainingSteps: trip.children > 0
      ? ['Confermare l’età dei minori', 'Scegliere la tariffa e pagare']
      : ['Scegliere la tariffa e pagare'],
    preparedAt,
    expiresAt: candidate.expiresAt || null,
  }
}
