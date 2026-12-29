<template>
  <AppLayout v-if="authStore.isAuthenticated">
    <ModelPlazaContent
      :key="viewerId" :response="data" :loading="loading" :error="loadFailed"
      embedded @refresh="refreshCount++"
    />
  </AppLayout>

  <div v-else class="min-h-screen bg-gray-50 dark:bg-dark-950">
    <PlazaNavBar />
    <main class="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <ModelPlazaContent :response="data" :loading="loading" :error="loadFailed" @refresh="refreshCount++" />
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import PlazaNavBar from '@/components/modelPlaza/PlazaNavBar.vue'
import ModelPlazaContent from '@/components/modelPlaza/ModelPlazaContent.vue'
import { getModelPlaza, type ModelPlazaResponse } from '@/api/modelPlaza'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'

const appStore = useAppStore()
const authStore = useAuthStore()

const data = ref<ModelPlazaResponse | null>(null)
const loading = ref(true)
const loadFailed = ref(false)
const viewerId = computed(() => authStore.isAuthenticated ? authStore.user?.id : undefined)
const refreshCount = ref(0)

onMounted(() => {
  void appStore.fetchPublicSettings()
})

// 分组和个人倍率属于当前账号。换账号时立即清空，并忽略已失效请求的返回值。
watch([viewerId, refreshCount], async ([viewer], [previous], onCleanup) => {
  if (viewer !== previous) data.value = null
  const controller = new AbortController()
  const { signal } = controller
  onCleanup(() => controller.abort())
  loading.value = true
  loadFailed.value = false
  try {
    const response = await getModelPlaza({ signal })
    if (!signal.aborted) data.value = response
  } catch {
    if (signal.aborted) return
    data.value = null
    loadFailed.value = true
  } finally {
    if (!signal.aborted) loading.value = false
  }
}, { immediate: true })
</script>
