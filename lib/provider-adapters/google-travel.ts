import type { BookingIntent, BookingTrip } from '../booking-types'

export function buildGoogleHotelIntent(
  trip: BookingTrip,
  propertyName: string,
  preparedAt: string,
): BookingIntent {
  const url = new URL('https://www.google.com/travel/hotels')
  url.searchParams.set('q', `${propertyName}, ${trip.destination}`)
  url.searchParams.set('checkin', trip.hotelCheckIn)
  url.searchParams.set('checkout', trip.hotelCheckOut)
  url.searchParams.set('adults', String(trip.adults))
  url.searchParams.set('children', String(trip.children))
  url.searchParams.set('rooms', String(trip.rooms))

  return {
    id: 'google-hotels-search',
    label: `Confronta ${propertyName} su Google Hotels`,
    provider: 'Google Hotels',
    component: 'hotel',
    actionability: 'prefilled_search',
    url: url.toString(),
    propertyId: null,
    propertyName,
    preservedFields: ['Ricerca hotel', 'Destinazione', 'Date', 'Ospiti', 'Camere'],
    remainingSteps: ['Scegliere il provider, la tariffa e pagare'],
    preparedAt,
    expiresAt: null,
  }
}

export function buildGoogleFlightIntent(
  trip: BookingTrip,
  preparedAt: string,
): BookingIntent {
  const url = new URL('https://www.google.com/travel/flights')
  const travelers = [
    `${trip.adults} ${trip.adults === 1 ? 'adult' : 'adults'}`,
    ...(trip.children > 0
      ? [`${trip.children} ${trip.children === 1 ? 'child' : 'children'}`]
      : []),
  ].join(' and ')
  const direct = trip.maxStops === 0 ? ' nonstop' : ''
  url.searchParams.set(
    'q',
    `Flights from ${trip.origin} to ${trip.destination} leaving `
      + `${trip.departureDate} returning ${trip.returnDate} for ${travelers}${direct}`,
  )

  return {
    id: 'google-flights-search',
    label: `Confronta ${trip.origin}–${trip.destination} su Google Flights`,
    provider: 'Google Flights',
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
