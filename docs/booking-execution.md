# Booking execution architecture

## Product outcome

Atlas must not end with a generic provider homepage. A successful handoff preserves
the selected product or destination, dates, travellers, and rooms. The traveller
may still need to provide personal and payment details, but must not repeat the
search from scratch.

## Ownership boundaries

- The agent discovers options, candidate provider URLs, and provider identifiers.
- Deterministic provider adapters validate candidates and construct handoffs.
- `BookingIntent` is the persisted contract between research and execution.
- The UI renders only validated intents and describes their actual actionability.
- Final purchase remains an explicit traveller action.

The model is never the authority for availability, price, URL actionability, or
transaction state.

## Actionability levels

1. `prefilled_search`: destination or property query, dates, travellers, and rooms
   are carried into the provider.
2. `exact_property`: the provider property identifier and trip parameters are
   carried into a property page.
3. `checkout`: a live provider offer or rate token can continue into checkout.

Generic homepages, expired tokens, unsafe URLs, and links without trip context are
not booking actions and must not be rendered as such.

## Provider coverage

| Provider | Available without credentials | Live inventory |
| --- | --- | --- |
| Expedia | Hotel, flight, and package handoffs | Rapid credentials required |
| Booking.com | Hotel search and evidenced property handoff | Demand API credentials required |
| Google Travel | Hotel and flight comparison searches | Not used as inventory authority |
| Skyscanner | Flight search when route codes are deterministic | Partner API key required |
| Official hotel | Exact contextual booking engine URL only | Controlled by the hotel |
| Official airline | Contextual route URL only | Controlled by the airline |
| Duffel | No public fallback link | Access token required |

Public searches are always labelled `prefilled_search`. They are comparison
handoffs, not evidence of availability or price. Booking.com and airline URLs are
upgraded only when provider evidence identifies the selected property or
itinerary.

## Provider roadmap

### Slice 1: deterministic handoff

- Build Expedia, Booking.com, Google Travel, and Skyscanner searches from the
  canonical `TripSpec`.
- Upgrade to an exact-property link when an Expedia property ID is evidenced by a
  provider URL.
- Validate official-hotel booking links only when both stay dates are encoded.
- Persist intents inside the existing `TravelContinuation` in `TravelSession`.
- Keep the existing API request contract and legacy `bookingLinks` response field.

### Slice 2: live hotel inventory

Integrate Expedia Rapid or Booking.com Demand after commercial credentials are
available. Search by property ID, retain rate and room identifiers, price-check
before checkout, and persist token expiry. Never store short-lived booking links as
durable truth.

### Slice 3: live flight inventory

Integrate Duffel offer requests. Persist the offer ID and expiry, refresh the offer
before collecting passenger/payment details, and create an order only after
explicit user approval.

### Slice 4: operational quality

- Trace and grade provider/tool selection.
- Add regression cases for generic links, expired offers, changed prices, missing
  child ages, unavailable inventory, and reload restoration.
- Track funnel metrics from recommendation to actionable intent and provider open.

## Primary references

- OpenAI Agents SDK:
  https://developers.openai.com/api/docs/guides/agents
- OpenAI agent evaluations:
  https://developers.openai.com/api/docs/guides/agent-evals
- Expedia lodging deeplinks:
  https://developers.expediagroup.com/white-label-template/traffic-growth/deeplinking/lodging-deeplinks
- Expedia Rapid lodging flow:
  https://developers.expediagroup.com/rapid/lodging
- Booking.com Demand accommodation:
  https://developers.booking.com/demand/docs/accommodations/about-accommodation
- Booking.com redirect flow:
  https://developers.booking.com/demand/docs/accommodations/accommodation-tutorial
- Skyscanner Flights Live Prices:
  https://developers.skyscanner.net/docs/flights-live-prices/overview
- Skyscanner authentication:
  https://developers.skyscanner.net/docs/getting-started/authentication
- Duffel offer requests:
  https://duffel.com/docs/api/v2/offer-requests
- Duffel orders:
  https://duffel.com/docs/api/orders
