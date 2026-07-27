export type BookingComponent = 'flight' | 'hotel' | 'package' | 'other'

export type BookingActionability =
  | 'prefilled_search'
  | 'exact_property'
  | 'checkout'

export type BookingCandidate = {
  label: string
  url: string
  component: BookingComponent
  provider?: string | null
  propertyName?: string | null
  productId?: string | null
  expiresAt?: string | null
}

export type BookingIntent = {
  id: string
  label: string
  provider: string
  component: BookingComponent
  actionability: BookingActionability
  url: string
  propertyId: string | null
  propertyName: string | null
  preservedFields: string[]
  remainingSteps: string[]
  preparedAt: string
  expiresAt: string | null
}

export type BookingTrip = {
  origin: string
  destination: string
  departureDate: string
  returnDate: string
  hotelCheckIn: string
  hotelCheckOut: string
  nights: number
  adults: number
  children: number
  rooms: number
  maxStops: number | null
}

export type BookingSelection = {
  title: string
  category: BookingComponent | 'insight'
  sources: { url: string }[]
}

type PrepareBookingIntentsInput = {
  candidates: BookingCandidate[]
  trip: BookingTrip
  selected: BookingSelection
  preparedAt?: string
}

function parseHttpUrl(value: string): URL | null {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null
  } catch {
    return null
  }
}

function isExpediaHost(hostname: string) {
  return /(^|\.)expedia\.[a-z.]+$/i.test(hostname)
}

function isExpired(expiresAt: string | null | undefined, preparedAt: string) {
  if (!expiresAt) return false
  const expiry = Date.parse(expiresAt)
  return Number.isNaN(expiry) || expiry <= Date.parse(preparedAt)
}

function expediaPropertyId(url: URL): string | null {
  const fromPath = url.pathname.match(/\/go\/hotel\/info\/(\d+)/i)?.[1]
  if (fromPath) return fromPath
  for (const key of ['selected', 'property_id', 'propertyId', 'hotelId']) {
    const value = url.searchParams.get(key)
    if (value && /^\d+$/.test(value)) return value
  }
  return null
}

function distribute(total: number, groups: number, minimumPerGroup: number) {
  if (groups < 1 || total < minimumPerGroup * groups) return null
  const values = Array.from({ length: groups }, () => minimumPerGroup)
  let remaining = total - minimumPerGroup * groups
  let index = 0
  while (remaining > 0) {
    values[index % groups] += 1
    remaining -= 1
    index += 1
  }
  return values
}

function addOccupancy(url: URL, trip: BookingTrip) {
  url.searchParams.set('NumRooms', String(trip.rooms))
  url.searchParams.set('adults', String(trip.adults))
  url.searchParams.set('children', String(trip.children))
  url.searchParams.set('rooms', String(trip.rooms))

  const adultsByRoom = distribute(trip.adults, trip.rooms, 1)
  const childrenByRoom = distribute(trip.children, trip.rooms, 0)
  if (!adultsByRoom || !childrenByRoom) return

  adultsByRoom.forEach((count, index) => {
    url.searchParams.set(`NumAdult-Room${index + 1}`, String(count))
  })
  childrenByRoom.forEach((count, index) => {
    url.searchParams.set(`NumChild-Room${index + 1}`, String(count))
  })
}

function buildExpediaIntent(
  trip: BookingTrip,
  propertyName: string,
  propertyId: string | null,
  preparedAt: string,
): BookingIntent {
  const base = propertyId
    ? `https://www.expedia.com/go/hotel/info/${propertyId}/${trip.hotelCheckIn}/${trip.hotelCheckOut}`
    : `https://www.expedia.com/go/hotel/search/Destination/${trip.hotelCheckIn}/${trip.hotelCheckOut}`
  const url = new URL(base)
  url.searchParams.set('InDate', trip.hotelCheckIn)
  url.searchParams.set('OutDate', trip.hotelCheckOut)
  url.searchParams.set('NumNights', String(trip.nights))
  addOccupancy(url, trip)

  if (!propertyId) {
    url.searchParams.set('SearchType', 'Destination')
    url.searchParams.set('CityName', propertyName)
  }

  return {
    id: `expedia-hotel-${propertyId ?? 'search'}`,
    label: propertyId
      ? `Apri ${propertyName} su Expedia`
      : `Cerca ${propertyName} su Expedia`,
    provider: 'Expedia',
    component: 'hotel',
    actionability: propertyId ? 'exact_property' : 'prefilled_search',
    url: url.toString(),
    propertyId,
    propertyName,
    preservedFields: [
      propertyId ? 'Hotel selezionato' : 'Ricerca hotel',
      'Date',
      'Ospiti',
      'Camere',
    ],
    remainingSteps: trip.children > 0
      ? ['Confermare sul provider l’età dei minori', 'Scegliere la tariffa e pagare']
      : ['Scegliere la tariffa e pagare'],
    preparedAt,
    expiresAt: null,
  }
}

