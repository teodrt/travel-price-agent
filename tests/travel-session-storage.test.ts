import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ATLAS_SESSION_KEY,
  LEGACY_SELECTED_TRIP_KEY,
  clearTravelSession,
  loadOrMigrateTravelSession,
  loadTravelSession,
  persistTravelSession,
} from '../app/lib/travel-session-storage'
import { createTravelSession } from '../app/lib/travel-session'

class MemoryStorage {
  private values = new Map<string, string>()
  getItem(key: string) { return this.values.get(key) ?? null }
  setItem(key: string, value: string) { this.values.set(key, value) }
  removeItem(key: string) { this.values.delete(key) }
}

test('persists, loads and clears the active session', () => {
  const storage = new MemoryStorage()
  const session = createTravelSession('Roma a settembre', '2026-07-26T12:00:00.000Z')
  storage.setItem(LEGACY_SELECTED_TRIP_KEY, 'stale')

  persistTravelSession(storage, session)
  assert.equal(loadTravelSession(storage)?.id, session.id)
  assert.equal(storage.getItem(LEGACY_SELECTED_TRIP_KEY), null)

  storage.setItem(LEGACY_SELECTED_TRIP_KEY, 'stale-again')
  clearTravelSession(storage)
  assert.equal(loadTravelSession(storage), null)
  assert.equal(storage.getItem(LEGACY_SELECTED_TRIP_KEY), null)
})

test('migrates the previous selected-trip format once', () => {
  const storage = new MemoryStorage()
  storage.setItem(LEGACY_SELECTED_TRIP_KEY, JSON.stringify({
    request: 'Londra weekend',
    spec: { destination: 'Londra' },
    selected: { title: 'Volo diretto + hotel centrale' },
    savedAt: '2026-07-25T10:00:00.000Z',
  }))

  const session = loadOrMigrateTravelSession<{ destination: string }, { title: string }, null>(storage)

  assert.equal(session?.stage, 'selected')
  assert.equal(session?.tripSpec?.destination, 'Londra')
  assert.equal(session?.selected?.title, 'Volo diretto + hotel centrale')
  assert.equal(session?.events[0]?.type, 'session_restored')
  assert.equal(storage.getItem(LEGACY_SELECTED_TRIP_KEY), null)
  assert.ok(storage.getItem(ATLAS_SESSION_KEY))
})

test('keeps the current session and removes stale legacy state', () => {
  const storage = new MemoryStorage()
  const current = createTravelSession('Tokyo', '2026-07-26T12:00:00.000Z')
  persistTravelSession(storage, current)
  storage.setItem(LEGACY_SELECTED_TRIP_KEY, JSON.stringify({
    request: 'Parigi', spec: { destination: 'Parigi' }, selected: { title: 'Legacy' },
  }))

  const loaded = loadOrMigrateTravelSession(storage)
  assert.equal(loaded?.id, current.id)
  assert.equal(storage.getItem(LEGACY_SELECTED_TRIP_KEY), null)
})

test('removes malformed legacy data instead of retrying forever', () => {
  const storage = new MemoryStorage()
  storage.setItem(LEGACY_SELECTED_TRIP_KEY, '{broken')
  assert.equal(loadOrMigrateTravelSession(storage), null)
  assert.equal(storage.getItem(LEGACY_SELECTED_TRIP_KEY), null)
})
