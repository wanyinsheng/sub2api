import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { i18n, loadLocaleMessages } from '@/i18n'
import { applyGptPrices, defaultGptPriceFactor } from '@/components/admin/channel/gptPricing'
import { channelPriceToAPI } from '@/components/admin/channel/types'
import AvailableChannelsView from '../AvailableChannelsView.vue'

const { getAvailable, getUserGroupRates } = vi.hoisted(() => ({
  getAvailable: vi.fn(), getUserGroupRates: vi.fn(),
}))
vi.mock('@/api/channels', () => ({ default: { getAvailable } }))
vi.mock('@/api/groups', () => ({ default: { getUserGroupRates } }))
vi.mock('@/components/layout/AppLayout.vue', () => ({ default: { template: '<main><slot /></main>' } }))
vi.mock('@/components/channels/AvailableChannelsTable.vue', () => ({
  default: { props: ['rows'], template: '<div data-test="channels">{{ rows.map(row => row.name).join(", ") }}</div>' },
}))
vi.mock('@/stores/app', () => ({
  useAppStore: () => ({ cachedPublicSettings: { server_utc_offset: '+08:00' }, showError: vi.fn() }),
}))

enableAutoUnmount(afterEach)
const originalLocale = i18n.global.locale.value
afterEach(() => {
  i18n.global.locale.value = originalLocale
  vi.restoreAllMocks()
})

const group = { id: 1, name: 'Basic', rate_multiplier: 2 }
const pricing = {
  billing_mode: 'token', input_price: 0.000002, output_price: 0.00001,
  cache_write_price: 0.000003, cache_read_price: 0.0000005,
  intervals: [],
}
const hidden = [
  { name: 'Unpriced', pricing: null },
  { name: 'No tokens', pricing: { billing_mode: 'token', input_price: null, intervals: [] } },
  { name: 'Media', pricing: { billing_mode: 'image', input_price: 1 } },
]
const channel = {
  name: 'Gateway', description: '',
  platforms: [{
    platform: 'openai',
    groups: [group, { id: 2, name: 'Plus', rate_multiplier: 3, peak_rate_enabled: true,
      peak_rate_multiplier: 1.5, peak_start: '09:00', peak_end: '11:00' }],
    supported_models: [
      ...hidden,
      { name: 'Simple', pricing },
      { name: 'Tiered', pricing: { ...pricing, intervals: [
        { min_tokens: 100000, max_tokens: null, input_multiplier: 3, output_price: 0.00002, cache_read_price: 0, cache_write_multiplier: 2 },
        { min_tokens: 0, max_tokens: 100000 },
      ] } },
    ],
  }, {
    platform: 'gemini', groups: [group], supported_models: [{ name: 'Other', pricing }],
  }],
}

beforeEach(() => {
  getAvailable.mockResolvedValue([channel])
  getUserGroupRates.mockResolvedValue({ 2: 0.5 })
})

async function mountView(locale: 'en' | 'zh' = 'en') {
  await loadLocaleMessages(locale)
  i18n.global.locale.value = locale
  const wrapper = mount(AvailableChannelsView, { global: { plugins: [i18n], stubs: { Icon: true } } })
  await flushPromises()
  return wrapper
}

it('compares only token models using sorted tiers, absolute overrides and each group’s rate', async () => {
  const wrapper = await mountView()
  const rows = () => wrapper.findAll('tbody tr')
  expect(rows()).toHaveLength(3)
  expect(rows()[0].text()).toContain('4 pts')
  expect(rows()[1].text()).toContain('≤ 100,000')
  expect(rows()[2].text()).toContain('> 100,000')
  const select = wrapper.get('select')
  expect(select.findAll('option')).toHaveLength(3)
  await select.setValue(select.findAll('option')[1].element.value)
  expect(wrapper.text()).toContain('Personal rate')
  expect(wrapper.text()).toContain('09:00-11:00 ×1.5 (UTC+08:00)')
  expect(rows()[2].findAll('[data-price]').map(cell => cell.text())).toEqual([
    '3 pts', '10 pts', '0 pts', '3 pts',
  ])
  await select.setValue(select.findAll('option')[2].element.value)
  expect(rows()).toHaveLength(1)
  expect(rows()[0].text()).toContain('Other')
})

