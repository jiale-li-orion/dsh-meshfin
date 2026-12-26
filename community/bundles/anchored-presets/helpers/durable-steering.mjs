/** Rebuild the turns that already received a plugin steering message. */
export function readSteeredTurns(events, pluginName) {
  const steered = new Set()
  if (!Array.isArray(events)) return steered

  let activeTurn = null
  for (const event of events) {
    if (event?.type === 'turn/start') {
      activeTurn = Number.isSafeInteger(event.data?.turn) ? event.data.turn : null
      continue
    }

    // Keep sessions written by the pre-inbox event model restart-safe.
    if (event?.type === 'steering/message') {
      if (event.data?.source?.plugin === pluginName && Number.isSafeInteger(event.data?.turn)) {
        steered.add(event.data.turn)
      }
      continue
    }

    if (event?.type === 'agent/inbox/spliced'
      && event.data?.target === 'next-step'
      && activeTurn !== null
      && Array.isArray(event.data?.inserted)) {
      if (event.data.inserted.some(message =>
        message?.role === 'user'
        && message?.source?.kind === 'plugin'
        && message?.source?.plugin === pluginName
        && message?.source?.form === 'notice')) {
        steered.add(activeTurn)
      }
      continue
    }

    if (event?.type === 'turn/end' && event.data?.turn === activeTurn) {
      activeTurn = null
    }
  }

  return steered
}
