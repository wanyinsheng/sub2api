<template>
  <div class="space-y-5">
    <!-- 页头(独立形态下展示标题;后台形态 AppHeader 已有页面标题) -->
    <div v-if="!embedded">
      <h1 class="text-2xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-3xl">{{ t('modelPlaza.title') }}</h1>
      <p class="mt-1.5 text-sm text-gray-500 dark:text-dark-400">{{ t('modelPlaza.description') }}</p>
    </div>

    <!-- 全局价格说明(管理员配置,Markdown) -->
    <div
      v-if="descriptionHtml"
      class="plaza-description rounded-2xl border border-gray-100 bg-white px-5 py-4 text-sm shadow-card dark:border-dark-700/50 dark:bg-dark-800/50"
      v-html="descriptionHtml"
    ></div>

    <!-- 未登录提示 -->
    <p
      v-if="!embedded"
      class="flex items-center gap-1.5 text-xs text-gray-400 dark:text-dark-500"
    >
      <Icon name="infoCircle" size="xs" class="h-3.5 w-3.5" />
      {{ t('modelPlaza.anonymousHint') }}
    </p>

    <!-- 加载/错误/空 -->
    <div v-if="loading" role="status" class="flex min-h-[240px] items-center justify-center">
      <span class="sr-only">{{ t('modelPlaza.loading') }}</span>
      <div class="h-8 w-8 animate-spin rounded-full border-2 border-primary-600/25 border-t-primary-600 dark:border-primary-400/25 dark:border-t-primary-400"></div>
    </div>
    <div
      v-else-if="error || !groupOptions.length"
      class="flex min-h-[240px] flex-col items-center justify-center gap-4 text-center text-sm"
    >
      <p :role="error ? 'alert' : 'status'" :class="error ? 'text-red-600 dark:text-red-300' : 'text-gray-500 dark:text-dark-300'">
        {{ t(error ? 'modelPlaza.loadFailed' : 'modelPlaza.empty') }}
      </p>
      <button type="button" class="btn btn-secondary" @click="emit('refresh')">
        <Icon name="refresh" size="sm" aria-hidden="true" />
        {{ t('modelPlaza.reload') }}
      </button>
    </div>
    <template v-else>
      <p
        v-if="previewOnly"
        class="flex items-start gap-2 text-sm text-gray-600 dark:text-dark-300"
      >
        <Icon name="infoCircle" size="sm" class="mt-0.5 shrink-0 text-primary-600 dark:text-primary-400" aria-hidden="true" />
        {{ t('modelPlaza.previewHint') }}
      </p>
      <!-- 筛选区:平台 → 分组 → 倍率 -->
      <PlazaFilterBar
        :platforms="platforms"
        :groups="groupOptions"
        :rates="rates"
        :platform="selectedPlatform"
        :group-id="selectedGroupId"
        :rate="selectedRate"
        :search="searchQuery"
        @update:platform="selectedPlatform = $event"
        @update:group-id="selectedGroupId = $event"
        @update:rate="selectedRate = $event"
        @update:search="searchQuery = $event"
      >
        <div class="flex w-full flex-wrap items-center justify-between gap-3 sm:ml-auto sm:w-auto">
          <div v-if="hasFast" class="plaza-switch" role="group" :aria-label="t('availableChannels.serviceTier')">
            <button type="button" :aria-pressed="!fast" @click="fast = false">{{ t('availableChannels.standard') }}</button>
            <button type="button" :aria-pressed="fast" @click="fast = true">
              <Icon name="bolt" size="xs" /> Fast
            </button>
          </div>
          <div class="plaza-switch">
            <button
              v-for="mode in (['cards', 'compare'] as const)" :key="mode" type="button"
              :aria-pressed="view === mode" :aria-label="t('modelPlaza.' + mode)"
              :title="t('modelPlaza.' + mode)" @click="view = mode"
            >
              <Icon v-if="mode === 'cards'" name="grid" size="sm" />
              <svg v-else class="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                <rect x="2" y="3" width="16" height="14" rx="2" />
                <path d="M2 8h16M2 12.5h16M8 8v9" />
              </svg>
            </button>
          </div>
          <button
            type="button" class="btn btn-secondary h-10 w-10 !p-0"
            :aria-label="t('modelPlaza.reload')" :title="t('modelPlaza.reload')"
            @click="emit('refresh')"
          >
            <Icon name="refresh" size="sm" aria-hidden="true" />
          </button>
        </div>
      </PlazaFilterBar>

      <!-- 分组分节的模型清单(默认按生效倍率升序) -->
      <div v-if="filteredGroups.length > 0" class="space-y-5">
        <PlazaGroupSection v-for="g in filteredGroups" :key="g.id" :group="g" :cards="view === 'cards'" :fast="fast" />
      </div>
      <div
        v-else
        class="rounded-2xl border border-dashed border-gray-300 px-5 py-12 text-center text-sm text-gray-500 dark:border-dark-600 dark:text-dark-400"
      >
        {{ t('modelPlaza.noSearchResult') }}
        <button class="ml-2 text-primary-600 dark:text-primary-300" type="button" @click="resetFilters">
          {{ t('modelPlaza.reset') }}
        </button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import Icon from '@/components/icons/Icon.vue'
