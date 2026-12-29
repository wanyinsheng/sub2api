import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import PlazaFilterBar from '../PlazaFilterBar.vue'

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
enableAutoUnmount(afterEach)

const groups = [
  { id: 1, name: 'Open Basic', platform: 'openai', rate: 0 },
  { id: 2, name: 'Open Plus', platform: 'openai', rate: 0.5 },
  { id: 3, name: 'Gemini Plus', platform: 'gemini', rate: 0.5 },
  { id: 4, name: 'Gemini Pro', platform: 'gemini', rate: 2 }
]

function mountBar() {
  return mount(PlazaFilterBar, {
    attachTo: document.body,
    global: { stubs: { Teleport: true, Icon: true } },
    props: {
      groups, platforms: ['openai', 'gemini'], rates: [0, 0.5, 2],
      platform: 'all', groupId: 'all', rate: 'all', search: ''
    },
    slots: { default: '<button data-test="actions">Fast</button>' }
  })
}

describe('PlazaFilterBar', () => {
  it('keeps search and the actions slot when each filter has at most one choice', async () => {
    const bar = mountBar()
    await bar.setProps({ platforms: ['openai'], groups: [groups[0]], rates: [0] })
    expect(bar.findAll('[aria-haspopup]')).toHaveLength(0)
    expect(bar.get('[data-test="actions"]').text()).toBe('Fast')
    expect(bar.find('input').exists()).toBe(true)
    await bar.setProps({ groups: groups.slice(0, 2), rates: [0, 0.5] })
    expect(bar.findAll('[aria-haspopup]').map(button => button.attributes('aria-label'))).toEqual([
      'modelPlaza.filters.groupLabel', 'modelPlaza.filters.rateLabel'
    ])
    await bar.setProps({ platforms: [], groups: [], rates: [] })
    expect(bar.findAll('[aria-haspopup]')).toHaveLength(0)
  })

  it('emits the search immediately, clears on click or Escape and restores focus', async () => {
    const bar = mountBar()
    const input = bar.get('input')
    const clear = 'button[aria-label="common.clear"]'
    expect(bar.find(clear).exists()).toBe(false)
    await input.setValue('gpt')
    await bar.setProps({ search: 'gpt' })
    await bar.get(clear).trigger('click')
    expect(document.activeElement).toBe(input.element)
    await bar.setProps({ search: 'gemini' })
    await input.trigger('keydown', { key: 'Escape' })
    expect(bar.emitted('update:search')).toEqual([['gpt'], [''], ['']])
  })

  it('emits platform strings, numeric group IDs and rates including zero, and the all sentinel', async () => {
    const bar = mountBar()
    const selects = bar.findAll('[aria-haspopup]')
    for (const [i, option, dimension, value] of [
      [0, 2, 'platform', 'gemini'], [1, 3, 'groupId', 3], [2, 1, 'rate', 0], [2, 2, 'rate', 0.5]
    ] as const) {
      await selects[i].trigger('click')
      await bar.findAll('[role="option"]')[option].trigger('click')
      expect(bar.emitted(`update:${dimension}`)?.at(-1)).toEqual([value])
      await selects[i].trigger('click')
      await bar.get('[role="option"]').trigger('click')
      expect(bar.emitted(`update:${dimension}`)?.at(-1)).toEqual(['all'])
    }
  })

  it('disables incompatible choices based on the other two filters and always permits clearing', async () => {
    const bar = mountBar()
    await bar.setProps({ platform: 'openai', groupId: 2, rate: 0.5 })
    const selects = bar.findAll('[aria-haspopup]')
    for (const [i, states, event] of [
      [0, [false, false, true], 'update:platform'],
      [1, [false, true, false, true, true], 'update:groupId'],
      [2, [false, true, false, true], 'update:rate']
    ] as const) {
      await selects[i].trigger('click')
      const options = bar.findAll('[role="option"]')
      expect(options.map(option => option.attributes('aria-disabled') === 'true')).toEqual(states)
      await options[states.indexOf(true)].trigger('click')
      expect(bar.emitted(event)).toBeUndefined()
      await options[0].trigger('click')
      expect(bar.emitted(event)).toEqual([['all']])
    }
  })
})
