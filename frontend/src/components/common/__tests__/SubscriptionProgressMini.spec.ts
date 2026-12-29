import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { i18n } from '@/i18n'
import SubscriptionProgressMini from '../SubscriptionProgressMini.vue'
const store = vi.hoisted(() => ({ activeSubscriptions: [] as unknown[], hasActiveSubscriptions: true, fetchActiveSubscriptions: vi.fn().mockResolvedValue(undefined) }))
vi.mock('@/stores', () => ({ useSubscriptionStore: () => store }))
vi.mock('@/utils/featureFlags', () => ({ FeatureFlags: { subscription: 'subscription' }, isFeatureFlagEnabled: () => true }))
vi.mock('vue-i18n', async (importOriginal) => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))
enableAutoUnmount(afterEach)
const originalLocale = i18n.global.locale.value
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 8, 22, 12)) })
afterEach(() => {
  i18n.global.locale.value = originalLocale
  vi.useRealTimers()
})

it('shows one unit per active quota window and updates it when switching languages', async () => {
  i18n.global.locale.value = 'zh'
  store.activeSubscriptions = [{
    id: 1, group_id: 1, daily_usage_usd: 0, weekly_usage_usd: 1.25, monthly_usage_usd: 99.1,
    group: { name: 'Plan', daily_limit_usd: 540, weekly_limit_usd: 1000, monthly_limit_usd: 2000 },
  }]
  const w = mount(SubscriptionProgressMini, { global: { stubs: { Icon: true, RouterLink: true } } })
  await w.get('button').trigger('click')
  expect(w.text()).toContain('0.00 / 540.00 积分')
  expect(w.text()).toContain('1.25 / 1000.00 积分')
  expect(w.text()).toContain('99.10 / 2000.00 积分')
  expect(w.text().match(/积分/g)).toHaveLength(3)
  i18n.global.locale.value = 'en'
  await nextTick()
  expect(w.text()).toContain('0.00 / 540.00 pts')
  expect(w.text()).not.toMatch(/积分|\$/)
})

describe('subscription expiry calendar labels', () => {
  it.each([
    [new Date(2026, 8, 22, 18), 'expiresToday'],
    [new Date(2026, 8, 23, 18), 'expiresTomorrow'],
    [new Date(2026, 8, 22, 12), 'expired'],
    [new Date(2026, 8, 25, 12), 'daysRemaining'],
  ])('labels %s as %s', async (expires, label) => {
    store.activeSubscriptions = [{ id: 1, group_id: 1, expires_at: expires.toISOString(), group: { name: 'Plan' } }]
    const w = mount(SubscriptionProgressMini, { global: { stubs: { Icon: true, RouterLink: true } } })
    await w.get('button').trigger('click')
    expect(w.text()).toContain('subscriptionProgress.' + label)
  })
})
