import type {
  BookingIntent,
  PrepareBookingIntentsInput,
} from './booking-types'
import { buildBookingHotelIntent } from './provider-adapters/booking'
import {
  buildExpediaFlightIntent,
  buildExpediaHotelIntent,
  buildExpediaPackageIntent,
  expediaPropertyIdFromUrl,
  isExpediaHost,
} from './provider-adapters/expedia'
import {
  buildGoogleFlightIntent,
  buildGoogleHotelIntent,
} from './provider-adapters/google-travel'
import { buildOfficialFlightIntent } from './provider-adapters/official-flight'
import {
  buildOfficialHotelIntent,
  propertyNamesMatch,
} from './provider-adapters/official-hotel'
import { buildSkyscannerFlightIntent } from './provider-adapters/skyscanner'

export type {
  BookingActionability,
  BookingCandidate,
  BookingComponent,
  BookingIntent,
  BookingSelection,
  BookingTrip,
  PrepareBookingIntentsInput,
} from './booking-types'

function parseHttpUrl(value: string): URL | null {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null
  } catch {
    return null
  }
}

function uniqueRanked(intents: Array<BookingIntent | null>) {
  const rank = {
    checkout: 3,
    exact_itinerary: 2,
    exact_property: 2,
    prefilled_search: 1,
  }
  const seen = new Set<string>()
  return intents
    .filter((intent): intent is BookingIntent => Boolean(intent))
    .filter((intent) => {
      if (seen.has(intent.url)) return false
      seen.add(intent.url)
      return true
    })
    .sort((left, right) => rank[right.actionability] - rank[left.actionability])
}

function prepareFlightIntents(
  candidates: PrepareBookingIntentsInput['candidates'],
  trip: PrepareBookingIntentsInput['trip'],
  preparedAt: string,
) {
  const official = candidates.map((candidate) => (
    buildOfficialFlightIntent(candidate, trip, preparedAt)
  ))
  return uniqueRanked([
    ...official,
    buildSkyscannerFlightIntent(trip, preparedAt),
    buildGoogleFlightIntent(trip, preparedAt),
    buildExpediaFlightIntent(trip, preparedAt),
  ])
}

export function prepareBookingIntents({
  candidates,
  trip,
  selected,
  preparedAt = new Date().toISOString(),
}: PrepareBookingIntentsInput): BookingIntent[] {
  if (selected.category === 'insight' || selected.category === 'other') return []
  if (selected.category === 'flight') {
    return prepareFlightIntents(candidates, trip, preparedAt)
  }

  const matchingCandidate = candidates.find((candidate) => (
    candidate.propertyName
    && propertyNamesMatch(candidate.propertyName, selected.title)
  ))
  const propertyName = selected.category === 'hotel'
    ? selected.title.trim()
    : matchingCandidate?.propertyName?.trim() || null
  const matchingCandidateUrls = propertyName
    ? candidates
      .filter((candidate) => (
        candidate.propertyName
        && propertyNamesMatch(candidate.propertyName, propertyName)
      ))
      .map((candidate) => candidate.url)
    : []
  const evidenceUrls = [
    ...matchingCandidateUrls,
    ...selected.sources.map((source) => source.url),
  ]
  const propertyId = evidenceUrls
    .map(parseHttpUrl)
    .filter((url): url is URL => Boolean(url && isExpediaHost(url.hostname)))
    .map(expediaPropertyIdFromUrl)
    .find((value): value is string => Boolean(value)) ?? null

  const officialHotelIntents = candidates
    .map((candidate) => propertyName
      ? buildOfficialHotelIntent(candidate, trip, propertyName, preparedAt)
      : null)
  const hotelIntents = propertyName
    ? uniqueRanked([
      ...officialHotelIntents,
      buildBookingHotelIntent(trip, propertyName, candidates, preparedAt),
      buildExpediaHotelIntent(trip, propertyName, propertyId, preparedAt),
      buildGoogleHotelIntent(trip, propertyName, preparedAt),
    ])
    : []

  if (selected.category === 'package') {
    return [
      buildExpediaPackageIntent(trip, propertyId, preparedAt),
      ...uniqueRanked([
      ...hotelIntents,
      ...prepareFlightIntents(candidates, trip, preparedAt),
      ]),
    ]
  }

  return hotelIntents
}
