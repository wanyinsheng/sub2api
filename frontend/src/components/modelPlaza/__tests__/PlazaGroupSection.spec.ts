import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import PlazaGroupSection from '../PlazaGroupSection.vue'
import PlazaModelPricingTable from '../PlazaModelPricingTable.vue'
import type { ModelPlazaGroup, PlazaModel } from '@/api/modelPlaza'

vi.mock('vue-i18n', async () => {
  const actual = await vi.importActual<typeof import('vue-i18n')>('vue-i18n')
  return {
    ...actual,
    useI18n: () => ({
      t: (key: string) => key
    })
  }
})

vi.mock('@/stores/app', () => ({
  useAppStore: () => ({ cachedPublicSettings: null })
}))

function ladderModel(tiers: number): PlazaModel {
  const intervals = Array.from({ length: tiers }, (_, i) => ({
    min_tokens: i * 272000,
    max_tokens: i === tiers - 1 ? null : (i + 1) * 272000,
    tier_label: '',
    input_price: 5e-6,
    output_price: 3e-5,
    cache_write_price: null,
    cache_read_price: null,
    per_request_price: null
  }))
  return {
    name: 'gpt-5.6-sol',
    platform: 'openai',
    pricing: {
      billing_mode: 'token',
      input_price: 5e-6,
      output_price: 3e-5,
      cache_write_price: null,
      cache_read_price: null,
      image_input_price: null,
      image_output_price: null,
      per_request_price: null,
      intervals: []
    },
    official_pricing: {
      input_price: 5e-6,
      output_price: 3e-5,
      cache_write_price: null,
      cache_read_price: null,
      intervals
    }
  }
}

function group(overrides: Partial<ModelPlazaGroup> = {}): ModelPlazaGroup {
  return {
    id: 1,
    name: 'g',
    description: '',
    platform: 'openai',
    subscription_type: 'standard',
    rate_multiplier: 1,
    peak_rate_enabled: false,
    peak_start: '',
    peak_end: '',
    peak_rate_multiplier: 1,
    is_exclusive: false,
    image_rate_independent: false,
    image_rate_multiplier: 1,
    video_rate_independent: false,
    video_rate_multiplier: 1,
    long_context_pricing_enabled: true,
    models: [ladderModel(2)],
    ...overrides
  }
}

function mountSection(g: ModelPlazaGroup) {
  return mount(PlazaGroupSection, {
    props: { group: g, cards: false, fast: false },
    global: {
      stubs: {
        GroupBadge: true,
        Icon: true,
        PlazaModelPricingTable: true
      }
    }
  })
}

const NOTE = 'modelPlaza.detail.longContextDisabledNote'

describe('PlazaGroupSection 长上下文说明', () => {
  it('passes video-specific rates to the pricing table', () => {
    const wrapper = mountSection(group({ video_rate_independent: true, video_rate_multiplier: 0 }))
    expect(wrapper.findComponent(PlazaModelPricingTable).props()).toMatchObject({
      videoRateIndependent: true,
      videoRateMultiplier: 0
    })
    wrapper.unmount()
  })
  it('分组关闭阶梯且组内有官方阶梯模型时显示说明', () => {
    const wrapper = mountSection(group({ long_context_pricing_enabled: false }))
    expect(wrapper.text()).toContain(NOTE)
  })

  it('分组开启阶梯时不显示', () => {
    const wrapper = mountSection(group({ long_context_pricing_enabled: true }))
    expect(wrapper.text()).not.toContain(NOTE)
  })

  it('分组关闭但没有官方阶梯模型时不显示', () => {
    const wrapper = mountSection(
      group({ long_context_pricing_enabled: false, models: [ladderModel(1)] })
    )
    expect(wrapper.text()).not.toContain(NOTE)
  })

  it('旧后端缺少开关字段时不显示', () => {
    const g = group()
    delete (g as Partial<ModelPlazaGroup>).long_context_pricing_enabled
    const wrapper = mountSection(g)
    expect(wrapper.text()).not.toContain(NOTE)
  })
})

