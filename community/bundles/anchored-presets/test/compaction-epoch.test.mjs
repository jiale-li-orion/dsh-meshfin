import { meshfinHistory } from './history-fixture.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'

import { createEpochPromotion } from '../helpers/compaction-epoch.mjs'

const session = (events, header = {}, id = 's') => ({ id, events, header })

test('no events: un-promoted, boundary -1', () => {
  const promotion = createEpochPromotion({ meshfinHistory }, ['tool/call', 'assistant/message'])
  const status = promotion.status({ session: session([]) })
  assert.equal(status.promoted, false)
  assert.equal(status.boundary, -1)
})

test('a promotion signal before any compaction promotes', () => {
  const promotion = createEpochPromotion({ meshfinHistory }, ['tool/call', 'assistant/message'])
  const s = session([{ type: 'assistant/message', seq: 0, data: {} }])
  assert.equal(promotion.status({ session: s }).promoted, true)
})

test('the projection promotes only the session that received a signal', () => {
  const promotion = createEpochPromotion({ meshfinHistory }, ['assistant/message'])
  const s = session([])
  assert.equal(promotion.status({ session: s }).promoted, false)
  s.events.push({ type: 'assistant/message', seq: 1, data: {} })
  assert.equal(promotion.status({ session: s }).promoted, true)
  const foreign = session([], {}, 'foreign')
  foreign.events.push({ type: 'assistant/message', seq: 1, data: {} })
  assert.equal(promotion.status({ session: foreign }).promoted, true)
})

test('a compaction resets promotion regardless of earlier signals', () => {
  const promotion = createEpochPromotion({ meshfinHistory }, ['tool/call', 'assistant/message'])
  const s = session([
    { type: 'assistant/message', seq: 1, data: {} },
    { type: 'user/message', surfaceOp: { op: 'replace' }, data: { source: { kind: 'compact-checkpoint' } }, seq: 2 },
  ])
  const status = promotion.status({ session: s })
  assert.equal(status.promoted, false)
  assert.equal(status.boundary, 2)
})

test('only signals AFTER the compaction boundary count (old signals stay dead)', () => {
  const promotion = createEpochPromotion({ meshfinHistory }, ['tool/call', 'assistant/message'])
  const s = session([
    { type: 'assistant/message', seq: 1, data: {} },
    { type: 'tool/call', seq: 2, data: {} },
    { type: 'user/message', surfaceOp: { op: 'replace' }, data: { source: { kind: 'compact-checkpoint' } }, seq: 3 },
  ])
  assert.equal(promotion.status({ session: s }).promoted, false)
  // A NEW signal past the boundary re-promotes.
  s.events.push({ type: 'assistant/message', seq: 4, data: {} })
  assert.equal(promotion.status({ session: s }).promoted, true)
})

test('a committed replacement flips the phase immediately', () => {
  const promotion = createEpochPromotion({ meshfinHistory }, ['assistant/message'])
  const s = session([{ type: 'assistant/message', seq: 1, data: {} }])
  assert.equal(promotion.status({ session: s }).promoted, true)
  s.events.push({ type: 'user/message', surfaceOp: { op: 'replace' }, data: { source: { kind: 'compact-checkpoint' } }, seq: 2 })
  assert.equal(promotion.status({ session: s }).promoted, false)
  s.events.push({ type: 'assistant/message', seq: 3, data: {} })
  assert.equal(promotion.status({ session: s }).promoted, true)
})

test('multiple compactions: the LAST boundary wins', () => {
  const promotion = createEpochPromotion({ meshfinHistory }, ['assistant/message'])
  const s = session([
    { type: 'assistant/message', seq: 1, data: {} },
    { type: 'user/message', surfaceOp: { op: 'replace' }, data: { source: { kind: 'compact-checkpoint' } }, seq: 2 },
    { type: 'assistant/message', seq: 3, data: {} },
    { type: 'user/message', surfaceOp: { op: 'replace' }, data: { source: { kind: 'compact-checkpoint' } }, seq: 4 },
  ])
  const status = promotion.status({ session: s })
  assert.equal(status.promoted, false)
  assert.equal(status.boundary, 4)
})

test('subagents (delegationDepth > 0) are always promoted by default', () => {
  const promotion = createEpochPromotion({ meshfinHistory }, ['tool/call'])
  const s = session([], { delegationDepth: 1 })
  assert.equal(promotion.status({ session: s }).promoted, true)
})

test('subagents follow the normal phase when includeSubagents is true', () => {
  const promotion = createEpochPromotion({ meshfinHistory }, ['tool/call'], { includeSubagents: true })
  const s = session([], { delegationDepth: 1 })
  assert.equal(promotion.status({ session: s }).promoted, false)
  assert.equal(promotion.status({ session: s }).boundary, -1)
})

test('undefined agent or session is always promoted (defensive)', () => {
  const promotion = createEpochPromotion({ meshfinHistory }, ['tool/call'])
  assert.equal(promotion.status(undefined).promoted, true)
  assert.equal(promotion.status({ session: undefined }).promoted, true)
})

test('a session header without delegationDepth is treated as top-level', () => {
  const promotion = createEpochPromotion({ meshfinHistory }, ['tool/call'])
  const s = session([], {})
  assert.equal(promotion.status({ session: s }).promoted, false)
})
