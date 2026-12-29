<template>
  <!-- Custom Home Content: Full Page Mode -->
  <div v-if="hasHomeContent" class="min-h-screen">
    <!-- iframe mode -->
    <iframe
      v-if="isHomeContentUrl"
      :src="homeContent.trim()"
      class="h-screen w-full border-0"
      allowfullscreen
    ></iframe>
    <!-- HTML mode - SECURITY: homeContent is admin-only setting, XSS risk is acceptable -->
    <div v-else v-html="homeContent"></div>
  </div>

  <div
    v-else
    :data-testid="compactHomeEnabled ? 'compact-home' : 'workspace-home'"
    class="flex min-h-screen flex-col bg-[#f8fafc] text-slate-950 dark:bg-[#0b1220] dark:text-slate-50"
  >
    <header class="border-b border-slate-200/80 dark:border-white/10">
      <nav class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
        <div class="flex min-w-0 items-center gap-2.5">
          <img :src="siteLogo || '/logo.svg'" alt="" class="h-9 w-9 shrink-0 rounded-lg object-contain" />
          <span class="truncate text-xl font-semibold tracking-tight">{{ siteName }}</span>
        </div>
        <div class="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1 sm:gap-3">
          <LocaleSwitcher />
          <a
            v-if="docUrl"
            :href="docUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 dark:text-dark-400 dark:hover:bg-dark-800"
            :title="t('home.viewDocs')"
          >
            <Icon name="book" size="md" />
          </a>
          <router-link
            v-if="showModelPlazaEntry"
            to="/model-plaza"
            class="flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-dark-400 dark:hover:bg-dark-800 dark:hover:text-white"
            :title="t('nav.modelPlaza')"
          >
            <Icon name="grid" size="md" />
            <span class="hidden sm:inline">{{ t('nav.modelPlaza') }}</span>
          </router-link>
          <button
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 dark:text-dark-400 dark:hover:bg-dark-800"
            :title="isDark ? t('home.switchToLight') : t('home.switchToDark')"
            @click="toggleTheme"
          >
            <Icon v-if="isDark" name="sun" size="md" />
            <Icon v-else name="moon" size="md" />
          </button>
          <router-link
            :to="isAuthenticated ? dashboardPath : '/login'"
            class="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
          >
            {{ isAuthenticated ? t('home.dashboard') : t('home.login') }}
          </router-link>
        </div>
      </nav>
    </header>

    <main v-if="compactHomeEnabled" class="flex min-w-0 flex-1 items-center justify-center px-4 py-16 sm:px-6">
      <div class="min-w-0 max-w-2xl text-center">
        <img
          :src="siteLogo || '/logo.svg'"
          alt="Logo"
          class="mx-auto mb-6 h-20 w-20 rounded-2xl object-contain"
        />
        <h1 class="[overflow-wrap:anywhere] text-3xl font-bold md:text-4xl">{{ siteName }}</h1>
        <p class="mt-4 whitespace-pre-wrap [overflow-wrap:anywhere] text-base text-gray-600 dark:text-dark-300">{{ siteSubtitle }}</p>
        <router-link
          :to="isAuthenticated ? dashboardPath : '/login'"
          class="mt-8 inline-flex min-h-10 items-center justify-center rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-primary-700"
        >
          {{ isAuthenticated ? t('home.goToDashboard') : t('home.login') }}
        </router-link>
      </div>
    </main>

    <main v-else class="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 pb-12 sm:px-8 lg:pb-20">
      <div class="grid items-center gap-4 py-10 sm:py-14 md:grid-cols-2 lg:py-20">
        <div class="pt-4 text-center md:pt-0 md:text-left">
          <h1 class="text-balance text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
            {{ t('home.workspace') }}
          </h1>
          <p class="mx-auto mt-5 max-w-md whitespace-pre-wrap text-balance text-base leading-8 text-slate-600 [overflow-wrap:anywhere] md:mx-0 lg:text-lg lg:leading-8 dark:text-slate-300">
            {{ siteSubtitle }}
          </p>
          <div class="mt-8 flex flex-wrap items-center justify-center gap-3 md:justify-start">
            <router-link
              :to="primaryAction.to"
              class="inline-flex min-h-12 items-center gap-3 rounded-xl bg-teal-700 px-4 sm:px-6 font-medium text-white shadow-sm transition-colors hover:bg-teal-800 dark:bg-teal-300 dark:text-slate-950 dark:hover:bg-teal-200"
            >
              {{ primaryAction.label }}
              <Icon name="arrowRight" size="md" aria-hidden="true" />
            </router-link>
            <router-link
              :to="isAuthenticated ? '/usage' : '/key-usage'"
              class="inline-flex min-h-12 items-center gap-2 rounded-xl border border-slate-300 px-4 sm:px-5 font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Icon name="chartBar" size="md" aria-hidden="true" />
              {{ t('home.checkUsage') }}
            </router-link>
          </div>
        </div>
        <img
          src="/workspace.svg"
          alt=""
          width="540"
          height="360"
          class="mx-auto w-full max-w-xs sm:max-w-sm md:max-w-none"
        />
      </div>

      <ul class="grid grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 md:grid-cols-3 md:divide-x md:divide-y-0 md:pt-10 dark:divide-white/10 dark:border-white/10">
        <li
          v-for="feature in features"
          :key="feature.id"
          class="py-6 md:px-6 md:py-0 md:first:pl-0 md:last:pr-0 lg:px-10"
        >
          <div class="flex items-center gap-3">
            <Icon :name="feature.icon" size="lg" class="text-teal-700 dark:text-teal-300" aria-hidden="true" />
            <h2 class="text-lg font-semibold">{{ t(`home.${feature.id}.title`) }}</h2>
          </div>
          <p class="mt-2 text-balance text-sm leading-7 text-slate-600 lg:text-base lg:leading-7 dark:text-slate-400">
            {{ t(`home.${feature.id}.description`) }}
          </p>
        </li>
      </ul>
    </main>

    <footer class="border-t border-slate-200 px-5 py-5 text-center text-sm text-slate-500 [overflow-wrap:anywhere] dark:border-white/10 dark:text-slate-400">
      &copy; {{ currentYear }} {{ siteName }}
    </footer>
  </div>
