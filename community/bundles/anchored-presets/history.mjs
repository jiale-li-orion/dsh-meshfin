/** Host-owned recovery state for all anchored presets, independent of mounted agents. */
import { steeringPlugins } from './helpers/durable-steering.mjs'
import { z } from 'zod'

export const name = 'meshfin-history'
export const inject = ['sessionProjections']

function unlockedTools(raw) {
  let args
  try {
    args = JSON.parse(raw)
  } catch (error) {
    if (error instanceof SyntaxError) return []
    throw error
  }
  return Array.isArray(args?.toolNames) ? args.toolNames.filter(item => typeof item === 'string' && item.length) : []
}

/** Keep only facts needed to assemble the next request, never message bodies or full logs. */
export const history = {
  key: 'meshfinHistory',
  stateVersion: 1,
  stateSchema: z.object({
    boundary: z.int(), assistant: z.boolean(), tool: z.boolean(), user: z.boolean(),
    hinted: z.boolean(), unlocked: z.array(z.string()), turn: z.int(), chars: z.int(), steering: z.array(z.string()),
  }),
  init: () => ({
    boundary: -1, assistant: false, tool: false, user: false, hinted: false, unlocked: [], turn: 0, chars: 0, steering: [],
  }),
  apply(state, event) {
    const data = event.data
    switch (event.type) {
      case 'steering/message':
        if (!Number.isSafeInteger(data.turn) || typeof data.source?.plugin !== 'string') return state
        return { ...state, turn: data.turn, steering: [...new Set([...(state.turn === data.turn ? state.steering : []), data.source.plugin])] }
      case 'turn/start':
        return { ...state, turn: data.turn, chars: 0, steering: [] }
      case 'assistant/chunk':
        if (data.turn !== state.turn || typeof data.chunk?.text !== 'string') return state
        return { ...state, chars: state.chars + data.chunk.text.length }
      case 'agent/inbox/spliced': {
        const plugins = steeringPlugins(data)
        return plugins.length ? { ...state, steering: [...new Set([...state.steering, ...plugins])] } : state
      }
      case 'user/message':
        if (data?.source?.kind === 'compact-checkpoint' && event.surfaceOp?.op === 'replace') {
          return { ...state, boundary: event.seq, tool: false, assistant: false, unlocked: [] }
        }
        if (data?.source?.kind === 'instruction-hint') return { ...state, hinted: true, user: true }
        return state.user ? state : { ...state, user: true }
      case 'assistant/message':
        return state.assistant ? state : { ...state, assistant: true }
      case 'tool/call': {
        const added = data?.name === 'dev_tool_search' ? unlockedTools(data.arguments) : []
        if (!added.length) return state.tool ? state : { ...state, tool: true }
        return { ...state, tool: true, unlocked: [...new Set([...state.unlocked, ...added])] }
      }
      default: return state
    }
  },
}

/** Register once at the Host so a preset switch sees the same recovered facts. */
export async function apply(ctx) {
  const handle = await ctx.sessionProjections.register(history)
  ctx.effect(() => ctx.reflect.provide('meshfinHistory', {
    read: session => handle.stateOf(session),
  }), 'Meshfin preset history')
}
