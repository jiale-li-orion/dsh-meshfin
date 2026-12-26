/** Session-scoped reads of the original messages named by one compaction. */
import type { SessionAddress, SessionWireEvent } from '@deepseek-ai/dsh-api-session-controller/types'
import type { ClientRemote } from '@deepseek-ai/dsh-api-gateway/client'
import type { ResourceProvider } from '@deepseek-ai/dsh-client-resources/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

/** Transient references only. Surface order need not match log order after a replacement. */
export interface CheckpointSources {
  readonly session: SessionAddress
  readonly seqs: readonly number[]
  readonly omitted: readonly number[]
}

interface Original {
  readonly label: 'user' | 'assistant' | 'tool' | 'context'
  readonly text: string
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface ResourceProtocolMap {
    /** Text from one covered event. Null means no displayable original. */
    'checkpoint-source': Original | null
  }
}

const PREFIX = 'dsh-resource://checkpoint-source/'

/**
 * Bind a checkpoint reference to its source conversation and event.
 * @param session - The original Chat row's address, including a child's parent and mode.
 * @param seq - Exact event selected from the checkpoint.
 * @returns A resource identity independent of the currently selected conversation.
 */
export function sourceAddress(session: SessionAddress, seq: number): string {
  const parts = session.kind === 'session'
    ? [session.sessionId]
    : [session.parentSessionId, session.childSessionId, session.mode]
  return PREFIX + [...parts, String(seq)].map(encodeURIComponent).join('/')
}

function parseAddress(url: string): { address: SessionAddress; throughSeq: number } | undefined {
  if (!url.startsWith(PREFIX)) return undefined
  const parts = url.slice(PREFIX.length).split('/').map(decodeURIComponent)
  const value = parts.pop()
  const throughSeq = Number(value)
  if (String(throughSeq) !== value || !Number.isSafeInteger(throughSeq) || throughSeq < 0) return undefined
  const [first, child, mode] = parts
  if (!first) return undefined
  if (parts.length === 1) return { address: { kind: 'session', sessionId: first as SessionId }, throughSeq }
  if (parts.length !== 3 || !child || (mode !== 'one-shot' && mode !== 'continuable' && mode !== 'unknown')) return undefined
  return {
    address: { kind: 'subagent', parentSessionId: first as SessionId, childSessionId: child as SessionId, mode },
    throughSeq,
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Preserve recorded text verbatim. Never dump arbitrary metadata, reasoning or binary attachments. */
function visibleText(blocks: unknown, nested = false): string {
  if (!Array.isArray(blocks)) return ''
  const text: string[] = []
  for (const block of blocks) {
    if (!record(block)) continue
    if (block.type === 'text' && typeof block.text === 'string') text.push(block.text)
    if (block.type === 'tool-call' && typeof block.name === 'string') {
      text.push(typeof block.arguments === 'string' ? block.name + ' ' + block.arguments : block.name)
    }
    if (!nested && block.type === 'tool-result') text.push(visibleText(block.content, true))
  }
  return text.join('\n')
}

function original(event: SessionWireEvent): Original | null {
  if (!record(event.data)) return null
  const message = record(event.data.message) ? event.data.message : event.data
  const text = visibleText(message.content)
  if (!text) return null
  switch (event.type) {
    case 'user/message':
      return { label: record(message.source) && message.source.kind === 'user' ? 'user' : 'context', text }
    case 'assistant/message': return { label: 'assistant', text }
    case 'tool/result': return { label: 'tool', text }
    default: return null
  }
}

/**
 * Read only the selected original message through the Session history API.
 * @param remote - Authorized Session history reader.
 * @returns A provider that discards adjacent records and cancels when the viewer releases it.
 */
export function checkpointSourceProvider(remote: Pick<ClientRemote['session'], 'events'>): ResourceProvider<'checkpoint-source'> {
  return {
    protocol: 'checkpoint-source',
    async *open(url, { signal }) {
      if (signal.aborted) return
      try {
        const target = parseAddress(url)
        if (!target) { yield { ok: true, value: null }; return }
        const page = await remote.events({ ...target, maxMessages: 1 }, signal)
        if (signal.aborted) return
        if (!page.ok) { yield page; return }
        const hit = page.value.records.find(entry => entry.event.seq === target.throughSeq)
        yield { ok: true, value: hit ? original(hit.event) : null }
      } catch {
        // Malformed URL escapes and rejected transports both leave the requested record unavailable.
        if (!signal.aborted) yield { ok: true, value: null }
      }
    },
  }
}
