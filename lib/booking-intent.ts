import type {
  BookingIntent,
  PrepareBookingIntentsInput,
} from './booking-types'
import {
  buildExpediaFlightIntent,
  buildExpediaHotelIntent,
  buildExpediaPackageIntent,
  expediaPropertyIdFromUrl,
  isExpediaHost,
} from './provider-adapters/expedia'
import {
  buildOfficialHotelIntent,
  propertyNamesMatch,
} from './provider-adapters/official-hotel'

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

export function prepareBookingIntents({
  candidates,
  trip,
  selected,
  preparedAt = new Date().toISOString(),
}: PrepareBookingIntentsInput): BookingIntent[] {
  if (selected.category === 'insight' || selected.category === 'other') return []
  if (selected.category === 'flight') {
    return [buildExpediaFlightIntent(trip, preparedAt)]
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

  const intents = candidates
    .map((candidate) => propertyName
      ? buildOfficialHotelIntent(candidate, trip, propertyName, preparedAt)
      : null)
    .filter((intent): intent is BookingIntent => Boolean(intent))

  if (propertyName) {
    intents.unshift(
      buildExpediaHotelIntent(trip, propertyName, propertyId, preparedAt),
    )
  }
  if (selected.category === 'package') {
    intents.unshift(buildExpediaPackageIntent(trip, propertyId, preparedAt))
  }

  const seen = new Set<string>()
  return intents.filter((intent) => {
    if (seen.has(intent.url)) return false
    seen.add(intent.url)
    return true
  })
}
