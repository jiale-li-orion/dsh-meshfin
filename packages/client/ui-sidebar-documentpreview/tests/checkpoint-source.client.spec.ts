/** A request addresses one durable event, even when a history page contains adjacent records. */
import { expect, it, vi } from 'vitest'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { checkpointSourceProvider, sourceAddress } from '../src/client/checkpoint-source.ts'

const child = { kind: 'subagent', parentSessionId: 'p/a' as SessionId, childSessionId: 'c#1' as SessionId, mode: 'one-shot' } as const
const address = sourceAddress(child, 5)

async function read(events: ReturnType<typeof vi.fn>, url = address, signal = new AbortController().signal) {
  const provider = checkpointSourceProvider({ events } as never)
  const values = []
  for await (const frame of provider.open(url, { signal })) values.push(frame)
  return values
}

it('retains the child address and reads only visible content at the requested sequence', async () => {
  const events = vi.fn().mockResolvedValue({ ok: true, value: { records: [
    { event: { seq: 4, type: 'user/message', data: { content: [{ type: 'text', text: 'adjacent' }] } } },
    { event: { seq: 5, type: 'assistant/message', data: { message: { content: [
      { type: 'reasoning', text: 'private' }, { type: 'text', text: 'visible' },
    ] } } } },
  ] } })
  expect(await read(events)).toEqual([{ ok: true, value: { label: 'assistant', text: 'visible' } }])
  expect(events).toHaveBeenCalledWith({ address: child, throughSeq: 5, maxMessages: 1 }, expect.any(AbortSignal))
})

it('reads text from a nested tool result without interpreting its markup', async () => {
  const data = { message: { content: [{ type: 'tool-result', content: [{ type: 'text', text: '<file>\nhello' }] }] } }
  const events = vi.fn().mockResolvedValue({ ok: true, value: { records: [{ event: { seq: 5, type: 'tool/result', data } }] } })
  expect(await read(events)).toEqual([{ ok: true, value: { label: 'tool', text: '<file>\nhello' } }])
})

it('does not substitute another event or issue requests for malformed addresses', async () => {
  const events = vi.fn().mockResolvedValue({ ok: true, value: { records: [] } })
  for (const url of ['invalid', address + 'x', address.replace('one-shot', 'bad'), address + '%']) {
    expect(await read(events, url)).toEqual([{ ok: true, value: null }])
  }
  expect(events).not.toHaveBeenCalled()
  expect(await read(events)).toEqual([{ ok: true, value: null }])
})

it('drops late responses on release and forwards permission failures', async () => {
  const controller = new AbortController()
  const denied = { ok: false, error: { code: 'forbidden' } }
  expect(await read(vi.fn().mockResolvedValue(denied))).toEqual([denied])
  expect(await read(vi.fn().mockRejectedValue(new Error('gone')))).toEqual([{ ok: true, value: null }])
  const delayed = vi.fn(() => { controller.abort(); return Promise.resolve(denied) })
  expect(await read(delayed, address, controller.signal)).toEqual([])
  expect(await read(delayed, address, controller.signal)).toEqual([])
  expect(delayed).toHaveBeenCalledTimes(1)
})
