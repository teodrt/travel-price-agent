import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ATLAS_SESSION_KEY,
  clearTravelSession,
  loadTravelSession,
  persistTravelSession,
} from '../app/lib/travel-session-storage'
import { createTravelSession, updateTravelSession } from '../app/lib/travel-session'

class MemoryStorage {
  private values = new Map<string, string>()
  reads = 0

  getItem(key: string) {
    this.reads += 1
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string) {
    this.values.set(key, value)
  }

  removeItem(key: string) {
    this.values.delete(key)
  }
}

test('persists, loads and clears the canonical session', () => {
  const storage = new MemoryStorage()
  const session = createTravelSession('Roma a settembre', '2026-07-26T12:00:00.000Z')

  persistTravelSession(storage, session)
  assert.equal(loadTravelSession(storage)?.id, session.id)
  assert.equal(storage.reads, 1)

  clearTravelSession(storage)
  assert.equal(loadTravelSession(storage), null)
})

test('restores the complete journey from one storage record', () => {
  const storage = new MemoryStorage()
  const draft = createTravelSession<
    { destination: string },
    { title: string },
    { headline: string },
    { state: string; bookingIntents: { url: string }[] },
    { estimatedRange: string },
    { homeAirport: string }
  >('Tokyo a novembre', '2026-07-26T12:00:00.000Z')
  draft.decisionMode = 'comfort'
  draft.profile = { homeAirport: 'BCN' }
  const researched = updateTravelSession(draft, {
    stage: 'researched',
    tripSpec: { destination: 'Tokyo' },
    report: { headline: 'Tre opzioni confrontate' },
    refinement: 'Mantieni il volo diretto',
    event: {
      type: 'option_refined',
      summary: 'Ricerca aggiornata con volo diretto.',
    },
  }, '2026-07-26T12:01:00.000Z')
  const ready = updateTravelSession(researched, {
    stage: 'ready',
    selected: { title: 'Volo diretto e hotel centrale' },
    continuation: {
      state: 'bookable',
      bookingIntents: [{
        url: 'https://www.expedia.com/go/hotel/info/123/2026-11-10/2026-11-18',
      }],
    },
    benchmark: { estimatedRange: '€2.400–€2.700' },
    event: {
      type: 'benchmark_completed',
      summary: 'Benchmark completato.',
    },
  }, '2026-07-26T12:02:00.000Z')

  persistTravelSession(storage, ready)
  const restored = loadTravelSession<
    { destination: string },
    { title: string },
    { headline: string },
    { state: string; bookingIntents: { url: string }[] },
    { estimatedRange: string },
    { homeAirport: string }
  >(storage)

  assert.deepEqual(restored, ready)
  assert.equal(restored?.request, 'Tokyo a novembre')
  assert.equal(restored?.tripSpec?.destination, 'Tokyo')
  assert.equal(restored?.report?.headline, 'Tre opzioni confrontate')
  assert.equal(restored?.selected?.title, 'Volo diretto e hotel centrale')
  assert.equal(restored?.continuation?.state, 'bookable')
  assert.match(restored?.continuation?.bookingIntents[0].url ?? '', /expedia\.com/)
  assert.equal(restored?.benchmark?.estimatedRange, '€2.400–€2.700')
  assert.deepEqual(restored?.refinementHistory, ['Mantieni il volo diretto'])
  assert.equal(restored?.events.length, 2)
  assert.equal(restored?.decisionMode, 'comfort')
  assert.equal(restored?.profile?.homeAirport, 'BCN')
  assert.ok(storage.getItem(ATLAS_SESSION_KEY))
})

test('returns null for malformed canonical state', () => {
  const storage = new MemoryStorage()
  storage.setItem(ATLAS_SESSION_KEY, '{broken')
  assert.equal(loadTravelSession(storage), null)
})
