import { afterEach, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { i18n, loadLocaleMessages } from '@/i18n'
import SubscriptionsView from '../SubscriptionsView.vue'

vi.mock('@/components/layout/AppLayout.vue', () => ({ default: { template: '<main><slot /></main>' } }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/stores/app', () => ({ useAppStore: () => ({ showError: vi.fn() }) }))
vi.mock('@/api/subscriptions', () => ({
  default: {
    getMySubscriptions: async () => [
      {
        id: 1, status: 'active', group_id: 1,
        group: { name: 'Plan', platform: 'openai', daily_limit_usd: 540, weekly_limit_usd: 1500, monthly_limit_usd: 3000 },
        daily_usage_usd: 0, weekly_usage_usd: 1.25, monthly_usage_usd: 17.456,
      },
      { id: 2, status: 'active', group_id: 2, group: { name: 'Unlimited', platform: 'openai' } },
    ],
  },
}))

enableAutoUnmount(afterEach)
const originalLocale = i18n.global.locale.value
afterEach(() => { i18n.global.locale.value = originalLocale })

it.each(['zh', 'en'] as const)('shows only configured quota pairs in %s and keeps unlimited plans distinct', async (locale) => {
  await loadLocaleMessages(locale)
  i18n.global.locale.value = locale
  const wrapper = mount(SubscriptionsView, { global: { plugins: [i18n] } })
  await flushPromises()
  const unit = locale === 'zh' ? '积分' : 'pts'
  const text = wrapper.text()
  expect(text).toContain(`0.00 / 540.00 ${unit}`)
  expect(text).toContain(`1.25 / 1500.00 ${unit}`)
  expect(text).toContain(`17.46 / 3000.00 ${unit}`)
  expect(text).toContain('∞')
  expect(text).not.toMatch(/\$|(?:积分|pts)\s*\//)
})
