import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BookingCandidate,
  BookingTrip,
  prepareBookingIntents,
} from '../lib/booking-intent'

const trip: BookingTrip = {
  origin: 'Barcelona',
  destination: 'London',
  departureDate: '2026-12-10',
  returnDate: '2026-12-13',
  hotelCheckIn: '2026-12-10',
  hotelCheckOut: '2026-12-13',
  nights: 3,
  adults: 2,
  children: 0,
  rooms: 1,
  maxStops: 1,
}

const selection = {
  title: 'Thistle London Piccadilly',
  category: 'hotel' as const,
  sources: [{ url: 'https://www.thistle.com/hotels/london/piccadilly/' }],
}

test('prepares multi-provider hotel searches with the full lodging query', () => {
  const intents = prepareBookingIntents({
    candidates: [],
    trip,
    selected: selection,
    preparedAt: '2026-07-27T10:00:00.000Z',
  })

  assert.deepEqual(
    intents.map((intent) => intent.provider),
    ['Booking.com', 'Expedia', 'Google Hotels'],
  )
  assert.ok(intents.every((intent) => intent.actionability === 'prefilled_search'))

  const expedia = intents.find((intent) => intent.provider === 'Expedia')
  assert.ok(expedia)
  const url = new URL(expedia.url)
  assert.equal(url.searchParams.get('CityName'), 'Thistle London Piccadilly')
  assert.equal(url.searchParams.get('InDate'), trip.hotelCheckIn)
  assert.equal(url.searchParams.get('OutDate'), trip.hotelCheckOut)
  assert.equal(url.searchParams.get('adults'), '2')
  assert.equal(url.searchParams.get('rooms'), '1')
})