</template>

<script setup lang="ts">
import { customSiteSubtitle, DEFAULT_SITE_NAME } from '@/constants/brand'
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore, useAppStore } from '@/stores'
import LocaleSwitcher from '@/components/common/LocaleSwitcher.vue'
import Icon from '@/components/icons/Icon.vue'
import { sanitizeUrl } from '@/utils/url'
import { FeatureFlags, isFeatureFlagEnabled } from '@/utils/featureFlags'

const { t } = useI18n()

const authStore = useAuthStore()
const appStore = useAppStore()

// Site settings - directly from appStore (already initialized from injected config)
const siteName = computed(() => appStore.cachedPublicSettings?.site_name || appStore.siteName || DEFAULT_SITE_NAME)
const siteLogo = computed(() => sanitizeUrl(appStore.cachedPublicSettings?.site_logo || appStore.siteLogo || '', { allowRelative: true, allowDataUrl: true }))
const siteSubtitle = computed(() =>
  customSiteSubtitle(appStore.cachedPublicSettings?.site_subtitle) || t('home.description')
)
const docUrl = computed(() => sanitizeUrl(appStore.cachedPublicSettings?.doc_url || appStore.docUrl || ''))
const homeContent = computed(() => appStore.cachedPublicSettings?.home_content || '')
const hasHomeContent = computed(() => homeContent.value.trim().length > 0)
const compactHomeEnabled = computed(() => appStore.cachedPublicSettings?.compact_home_enabled === true)
const modelPlazaEnabled = computed(() => isFeatureFlagEnabled(FeatureFlags.modelPlaza))

// Check if homeContent is a URL (for iframe display)
const isHomeContentUrl = computed(() => {
  const content = homeContent.value.trim()
  return content.startsWith('http://') || content.startsWith('https://')
})

// Theme
const isDark = ref(document.documentElement.classList.contains('dark'))

// Auth state
const isAuthenticated = computed(() => authStore.isAuthenticated)
const modelPlazaRequiresAuth = computed(
  () => appStore.cachedPublicSettings?.model_plaza_require_auth === true,
)
const showModelPlazaEntry = computed(
  () => modelPlazaEnabled.value && (isAuthenticated.value || !modelPlazaRequiresAuth.value),
)
const isAdmin = computed(() => authStore.isAdmin)
const dashboardPath = computed(() => isAdmin.value ? '/admin/dashboard' : '/dashboard')
const primaryAction = computed(() => {
  if (isAuthenticated.value) return { to: dashboardPath.value, label: t('home.goToDashboard') }
  if (appStore.cachedPublicSettings?.registration_enabled) {
    return { to: '/register', label: t('auth.createAccount') }
  }
  return { to: '/login', label: t('home.login') }
})

const features = [
  { id: 'keys', icon: 'key' },
  { id: 'codex', icon: 'terminal' },
  { id: 'usage', icon: 'chartBar' },
] as const

// Current year for footer
const currentYear = computed(() => new Date().getFullYear())

// Toggle theme
function toggleTheme() {
  isDark.value = !isDark.value
  document.documentElement.classList.toggle('dark', isDark.value)
  localStorage.setItem('theme', isDark.value ? 'dark' : 'light')
}

// Initialize theme
function initTheme() {
  const savedTheme = localStorage.getItem('theme')
  if (
    savedTheme === 'dark' ||
    (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)
  ) {
    isDark.value = true
    document.documentElement.classList.add('dark')
  }
}

onMounted(() => {
  initTheme()

  // Check auth state
  authStore.checkAuth()

  // Ensure public settings are loaded (will use cache if already loaded from injected config)
  if (!appStore.publicSettingsLoaded) {
    appStore.fetchPublicSettings()
  }
})
</script>
