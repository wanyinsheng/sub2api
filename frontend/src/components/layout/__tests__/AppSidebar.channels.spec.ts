import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount, RouterLinkStub } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'
import AppSidebar from '../AppSidebar.vue'

const auth = reactive({ isAdmin: true, isSimpleMode: true })
const route = reactive({ path: '/admin/channels/monitor' })
const defaultSettings = {
  available_channels_enabled: true,
  model_plaza_enabled: true,
  channel_monitor_enabled: true,
  affiliate_enabled: true
}
const app = reactive({
  sidebarScrollTop: 0,
  sidebarCollapsed: false,
  mobileOpen: false,
  setMobileOpen: vi.fn(),
  publicSettingsLoaded: true,
  cachedPublicSettings: { ...defaultSettings }
})

vi.mock('@/stores/app', () => ({ useAppStore: () => app }))
vi.mock('@/stores', () => ({
  useAppStore: () => app,
  useAuthStore: () => auth,
  useOnboardingStore: () => ({}),
  useAdminSettingsStore: () => ({ customMenuItems: [], fetch: vi.fn() })
}))
vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({})
}))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('@/composables/useBatchImageAccess', () => ({
  useBatchImageAccess: () => ({ canUseBatchImage: { value: false }, refreshBatchImageAccess: vi.fn() })
}))
vi.mock('@/components/common/VersionBadge.vue', () => ({ default: { template: '<span />' } }))

enableAutoUnmount(afterEach)

function renderLinks() {
  const wrapper = mount(AppSidebar, { global: { stubs: { RouterLink: RouterLinkStub } } })
  return () => wrapper.get('nav').findAllComponents(RouterLinkStub).map((link) => link.props('to'))
}

describe('sidebar navigation', () => {
  beforeEach(() => {
    auth.isAdmin = true
    auth.isSimpleMode = true
    route.path = '/admin/channels/monitor'
    app.sidebarCollapsed = false
    app.mobileOpen = false
    app.setMobileOpen.mockClear()
    app.cachedPublicSettings = { ...defaultSettings }
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it.each([
    { isAdmin: false, isSimpleMode: false },
    { isAdmin: false, isSimpleMode: true },
    { isAdmin: true, isSimpleMode: false },
    { isAdmin: true, isSimpleMode: true }
  ])('places a single model plaza below the dashboard (admin=$isAdmin, simple=$isSimpleMode)', async mode => {
    Object.assign(auth, mode)
    const links = renderLinks()
    expect(links().slice(0, 2)).toEqual([mode.isAdmin ? '/admin/dashboard' : '/dashboard', '/model-plaza'])
    expect(links().filter(path => path === '/model-plaza')).toHaveLength(1)

    app.cachedPublicSettings.model_plaza_enabled = false
    await nextTick()
    expect(links()).not.toContain('/model-plaza')
    expect(links()).toContain('/available-channels')

    app.cachedPublicSettings = { ...defaultSettings, available_channels_enabled: false }
    await nextTick()
    expect(links()[1]).toBe('/model-plaza')
    expect(links()).not.toContain('/available-channels')
  })

  it('keeps the selected plaza identifiable when collapsed and closes the mobile menu on click', async () => {
    vi.useFakeTimers()
    route.path = '/model-plaza'
    app.sidebarCollapsed = true
    const wrapper = mount(AppSidebar, { global: { stubs: { RouterLink: RouterLinkStub } } })
    const plaza = wrapper.get('nav .sidebar-link-active')
    expect(plaza.attributes('title')).toBe('nav.modelPlaza')
    expect(plaza.classes()).toContain('sidebar-link-collapsed')
    expect(plaza.get('svg').attributes('stroke')).toBe('currentColor')

    app.sidebarCollapsed = false
    app.mobileOpen = true
    await nextTick()
    expect(plaza.get('.sidebar-label').attributes('aria-hidden')).toBe('false')
    await plaza.trigger('click')
    await vi.runAllTimersAsync()
    expect(app.setMobileOpen).toHaveBeenCalledWith(false)
  })

  it.each([true, false])('honors both public switches independently in simple mode (admin=%s)', async (isAdmin) => {
    auth.isAdmin = isAdmin
    const links = renderLinks()
    expect(links()).toContain('/available-channels')
    expect(links()).toContain('/monitor')
    expect(links().includes('/admin/channels/monitor')).toBe(isAdmin)
    expect(links()).not.toContain('/admin/channels/pricing')
    expect(links()).not.toContain('/subscriptions')

    app.cachedPublicSettings.channel_monitor_enabled = false
    await nextTick()
    expect(links()).toContain('/available-channels')
    expect(links()).not.toContain('/monitor')
    expect(links()).not.toContain('/admin/channels/monitor')

    app.cachedPublicSettings = { ...defaultSettings, available_channels_enabled: false }
    await nextTick()
    expect(links()).not.toContain('/available-channels')
    expect(links()).toContain('/monitor')
    expect(links().includes('/admin/channels/monitor')).toBe(isAdmin)
  })

  it('keeps one copy of each link in the full admin sidebar', () => {
    auth.isSimpleMode = false
    const links = renderLinks()
    for (const path of ['/available-channels', '/monitor', '/admin/channels/monitor', '/admin/channels/pricing']) {
      expect(links().filter((link) => link === path)).toHaveLength(1)
    }
  })

  it('keeps only the affiliate management group for admins and the personal link for users', async () => {
    auth.isSimpleMode = false
    const wrapper = mount(AppSidebar, { global: { stubs: { RouterLink: RouterLinkStub } } })
    const links = () => wrapper.findAllComponents(RouterLinkStub).map(link => link.props('to'))
    const groups = () => wrapper.findAll('nav button').filter(button => button.text() === 'nav.affiliateManagement')

    expect(links()).not.toContain('/affiliate')
    expect(groups()).toHaveLength(1)
    await groups()[0].trigger('click')
    expect(links().filter(path => String(path).startsWith('/admin/affiliates/'))).toEqual([
      '/admin/affiliates/invites',
      '/admin/affiliates/rebates',
      '/admin/affiliates/transfers'
    ])

    auth.isAdmin = false
    await nextTick()
    expect(groups()).toHaveLength(0)
    expect(links().filter(path => path === '/affiliate')).toHaveLength(1)

    app.cachedPublicSettings.affiliate_enabled = false
    await nextTick()
    expect(links()).not.toContain('/affiliate')
  })
})
