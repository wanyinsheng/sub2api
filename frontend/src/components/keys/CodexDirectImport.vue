<template>
  <section class="space-y-3 rounded-xl border border-primary-200 bg-primary-50/50 p-4 text-sm dark:border-primary-800 dark:bg-primary-900/10">
    <h4 class="font-semibold text-gray-900 dark:text-white">{{ t('keys.directCodex.title') }}</h4>
    <p v-if="!picker" class="text-gray-600 dark:text-gray-300">{{ t('keys.directCodex.unsupported') }}</p>
    <template v-else>
      <div v-if="plan" class="space-y-2 break-all">
        <p>{{ t('keys.directCodex.target', { provider: plan.provider, model: plan.model }) }}</p>
        <code class="block text-xs">{{ plan.endpoint }}</code>
        <p>{{ t(plan.updating ? 'keys.directCodex.update' : 'keys.directCodex.add') }}</p>
        <p class="text-xs text-amber-800 dark:text-amber-300">{{ t('keys.directCodex.plaintext') }}</p>
        <label class="flex items-center gap-2 text-xs">
          <input v-model="remember" type="checkbox" :disabled="busy" />
          {{ t('keys.directCodex.remember') }}
        </label>
      </div>
      <div v-else class="space-y-1 text-xs text-gray-600 dark:text-gray-300">
        <p>{{ t('keys.directCodex.help') }}</p>
        <code class="block">~/.codex/config.toml</code>
        <code class="block">%USERPROFILE%\.codex\config.toml</code>
      </div>
      <p v-if="error" role="alert" class="text-xs text-red-600 dark:text-red-400">{{ t('keys.directCodex.' + error) }}</p>
      <div class="flex flex-wrap gap-2">
        <button v-if="plan" type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="save">
          {{ t('keys.directCodex.save') }}
        </button>
        <button v-else-if="saved" type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="preview(saved)">
          {{ t('keys.directCodex.reuse') }}
        </button>
        <button type="button" class="btn btn-sm" :class="plan || saved ? 'btn-secondary' : 'btn-primary'" :disabled="busy" @click="preview()">
          {{ t('keys.directCodex.choose') }}
        </button>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { del, get, set } from 'idb-keyval'
import { useAppStore } from '@/stores/app'
import { type CodexHandle as Handle, planCodexImport, readCodexConfig, saveCodexConfig } from '@/utils/codexDirectImport'

const props = defineProps<{ apiKey: string; baseUrl: string }>()
const emit = defineEmits<{ done: []; busy: [value: boolean] }>()
const { t } = useI18n()
const appStore = useAppStore()
const picker = (window as Window & { showOpenFilePicker?: () => Promise<Handle[]> }).showOpenFilePicker
const storageKey = 'syncora:codex-config-handle'
const saved = shallowRef<Handle>()
const remember = ref(false)
const busy = ref(false)
const error = ref('')
const plan = shallowRef<ReturnType<typeof planCodexImport>>()
let selected: Handle

onMounted(async () => {
  if (!picker || !window.indexedDB) return
  saved.value = await get<Handle>(storageKey).catch(() => undefined)
})

function setBusy(value: boolean) {
  busy.value = value
  emit('busy', value)
}

async function preview(previous?: Handle) {
  if (!picker || busy.value) return
  setBusy(true)
  error.value = ''
  plan.value = undefined
  try {
    const handle = previous ?? (await picker.call(window))[0]
    if (handle.name !== 'config.toml') {
      error.value = 'wrongFile'
      return
    }
    if (previous && await handle.requestPermission({ mode: 'readwrite' }) !== 'granted') {
      error.value = 'permission'
      return
    }
    const source = await readCodexConfig(handle)
    selected = handle
    remember.value = !!previous
    try {
      plan.value = planCodexImport(source, props.baseUrl, props.apiKey)
    } catch {
      error.value = 'invalid'
    }
  } catch (e) {
    if ((e as DOMException).name !== 'AbortError') error.value = 'permission'
  } finally {
    setBusy(false)
  }
}

async function save() {
  if (!plan.value || busy.value) return
  setBusy(true)
  try {
    if (!await saveCodexConfig(selected, plan.value)) {
      error.value = 'changed'
      plan.value = undefined
      return
    }
    if (remember.value || saved.value) {
      try {
        if (remember.value) await set(storageKey, selected)
        else await del(storageKey)
      } catch {
        appStore.showError(t('keys.directCodex.storage'))
      }
    }
    appStore.showSuccess(t('keys.directCodex.success'))
    emit('done')
  } catch {
    error.value = 'writeFailed'
  } finally {
    setBusy(false)
  }
}
</script>
