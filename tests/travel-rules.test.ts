import assert from 'node:assert/strict'
import test from 'node:test'
import { computeDeterministicScore, nightsBetween, timelineIssues } from '../lib/travel-rules'

test('calcola otto notti dal 10 al 18 ottobre', () => {
  assert.equal(nightsBetween('2026-10-10', '2026-10-18'), 8)
})

test('rileva soggiorno parziale di cinque notti su otto', () => {
  const issues = timelineIssues({
    requestedDeparture: '2026-10-10',
    requestedReturn: '2026-10-18',
    requestedCheckIn: '2026-10-10',
    requestedCheckOut: '2026-10-18',
    resultStart: '2026-10-10',
    resultEnd: '2026-10-15',
    category: 'hotel',
    overnightLayover: false,
    airportChange: false,
    selfTransfer: false
  })
  assert.ok(issues.some((item) => item.includes('soggiorno')))
})

test('rileva self-transfer e cambio aeroporto', () => {
  const issues = timelineIssues({
    requestedDeparture: '2026-10-10',
    requestedReturn: '2026-10-18',
    requestedCheckIn: '2026-10-10',
    requestedCheckOut: '2026-10-18',
    resultStart: '2026-10-10',
    resultEnd: '2026-10-18',
    category: 'flight',
    overnightLayover: false,
    airportChange: true,
    selfTransfer: true
  })
  assert.equal(issues.length, 2)
})

test('un risultato che viola vincoli ha punteggio zero', () => {
  const score = computeDeterministicScore({
    hardConstraintsPass: false,
    verificationLevel: 'verified',
    totalAmount: 1000,
    budgetAmount: 2000,
    durationMinutes: 600,
    stops: 0,
    hotelRating: 9,
    locationScore: 90,
    flexibilityScore: 90,
    dataConfidence: 'high',
    selfTransfer: false
  })
  assert.equal(score, 0)
})

test('penalizza un self-transfer rispetto a un itinerario protetto', () => {
  const base = {
    hardConstraintsPass: true,
    verificationLevel: 'verified' as const,
    totalAmount: 1800,
    budgetAmount: 2500,
    durationMinutes: 900,
    stops: 1,
    hotelRating: 8.5,
    locationScore: 80,
    flexibilityScore: 70,
    dataConfidence: 'high' as const
  }
  const protectedScore = computeDeterministicScore({ ...base, selfTransfer: false })
  const selfTransferScore = computeDeterministicScore({ ...base, selfTransfer: true })
  assert.ok(protectedScore > selfTransferScore)
})
