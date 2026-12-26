import type { ContextPressureProjection } from '@deepseek-ai/dsh-token-meter/client'

/** Context usage rendered by conversation and Chat status surfaces. */
export interface ContextOccupancy {
  percent: number
  usedTokens: number
  contextWindow: number
}

/**
 * Resolve bounded display occupancy from independently updated pressure fields.
 * @param pressure - latest token-meter projection.
 * @returns occupancy, or null until numerator and capacity are known.
 */
export function contextOccupancy(
  pressure: ContextPressureProjection | undefined,
): ContextOccupancy | null {
  const usedTokens = pressure?.projectedTokens ?? pressure?.pressureTokens
  if (usedTokens === undefined || pressure?.contextWindow === undefined) return null
  return {
    percent: Math.min(100, Math.round(usedTokens / pressure.contextWindow * 100)),
    usedTokens,
    contextWindow: pressure.contextWindow,
  }
}

/** Window balance and a comparison against the last provider sample, before output reservations. */
export interface ContextBudget {
  remaining: number
  excess: number
  change?: number
}

/**
 * Keep the signed change separate from window overflow. Neither is a compaction saving.
 * @param occupancy - selected prompt estimate and capacity.
 * @param pressure - provider sample and its optional projected update.
 * @returns Nonnegative remaining and excess counts, with a delta only when both samples exist.
 */
export function contextBudget(occupancy: ContextOccupancy, pressure: ContextPressureProjection | undefined): ContextBudget {
  const balance = occupancy.contextWindow - occupancy.usedTokens
  const previous = pressure?.pressureTokens
  return {
    remaining: Math.max(0, balance),
    excess: Math.max(0, -balance),
    ...(previous === undefined || pressure?.projectedTokens === undefined ? {} : { change: occupancy.usedTokens - previous }),
  }
}
