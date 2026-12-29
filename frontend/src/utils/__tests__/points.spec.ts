import { afterEach, describe, expect, it } from 'vitest'
import { i18n, loadLocaleMessages } from '@/i18n'
import { formatOrderAmount, formatPaymentAmount } from '@/components/payment/currency'
import { formatBalancePoints, formatPointQuota, formatPoints } from '../points'
import { quoteRechargeBonus } from '../rechargeBonus'

const originalLocale = i18n.global.locale.value
afterEach(() => { i18n.global.locale.value = originalLocale })

describe('site credits and payments', () => {
  it.each(['zh', 'en'] as const)('labels signup bonuses and quota reset amounts in %s', async (locale) => {
    await loadLocaleMessages(locale)
    i18n.global.locale.value = locale
    const promo = i18n.global.t('auth.promoCodeValid', { amount: '5.00' })
    const used = formatPoints('0.0325')
    const reset = i18n.global.t('keys.resetQuotaConfirmMessage', { name: 'gpt', used })
    expect(promo).toContain(locale === 'zh' ? '5.00 积分' : '5.00 bonus points')
    expect(reset).toContain(used)
    expect(promo + reset).not.toContain('$')
  })

  it('labels each quota pair once and preserves the precision chosen by its screen', () => {
    i18n.global.locale.value = 'zh'
    expect(formatPointQuota(0, 540)).toBe('0.00 / 540.00 积分')
    expect(formatPointQuota('0.0001', 5)).toBe('0.0001 / 5.00 积分')
    i18n.global.locale.value = 'en'
    expect(formatPointQuota(1.2, 15)).toBe('1.20 / 15.00 pts')
    expect(formatPointQuota('1,200.00', '5,000.00')).toBe('1,200.00 / 5,000.00 pts')
  })

  it('keeps the 1 yuan to 5 points rate distinct from the 99 yuan monthly plan', () => {
    i18n.global.locale.value = 'zh'
    const { credited } = quoteRechargeBonus([], 1, { multiplier: 5 })
    expect(formatBalancePoints(credited)).toBe('5.00 积分')
    expect(formatOrderAmount({ order_type: 'balance', currency: 'CNY' }, credited)).toBe('5.00 积分')
    expect(formatOrderAmount({ order_type: 'subscription', currency: 'CNY' }, 99)).toBe('99.00')
    expect(formatPaymentAmount(99, 'CNY', 'en-US')).toBe('¥99.00')
    expect(formatPoints(540)).toBe('540 积分')
  })

  it('retains precision when switching language and leaves actual USD payments in USD', () => {
    i18n.global.locale.value = 'zh'
    expect(formatPoints('0.000015')).toBe('0.000015 积分')
    expect(formatBalancePoints(0)).toBe('0.00 积分')
    i18n.global.locale.value = 'en'
    expect(formatPoints('0.000015')).toBe('0.000015 pts')
    expect(formatPaymentAmount(10, 'USD', 'en-US')).toBe('$10.00')
  })
})
