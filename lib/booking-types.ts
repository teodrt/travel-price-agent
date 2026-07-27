export type BookingComponent = 'flight' | 'hotel' | 'package' | 'other'

export type BookingActionability =
  | 'prefilled_search'
  | 'exact_property'
  | 'exact_itinerary'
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

export type PrepareBookingIntentsInput = {
  candidates: BookingCandidate[]
  trip: BookingTrip
  selected: BookingSelection
  preparedAt?: string
}
