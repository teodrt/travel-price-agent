import type {
  BookingCandidate,
  BookingIntent,
  BookingTrip,
} from '../booking-types'
import { propertyNamesMatch } from './property-identity'

export function isBookingHost(hostname: string) {
  return /(^|\.)booking\.com$/i.test(hostname)
}

function parseBookingUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && isBookingHost(url.hostname) ? url : null
  } catch {
    return null
  }
}

function addStay(url: URL, trip: BookingTrip) {
  url.searchParams.set('checkin', trip.hotelCheckIn)
  url.searchParams.set('checkout', trip.hotelCheckOut)
  url.searchParams.set('group_adults', String(trip.adults))
  url.searchParams.set('group_children', String(trip.children))
  url.searchParams.set('no_rooms', String(trip.rooms))
}

function isExactPropertyPage(url: URL) {
  return /\/hotel\//i.test(url.pathname)
    && !/searchresults/i.test(url.pathname)
}

export function buildBookingHotelIntent(
  trip: BookingTrip,
  propertyName: string,
  candidates: BookingCandidate[],
  preparedAt: string,
): BookingIntent {
  const exactCandidate = candidates.find((candidate) => {
    const url = parseBookingUrl(candidate.url)
    return Boolean(
      url
      && isExactPropertyPage(url)
      && candidate.propertyName
      && propertyNamesMatch(candidate.propertyName, propertyName),
    )
  })
  const exactUrl = exactCandidate ? parseBookingUrl(exactCandidate.url) : null
  const url = exactUrl ?? new URL('https://www.booking.com/searchresults.html')
  addStay(url, trip)
  if (!exactUrl) url.searchParams.set('ss', propertyName)

  const propertyId = exactCandidate?.productId?.trim() || null
  const exact = Boolean(exactUrl)
  return {
    id: `booking-hotel-${propertyId ?? (exact ? 'property' : 'search')}`,
    label: exact
      ? `Apri ${propertyName} su Booking.com`
      : `Cerca ${propertyName} su Booking.com`,
    provider: 'Booking.com',
    component: 'hotel',
    actionability: exact ? 'exact_property' : 'prefilled_search',
    url: url.toString(),
    propertyId,
    propertyName,
    preservedFields: [
      exact ? 'Hotel selezionato' : 'Ricerca hotel',
      'Date',
      'Ospiti',
      'Camere',
    ],
    remainingSteps: trip.children > 0
      ? ['Confermare l’età dei minori', 'Scegliere la tariffa e pagare']
      : ['Scegliere la tariffa e pagare'],
    preparedAt,
    expiresAt: null,
  }
}
