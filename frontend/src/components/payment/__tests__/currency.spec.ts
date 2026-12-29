import { describe, expect, it } from 'vitest'
import { currencySymbol, formatPaymentAmount } from '../currency'

describe('formatPaymentAmount', () => {
  it('uses the currency default fraction digits', () => {
    expect(formatPaymentAmount(100, 'JPY', 'en-US')).not.toContain('.00')
    expect(formatPaymentAmount(100, 'KRW', 'en-US')).not.toContain('.00')
    expect(formatPaymentAmount(100, 'HKD', 'en-US')).toContain('.00')
  })

  it.each([
    ['USD', '$'],
    ['HKD', 'HK$'],
    ['AUD', 'A$'],
    ['CAD', 'C$'],
    ['SGD', 'S$'],
    ['NZD', 'NZ$'],
  ])('distinguishes %s from other dollar payments', (currency, symbol) => {
    expect(formatPaymentAmount(1234.5, currency, 'en-US')).toBe(`${symbol}1,234.50`)
  })

  it('preserves localized grouping, signs and currency placement', () => {
    expect(formatPaymentAmount(1234.5, 'hkd', 'zh-CN')).toBe('HK$1,234.50')
    expect(formatPaymentAmount(-1234.5, 'CAD', 'de-DE')).toMatch(/^-1\.234,50\sC\$$/)
  })
})

describe('currencySymbol', () => {
  it('maps common payment currencies and falls back safely', () => {
    expect(currencySymbol('USD')).toBe('$')
    expect(currencySymbol('cny')).toBe('¥')
    expect(currencySymbol('EUR')).toBe('€')
    expect(currencySymbol('')).toBe('¥')
    expect(currencySymbol('XYZ')).toBe('XYZ')
  })
})