function buildExpediaFlightIntent(
  trip: BookingTrip,
  preparedAt: string,
): BookingIntent {
  const url = new URL(
    `https://www.expedia.com/go/flight/search/Roundtrip/${trip.departureDate}/${trip.returnDate}`,
  )
  url.searchParams.set('load', '1')
  url.searchParams.set('FromAirport', trip.origin)
  url.searchParams.set('ToAirport', trip.destination)
  url.searchParams.set('FromDate', trip.departureDate)
  url.searchParams.set('ToDate', trip.returnDate)
  url.searchParams.set('NumAdult', String(trip.adults))
  url.searchParams.set('NumChild', String(trip.children))
  if (trip.maxStops === 0) url.searchParams.set('Direct', '1')

  return {
    id: 'expedia-flight-search',
    label: `Cerca ${trip.origin}–${trip.destination} su Expedia`,
    provider: 'Expedia',
    component: 'flight',
    actionability: 'prefilled_search',
    url: url.toString(),
    propertyId: null,
    propertyName: null,
    preservedFields: ['Rotta', 'Date', 'Passeggeri'],
    remainingSteps: trip.children > 0
      ? ['Confermare sul provider l’età dei minori', 'Scegliere il volo e pagare']
      : ['Scegliere il volo e pagare'],
    preparedAt,
    expiresAt: null,
  }
}

function buildExpediaPackageIntent(
  trip: BookingTrip,
  propertyId: string | null,
  preparedAt: string,
): BookingIntent {
  const url = new URL(
    `https://www.expedia.com/go/package/search/FlightHotel/${trip.departureDate}/${trip.returnDate}`,
  )
  url.searchParams.set('FromAirport', trip.origin)
  url.searchParams.set('Destination', trip.destination)
  url.searchParams.set('NumRoom', String(trip.rooms))
  url.searchParams.set('NumAdult', String(trip.adults))
  url.searchParams.set('NumChild', String(trip.children))
  if (trip.maxStops === 0) url.searchParams.set('Direct', '1')
  if (propertyId) url.searchParams.set('HotelID', propertyId)

  return {
    id: 'expedia-package-search',
    label: `Apri volo + hotel ${trip.origin}–${trip.destination} su Expedia`,
    provider: 'Expedia',
    component: 'package',
    actionability: 'prefilled_search',
    url: url.toString(),
    propertyId,
    propertyName: null,
    preservedFields: [
      'Volo + hotel',
      'Rotta',
      'Date',
      'Ospiti',
      'Camere',
      ...(propertyId ? ['Hotel selezionato'] : []),
    ],
    remainingSteps: trip.children > 0
      ? ['Confermare sul provider l’età dei minori', 'Scegliere la combinazione e pagare']
      : ['Scegliere la combinazione e pagare'],
    preparedAt,
    expiresAt: null,
  }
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

function propertyNamesMatch(candidateName: string, selectedName: string) {
  const candidateTokens = significantTokens(candidateName)
  const selectedTokens = significantTokens(selectedName)
  if (!candidateTokens.length || !selectedTokens.length) return false
  const matches = candidateTokens.filter((token) => selectedTokens.includes(token))
  return matches.length >= Math.min(2, candidateTokens.length, selectedTokens.length)
}

function propertyIdentityIsEvidenced(
  url: URL,
  propertyName: string | null,
  productId: string | null,
) {
  const text = normalizedUrlText(url).replace(/[^a-z0-9]+/g, ' ')
  if (productId && text.includes(productId.toLowerCase())) return true
  if (!propertyName) return false

  const tokens = significantTokens(propertyName)
  const matches = tokens.filter((token) => text.includes(token))
  return matches.length >= Math.min(2, tokens.length)
}

function officialHotelIntent(
  candidate: BookingCandidate,
  trip: BookingTrip,
  selectedPropertyName: string,
  preparedAt: string,
): BookingIntent | null {
  const url = parseHttpUrl(candidate.url)
  if (!url || isExpediaHost(url.hostname) || isExpired(candidate.expiresAt, preparedAt)) {
    return null
  }

  const text = normalizedUrlText(url)
  const hasDates = text.includes(trip.hotelCheckIn.toLowerCase())
    && text.includes(trip.hotelCheckOut.toLowerCase())
  const hasAdults = hasContextNumber(url, trip.adults, /(adult|guest|pax)/i)
  const hasRooms = hasContextNumber(url, trip.rooms, /room/i)
  const isGenericPage = url.pathname === '/' && url.searchParams.size === 0
  const candidatePropertyName = candidate.propertyName?.trim() || null
  if (
    !candidatePropertyName
    || !propertyNamesMatch(candidatePropertyName, selectedPropertyName)
  ) return null

  const propertyName = selectedPropertyName
  const productId = candidate.productId?.trim() || null
  const hasPropertyIdentity = propertyIdentityIsEvidenced(url, propertyName, productId)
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
    actionability: propertyName ? 'exact_property' : 'prefilled_search',
    url: url.toString(),
    propertyId: productId,
    propertyName,
    preservedFields: [
      propertyName ? 'Hotel selezionato' : 'Ricerca hotel',
      'Date',
      'Ospiti',
      'Camere',
    ],
    remainingSteps: ['Scegliere la tariffa e pagare'],
    preparedAt,
    expiresAt: candidate.expiresAt || null,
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
    .map(expediaPropertyId)
    .find((value): value is string => Boolean(value)) ?? null

  const intents = candidates
    .map((candidate) => propertyName
      ? officialHotelIntent(candidate, trip, propertyName, preparedAt)
      : null)
    .filter((intent): intent is BookingIntent => Boolean(intent))

  if (propertyName) {
    intents.unshift(buildExpediaIntent(trip, propertyName, propertyId, preparedAt))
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
