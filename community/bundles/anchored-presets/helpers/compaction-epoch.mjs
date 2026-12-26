/** The last committed replacement starts a new tool phase. Failed attempts leave it unchanged. */
export function createEpochPromotion(ctx, promoteEvents, options = {}) {
  const assistant = promoteEvents.includes('assistant/message')
  const tool = promoteEvents.includes('tool/call')
  return {
    status(agent) {
      const session = agent?.session
      if (!session || (!options.includeSubagents && session.header?.delegationDepth > 0)) {
        return { boundary: -1, promoted: true }
      }
      const state = ctx.meshfinHistory.read(session)
      return { boundary: state.boundary, promoted: (assistant && state.assistant) || (tool && state.tool) }
    },
  }
}