import { hasFastPrice } from './plazaPricing'
import PlazaFilterBar from './PlazaFilterBar.vue'
import PlazaGroupSection from './PlazaGroupSection.vue'
import type { ModelPlazaGroup, ModelPlazaResponse } from '@/api/modelPlaza'

const props = defineProps<{
  response: ModelPlazaResponse | null
  loading: boolean
  error?: boolean
  /** 后台内嵌形态(AppLayout 内):隐藏页头。 */
  embedded?: boolean
}>()

const emit = defineEmits<{ refresh: [] }>()
const { t } = useI18n()

const selectedPlatform = ref<string>('all')
const selectedGroupId = ref<number | 'all'>('all')
const selectedRate = ref<number | 'all'>('all')
const searchQuery = ref('')

const view = ref<'cards' | 'compare'>('cards')
const fast = ref(false)
const previewOnly = computed(() => props.response?.groups.length === 0 && !!props.response.public_preview_groups?.length)
const displayGroups = computed(() =>
  (previewOnly.value ? props.response?.public_preview_groups : props.response?.groups) ?? []
)
const hasFast = computed(() => displayGroups.value.some(g => g.models.some(hasFastPrice)))
watch(hasFast, enabled => { if (!enabled) fast.value = false })

function resetDimensions() {
  selectedPlatform.value = 'all'
  selectedGroupId.value = 'all'
  selectedRate.value = 'all'
}

function resetFilters() {
  resetDimensions()
  searchQuery.value = ''
}

const descriptionHtml = computed(() => {
  const md = props.response?.description?.trim()
  if (!md) return ''
  return DOMPurify.sanitize(marked.parse(md) as string)
})

/** 生效倍率 = 用户专属倍率 ?? 分组默认倍率。 */
function effectiveRate(g: ModelPlazaGroup): number {
  return g.user_rate_multiplier ?? g.rate_multiplier
}

const platforms = computed(() =>
  [...new Set(displayGroups.value.map((g) => g.platform).filter(Boolean))].sort()
)

const groupOptions = computed(() =>
  displayGroups.value.map((g) => ({
    id: g.id,
    name: g.name,
    platform: g.platform,
    rate: effectiveRate(g)
  }))
)

/** 全量生效倍率;当前组合下不可用的项由 FilterBar 置灰而非隐藏。 */
const rates = computed(() =>
  [...new Set(displayGroups.value.map(effectiveRate))].sort((a, b) => a - b)
)

// 分组权限或倍率刷新后，原筛选组合可能失效。保留搜索词以及仍有效的筛选。
watch(displayGroups, (groups) => {
  if (!groups.some(matchesFilters)) resetDimensions()
})

function matchesFilters(group: ModelPlazaGroup) {
  return (selectedPlatform.value === 'all' || selectedPlatform.value === group.platform) &&
    (selectedGroupId.value === 'all' || selectedGroupId.value === group.id) &&
    (selectedRate.value === 'all' || selectedRate.value === effectiveRate(group))
}

const filteredGroups = computed(() => {
  let groups = displayGroups.value.filter(matchesFilters)
  // 模型名搜索:分组内只留命中的模型,整组无命中则隐藏该分组。
  const normalize = (s: string) => s.toLowerCase().replace(/[\s_-]+/g, '')
  const q = normalize(searchQuery.value)
  if (q) {
    groups = groups
      .map((g) => ({ ...g, models: g.models.filter((m) => normalize(m.name).includes(q)) }))
      .filter((g) => g.models.length > 0)
  }
  // 专属倍率会改变生效值,不能只依赖后端按默认倍率的排序。
  return [...groups].sort(
    (a, b) => effectiveRate(a) - effectiveRate(b) || a.name.localeCompare(b.name)
  )
})
</script>

<style scoped>
.plaza-switch {
  @apply inline-flex rounded-xl border border-gray-200 bg-white p-1 dark:border-dark-700 dark:bg-dark-800;
}
.plaza-switch button {
  @apply flex items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-sm font-medium text-gray-500 transition-colors hover:text-primary-600 dark:text-dark-300 dark:hover:text-primary-300;
}
.plaza-switch button[aria-pressed="true"] {
  @apply bg-primary-50 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300;
}

.plaza-description {
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.plaza-description :deep(h1),
.plaza-description :deep(h2),
.plaza-description :deep(h3) {
  @apply mb-2 mt-3 font-semibold text-gray-900 first:mt-0 dark:text-white;
}

.plaza-description :deep(p) {
  @apply mb-2 text-gray-700 last:mb-0 dark:text-dark-200;
}

.plaza-description :deep(a) {
  @apply text-primary-600 underline underline-offset-4 hover:text-primary-700 dark:text-primary-300;
}

.plaza-description :deep(ul) {
  @apply mb-2 list-disc pl-5;
}

.plaza-description :deep(ol) {
  @apply mb-2 list-decimal pl-5;
}

.plaza-description :deep(li) {
  @apply mb-0.5 text-gray-700 dark:text-dark-200;
}

.plaza-description :deep(code) {
  @apply rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs dark:bg-dark-800;
}

.plaza-description :deep(blockquote) {
  @apply my-2 border-l-4 border-gray-300 pl-3 text-gray-600 dark:border-dark-600 dark:text-dark-300;
}
</style>
