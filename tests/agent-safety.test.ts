import assert from 'node:assert/strict'
import test from 'node:test'
import { friendlyAgentError, isHttpUrl, sanitizeBookingLinks, sanitizeSources, todayISO } from '../lib/agent-safety'

test('todayISO returns a stable ISO date', () => {
  assert.equal(todayISO(new Date('2026-08-02T22:10:00.000Z')), '2026-08-02')
})

test('isHttpUrl accepts only http and https URLs', () => {
  assert.equal(isHttpUrl('https://example.com/path'), true)
  assert.equal(isHttpUrl('http://example.com'), true)
  assert.equal(isHttpUrl('javascript:alert(1)'), false)
  assert.equal(isHttpUrl('not a url'), false)
})

test('sanitizeSources removes invalid and duplicate URLs', () => {
  const sources = sanitizeSources([
    { name: 'A', url: 'https://example.com/a', supports: 'a', checkedAt: 'now' },
    { name: 'Duplicate', url: 'https://example.com/a', supports: 'b', checkedAt: 'now' },
    { name: 'Bad', url: 'javascript:alert(1)', supports: 'c', checkedAt: 'now' },
  ])
  assert.deepEqual(sources.map((source) => source.name), ['A'])
})

test('sanitizeBookingLinks removes unsafe links', () => {
  const links = sanitizeBookingLinks([
    { label: 'Book', url: 'https://provider.example/search', component: 'package' },
    { label: 'Unsafe', url: 'data:text/html,test', component: 'other' },
  ])
  assert.equal(links.length, 1)
})

test('friendlyAgentError hides technical schema details', () => {
  const message = friendlyAgentError(new Error("400 Invalid schema for response_format: 'uri' is not a valid format"))
  assert.match(message, /problema è tecnico/i)
  assert.doesNotMatch(message, /response_format|uri/i)
})