describe('PlazaGroupSection 高峰配置传递', () => {
  it('分组启用高峰时把窗口描述与倍率传给价格表', () => {
    const wrapper = mountSection(
      group({
        subscription_type: 'subscription',
        peak_rate_enabled: true,
        peak_start: '14:00',
        peak_end: '18:00',
        peak_rate_multiplier: 1.5
      })
    )
    const table = wrapper.findComponent(PlazaModelPricingTable)
    // appStore mock 无 server_utc_offset,窗口描述不带时区标注
    expect(table.props('peakWindow')).toBe('14:00-18:00 ×1.5')
    expect(table.props('peakRateMultiplier')).toBe(1.5)
  })

  it('分组未启用高峰时窗口描述为空串', () => {
    const wrapper = mountSection(group())
    expect(wrapper.findComponent(PlazaModelPricingTable).props('peakWindow')).toBe('')
  })
})

describe('PlazaGroupSection model cards', () => {
  function mountCards(model: PlazaModel, fast = false) {
    return mount(PlazaGroupSection, {
      props: {
        group: group({ rate_multiplier: 3, user_rate_multiplier: 0.5, models: [model] }),
        cards: true, fast
      },
      global: { stubs: { GroupBadge: true, Icon: true, PlazaModelPricingTable: true } }
    })
  }

  it('shows both tiers, applies the personal and Fast rates once, and leaves the original rates intact', async () => {
    const model = ladderModel(2)
    model.name = 'gpt-6.3-astra'
    model.pricing = {
      ...model.pricing!, fast_multiplier: 2,
      intervals: [
        { ...model.official_pricing!.intervals![0], input_price: 2.56e-6, output_price: 12.8e-6, cache_read_price: 1.28e-7 },
        { ...model.official_pricing!.intervals![1], input_price: null, input_multiplier: 2, output_price: 19.2e-6, cache_read_price: 2.56e-7 }
      ]
    }
    const wrapper = mountCards(model)
    expect(wrapper.get('article h3').text()).toBe('GPT-6.3 Astra')
    const cells = () => wrapper.findAll('tbody td').map(cell => cell.text())
    expect(cells()).toEqual(['≤272K', '1.28', '6.40', '>272K', '5.00', '9.60'])
    await wrapper.get('[aria-expanded="false"]').trigger('click')
    expect(wrapper.text()).toContain('0.064')
    await wrapper.setProps({ fast: true })
    expect(cells()).toEqual(['≤272K', '2.56', '12.80', '>272K', '10.00', '19.20'])
    expect(wrapper.text()).toContain('0.128')
    await wrapper.setProps({ cards: false })
    const projected = wrapper.getComponent(PlazaModelPricingTable).props('models')[0]
    expect(projected.pricing?.intervals[0].input_price).toBe(5.12e-6)
    expect(projected.official_pricing).toEqual(model.official_pricing)
    await wrapper.setProps({ cards: true, fast: false })
    expect(cells()[1]).toBe('1.28')
    expect(model.pricing.intervals[0].input_price).toBe(2.56e-6)
    wrapper.unmount()
  })

  it('does not present the standard price as Fast when the model has no Fast rate', () => {
    const wrapper = mountCards(ladderModel(1), true)
    expect(wrapper.get('article').text()).toContain('availableChannels.fastUnavailable')
    expect(wrapper.find('tbody').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps per-image pricing in its own units when cards are enabled', () => {
    const model = ladderModel(1)
    model.pricing = { ...model.pricing!, billing_mode: 'image', per_request_price: 0.12 }
    const wrapper = mountCards(model, true)
    expect(wrapper.find('article').exists()).toBe(false)
    expect(wrapper.getComponent(PlazaModelPricingTable).props('models')).toEqual([model])
    wrapper.unmount()
  })
})