it('filters prices by model, preserves the channels view and explains unavailable user rates', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  getUserGroupRates.mockRejectedValueOnce(new Error('offline'))
  const wrapper = await mountView('zh')
  expect(wrapper.text()).toContain('个人倍率暂时无法加载')
  expect(wrapper.text()).toContain('每百万 Token')
  await wrapper.get('input').setValue('simple')
  expect(wrapper.findAll('tbody tr')).toHaveLength(1)
  expect(wrapper.text()).toContain('4 积分')
  await wrapper.get('input').setValue('not-a-model')
  expect(wrapper.find('table').exists()).toBe(false)
  await wrapper.get('input').setValue('media')
  await wrapper.get('button[aria-pressed="false"]').trigger('click')
  expect(wrapper.get('[data-test="channels"]').text()).toBe('Gateway')
})

it('keeps the original channel listing when no token prices are available', async () => {
  getAvailable.mockResolvedValueOnce([{ ...channel, platforms: [
    { platform: 'openai', groups: [group], supported_models: hidden },
  ] }])
  const wrapper = await mountView()
  expect(wrapper.get('[data-test="channels"]').text()).toBe('Gateway')
  expect(wrapper.find('button[aria-pressed]').exists()).toBe(false)
})

it('shows interval-only cache prices and respects a zero personal rate', async () => {
  getAvailable.mockResolvedValueOnce([{ ...channel, platforms: [{
    platform: 'openai', groups: [group],
    supported_models: [{
      name: 'Cache only',
      pricing: {
        billing_mode: 'token',
        intervals: [{ min_tokens: 12345, max_tokens: null, cache_write_1h_price: 0.000004, cache_write_12h_price: 0.000005 }],
      },
    }],
  }] }])
  getUserGroupRates.mockResolvedValueOnce({ 1: 0 })
  const wrapper = await mountView()
  expect(wrapper.findAll('tbody tr')).toHaveLength(1)
  expect(wrapper.get('tbody').text()).toContain('> 12,345')
  expect(wrapper.get('thead').text()).toContain('Cache Write (30m)')
  expect(wrapper.get('thead').text()).toContain('Cache Write (1h)')
  expect(wrapper.get('thead').text()).toContain('Cache Write (12h)')
  expect(wrapper.findAll('tbody [data-price]').map(cell => cell.text())).toEqual([
    '—', '—', '—', '—', '0 pts', '0 pts',
  ])
})

const fastPricing = {
  ...pricing, fast_multiplier: 2.5, cache_write_1h_price: 0.000004, cache_write_12h_price: 0.000005,
  intervals: [
    { min_tokens: 0, max_tokens: 272000, input_price: pricing.input_price },
    { min_tokens: 272000, max_tokens: null, input_multiplier: 2, output_price: 0.000015, cache_read_multiplier: 3, cache_write_multiplier: 4 },
  ],
}

it('applies the model Fast multiplier once to each resolved tier and every cache duration', async () => {
  getAvailable.mockResolvedValueOnce([{ ...channel, platforms: [{
    platform: 'openai', groups: [{ ...group, id: 2, long_context_pricing_enabled: true }],
    supported_models: [
      { name: 'Tiered', pricing: fastPricing },
      { name: 'Flat', pricing: { ...pricing, fast_multiplier: 1.25 } },
    ],
  }] }])
  const wrapper = await mountView('zh')
  const rows = () => wrapper.findAll('tbody tr')
  const values = (i: number) => rows()[i].findAll('[data-price]').map(cell => cell.text())
  expect(rows()).toHaveLength(3)
  expect(rows()[0].text()).toContain('≤ 272,000')
  expect(rows()[1].text()).toContain('> 272,000')
  const standard = values(0)
  expect(standard).toEqual(['1 积分', '5 积分', '0.25 积分', '1.5 积分', '2 积分', '2.5 积分'])
  const buttons = wrapper.findAll('[aria-label="服务档位"] button')
  expect(buttons.map(b => b.text())).toEqual(['标准', 'Fast'])
  await buttons[1].trigger('click')
  expect(buttons[1].attributes('aria-pressed')).toBe('true')
  expect(rows()[0].text()).toContain('Fast ×2.5')
  expect(values(0)).toEqual(['2.5 积分', '12.5 积分', '0.625 积分', '3.75 积分', '5 积分', '6.25 积分'])
  expect(values(1)).toEqual(['5 积分', '18.75 积分', '1.875 积分', '15 积分', '20 积分', '25 积分'])
  expect(rows()[2].text()).toContain('Fast ×1.25')
  expect(values(2)).toEqual(['1.25 积分', '6.25 积分', '0.3125 积分', '1.875 积分', '—', '—'])
  await buttons[0].trigger('click')
  expect(values(0)).toEqual(standard)
})

