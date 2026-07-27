import { BookingIntent, BookingTrip } from '../booking-types'

export function isExpediaHost(hostname: string) {
  return /(^|\.)expedia\.[a-z.]+$/i.test(hostname)
}

export function expediaPropertyIdFromUrl(url: URL): string | null {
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

export function buildExpediaHotelIntent(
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

export function buildExpediaFlightIntent(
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

export function buildExpediaPackageIntent(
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
