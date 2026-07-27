import {
  BookingCandidate,
  BookingIntent,
  BookingTrip,
} from '../booking-types'
import { isBookingHost } from './booking'
import { isExpediaHost } from './expedia'
import {
  propertyIdentityIsEvidenced,
  propertyNamesMatch,
} from './property-identity'

export { propertyNamesMatch } from './property-identity'

function parseHttpUrl(value: string): URL | null {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null
  } catch {
    return null
  }
}

function isExpired(expiresAt: string | null | undefined, preparedAt: string) {
  if (!expiresAt) return false
  const expiry = Date.parse(expiresAt)
  return Number.isNaN(expiry) || expiry <= Date.parse(preparedAt)
}

function normalizedUrlText(url: URL) {
  return decodeURIComponent(url.toString()).toLowerCase()
}

function hasContextNumber(url: URL, value: number, keyPattern: RegExp) {
  return Array.from(url.searchParams.entries()).some(([key, entry]) => (
    keyPattern.test(key) && entry.split(',').some((part) => Number(part) === value)
  ))
}

export function buildOfficialHotelIntent(
  candidate: BookingCandidate,
  trip: BookingTrip,
  selectedPropertyName: string,
  preparedAt: string,
): BookingIntent | null {
  const url = parseHttpUrl(candidate.url)
  if (
    !url
    || isBookingHost(url.hostname)
    || isExpediaHost(url.hostname)
    || /(^|\.)google\.[a-z.]+$/i.test(url.hostname)
    || /(^|\.)skyscanner\.[a-z.]+$/i.test(url.hostname)
    || isExpired(candidate.expiresAt, preparedAt)
  ) {
    return null
  }

  const candidatePropertyName = candidate.propertyName?.trim() || null
  if (
    !candidatePropertyName
    || !propertyNamesMatch(candidatePropertyName, selectedPropertyName)
  ) return null

  const text = normalizedUrlText(url)
  const hasDates = text.includes(trip.hotelCheckIn.toLowerCase())
    && text.includes(trip.hotelCheckOut.toLowerCase())
  const hasAdults = hasContextNumber(url, trip.adults, /(adult|guest|pax)/i)
  const hasRooms = hasContextNumber(url, trip.rooms, /room/i)
  const isGenericPage = url.pathname === '/' && url.searchParams.size === 0
  const productId = candidate.productId?.trim() || null
  const hasPropertyIdentity = propertyIdentityIsEvidenced(
    url,
    selectedPropertyName,
    productId,
  )
  if (
    !hasDates
    || !hasAdults
    || !hasRooms
    || !hasPropertyIdentity
    || isGenericPage
  ) return null

  return {
    id: `official-hotel-${url.hostname}`,
    label: candidate.label,
    provider: candidate.provider?.trim() || url.hostname.replace(/^www\./, ''),
    component: 'hotel',
    actionability: 'exact_property',
    url: url.toString(),
    propertyId: productId,
    propertyName: selectedPropertyName,
    preservedFields: ['Hotel selezionato', 'Date', 'Ospiti', 'Camere'],
    remainingSteps: ['Scegliere la tariffa e pagare'],
    preparedAt,
    expiresAt: candidate.expiresAt || null,
  }
}
