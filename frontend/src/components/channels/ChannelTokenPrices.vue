<template>
  <p v-if="!active" class="p-8 text-center text-sm text-gray-500 dark:text-gray-400">
    {{ t('modelPlaza.noSearchResult') }}
  </p>
  <template v-else>
    <div class="space-y-2 border-b border-gray-100 px-4 py-3 dark:border-dark-700">
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
        <select
          v-if="groups.length > 1"
          v-model="selected"
          class="input min-w-0 max-w-full sm:w-auto"
          :aria-label="t('availableChannels.columns.groups')"
        >
          <option v-for="item in groups" :key="item.key" :value="item.key">
            {{ groupLabel(item) }}
          </option>
        </select>
        <h2 v-else class="min-w-0 break-words text-sm font-semibold text-gray-900 dark:text-white">{{ groupLabel(active) }}</h2>
        <div
          v-if="hasFast"
          class="inline-flex shrink-0 rounded-lg bg-gray-100 p-1 dark:bg-dark-700"
          role="group"
          :aria-label="t('availableChannels.serviceTier')"
        >
          <button
            v-for="tier in (['standard', 'fast'] as const)"
            :key="tier"
            type="button"
            :aria-pressed="serviceTier === tier"
            class="rounded-md px-3 py-1 text-sm font-medium"
            :class="serviceTier === tier ? 'bg-white text-primary-600 shadow-sm dark:bg-dark-800 dark:text-primary-400' : 'text-gray-600 dark:text-dark-300'"
            @click="serviceTier = tier"
          >{{ t(`availableChannels.${tier}`) }}</button>
        </div>
        <span class="text-xs font-medium text-primary-700 dark:text-primary-300">
          {{ t(userRate != null ? 'availableChannels.personalRate' : 'availableChannels.groupRate') }}
          <s v-if="userRate != null && rate !== active.group.rate_multiplier" class="mr-1 text-gray-400">
            ×{{ active.group.rate_multiplier }}
          </s>
          ×{{ rate }}
        </span>
        <span class="text-xs text-gray-500 sm:ml-auto dark:text-gray-400">
          {{ t(serviceTier === 'fast' ? 'availableChannels.fastPriceUnit' : 'availableChannels.priceUnit') }}
        </span>
      </div>
      <p v-if="active.description && missingFast" class="whitespace-pre-line break-words text-sm text-gray-600 dark:text-dark-300">
        {{ active.description }}
      </p>
      <p v-if="ratesUnavailable" class="text-xs text-amber-700 dark:text-amber-300">
        {{ t('availableChannels.ratesUnavailable') }}
      </p>
      <p v-if="hasPeakRate(active.group)" class="text-xs text-amber-700 dark:text-amber-300">
        {{ t('availableChannels.peakNote', { window: formatPeakRateWindow(active.group, timezone) }) }}
      </p>
    </div>
    <div class="table-wrapper min-h-0">
      <table class="!block w-full tabular-nums lg:!table" :aria-label="t('availableChannels.title')">
        <thead class="sticky top-0 z-10 hidden lg:table-header-group">
          <tr>
            <th scope="col">{{ t('modelPlaza.table.model') }}</th>
            <th scope="col">{{ t('availableChannels.context') }}</th>
            <th v-for="col in columns" :key="col.key" scope="col" class="!text-right">
              {{ t(col.label) }}
            </th>
          </tr>
        </thead>
        <tbody class="block lg:table-row-group">
          <tr
            v-for="row in rows"
            :key="row.key"
            class="grid grid-cols-2 border-b border-gray-200 bg-white dark:border-dark-700 dark:bg-dark-800 lg:table-row lg:hover:bg-gray-50 dark:lg:hover:bg-dark-700"
          >
            <td class="col-span-2 !py-3">
              <div class="flex flex-wrap items-center gap-2">
                <div class="break-all font-medium text-gray-900 dark:text-white">{{ row.name }}</div>
                <span v-if="serviceTier === 'fast'" class="text-xs font-medium text-primary-700 dark:text-primary-300">
                  {{ row.fastRate == null ? t('availableChannels.fastUnavailable') : `Fast ×${row.fastRate}` }}
                </span>
              </div>
              <div v-if="row.efforts.length" class="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {{ t('availableChannels.reasoning') }} {{ row.efforts.join(' · ') }}
              </div>
            </td>
            <td class="col-span-2 !py-2">
              <span class="mr-2 text-xs text-gray-500 lg:hidden">{{ t('availableChannels.context') }}</span>
              {{ row.context }}
            </td>
            <td v-for="col in columns" :key="col.key" class="min-w-0 break-words !py-2 lg:text-right">
              <div class="text-xs text-gray-500 dark:text-gray-400 lg:hidden">{{ t(col.label) }}</div>
              <span :data-price="col.key" class="font-medium">{{ perMillion(row.prices[col.key], row.fastRate) }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </template>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { UserAvailableGroup, UserPricingInterval, UserSupportedModel, UserSupportedModelPricing } from '@/api/channels'
import { formatScaled, resolveIntervalPrices } from '@/utils/pricing'
import { formatPeakRateWindow, hasPeakRate } from '@/utils/peak-rate'
import { platformLabel } from '@/utils/platformColors'

interface PriceGroup {
  key: string
  channel: string
  description: string
  platform: string
  group: UserAvailableGroup
  models: UserSupportedModel[]
}

interface PriceRow {
  key: string
  name: string
  efforts: string[]
  context: string
  prices: UserPricingInterval | UserSupportedModelPricing
  fastRate: number | null
}

const props = defineProps<{
  groups: PriceGroup[]
  userGroupRates: Record<number, number>
  ratesUnavailable: boolean
  timezone: string
}>()

const { t } = useI18n()
const serviceTier = ref<'standard' | 'fast'>('standard')
const selectedKey = ref<string>()
const active = computed(() => props.groups.find(item => item.key === selectedKey.value) ?? props.groups[0])
const selected = computed({
  get: () => active.value?.key,
  set: key => { selectedKey.value = key },
})
const userRate = computed(() => active.value && props.userGroupRates[active.value.group.id])
const rate = computed(() => userRate.value ?? active.value.group.rate_multiplier)

function groupLabel(item: PriceGroup) {
  const label = [platformLabel(item.platform), item.group.name]
  if (props.groups.some(other => other.channel !== item.channel)) label.unshift(item.channel)
  return label.join(' · ')
}

function perMillion(value: number | null | undefined, fastRate: number | null) {
  const tierRate = serviceTier.value === 'fast' ? fastRate : 1
  if (value == null || tierRate == null) return '—'
  return formatScaled(value * rate.value * tierRate, 1_000_000)
}

function rangeLabel(interval: UserPricingInterval) {
  const { min_tokens: min, max_tokens: max, tier_label: label } = interval
  const lower = min.toLocaleString('en-US')
  const upper = max?.toLocaleString('en-US')
  const range = max == null ? `> ${lower}` : min === 0 ? `≤ ${upper}` : `(${lower}, ${upper}]`
  return label ? `${label} · ${range}` : range
}

const columns = computed(() => {
  const hasDuration = (key: 'cache_write_1h_price' | 'cache_write_12h_price') =>
    active.value?.models.some(({ pricing }) =>
      pricing?.[key] != null || pricing?.intervals.some(iv => iv[key] != null))
  const shortWrite = active.value?.platform === 'openai'
    ? 'availableChannels.pricing.cacheWrite30mPrice'
    : 'availableChannels.pricing.cacheWrite5mPrice'
  const oneHour = hasDuration('cache_write_1h_price')
  const twelveHours = hasDuration('cache_write_12h_price')
  return [
    { key: 'input_price', label: 'availableChannels.pricing.inputPrice' },
    { key: 'output_price', label: 'availableChannels.pricing.outputPrice' },
    { key: 'cache_read_price', label: 'availableChannels.pricing.cacheReadPrice' },
    { key: 'cache_write_price', label: oneHour || twelveHours ? shortWrite : 'availableChannels.pricing.cacheWritePrice' },
    ...(oneHour ? [{ key: 'cache_write_1h_price' as const, label: 'availableChannels.pricing.cacheWrite1hPrice' }] : []),
    ...(twelveHours ? [{ key: 'cache_write_12h_price' as const, label: 'availableChannels.pricing.cacheWrite12hPrice' }] : []),
  ] as const
})

const rows = computed(() => (active.value?.models ?? []).flatMap<PriceRow>(model => {
  const base = model.pricing
  if (!base) return []
  const efforts = Object.entries(base.reasoning_effort_multipliers ?? {})
    .filter(([, multiplier]) => multiplier !== 1)
    .map(([effort, multiplier]) => `${effort} ×${multiplier}`)
  const fast = base.fast_multiplier
  const fastRate = fast != null && Number.isFinite(fast) && fast > 0 ? fast : null
  const shared = { name: model.name, efforts, fastRate }
  if (active.value.group.long_context_pricing_enabled === false) {
    const [first] = base.intervals
    return [{
      ...shared, key: model.name, context: t('availableChannels.flat'),
      prices: first ? resolveIntervalPrices(first, base) : base,
    }]
  }
  const intervals = [...base.intervals].sort((a, b) => a.min_tokens - b.min_tokens)
  const tiers = intervals.map((iv, index) => ({
    ...shared, key: `${model.name}:${index}`,
    context: rangeLabel(iv), prices: resolveIntervalPrices(iv, base),
  })).filter(row => columns.value.some(col => row.prices[col.key] != null))
  // A complete set of intervals already includes the base tier.
  const complete = intervals.length > 0 && intervals[0].min_tokens === 0 &&
    intervals[intervals.length - 1].max_tokens == null &&
    intervals.every((iv, i) => i === 0 || iv.min_tokens === intervals[i - 1].max_tokens)
  if (complete || !columns.value.some(col => base[col.key] != null)) return tiers
  return [{
    ...shared, key: `${model.name}:base`,
    context: t(intervals.length ? 'availableChannels.base' : 'availableChannels.flat'), prices: base,
  }, ...tiers]
}))

const hasFast = computed(() => rows.value.some(row => row.fastRate != null))
const missingFast = computed(() => rows.value.some(row => row.fastRate == null))
watch(hasFast, enabled => {
  if (!enabled) serviceTier.value = 'standard'
})
</script>
