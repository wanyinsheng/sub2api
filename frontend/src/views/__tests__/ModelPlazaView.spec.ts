import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, reactive } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import zh from '@/i18n/locales/zh'
import { getModelPlaza, type ModelPlazaGroup, type ModelPlazaResponse } from '@/api/modelPlaza'
import PlazaFilterBar from '@/components/modelPlaza/PlazaFilterBar.vue'
import ModelPlazaView from '../ModelPlazaView.vue'

const session = reactive({ user: { id: 1 }, isAuthenticated: true })
vi.mock('@/stores/auth', () => ({ useAuthStore: () => session }))
vi.mock('@/stores/app', () => ({ useAppStore: () => ({ fetchPublicSettings: vi.fn() }) }))
vi.mock('@/api/modelPlaza', () => ({ getModelPlaza: vi.fn() }))

function response(...ids: number[]): ModelPlazaResponse {
  return {
    description: '',
    groups: ids.map(id => ({
      id, name: 'group-' + id, platform: 'openai', rate_multiplier: id,
      models: [{ name: 'gpt-' + id, platform: 'openai', pricing: null, official_pricing: null }]
    } as ModelPlazaGroup))
  }
}

const load = vi.mocked(getModelPlaza)
function render() {
  return mount(ModelPlazaView, {
    global: {
      plugins: [createI18n({ legacy: false, locale: 'zh', messages: { zh } })],
      stubs: {
        AppLayout: { template: '<div data-layout><slot /></div>' },
        PlazaNavBar: true,
        Icon: true,
        Select: true,
        PlazaGroupSection: { props: ['group'], template: '<div>{{ group.name }}</div>' }
      }
    }
  })
}

beforeEach(() => {
  load.mockReset()
  session.isAuthenticated = true
  session.user = { id: 1 }
})

describe('ModelPlazaView', () => {
  it('shows searchable public prices for a restricted account until it gets an authorized group', async () => {
    const preview = response(2, 3)
    preview.groups[0].name = 'gpt'
    preview.groups[0].models[0].name = 'gpt-6.3-astra'
    load.mockResolvedValueOnce({ ...response(), public_preview_groups: preview.groups })
      .mockResolvedValueOnce(response(1))
    const page = render()
    await flushPromises()
    expect(page.text()).toContain('仅供查看')
    expect(page.text()).not.toContain('暂无可展示的分组')
    expect(page.text()).toContain('group-3')
    await page.get('input').setValue('GPT 6.3 Astra')
    expect(page.text()).toContain('gpt')
    expect(page.text()).not.toContain('group-3')
    await page.get('input').setValue('')
    await page.get('[aria-label="刷新模型列表"]').trigger('click')
    await flushPromises()
    expect(page.text()).toContain('group-1')
    expect(page.text()).not.toContain('仅供查看')
    expect(page.text()).not.toContain('gpt')
    page.unmount()
  })

  it('reloads from error and empty states without leaving the page', async () => {
    load.mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(response()).mockResolvedValueOnce(response(1))
    const page = render()
    await flushPromises()
    expect(page.get('[role=alert]').text()).toBe('加载模型广场失败')
    await page.get('button').trigger('click')
    await flushPromises()
    expect(page.text()).toContain('暂无可展示的分组')
    await page.get('button').trigger('click')
    await flushPromises()
    expect(page.text()).toContain('group-1')
    expect(load).toHaveBeenCalledTimes(3)
    page.unmount()
  })

  it('discards a late response from a previous account and clears prices on logout', async () => {
    let finish!: (data: ModelPlazaResponse) => void
    load.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
      .mockResolvedValueOnce(response(2)).mockResolvedValueOnce(response(3))
    const page = render()
    const firstSignal = load.mock.calls[0][0]?.signal
    session.user = { id: 2 }
    await flushPromises()
    expect(firstSignal?.aborted).toBe(true)
    expect(page.get('[data-layout]').text()).toContain('group-2')
    finish(response(1))
    await flushPromises()
    expect(page.text()).not.toContain('group-1')
    expect(page.text()).toContain('group-2')
    session.isAuthenticated = false
    await nextTick()
    expect(page.text()).not.toContain('group-2')
    await flushPromises()
    expect(page.find('[data-layout]').exists()).toBe(false)
    expect(page.text()).toContain('group-3')
    expect(page.text()).toContain('登录后可查看')
    page.unmount()
  })

  it('retains search on refresh but drops a group filter if access changes', async () => {
    load.mockResolvedValueOnce(response(1, 2)).mockResolvedValueOnce(response(1))
    const page = render()
    await flushPromises()
    await page.get('input').setValue('gpt')
    page.getComponent(PlazaFilterBar).vm.$emit('update:groupId', 2)
    await nextTick()
    expect(page.text()).not.toContain('group-1')
    await page.get('[aria-label="刷新模型列表"]').trigger('click')
    await flushPromises()
    expect(page.get('input').element.value).toBe('gpt')
    expect(page.text()).toContain('group-1')
    expect(page.text()).not.toContain('group-2')
    page.unmount()
  })

  it('does not reload on profile refresh, and cancels on unmount', async () => {
    load.mockReturnValueOnce(new Promise(() => {}))
    const page = render()
    session.user = { id: 1 }
    await nextTick()
    expect(load).toHaveBeenCalledTimes(1)
    const signal = load.mock.calls[0][0]?.signal
    page.unmount()
    expect(signal?.aborted).toBe(true)
  })
})
