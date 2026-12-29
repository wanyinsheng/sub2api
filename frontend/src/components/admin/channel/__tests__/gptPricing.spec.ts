import { describe, expect, it } from 'vitest'
import { applyGptPrices, defaultGptPriceFactor, gptPrices } from '../gptPricing'
import { channelPriceToAPI } from '../types'

describe('GPT channel pricing', () => {
  it.each([
    ['gpt-6-astra', 3.2, 16, 0.32, 4, 8],
    ['gpt-6-sol', 0.64, 3.2, 0.064, 0.8, 1.6],
    ['gpt-6.1-sol', 0.64, 3.2, 0.032, 0.8, 1.6],
    ['gpt-6.1-terra', 0.32, 1.6, 0.016, 0.4, 0.8],
    ['gpt-6.2-sol', 0.64, 3.2, 0.032, 0.8, 1.6],
    ['codex-auto-review', 0.64, 3.2, 0.032, 0.8, 1.6],
    ['gpt-6.2-astra', 2.56, 12.8, 0.128, 3.2, 6.4],
    ['gpt-6.3-astra', 2.56, 12.8, 0.128, 3.2, 6.4]
  ] as const)('matches the yuan price at 80%% for %s', (model, input, output, read, write, halfDay) => {
    const entry = applyGptPrices([], defaultGptPriceFactor).find(e => e.models[0] === model)!
    const api = channelPriceToAPI('openai', entry)
    expect(api.fast_multiplier).toBe(2)
    for (const [tier, iv] of api.intervals.entries()) {
      const fast = gptPrices(defaultGptPriceFactor, tier === 1, true).find(e => e.model === model)!.rates
      const base = { input_price: input, output_price: output, cache_read_price: read,
        cache_write_price: write, cache_write_12h_price: halfDay }
      for (const key of Object.keys(base) as (keyof typeof base)[]) {
        const expected = base[key] * (tier === 0 ? 1 : key === 'output_price' ? 1.5 : 2)
        expect(iv[key]! * 1e6).toBeCloseTo(expected, 10)
        expect(fast[key]).toBeCloseTo(expected * 2, 10)
      }
    }
  })

  it('replaces wildcard or named prices without doubling or dropping unrelated models', () => {
    const [first] = applyGptPrices([], 1)
    const previous = { ...first, models: ['*'], flex_multiplier: 1, image_input_price: 15 }
    const prices = applyGptPrices([previous], 0.8)
    expect(prices).toHaveLength(8)
    expect(prices[0]).toMatchObject({ flex_multiplier: 1, image_input_price: 15 })
    expect(applyGptPrices(prices, 0.8)).toEqual(prices)
    const mixed = applyGptPrices([{ ...first, models: ['other', 'gpt-6.3-astra'] }], 0.8)
    expect(mixed.at(-1)).toEqual({ ...first, models: ['other'] })
    expect(mixed[0].input_price).toBe(2.56)
    expect(() => applyGptPrices([], 0)).toThrow()
  })
})