test('upgrades Expedia to an exact property handoff only when the ID is evidenced by a URL', () => {
  const intents = prepareBookingIntents({
    candidates: [{
      label: 'Expedia',
      url: 'https://www.expedia.com/Hotel-Search?selected=113176254',
      component: 'hotel',
      propertyName: 'Thistle London Piccadilly',
      productId: '999999999',
    }],
    trip,
    selected: selection,
    preparedAt: '2026-07-27T10:00:00.000Z',
  })

  assert.equal(intents[0].actionability, 'exact_property')
  assert.equal(intents[0].propertyId, '113176254')
  assert.match(intents[0].url, /\/go\/hotel\/info\/113176254\//)
  assert.doesNotMatch(intents[0].url, /999999999/)
})

test('rejects generic and incomplete official hotel links', () => {
  const candidates: BookingCandidate[] = [
    {
      label: 'Sito ufficiale',
      url: 'https://www.thistle.com/',
      component: 'hotel',
      propertyName: 'Thistle London Piccadilly',
    },
    {
      label: 'Prenota',
      url: 'https://booking.example/hotel?checkin=2026-12-10&checkout=2026-12-13',
      component: 'hotel',
      propertyName: 'Thistle London Piccadilly',
    },
  ]
  const intents = prepareBookingIntents({
    candidates,
    trip,
    selected: selection,
    preparedAt: '2026-07-27T10:00:00.000Z',
  })

  assert.equal(intents.length, 3)
  assert.deepEqual(
    intents.map((intent) => intent.provider),
    ['Booking.com', 'Expedia', 'Google Hotels'],
  )
})

test('accepts an official booking engine only when dates, guests and rooms are encoded', () => {
  const intents = prepareBookingIntents({
    candidates: [{
      label: 'Apri il sito ufficiale',
      url: 'https://booking.example/thistle-london-piccadilly?checkin=2026-12-10&checkout=2026-12-13&adults=2&rooms=1',
      component: 'hotel',
      provider: 'Thistle',
      propertyName: 'Thistle London Piccadilly',
    }],
    trip,
    selected: selection,
    preparedAt: '2026-07-27T10:00:00.000Z',
  })

  assert.equal(intents.length, 4)
  assert.equal(intents[0].provider, 'Thistle')
  assert.equal(intents[0].actionability, 'exact_property')
})

test('rejects a dated provider link when the property identity does not match', () => {
  const intents = prepareBookingIntents({
    candidates: [{
      label: 'Apri la struttura',
      url: 'https://booking.example/hotel/another-property?checkin=2026-12-10&checkout=2026-12-13&adults=2&rooms=1',
      component: 'hotel',
      provider: 'Booking provider',
      propertyName: 'Thistle London Piccadilly',
    }],
    trip,
    selected: selection,
    preparedAt: '2026-07-27T10:00:00.000Z',
  })

  assert.equal(intents.length, 3)
  assert.ok(intents.every((intent) => intent.provider !== 'Booking provider'))
})

test('does not replace the selected hotel with a room name or historical alias', () => {
  const intents = prepareBookingIntents({
    candidates: [
      {
        label: 'Deluxe King Room',
        url: 'https://booking.example/every-hotel-piccadilly?checkin=2026-12-10&checkout=2026-12-13&adults=2&rooms=1',
        component: 'hotel',
        provider: 'Booking provider',
        propertyName: 'Every Hotel Piccadilly',
      },
      {
        label: 'Room',
        url: 'https://rooms.example/deluxe-king?checkin=2026-12-10&checkout=2026-12-13&adults=2&rooms=1',
        component: 'hotel',
        provider: 'Room provider',
        propertyName: 'Deluxe King Room',
      },
    ],
    trip,
    selected: selection,
    preparedAt: '2026-07-27T10:00:00.000Z',
  })

  assert.equal(intents.length, 3)
  assert.ok(intents.every((intent) => (
    intent.propertyName === 'Thistle London Piccadilly'
  )))
  const expedia = intents.find((intent) => intent.provider === 'Expedia')
  assert.ok(expedia)
  assert.equal(
    new URL(expedia.url).searchParams.get('CityName'),
    'Thistle London Piccadilly',
  )
})

test('rejects expired provider handoffs', () => {
  const intents = prepareBookingIntents({
    candidates: [{
      label: 'Apri il sito ufficiale',
      url: 'https://booking.example/hotel?checkin=2026-12-10&checkout=2026-12-13&adults=2&rooms=1',
      component: 'hotel',
      propertyName: 'Thistle London Piccadilly',
      expiresAt: '2026-07-27T09:59:59.000Z',
    }],
    trip,
    selected: selection,
    preparedAt: '2026-07-27T10:00:00.000Z',
  })

  assert.equal(intents.length, 3)
  assert.ok(intents.every((intent) => intent.provider !== 'booking.example'))
})

test('prepares a flight search with route, dates and passengers', () => {
  const intents = prepareBookingIntents({
    candidates: [],
    trip: { ...trip, maxStops: 0 },
    selected: {
      title: 'Volo diretto BCN–Londra',
      category: 'flight',
      sources: [],
    },
    preparedAt: '2026-07-27T10:00:00.000Z',
  })

  assert.deepEqual(
    intents.map((intent) => intent.provider),
    ['Skyscanner', 'Google Flights', 'Expedia'],
  )
  assert.ok(intents.every((intent) => intent.component === 'flight'))
  const expedia = intents.find((intent) => intent.provider === 'Expedia')
  assert.ok(expedia)
  const url = new URL(expedia.url)
  assert.equal(url.searchParams.get('FromAirport'), 'Barcelona')
  assert.equal(url.searchParams.get('ToAirport'), 'London')
  assert.equal(url.searchParams.get('FromDate'), trip.departureDate)
  assert.equal(url.searchParams.get('ToDate'), trip.returnDate)
  assert.equal(url.searchParams.get('NumAdult'), '2')
  assert.equal(url.searchParams.get('Direct'), '1')
})

test('prepares package and hotel handoffs without losing the selected property', () => {
  const intents = prepareBookingIntents({
    candidates: [{
      label: 'Thistle',
      url: 'https://www.expedia.com/Hotel-Search?selected=113176254',
      component: 'package',
      provider: 'Expedia',
      propertyName: 'Thistle London Piccadilly',
    }],
    trip,
    selected: {
      title: 'Volo diretto + Thistle London Piccadilly',
      category: 'package',
      sources: [],
    },
    preparedAt: '2026-07-27T10:00:00.000Z',
  })

  assert.equal(intents[0].component, 'package')
  assert.deepEqual(
    new Set(intents.map((intent) => intent.provider)),
    new Set([
      'Expedia',
      'Booking.com',
      'Google Hotels',
      'Skyscanner',
      'Google Flights',
    ]),
  )
  const packageUrl = new URL(intents[0].url)
  assert.equal(packageUrl.searchParams.get('FromAirport'), 'Barcelona')
  assert.equal(packageUrl.searchParams.get('Destination'), 'London')
  assert.equal(packageUrl.searchParams.get('HotelID'), '113176254')
  assert.equal(packageUrl.searchParams.get('NumRoom'), '1')
})

test('upgrades Booking.com only with an evidenced matching property page', () => {
  const intents = prepareBookingIntents({
    candidates: [{
      label: 'Booking.com',
      url: 'https://www.booking.com/hotel/gb/thistle-piccadilly.html?aid=123',
      component: 'hotel',
      provider: 'Booking.com',
      propertyName: 'Thistle London Piccadilly',
      productId: 'hotel-123',
    }],
    trip,
    selected: selection,
    preparedAt: '2026-07-27T10:00:00.000Z',
  })

  const booking = intents.find((intent) => intent.provider === 'Booking.com')
  assert.ok(booking)
  assert.equal(booking.actionability, 'exact_property')
  assert.equal(booking.propertyId, 'hotel-123')
  const url = new URL(booking.url)
  assert.equal(url.pathname, '/hotel/gb/thistle-piccadilly.html')
  assert.equal(url.searchParams.get('checkin'), trip.hotelCheckIn)
  assert.equal(url.searchParams.get('checkout'), trip.hotelCheckOut)
  assert.equal(url.searchParams.get('group_adults'), '2')
  assert.equal(url.searchParams.get('no_rooms'), '1')
})

test('Google Hotels preserves property, destination, dates and occupancy', () => {
  const intents = prepareBookingIntents({
    candidates: [],
    trip,
    selected: selection,
    preparedAt: '2026-07-27T10:00:00.000Z',
  })

  const google = intents.find((intent) => intent.provider === 'Google Hotels')
  assert.ok(google)
  const url = new URL(google.url)
  assert.equal(url.searchParams.get('q'), 'Thistle London Piccadilly, London')
  assert.equal(url.searchParams.get('checkin'), trip.hotelCheckIn)
  assert.equal(url.searchParams.get('checkout'), trip.hotelCheckOut)
  assert.equal(url.searchParams.get('adults'), '2')
  assert.equal(url.searchParams.get('rooms'), '1')
})

test('Skyscanner receives a deterministic route and compact dates', () => {
  const intents = prepareBookingIntents({
    candidates: [],
    trip,
    selected: {
      title: 'Volo Barcelona–London',
      category: 'flight',
      sources: [],
    },
    preparedAt: '2026-07-27T10:00:00.000Z',
  })

  const skyscanner = intents.find((intent) => intent.provider === 'Skyscanner')
  assert.ok(skyscanner)
  const url = new URL(skyscanner.url)
  assert.equal(
    url.pathname,
    '/transport/flights/bcn/lond/261210/261213/',
  )
  assert.equal(url.searchParams.get('adultsv2'), '2')
})

test('accepts a contextual official airline link and rejects a homepage', () => {
  const intents = prepareBookingIntents({
    candidates: [
      {
        label: 'Continua con la compagnia',
        url: 'https://airline.example/book/BCN/LONDON?departure=2026-12-10&return=2026-12-13&adults=2&offer=AB123',
        component: 'flight',
        provider: 'Example Air',
        productId: 'AB123',
      },
      {
        label: 'Homepage compagnia',
        url: 'https://other-airline.example/',
        component: 'flight',
        provider: 'Other Air',
      },
    ],
    trip: { ...trip, origin: 'BCN' },
    selected: {
      title: 'Example Air BCN–London',
      category: 'flight',
      sources: [],
    },
    preparedAt: '2026-07-27T10:00:00.000Z',
  })

  const airline = intents.find((intent) => intent.provider === 'Example Air')
  assert.ok(airline)
  assert.equal(airline.actionability, 'exact_itinerary')
  assert.ok(intents.every((intent) => intent.provider !== 'Other Air'))
})
