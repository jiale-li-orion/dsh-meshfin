import assert from 'node:assert/strict'
import test from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import { createDetachedSession, MemorySessionDataService } from '@deepseek-ai/dsh-agent-loop-testkit'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import * as plugin from '../history.mjs'

const { history } = plugin
const before = [
  { type: 'turn/start', seq: 0, data: { turn: 1 } },
  { type: 'user/message', seq: 1, data: { source: { kind: 'user' } } },
  { type: 'tool/call', seq: 2, data: { name: 'dev_tool_search', arguments: '{"toolNames":["read","read"]}' } },
  { type: 'assistant/message', seq: 3 },
]
const replacement = {
  type: 'user/message', seq: 6, data: { source: { kind: 'compact-checkpoint' } },
  surfaceOp: { op: 'replace', startSeq: 1, endSeq: 3 },
}

test('a failed attempt or an uncommitted summary cannot revoke tool selections', () => {
  const state = before.reduce(history.apply, history.init())
  assert.deepEqual(state.unlocked, ['read'])
  for (const event of [
    { type: 'compaction/start' }, { type: 'compaction/summary' },
    { type: 'compaction/end', data: { error: 'cancelled' } },
  ]) assert.equal(history.apply(state, event), state)
})

test('restoring a checkpoint and applying replacements agrees with full replay', () => {
  const saved = history.stateSchema.parse(JSON.parse(JSON.stringify(before.reduce(history.apply, history.init()))))
  const after = history.apply(saved, replacement)
  assert.equal(after.boundary, 6)
  assert.equal(after.assistant || after.tool, false)
  assert.deepEqual(after.unlocked, [])
  assert.equal(after.user, true)
  const next = { type: 'assistant/message', seq: 7 }
  assert.deepEqual(history.apply(after, next), [...before, replacement, next].reduce(history.apply, history.init()))
})

test('a Host registration recovers existing sessions and observes committed events', async t => {
  const ctx = new Context()
  t.after(() => ctx.fiber.dispose())
  await ctx.plugin(MemorySessionDataService)
  await ctx.plugin(SessionProjectionRegistry)
  const session = await createDetachedSession(ctx, { id: 'history-test' })
  session.append('turn/start', { turn: 1 })
  await ctx.plugin(plugin)
  const reader = ctx.get('meshfinHistory')
  assert.equal(reader.read(session).turn, 1)
  session.append('turn/start', { turn: 2 })
  assert.equal(reader.read(session).turn, 2)
})
