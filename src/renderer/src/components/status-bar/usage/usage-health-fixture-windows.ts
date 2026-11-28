import type {
  ProviderRateLimits,
  RateLimitWindow
} from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'

export const NOW = Date.now()
export const MIN = 60_000
export const HOUR = 60 * MIN
export const DAY = 24 * HOUR

export function win(
  usedPercent: number,
  windowMinutes: number,
  resetsInMs: number
): RateLimitWindow {
  return {
    usedPercent,
    windowMinutes,
    resetsAt: NOW + resetsInMs + 5_000,
    resetDescription: null
  }
}

export function base(provider: ProviderRateLimits['provider']): ProviderRateLimits {
  return {
    provider,
    session: null,
    weekly: null,
    updatedAt: NOW - 30_000,
    error: null,
    status: 'ok'
  }
}
