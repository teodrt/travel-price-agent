import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createTravelSession,
  parseTravelSession,
  sessionDecisionJournal,
  updateTravelSession,
} from '../app/lib/travel-session'

test('creates a draft session with stable initial state', () => {
  const session = createTravelSession('Tokyo a novembre', '2026-07-26T10:00:00.000Z')
  assert.equal(session.stage, 'draft')
  assert.equal(session.request, 'Tokyo a novembre')
  assert.equal(session.decisionMode, null)
  assert.equal(session.profile, null)
  assert.equal(session.tripSpec, null)
  assert.deepEqual(session.events, [])
})

test('records lifecycle events and refinements without losing prior state', () => {
  const draft = createTravelSession<{ destination: string }, { title: string }, null>('Tokyo', '2026-07-26T10:00:00.000Z')
  const interpreted = updateTravelSession(draft, {
    stage: 'interpreted',
    tripSpec: { destination: 'Tokyo' },
    event: { type: 'request_interpreted', summary: 'Destinazione e periodo interpretati.' },
  }, '2026-07-26T10:01:00.000Z')
  const selected = updateTravelSession(interpreted, {
    stage: 'selected',
    selected: { title: 'Volo diretto + Shibuya' },
    refinement: 'Mantieni il volo ma migliora hotel',
    event: { type: 'option_selected', summary: 'Scelta una soluzione diretta con hotel centrale.' },
  }, '2026-07-26T10:02:00.000Z')

  assert.deepEqual(selected.tripSpec, { destination: 'Tokyo' })
  assert.equal(selected.selected?.title, 'Volo diretto + Shibuya')
  assert.deepEqual(selected.refinementHistory, ['Mantieni il volo ma migliora hotel'])
  assert.equal(selected.events.length, 2)
  assert.equal(sessionDecisionJournal(selected)[1].type, 'option_selected')
})

test('rejects malformed persisted sessions', () => {
  assert.equal(parseTravelSession('{bad json'), null)
  assert.equal(parseTravelSession(JSON.stringify({ version: 1, id: 'x' })), null)
})

test('restores valid persisted sessions', () => {
  const original = createTravelSession('Londra weekend', '2026-07-26T10:00:00.000Z')
  const restored = parseTravelSession(JSON.stringify(original))
  assert.equal(restored?.id, original.id)
  assert.equal(restored?.request, 'Londra weekend')
})

test('defaults newly added session context when restoring older canonical records', () => {
  const original = createTravelSession('Londra weekend', '2026-07-26T10:00:00.000Z')
  const persisted = JSON.parse(JSON.stringify(original))
  delete persisted.decisionMode
  delete persisted.profile

  const restored = parseTravelSession(JSON.stringify(persisted))

  assert.equal(restored?.decisionMode, null)
  assert.equal(restored?.profile, null)
})