it('shows channel notes and never substitutes the standard price for unknown Fast prices', async () => {
  const description = 'Fast details are provided by this channel.'
  getAvailable.mockResolvedValueOnce([{ ...channel, description, platforms: [{
    platform: 'openai', groups: [group],
    supported_models: [
      { name: 'Known', pricing: { ...pricing, fast_multiplier: 1 } },
      { name: 'Legacy', pricing },
      { name: 'Unspecified', pricing: { ...pricing, fast_multiplier: null } },
    ],
  }] }])
  const wrapper = await mountView()
  expect(wrapper.text()).toContain(description)
  await wrapper.findAll('[aria-label="Service tier"] button')[1].trigger('click')
  const rows = wrapper.findAll('tbody tr')
  expect(rows[0].text()).toContain('Fast ×1')
  expect(rows[0].text()).toContain('4 pts')
  for (const row of rows.slice(1)) {
    expect(row.text()).toContain('Fast pricing unavailable')
    expect(row.findAll('[data-price]').map(cell => cell.text())).toEqual(['—', '—', '—', '—'])
  }
  await wrapper.get('input').setValue('Legacy')
  expect(wrapper.find('[aria-label="Service tier"]').exists()).toBe(false)
  expect(wrapper.text()).toContain(description)
  expect(wrapper.get('tbody').text()).toContain('4 pts')
  expect(wrapper.text()).not.toContain('Fast pricing unavailable')
})

it('shows the 1-token tier or the base price for disabled groups without affecting enabled groups', async () => {
  const long = fastPricing.intervals[1]
  getAvailable.mockResolvedValueOnce([{ ...channel, platforms: [{
    platform: 'openai',
    groups: [{ ...group, long_context_pricing_enabled: false }, { ...group, id: 3, long_context_pricing_enabled: true }],
    supported_models: [
      { name: 'Explicit', pricing: { ...fastPricing, intervals: [long, { ...fastPricing.intervals[0], input_price: 0.000003 }] } },
      { name: 'Base', pricing: { ...fastPricing, intervals: [long] } },
      { name: 'OnlyLong', pricing: { billing_mode: 'token', intervals: [long] } },
    ],
  }] }])
  const wrapper = await mountView()
  const rows = () => wrapper.findAll('tbody tr')
  expect(rows()).toHaveLength(2)
  expect(rows()[0].text()).toContain('Flat rate')
  expect(rows()[0].text()).toContain('6 pts')
  expect(rows()[1].text()).toContain('4 pts')
  expect(wrapper.text()).not.toContain('272,000')
  expect(wrapper.text()).not.toContain('OnlyLong')
  await wrapper.findAll('[aria-label="Service tier"] button')[1].trigger('click')
  expect(rows()[0].text()).toContain('15 pts')
  expect(rows()[1].text()).toContain('10 pts')
  const select = wrapper.get('select')
  await select.setValue(select.findAll('option')[1].element.value)
  expect(rows()[0].text()).toContain('≤ 272,000')
  expect(rows()[1].text()).toContain('> 272,000')
  expect(rows()[1].text()).toContain('20 pts')
  expect(wrapper.text()).toContain('OnlyLong')
})

it('displays the saved GPT preset in points with the exact cache durations and both Fast tiers', async () => {
  const cards = applyGptPrices([], defaultGptPriceFactor)
  getAvailable.mockResolvedValueOnce([{ ...channel, platforms: [{
    platform: 'openai', groups: [{ ...group, rate_multiplier: 1, long_context_pricing_enabled: true }],
    supported_models: cards.map(card => ({
      name: card.models[0], pricing: channelPriceToAPI('openai', card),
    })),
  }] }])
  const wrapper = await mountView('zh')
  expect(wrapper.findAll('tbody tr')).toHaveLength(16)
  await wrapper.get('input[type="text"]').setValue('gpt-6.3-astra')
  expect(wrapper.findAll('tbody tr')).toHaveLength(2)
  expect(wrapper.get('thead').text()).toContain('缓存写入（30m）')
  const values = (tier: number) => wrapper.findAll('tbody tr')[tier].findAll('[data-price]').map(el => el.text())
  expect(values(0)).toEqual(['2.56 积分', '12.8 积分', '0.128 积分', '3.2 积分', '6.4 积分'])
  await wrapper.findAll('[aria-label="服务档位"] button')[1].trigger('click')
  expect(values(0)).toEqual(['5.12 积分', '25.6 积分', '0.256 积分', '6.4 积分', '12.8 积分'])
  expect(values(1)).toEqual(['10.24 积分', '38.4 积分', '0.512 积分', '12.8 积分', '25.6 积分'])
})
