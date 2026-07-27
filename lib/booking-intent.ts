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

function normalizedUrlText(url: URL) {
  return decodeURIComponent(url.toString()).toLowerCase()
}

function hasContextNumber(url: URL, value: number, keyPattern: RegExp) {
  return Array.from(url.searchParams.entries()).some(([key, entry]) => (
    keyPattern.test(key) && entry.split(',').some((part) => Number(part) === value)
  ))
}

function officialHotelIntent(
  candidate: BookingCandidate,
  trip: BookingTrip,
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
  if (!hasDates || !hasAdults || !hasRooms || isGenericPage) return null

  const propertyName = candidate.propertyName?.trim() || null
  return {
    id: `official-hotel-${url.hostname}`,
    label: candidate.label,
    provider: candidate.provider?.trim() || url.hostname.replace(/^www\./, ''),
    component: 'hotel',
    actionability: propertyName ? 'exact_property' : 'prefilled_search',
    url: url.toString(),
    propertyId: candidate.productId?.trim() || null,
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
  const hotelSelection = selected.category === 'hotel' || selected.category === 'package'
  if (!hotelSelection) return []

  const evidenceUrls = [
    ...candidates.map((candidate) => candidate.url),
    ...selected.sources.map((source) => source.url),
  ]
  const propertyId = evidenceUrls
    .map(parseHttpUrl)
    .filter((url): url is URL => Boolean(url && isExpediaHost(url.hostname)))
    .map(expediaPropertyId)
    .find((value): value is string => Boolean(value)) ?? null
  const propertyName = candidates
    .map((candidate) => candidate.propertyName?.trim())
    .find((value): value is string => Boolean(value))
    ?? selected.title.trim()
    ?? trip.destination

  const intents = candidates
    .map((candidate) => officialHotelIntent(candidate, trip, preparedAt))
    .filter((intent): intent is BookingIntent => Boolean(intent))

  intents.unshift(buildExpediaIntent(trip, propertyName, propertyId, preparedAt))

  const seen = new Set<string>()
  return intents.filter((intent) => {
    if (seen.has(intent.url)) return false
    seen.add(intent.url)
    return true
  })
}
