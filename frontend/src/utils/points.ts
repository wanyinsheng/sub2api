import { getLocale } from '@/i18n'

/** Site credits are a unit of usage, independent of the payment currency. */
export function pointUnit(): string {
  return getLocale() === 'zh' ? '积分' : 'pts'
}

// Preserve each screen's precision, including small per-token charges.
export function formatPoints(value: number | string | null | undefined): string {
  return value == null ? '—' : `${value} ${pointUnit()}`
}

function balanceAmount(value: number): string {
  return (Number.isFinite(value) ? value : 0).toFixed(2)
}

export function formatBalancePoints(value: number): string {
  return formatPoints(balanceAmount(value))
}

/** A used / limit pair shares a single unit. Keep preformatted precision and grouping. */
export function formatPointQuota(used: number | string, limit: number | string): string {
  const usedText = typeof used === 'string' ? used : balanceAmount(used)
  const limitText = typeof limit === 'string' ? limit : balanceAmount(limit)
  return formatPoints(`${usedText} / ${limitText}`)
}
