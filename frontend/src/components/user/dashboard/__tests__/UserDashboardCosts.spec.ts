import { afterEach, beforeEach, expect, it } from 'vitest'
import { enableAutoUnmount, shallowMount } from '@vue/test-utils'
import { i18n, loadLocaleMessages } from '@/i18n'
import type { UsageLog } from '@/types'
import UserDashboardCharts from '../UserDashboardCharts.vue'
import UserDashboardRecentUsage from '../UserDashboardRecentUsage.vue'

enableAutoUnmount(afterEach)
const originalLocale = i18n.global.locale.value
beforeEach(async () => {
  await loadLocaleMessages('zh')
  i18n.global.locale.value = 'zh'
})
afterEach(() => { i18n.global.locale.value = originalLocale })

it('keeps token counts and the two independent point costs in separate model columns', () => {
  const wrapper = shallowMount(UserDashboardCharts, {
    global: { plugins: [i18n] },
    props: {
      loading: false, startDate: '2026-08-01', endDate: '2026-08-07', granularity: 'day', trend: [],
      models: [{
        model: 'example', requests: 3, input_tokens: 10, output_tokens: 20, total_tokens: 30,
        cache_creation_tokens: 0, cache_read_tokens: 0, actual_cost: 0.0012, cost: 0.1234,
      }],
    },
  })
  expect(wrapper.findAll('tbody td').map(cell => cell.text())).toEqual([
    'example', '3', '30', '0.0012 积分', '0.1234 积分',
  ])
})

it('keeps the actual and standard cost labels and precision in recent usage', () => {
  const wrapper = shallowMount(UserDashboardRecentUsage, {
    global: { plugins: [i18n], stubs: { RouterLink: true } },
    props: {
      loading: false,
      data: [{
        id: 1, model: 'example', created_at: '2026-08-01T12:00:00Z',
        input_tokens: 10, output_tokens: 20, actual_cost: 0.0012, total_cost: 0.1234,
      } as UsageLog],
    },
  })
  expect(wrapper.get(`[title="${i18n.global.t('dashboard.actual')}"]`).text()).toBe('0.0012 积分')
  expect(wrapper.get(`[title="${i18n.global.t('dashboard.standard')}"]`).text()).toContain('0.1234 积分')
  expect(wrapper.text()).toContain('30 tokens')
  expect(wrapper.text()).not.toContain('$')
})
