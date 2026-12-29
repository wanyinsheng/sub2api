import { createDefaultTimePricingForm, type PricingFormEntry } from './types'

// TokenFlux 普通充值档快照。模型广场标价已经包含渠道倍率，单位为推理积分 / 百万 Token。
const tokenFluxCreditsPerYuan = 10
const fastMultiplier = 2
export const gptContextLimit = 272_000
export const defaultGptPriceFactor = 0.8

// 各档输出为同模型短档输入的 5 / 7.5 倍，缓存写入按时长区分。缓存读取因版本而异。
const catalog = [
  { model: 'gpt-6.3-astra', input: 32, read: 1.6 },
  { model: 'gpt-6.2-astra', input: 32, read: 1.6 },
  { model: 'gpt-6.2-sol', input: 8, read: 0.4 },
  { model: 'gpt-6.1-terra', input: 4, read: 0.2 },
  { model: 'gpt-6.1-sol', input: 8, read: 0.4 },
  { model: 'gpt-6-astra', input: 40, read: 4 },
  { model: 'gpt-6-sol', input: 8, read: 0.8 },
  { model: 'codex-auto-review', input: 8, read: 0.4 },
]

export function gptPrices(factor: number, longContext = false, fast = false) {
  if (!Number.isFinite(factor) || factor <= 0) throw new RangeError('Invalid price factor')
  const scale = factor / tokenFluxCreditsPerYuan * (fast ? fastMultiplier : 1)
  const price = (value: number) => Number((value * scale).toPrecision(10))
  const context = longContext ? 2 : 1
  return catalog.map(({ model, input, read }) => ({
    model,
    rates: {
      input_price: price(input * context),
      output_price: price(input * (longContext ? 7.5 : 5)),
      cache_read_price: price(read * context),
      cache_write_price: price(input * 1.25 * context),
      cache_write_12h_price: price(input * 2.5 * context),
    }
  }))
}

export function applyGptPrices(entries: PricingFormEntry[], factor: number): PricingFormEntry[] {
  const standard = gptPrices(factor)
  const long = gptPrices(factor, true)
  const replaced = new Set(['*', ...standard.map(item => item.model)])
  const retained = entries.flatMap(entry => {
    const models = entry.models.filter(model => !replaced.has(model.toLowerCase()))
    return models.length || !entry.models.length ? [{ ...entry, models }] : []
  })
  const prices = standard.map<PricingFormEntry>(({ model, rates }, index) => {
    const previous = entries.find(entry => entry.models.some(id => id.toLowerCase() === model || id === '*'))
    return {
      models: [model],
      billing_mode: 'token',
      ...rates,
      // 仅标准价入库。Fast 由计费引擎在确定上下文档位后应用一次。
      fast_multiplier: fastMultiplier,
      flex_multiplier: previous?.flex_multiplier ?? null,
      ultrafast_multiplier: previous?.ultrafast_multiplier ?? null,
      image_input_price: previous?.image_input_price ?? null,
      image_output_price: previous?.image_output_price ?? null,
      per_request_price: null,
      time_pricing: previous?.time_pricing?.periods.length
        ? { ...previous.time_pricing, periods: previous.time_pricing.periods.map(period => ({ ...period })) }
        : createDefaultTimePricingForm(),
      reasoning_effort_multipliers: previous?.reasoning_effort_multipliers
        ? { ...previous.reasoning_effort_multipliers } : null,
      intervals: [rates, long[index].rates].map((prices, tier) => ({
        min_tokens: tier === 0 ? 0 : gptContextLimit,
        max_tokens: tier === 0 ? gptContextLimit : null,
        tier_label: '',
        ...prices,
        input_multiplier: null,
        output_multiplier: null,
        cache_write_multiplier: null,
        cache_read_multiplier: null,
        per_request_price: null,
        sort_order: tier
      }))
    }
  })
  return [...prices, ...retained]
}
