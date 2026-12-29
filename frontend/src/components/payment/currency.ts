import { formatBalancePoints } from '@/utils/points'
import type { PaymentOrder } from '@/types/payment'

export const DEFAULT_PAYMENT_CURRENCY = 'CNY'

const PAYMENT_CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  CNY: '¥',
  RMB: '¥',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  HKD: 'HK$',
  TWD: 'NT$',
  KRW: '₩',
  AUD: 'A$',
  CAD: 'C$',
  SGD: 'S$',
  NZD: 'NZ$',
  MOP: 'MOP$',
  MYR: 'RM',
  THB: '฿',
  PHP: '₱',
  INR: '₹',
}

export function normalizePaymentCurrency(currency?: string | null): string {
  const normalized = String(currency || '').trim().toUpperCase()
  return /^[A-Z]{3}$/.test(normalized) ? normalized : DEFAULT_PAYMENT_CURRENCY
}

export function currencySymbol(currency?: string | null): string {
  const normalized = normalizePaymentCurrency(currency)
  return PAYMENT_CURRENCY_SYMBOLS[normalized] || normalized
}

function paymentCurrencyFractionDigits(currency: string): number {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2
  } catch {
    return 2
  }
}

export function formatPaymentAmount(amount: number, currency?: string | null, locale?: string): string {
  const normalized = normalizePaymentCurrency(currency)
  const fractionDigits = paymentCurrencyFractionDigits(normalized)
  const value = Number.isFinite(amount) ? amount : 0
  try {
    const formatter = new Intl.NumberFormat(locale || undefined, {
      style: 'currency',
      currency: normalized,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    })
    // Keep regional dollar prefixes without changing locale-specific spacing or placement.
    const symbol = currencySymbol(normalized)
    if (symbol.length > 1 && symbol.endsWith('$')) {
      return formatter.formatToParts(value)
        .map(part => part.type === 'currency' ? symbol : part.value)
        .join('')
    }
    return formatter.format(value)
  } catch {
    return `${normalized} ${value.toFixed(fractionDigits)}`
  }
}

/** CNY gateways can convert a USD plan price. The order only records the gateway currency. */
export function isCnySubscription(order: Pick<PaymentOrder, 'order_type' | 'currency'>): boolean {
  return order.order_type === 'subscription' && normalizePaymentCurrency(order.currency) === DEFAULT_PAYMENT_CURRENCY
}

/** amount and refund_amount are in points or at the original plan price, before conversion. */
export function formatOrderAmount(
  order: Pick<PaymentOrder, 'order_type' | 'currency'> | null | undefined,
  amount: number | undefined
): string {
  if (!order || amount == null) return '—'
  if (order.order_type === 'balance') return formatBalancePoints(amount)
  return isCnySubscription(order) ? amount.toFixed(2) : formatPaymentAmount(amount, order.currency)
}
