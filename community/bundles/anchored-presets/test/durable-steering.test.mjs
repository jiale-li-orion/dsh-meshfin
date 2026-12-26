import assert from 'node:assert/strict'
import test from 'node:test'

import { history } from '../history.mjs'

function readSteeredTurns(events = [], name) {
  const turns = new Set()
  let state = history.init()
  for (const event of events) {
    state = history.apply(state, event)
    if (state.steering.includes(name)) turns.add(state.turn)
  }
  return turns
}

const notice = (plugin, id = plugin) => ({
  id,
  role: 'user',
  content: [{ type: 'text', text: 'continue' }],
  source: { kind: 'plugin', plugin, form: 'notice' },
})

test('reconstructs steering from durable inbox insertions within their turn boundary', () => {
  const events = [
    { type: 'turn/start', data: { turn: 1 } },
    { type: 'agent/inbox/spliced', data: { target: 'next-step', start: 0, inserted: [notice('wire-think')] } },
    { type: 'agent/inbox/spliced', data: { target: 'next-step', start: 0, removedCount: 1, inserted: [] } },
    { type: 'turn/end', data: { turn: 1 } },
    { type: 'turn/start', data: { turn: 2 } },
    { type: 'agent/inbox/spliced', data: { target: 'next-step', start: 0, inserted: [notice('other-plugin')] } },
    { type: 'turn/end', data: { turn: 2 } },
    { type: 'turn/start', data: { turn: 3 } },
    { type: 'agent/inbox/spliced', data: { target: 'next-step', start: 0, inserted: [notice('wire-think')] } },
  ]

  assert.deepEqual([...readSteeredTurns(events, 'wire-think')], [1, 3])
})

test('reads legacy steering records and tolerates missing event history', () => {
  const events = [
    { type: 'steering/message', data: { turn: 4, source: { plugin: 'think-phase' } } },
    { type: 'steering/message', data: { turn: 5, source: { plugin: 'other-plugin' } } },
  ]

  assert.deepEqual([...readSteeredTurns(events, 'think-phase')], [4])
  assert.deepEqual([...readSteeredTurns(undefined, 'think-phase')], [])
})

test('ignores next-turn notices and same-plugin context injections', () => {
  const events = [
    { type: 'turn/start', data: { turn: 6 } },
    { type: 'agent/inbox/spliced', data: {
      target: 'next-turn', start: 0, inserted: [notice('think-phase')],
    } },
    { type: 'agent/inbox/spliced', data: {
      target: 'next-step', start: 0, inserted: [{
        ...notice('think-phase'), source: { kind: 'plugin', plugin: 'think-phase', form: 'snapshot' },
      }],
    } },
    { type: 'turn/end', data: { turn: 6 } },
  ]

  assert.deepEqual([...readSteeredTurns(events, 'think-phase')], [])
})
