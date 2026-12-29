<template>
  <details class="mb-3 rounded-lg border border-gray-200 text-xs dark:border-dark-600">
    <summary class="cursor-pointer p-3 font-semibold text-primary-700 dark:text-primary-400">
      {{ t('admin.channels.gpt.title') }}
    </summary>
    <div class="space-y-3 px-3 pb-3">
      <p class="text-gray-500 dark:text-gray-400">{{ t('admin.channels.gpt.basis') }}</p>
      <div class="flex flex-wrap items-center gap-3">
        <label class="flex items-center gap-1">
          {{ t('admin.channels.gpt.factor') }} ×
          <input v-model.number="factor" type="number" min="0.01" step="0.01" class="input !w-20 !py-1 text-xs" />
        </label>
        <select v-model="longContext" class="input !w-auto !py-1 text-xs" :aria-label="t('admin.channels.gpt.context')">
          <option :value="false">≤ {{ limit }} Token</option>
          <option :value="true">&gt; {{ limit }} Token</option>
        </select>
        <label class="flex items-center gap-1"><input v-model="fast" type="checkbox" /> Fast ×2</label>
      </div>
      <p v-if="!valid" class="text-red-600">{{ t('admin.channels.gpt.invalid') }}</p>
      <div v-else class="overflow-x-auto">
        <table class="w-full whitespace-nowrap text-right tabular-nums">
          <thead class="bg-gray-50 text-gray-500 dark:bg-dark-700 dark:text-gray-300">
            <tr>
              <th class="p-2 text-left">{{ t('admin.channels.form.models') }}</th>
              <th v-for="col in columns" :key="col.field" class="p-2">{{ t('admin.channels.form.' + col.label) }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100 dark:divide-dark-600">
            <tr v-for="row in preview" :key="row.model">
              <th scope="row" class="p-2 text-left font-medium">{{ row.model }}</th>
              <td v-for="col in columns" :key="col.field" class="px-2">{{ row.rates[col.field] }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="valid && Number(factor) < 1" class="text-amber-700 dark:text-amber-400">{{ t('admin.channels.gpt.loss') }}</p>
      <p v-if="longContextDisabled" class="text-amber-700 dark:text-amber-400">{{ t('admin.channels.gpt.disabled') }}</p>
      <p class="text-gray-500 dark:text-gray-400">{{ t('admin.channels.gpt.scope') }}</p>
      <p v-if="hasWildcard" class="text-amber-700 dark:text-amber-400">{{ t('admin.channels.gpt.wildcard') }}</p>
      <p v-if="conflict" class="text-red-600">{{ t('admin.channels.gpt.conflict', { models: conflict.join(' / ') }) }}</p>
      <button type="button" class="btn btn-primary btn-sm" :disabled="!valid || !!conflict" @click="entries = draft">
        {{ t('admin.channels.gpt.apply') }}
      </button>
    </div>
  </details>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { applyGptPrices, defaultGptPriceFactor, gptContextLimit, gptPrices } from './gptPricing'
import { findModelConflict, type PricingFormEntry } from './types'

defineProps<{ longContextDisabled: boolean }>()
const entries = defineModel<PricingFormEntry[]>({ required: true })
const { t } = useI18n()
const factor = ref<number | string>(defaultGptPriceFactor)
const longContext = ref(false)
const fast = ref(false)
const limit = gptContextLimit.toLocaleString('en-US')
const columns = [
  { field: 'input_price', label: 'inputPrice' },
  { field: 'output_price', label: 'outputPrice' },
  { field: 'cache_read_price', label: 'cacheReadPrice' },
  { field: 'cache_write_price', label: 'cacheWrite30mPrice' },
  { field: 'cache_write_12h_price', label: 'cacheWrite12hPrice' },
] as const
const valid = computed(() => typeof factor.value === 'number' && Number.isFinite(factor.value) && factor.value >= 0.01)
const preview = computed(() => valid.value ? gptPrices(Number(factor.value), longContext.value, fast.value) : [])
const hasWildcard = computed(() => entries.value.some(entry => entry.models.includes('*')))
const draft = computed(() => valid.value ? applyGptPrices(entries.value, Number(factor.value)) : [])
const conflict = computed(() => findModelConflict(draft.value.flatMap(entry => entry.models)))
</script>
