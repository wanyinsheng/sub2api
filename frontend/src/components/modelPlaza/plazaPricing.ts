import type { UserPricingInterval, UserSupportedModelPricing } from '@/api/channels'
import type { PlazaModel } from '@/api/modelPlaza'
import { BILLING_MODE_TOKEN } from '@/constants/channel'

export function hasFastPrice(model: PlazaModel): boolean {
  const rate = model.pricing?.fast_multiplier
  return model.pricing?.billing_mode === BILLING_MODE_TOKEN &&
    rate != null && Number.isFinite(rate) && rate > 0
}

// Only scale absolute token prices. Relative tier rates, group rates and
// reference prices are independent and are applied by their respective views.
function scalePrices<T extends UserSupportedModelPricing | UserPricingInterval>(prices: T, rate: number): T {
  const result = { ...prices }
  for (const key of [
    'input_price', 'output_price', 'cache_read_price',
    'cache_write_price', 'cache_write_1h_price', 'cache_write_12h_price'
  ] as const) {
    const value = prices[key]
    if (value != null) result[key] = value * rate
  }
  return result
}

export function fastModel(model: PlazaModel): PlazaModel {
  const base = model.pricing
  if (!base || base.billing_mode !== BILLING_MODE_TOKEN) return model
  if (!hasFastPrice(model)) return { ...model, pricing: null }
  const fast = base.fast_multiplier!
  const pricing = scalePrices(base, fast)
  pricing.intervals = base.intervals.map(iv => scalePrices(iv, fast))
  return { ...model, pricing }
}

/**
 * 档位标签:优先后端/管理员给出的 tier_label,否则按区间生成统一形态——
 * 有上限为「≤上限」,末档为「>下限」;档位升序排列,相邻的 ≤100K / ≤200K 即表示 (100K,200K]。
 */
export function tierLabel(iv: UserPricingInterval): string {
  if (iv.tier_label) return iv.tier_label
  const { min_tokens: min, max_tokens: max } = iv
  return max == null ? `>${formatTokenCount(min)}` : `≤${formatTokenCount(max)}`
}

function formatTokenCount(n: number): string {
  if (n >= 1_000_000) return `${trimZero(n / 1_000_000)}M`
  if (n >= 1_000) return `${trimZero(n / 1_000)}K`
  return String(n)
}

function trimZero(n: number): string {
  return String(Math.round(n * 100) / 100)
}
