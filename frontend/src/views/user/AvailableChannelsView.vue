<template>
  <AppLayout>
    <TablePageLayout>
      <template #filters>
        <div class="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div class="flex flex-1 flex-wrap items-center gap-3">
            <div v-if="priceGroups.length" class="inline-flex rounded-lg bg-gray-100 p-1 dark:bg-dark-700">
              <button
                v-for="mode in (['prices', 'channels'] as const)"
                :key="mode"
                type="button"
                :aria-pressed="view === mode"
                class="rounded-md px-3 py-1.5 text-sm font-medium"
                :class="view === mode ? 'bg-white text-primary-600 shadow-sm dark:bg-dark-800 dark:text-primary-400' : 'text-gray-500 dark:text-dark-300'"
                @click="view = mode"
              >{{ t(`availableChannels.${mode}`) }}</button>
            </div>
            <div class="relative w-full sm:w-80">
              <Icon
                name="search"
                size="md"
                class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500"
              />
              <input
                v-model="searchQuery"
                type="text"
                :placeholder="t('availableChannels.searchPlaceholder')"
                class="input pl-10"
              />
            </div>
          </div>

          <div class="flex w-full flex-shrink-0 flex-wrap items-center justify-end gap-3 lg:w-auto">
            <button
              @click="loadChannels"
              :disabled="loading"
              class="btn btn-secondary"
              :title="t('common.refresh', 'Refresh')"
            >
              <Icon name="refresh" size="md" :class="loading ? 'animate-spin' : ''" />
            </button>
          </div>
        </div>
      </template>

      <template #table>
        <ChannelTokenPrices
          v-if="priceGroups.length && view === 'prices'"
          :groups="filteredPriceGroups"
          :user-group-rates="userGroupRates"
          :rates-unavailable="ratesUnavailable"
          :timezone="serverTimezoneLabel(appStore.cachedPublicSettings?.server_utc_offset)"
        />
        <AvailableChannelsTable
          v-else
          :columns="columnLabels"
          :rows="filteredChannels"
          :loading="loading"
          :user-group-rates="userGroupRates"
          pricing-key-prefix="availableChannels.pricing"
          :no-pricing-label="t('availableChannels.noPricing')"
          :no-models-label="t('availableChannels.noModels')"
          :empty-label="t('availableChannels.empty')"
        />
      </template>
    </TablePageLayout>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppLayout from '@/components/layout/AppLayout.vue'
import TablePageLayout from '@/components/layout/TablePageLayout.vue'
import Icon from '@/components/icons/Icon.vue'
import AvailableChannelsTable from '@/components/channels/AvailableChannelsTable.vue'
import ChannelTokenPrices from '@/components/channels/ChannelTokenPrices.vue'
import { BILLING_MODE_TOKEN } from '@/constants/channel'
import { serverTimezoneLabel } from '@/utils/peak-rate'
import userChannelsAPI, { type UserAvailableChannel, type UserSupportedModel } from '@/api/channels'
import userGroupsAPI from '@/api/groups'
import { useAppStore } from '@/stores/app'
import { extractApiErrorMessage } from '@/utils/apiError'

const { t } = useI18n()
const appStore = useAppStore()

const channels = ref<UserAvailableChannel[]>([])
const userGroupRates = ref<Record<number, number>>({})
const loading = ref(false)
const searchQuery = ref('')
const view = ref<'prices' | 'channels'>('prices')
const ratesUnavailable = ref(false)

const tokenFields = ['input_price', 'output_price', 'cache_read_price', 'cache_write_price', 'cache_write_1h_price', 'cache_write_12h_price'] as const

// With long-context billing disabled the billing service looks up an interval
// for one token. If none matches, it uses the model's base prices.
function firstTierOnly(model: UserSupportedModel): UserSupportedModel {
  const pricing = model.pricing
  if (!pricing?.intervals.length) return model
  const first = pricing.intervals.find(iv => iv.min_tokens < 1 && (iv.max_tokens == null || iv.max_tokens >= 1))
  return { ...model, pricing: { ...pricing, intervals: first ? [first] : [] } }
}

const priceGroups = computed(() => channels.value.flatMap(channel =>
  channel.platforms.flatMap(section => {
    const tokenModels = section.supported_models.filter(model => model.pricing?.billing_mode === BILLING_MODE_TOKEN)
    const priced = (models: UserSupportedModel[]) => models.filter(({ pricing }) =>
      pricing && tokenFields.some(key => pricing[key] != null || pricing.intervals.some(tier => tier[key] != null)))
    const tiered = priced(tokenModels)
    if (!tiered.length) return []
    const flat = section.groups.some(group => group.long_context_pricing_enabled === false)
      ? priced(tiered.map(firstTierOnly)) : []
    return section.groups.flatMap(group => {
      const models = group.long_context_pricing_enabled === false ? flat : tiered
      if (!models.length) return []
      return [{
        key: `${channel.name}:${section.platform}:${group.id}`,
        group, models, channel: channel.name, description: channel.description, platform: section.platform,
      }]
    })
  })
))

const filteredPriceGroups = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) return priceGroups.value
  return priceGroups.value.flatMap(item => {
    if ([item.channel, item.description, item.platform, item.group.name].some(s => s?.toLowerCase().includes(query))) return [item]
    const models = item.models.filter(m => m.name.toLowerCase().includes(query))
    return models.length ? [{ ...item, models }] : []
  })
})

const columnLabels = computed(() => ({
  name: t('availableChannels.columns.name'),
  description: t('availableChannels.columns.description'),
  platform: t('availableChannels.columns.platform'),
  groups: t('availableChannels.columns.groups'),
  supportedModels: t('availableChannels.columns.supportedModels'),
}))

/**
 * 搜索过滤：
 * - 命中渠道名/描述 → 整个渠道（所有 platforms）都保留
 * - 否则按 platform/group/model 维度在 sections 里过滤，保留有匹配的 section
 * - 所有 sections 都不匹配时，渠道本身被过滤掉
 */
const filteredChannels = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return channels.value
  return channels.value
    .map((ch) => {
      const nameHit = ch.name.toLowerCase().includes(q)
      const descHit = (ch.description || '').toLowerCase().includes(q)
      if (nameHit || descHit) return ch
      const matchingSections = ch.platforms.filter(
        (p) =>
          p.platform.toLowerCase().includes(q) ||
          p.groups.some((g) => g.name.toLowerCase().includes(q)) ||
          p.supported_models.some((m) => m.name.toLowerCase().includes(q)),
      )
      if (matchingSections.length === 0) return null
      return { ...ch, platforms: matchingSections }
    })
    .filter((ch): ch is UserAvailableChannel => ch !== null)
})

async function loadChannels() {
  loading.value = true
  let ratesFailed = false
  try {
    // 专属倍率加载失败时展示分组倍率，并在价格表注明。
    const [list, rates] = await Promise.all([
      userChannelsAPI.getAvailable(),
      userGroupsAPI.getUserGroupRates().catch((err: unknown) => {
        ratesFailed = true
        console.error('Failed to load user group rates:', err)
        return {} as Record<number, number>
      }),
    ])
    channels.value = list
    userGroupRates.value = rates
    ratesUnavailable.value = ratesFailed
  } catch (err: unknown) {
    appStore.showError(extractApiErrorMessage(err, t('common.error')))
  } finally {
    loading.value = false
  }
}

onMounted(loadChannels)
</script>
