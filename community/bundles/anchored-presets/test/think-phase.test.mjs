import { meshfinHistory } from './history-fixture.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'

import { apply, name, STEER_TEXT } from '../helpers/think-phase.mjs'

function register(config = {}) {
  const listeners = {}
  const ctx = {
    meshfinHistory,
    on(event, listener) { listeners[event] = listener },
    logger: { warn() {} },
  }
  apply(ctx, config)
  return listeners
}

function makeAgent(events = []) {
  const steered = []
  return {
    session: { id: 'think-phase-session', events, header: {} },
    steer(message) { steered.push(message) },
    steered,
  }
}

async function prestep(listener, agent, turn, step = 0) {
  return listener({ agent, turn, step, messages: [], signal: undefined }, async () => ({ kind: 'enter', messages: [] }))
}

test('exports the think-phase plugin name', () => {
  assert.equal(name, 'think-phase')
})

test('steers a think turn once and preserves the notice shape', async () => {
  const listeners = register()
  const agent = makeAgent()
  await prestep(listeners['agent/pre-step'], agent, 1)

  listeners['agent/turn-stopping']({ agent, turn: 1 })
  listeners['agent/turn-stopping']({ agent, turn: 1 })

  assert.equal(agent.steered.length, 1)
  assert.equal(agent.steered[0].content[0].text, STEER_TEXT)
  assert.equal(agent.steered[0].source.plugin, 'think-phase')
})

test('a durable inbox insertion prevents a post-restart double steer', async () => {
  const events = [
    { type: 'turn/start', data: { turn: 7 } },
    { type: 'agent/inbox/spliced', data: {
      target: 'next-step', start: 0, inserted: [{
        id: 'think-phase-steer', role: 'user', content: [{ type: 'text', text: STEER_TEXT }],
        source: { kind: 'plugin', plugin: 'think-phase', form: 'notice' },
      }],
    } },
    { type: 'agent/inbox/spliced', data: { target: 'next-step', start: 0, removedCount: 1, inserted: [] } },
  ]
  const listeners = register()
  const agent = makeAgent(events)
  await prestep(listeners['agent/pre-step'], agent, 7)

  listeners['agent/turn-stopping']({ agent, turn: 7 })

  assert.equal(agent.steered.length, 0)
})

test('legacy steering events remain restart-compatible', async () => {
  const events = [{
    type: 'steering/message',
    data: { turn: 4, source: { kind: 'plugin', plugin: 'think-phase' } },
  }]
  const listeners = register()
  const agent = makeAgent(events)
  await prestep(listeners['agent/pre-step'], agent, 4)

  listeners['agent/turn-stopping']({ agent, turn: 4 })

  assert.equal(agent.steered.length, 0)
})
