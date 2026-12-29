<template>
  <article class="min-w-0 rounded-2xl border border-gray-200 bg-white px-5 shadow-sm transition-colors hover:border-primary-400 dark:border-dark-700 dark:bg-dark-800 dark:hover:border-primary-600">
    <div class="flex items-start gap-3 pt-5">
      <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-gray-50 text-gray-900 dark:border-dark-600 dark:bg-dark-900 dark:text-white">
        <PlatformIcon :platform="model.platform as GroupPlatform" size="lg" />
      </div>
      <div class="min-w-0 flex-1">
        <h3 class="[overflow-wrap:anywhere] text-base font-semibold leading-6 text-gray-900 dark:text-white">{{ title }}</h3>
        <button
          type="button"
          class="mt-0.5 inline-flex max-w-full items-center gap-1.5 rounded font-mono text-xs text-gray-500 transition-colors hover:text-primary-600 focus-visible:ring-2 focus-visible:ring-primary-500 dark:text-dark-300 dark:hover:text-primary-300"
          :aria-label="t('modelPlaza.table.copyModelId', { model: model.name })"
          :title="t('modelPlaza.table.copyModelId', { model: model.name })"
          @click="copyToClipboard(model.name)"
        >
          <span class="truncate">{{ model.name }}</span>
          <Icon name="copy" size="xs" class="shrink-0" />
        </button>
      </div>
      <span v-if="fast && model.pricing" class="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
        <Icon name="bolt" size="xs" />×{{ model.pricing.fast_multiplier }}
      </span>
    </div>

    <template v-if="model.pricing">
      <table class="my-4 w-full table-fixed text-right text-sm tabular-nums">
        <thead class="text-xs text-gray-500 dark:text-dark-300">
          <tr>
            <th class="text-left">{{ t('modelPlaza.context') }}</th>
            <th>{{ t('modelPlaza.table.input') }}</th>
            <th>{{ t('modelPlaza.table.output') }}</th>
          </tr>
        </thead>
        <tbody class="font-medium text-gray-900 dark:text-white">
          <tr v-for="{ label, prices } in rows" :key="label">
            <td class="text-left font-normal text-gray-500 dark:text-dark-300">{{ label }}</td>
            <td>{{ price(prices.input_price) }}</td>
            <td>{{ price(prices.output_price) }}</td>
          </tr>
        </tbody>
      </table>
      <button
        type="button" :aria-expanded="expanded"
        class="flex w-full items-center gap-2 border-t border-gray-100 py-3.5 text-sm text-gray-600 transition-colors hover:text-primary-600 dark:border-dark-700 dark:text-dark-200 dark:hover:text-primary-300"
        @click="expanded = !expanded"
      >
        <Icon name="eye" size="sm" />
        {{ t(expanded ? 'modelPlaza.collapse' : 'modelPlaza.details') }}
        <Icon name="chevronDown" size="sm" class="ml-auto transition-transform" :class="{ 'rotate-180': expanded }" />
      </button>
      <div v-if="expanded" class="space-y-3 pb-4 text-xs text-gray-600 dark:text-dark-300">
        <div v-for="{ label, prices } in rows" :key="label" class="rounded-xl bg-gray-50 px-3 py-2 dark:bg-dark-900/60">
          <p class="mb-1 text-xs font-semibold text-gray-900 dark:text-white">{{ label }} · {{ t('modelPlaza.unit') }}</p>
          <dl>
            <template v-for="field in fields" :key="field.key">
              <div v-if="prices[field.key] != null" class="flex items-center justify-between gap-2 py-0.5">
                <dt>{{ t('availableChannels.pricing.' + field.label) }}</dt>
                <dd class="font-medium tabular-nums">{{ price(prices[field.key]) }}</dd>
              </div>
            </template>
          </dl>
        </div>
        <p v-if="rows.length > 1">{{ t(model.long_context_basis === 'marginal' ? 'modelPlaza.table.tierHintMarginal' : 'modelPlaza.table.tierHint') }}</p>
        <p v-if="efforts.length">{{ t('availableChannels.reasoning') }} · {{ efforts.join(' / ') }}</p>
        <p v-for="p in model.time_pricing?.periods" :key="p.start_time">
          {{ model.time_pricing?.timezone }} {{ model.time_pricing?.weekdays_only ? t('modelPlaza.table.timePricingWeekdays') : '' }}
          {{ p.start_time }} – {{ p.end_time }} ×{{ p.multiplier }}
        </p>
      </div>
    </template>
    <p v-else class="py-8 text-sm text-gray-500 dark:text-dark-300">
      {{ t(fast ? 'availableChannels.fastUnavailable' : 'modelPlaza.detail.noPricing') }}
    </p>
  </article>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PlazaModel } from '@/api/modelPlaza'
import PlatformIcon from '@/components/common/PlatformIcon.vue'
import Icon from '@/components/icons/Icon.vue'
import { useClipboard } from '@/composables/useClipboard'
import type { GroupPlatform } from '@/types'
import { formatPriceNumber, resolveIntervalPrices } from '@/utils/pricing'
import { tierLabel } from './plazaPricing'

const props = defineProps<{ model: PlazaModel; rate: number; fast: boolean }>()
const { t } = useI18n()
const { copyToClipboard } = useClipboard()
const expanded = ref(false)
const title = computed(() => props.model.name
  .replace(/^gpt-(\d+(?:\.\d+)?)-([a-z])([a-z]*)$/i, (_, version, first, rest) =>
    `GPT-${version} ${first.toUpperCase()}${rest}`)
  .replace(/^codex-auto-review$/, 'Codex Auto Review'))
const rows = computed(() => {
  const base = props.model.pricing
  if (!base) return []
  if (!base.intervals.length) return [{ label: t('availableChannels.flat'), prices: base }]
  return base.intervals.map(iv => ({ label: tierLabel(iv), prices: resolveIntervalPrices(iv, base) }))
})
const fields = computed(() => {
  const duration = rows.value.some(({ prices }) => prices.cache_write_1h_price != null || prices.cache_write_12h_price != null)
  const short = props.model.platform === 'openai' ? 'cacheWrite30mPrice' : 'cacheWrite5mPrice'
  return [
    { key: 'input_price', label: 'inputPrice' },
    { key: 'output_price', label: 'outputPrice' },
    { key: 'cache_read_price', label: 'cacheReadPrice' },
    { key: 'cache_write_price', label: duration ? short : 'cacheWritePrice' },
    { key: 'cache_write_1h_price', label: 'cacheWrite1hPrice' },
    { key: 'cache_write_12h_price', label: 'cacheWrite12hPrice' }
  ] as const
})
const efforts = computed(() => Object.entries(props.model.pricing?.reasoning_effort_multipliers ?? {})
  .filter(([, rate]) => rate !== 1).map(([level, rate]) => `${level} ×${rate}`))

function price(value: number | null | undefined) {
  return value == null ? '—' : formatPriceNumber(value * props.rate * 1_000_000, 2)
}
</script>

<style scoped>
th, td { overflow-wrap: anywhere; }
th { font-weight: 500; padding-bottom: 4px; }
td { padding: 4px 0; }
</style>
