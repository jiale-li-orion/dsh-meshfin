/** Return only notices that steer the current step, excluding queued turns and injected context. */
export function steeringPlugins(data) {
  if (data.target !== 'next-step') return []
  return data.inserted.flatMap(({ role, source }) =>
    role === 'user' && source?.kind === 'plugin' && source.form === 'notice' && typeof source.plugin === 'string'
      ? [source.plugin] : [])
}
