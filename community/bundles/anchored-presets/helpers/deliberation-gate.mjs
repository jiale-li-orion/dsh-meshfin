/** Limit the number of planning reminders for each live turn. */
/** Cordis plugin name used by loader diagnostics. */
export const name = 'deliberation-gate'

export const inject = ['meshfinHistory']

/** Default deliberation floor before the first tool call of a turn (chars). */
export const DEFAULT_MIN_CHARS = 400

/** Default directive denied back to the model on a gated call. */
export const GATE_TEXT = 'Briefly state the next action and its purpose before retrying the tool.'

function parseCounter(value, field, fallback, minimum) {
  if (value === undefined) return fallback
  if (!Number.isInteger(value) || value < minimum) {
    throw new TypeError(`${name}: ${field} must be an integer >= ${minimum}; got ${JSON.stringify(value)}`)
  }
  return value
}

/** Register the trajectory-depth gate. */
export function apply(ctx, config) {
  const minChars = parseCounter(config?.minChars, 'minChars', DEFAULT_MIN_CHARS, 0)
  const maxGatesPerTurn = parseCounter(config?.maxGatesPerTurn, 'maxGatesPerTurn', 1, 1)
  const includeSubagents = config?.includeSubagents === true
  const gateText = typeof config?.gateText === 'string' && config.gateText.length > 0 ? config.gateText : GATE_TEXT

  const gates = new WeakMap()
  ctx.on('tools/pre-execute', (exec, next) => {
    const session = exec?.agent?.session
    if (session === undefined || session.id === undefined) return next()
    if (!includeSubagents && (session.header?.delegationDepth ?? 0) > 0) return next()
    const { turn, chars } = ctx.meshfinHistory.read(session)
    const previous = gates.get(session)
    const count = previous?.turn === turn ? previous.count : 0
    if (chars >= minChars || count >= maxGatesPerTurn) return next()
    gates.set(session, { turn, count: count + 1 })
    return { kind: 'deny', reason: gateText }
  })
}
