import {
  BookingCandidate,
  BookingIntent,
  BookingTrip,
} from '../booking-types'
import { isExpediaHost } from './expedia'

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

function significantTokens(value: string) {
  const ignored = new Set([
    'hotel',
    'the',
    'and',
    'with',
    'room',
    'at',
    'in',
    'di',
    'con',
  ])
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 4 && !ignored.has(token))
}

export function propertyNamesMatch(candidateName: string, selectedName: string) {
  const candidateTokens = significantTokens(candidateName)
  const selectedTokens = significantTokens(selectedName)
  if (!candidateTokens.length || !selectedTokens.length) return false
  const matches = candidateTokens.filter((token) => selectedTokens.includes(token))
  return matches.length >= Math.min(2, candidateTokens.length, selectedTokens.length)
}

function propertyIdentityIsEvidenced(
  url: URL,
  propertyName: string,
  productId: string | null,
) {
  const text = normalizedUrlText(url).replace(/[^a-z0-9]+/g, ' ')
  if (productId && text.includes(productId.toLowerCase())) return true
  const tokens = significantTokens(propertyName)
  const matches = tokens.filter((token) => text.includes(token))
  return matches.length >= Math.min(2, tokens.length)
}

export function buildOfficialHotelIntent(
  candidate: BookingCandidate,
  trip: BookingTrip,
  selectedPropertyName: string,
  preparedAt: string,
): BookingIntent | null {
  const url = parseHttpUrl(candidate.url)
  if (!url || isExpediaHost(url.hostname) || isExpired(candidate.expiresAt, preparedAt)) {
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
