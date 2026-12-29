import { getLocale } from '@/i18n'

/** Site credits are a unit of usage, independent of the payment currency. */
export function pointUnit(): string {
  return getLocale() === 'zh' ? '积分' : 'pts'
}

// Preserve each screen's precision, including small per-token charges.
export function formatPoints(value: number | string | null | undefined): string {
  return value == null ? '—' : `${value} ${pointUnit()}`
}

export function formatBalancePoints(value: number): string {
  return formatPoints((Number.isFinite(value) ? value : 0).toFixed(2))
}
