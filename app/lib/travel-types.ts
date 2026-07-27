import type { BookingIntent } from '../../lib/booking-intent'

export type DecisionMode = 'best_value' | 'cheapest' | 'comfort' | 'best_hotel' | 'lowest_risk'

export type TravelProfile = {
  homeAirport: string | null
  preferredAirlines: string[]
  avoidedAirlines: string[]
  avoidEarlyFlights: boolean
  avoidSelfTransfer: boolean
  preferFreeCancellation: boolean
  minimumHotelRating: number | null
  preferredAreas: string[]
}

export type TripSpec = {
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
  budgetAmount: number | null
  budgetCurrency: string | null
  maxStops: number | null
  baggageRequired: boolean
  minimumHotelStars: number | null
  locationRequirement: string | null
  dateFlexibilityDays: number
  assumedYear: boolean
  ambiguityWarning: string | null
  blockingQuestions: string[]
  clarifications: {
    type: 'blocking' | 'assumption' | 'scenario'
    question: string
    reason: string
  }[]
  hardConstraints: string[]
  preferences: string[]
}

export type ConstraintCheck = {
  label: string
  status: 'pass' | 'fail' | 'unknown'
  detail: string
}

export type Source = {
  name: string
  url: string
  supports: string
  checkedAt: string
}

export type TravelResult = {
  title: string
  category: 'flight' | 'hotel' | 'package' | 'insight'
  scenario: DecisionMode | 'other'
  verificationLevel: 'verified' | 'partial' | 'indicative'
  summary: string
  whyItMatters: string
  opportunityCost: string
  counterfactual: string
  pros: string[]
  cons: string[]
  startDate: string | null
  endDate: string | null
  nightsCovered: number | null
  travellersCovered: number | null
  roomsCovered: number | null
  stops: number | null
  durationMinutes: number | null
  hotelStars: number | null
  hotelRating: number | null
  locationScore: number | null
  flexibilityScore: number | null
  selfTransfer: boolean | null
  airportChange: boolean | null
  overnightLayover: boolean | null
  price: {
    amount: number | null
    currency: string | null
    basis: string
    includesTaxes: string
    includesBaggage: string
    verifiedTotalAmount: number | null
    unverifiedCosts: string[]
  }
  constraints: ConstraintCheck[]
  timelineWarnings: string[]
  sources: Source[]
  confidence: 'high' | 'medium' | 'low'
  matchesHardConstraints: boolean
  rejectionReason: string | null
  score: number
}

export type TravelReport = {
  headline: string
  overview: string
  tripSpec: TripSpec
  results: TravelResult[]
  recommendation: string
  decisionExplanation: string
  nextChecks: string[]
  providerStatuses: {
    provider: string
    status: string
    detail: string
  }[]
  searchedAt: string
  execution: {
    maxTurns: number
    maxResults: number
    note: string
  }
}

export type TravelContinuation = {
  state: 'bookable' | 'not_yet_released' | 'needs_confirmation' | 'unavailable'
  title: string
  message: string
  practicalNextStep: string
  confirmed: string[]
  unresolved: string[]
  bookingLinks: {
    label: string
    url: string
    component: string
  }[]
  bookingIntents?: BookingIntent[]
  canBenchmark: boolean
  benchmarkSuggestion: string | null
  checkedAt: string
}

export type TravelBenchmark = {
  headline: string
  summary: string
  comparableDates: string
  estimatedRange: string
  caveats: string[]
  sources: Source[]
  checkedAt: string
}
