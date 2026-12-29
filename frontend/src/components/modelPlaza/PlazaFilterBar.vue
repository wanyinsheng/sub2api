<template>
  <div class="flex min-w-0 flex-wrap items-center gap-2.5">
    <div class="relative w-full sm:min-w-[13rem] sm:max-w-sm sm:flex-1">
      <Icon
        name="search"
        size="sm"
        aria-hidden="true"
        class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-dark-400"
      />
      <input
        ref="searchInput"
        type="text"
        inputmode="search"
        :value="search"
        :aria-label="t('modelPlaza.filters.modelLabel')"
        :placeholder="t('modelPlaza.filters.searchPlaceholder')"
        class="input h-10 py-0 pl-9 pr-10"
        @input="emit('update:search', ($event.target as HTMLInputElement).value)"
        @keydown.esc="search && clearSearch()"
      />
      <button
        v-if="search"
        type="button"
        :aria-label="t('common.clear')"
        class="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 focus-visible:ring-2 focus-visible:ring-primary-500 dark:text-dark-400 dark:hover:bg-dark-700 dark:hover:text-white"
        @click="clearSearch"
      >
        <Icon name="x" size="sm" aria-hidden="true" />
      </button>
    </div>

    <div v-if="platforms.length > 1 || groups.length > 1 || rates.length > 1" class="flex w-full min-w-0 gap-2 sm:w-auto">
      <Select
        v-if="platforms.length > 1"
        class="plaza-select sm:w-36"
        :aria-label="t('modelPlaza.filters.platformLabel')"
        :model-value="platform"
        :options="platformOptions"
        @update:model-value="emit('update:platform', $event as string)"
      >
        <template #selected="{ option }">
          {{ platform === 'all' ? t('modelPlaza.filters.platformLabel') : option?.label }}
        </template>
      </Select>
      <Select
        v-if="groups.length > 1"
        class="plaza-select sm:w-40"
        :aria-label="t('modelPlaza.filters.groupLabel')"
        :model-value="groupId"
        :options="groupOptions"
        @update:model-value="emit('update:groupId', $event as number | 'all')"
      >
        <template #selected="{ option }">
          {{ groupId === 'all' ? t('modelPlaza.filters.groupLabel') : option?.label }}
        </template>
      </Select>
      <Select
        v-if="rates.length > 1"
        class="plaza-select sm:w-28"
        :aria-label="t('modelPlaza.filters.rateLabel')"
        :model-value="rate"
        :options="rateOptions"
        @update:model-value="emit('update:rate', $event as number | 'all')"
      >
        <template #selected="{ option }">
          {{ rate === 'all' ? t('modelPlaza.filters.rateLabel') : option?.label }}
        </template>
      </Select>
    </div>

    <div v-if="$slots.default" class="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Icon from '@/components/icons/Icon.vue'
import Select from '@/components/common/Select.vue'
import { platformLabel } from '@/utils/platformColors'

const props = defineProps<{
  /** 数据中出现的平台(去重排序后)。 */
  platforms: string[]
  /** 全量分组(含平台与生效倍率),三个维度的置灰联动由此推导。 */
  groups: Array<{ id: number; name: string; platform: string; rate: number }>
  /** 全量生效倍率去重升序。 */
  rates: number[]
  platform: string
  groupId: number | 'all'
  rate: number | 'all'
  /** 模型名搜索词(纯前端过滤)。 */
  search: string
}>()

const emit = defineEmits<{
  'update:platform': [value: string]
  'update:groupId': [value: number | 'all']
  'update:rate': [value: number | 'all']
  'update:search': [value: string]
}>()

const { t } = useI18n()

/**
 * 三个维度互为约束(faceted):某选项可点 ⟺ 在「其他两维」当前选择下仍有分组命中。
 * 「全部」永远可点,作为解除本维约束的出口;可点项组合恒有结果,无需选择修正。
 */
function platformEnabled(p: string): boolean {
  return props.groups.some(
    (g) =>
      g.platform === p &&
      (props.groupId === 'all' || g.id === props.groupId) &&
      (props.rate === 'all' || g.rate === props.rate)
  )
}

function groupEnabled(g: { platform: string; rate: number }): boolean {
  return (
    (props.platform === 'all' || g.platform === props.platform) &&
    (props.rate === 'all' || g.rate === props.rate)
  )
}

function rateEnabled(r: number): boolean {
  return props.groups.some(
    (g) =>
      g.rate === r &&
      (props.platform === 'all' || g.platform === props.platform) &&
      (props.groupId === 'all' || g.id === props.groupId)
  )
}

const searchInput = ref<HTMLInputElement | null>(null)

function clearSearch() {
  emit('update:search', '')
  searchInput.value?.focus()
}

const allOption = computed(() => ({ value: 'all', label: t('modelPlaza.filters.all') }))
const platformOptions = computed(() => [
  allOption.value,
  ...props.platforms.map(p => ({ value: p, label: platformLabel(p), disabled: !platformEnabled(p) }))
])
const groupOptions = computed(() => [
  allOption.value,
  ...props.groups.map(g => ({ value: g.id, label: g.name, disabled: !groupEnabled(g) }))
])
const rateOptions = computed(() => [
  allOption.value,
  ...props.rates.map(r => ({ value: r, label: `×${r}`, disabled: !rateEnabled(r) }))
])
</script>

<style scoped>
.plaza-select {
  @apply min-w-0 flex-1 sm:flex-none;
}

.plaza-select :deep(.select-trigger) {
  @apply h-10 gap-1 px-2.5 py-0;
}

.plaza-select :deep(.select-icon svg) {
  @apply h-4 w-4;
}
</style>
