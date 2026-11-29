<script setup lang="ts">
import { computed } from 'vue'
import {
  ADMIN_FEATURES,
  FEATURE_ACCESS_OPTIONS,
  isFeatureAccess,
  type AdminFeatureKey,
  type FeatureAccess,
} from '@huayuan/shared'

defineProps<{
  draft: Record<AdminFeatureKey, FeatureAccess>
  disabled?: boolean
}>()

const emit = defineEmits<{
  change: [feature: AdminFeatureKey, access: FeatureAccess]
}>()

// 分組、名稱、順序與側欄的內容管理 / 網站設定一致。帳號管理不在 ADMIN_FEATURES。
const groups = computed(() => [
  {
    label: '內容管理',
    features: ADMIN_FEATURES.filter((feature) => feature.group === 'content'),
  },
  {
    label: '網站設定',
    features: ADMIN_FEATURES.filter((feature) => feature.group === 'settings'),
  },
])

function onChange(feature: AdminFeatureKey, event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (!isFeatureAccess(value)) return
  emit('change', feature, value)
}
</script>

<template>
  <div
    v-for="(group, index) in groups"
    :key="group.label"
    :class="{ 'perm-group-follow': index > 0 }"
  >
    <div class="sec-title mb-2">{{ group.label }}</div>
    <div v-for="feature in group.features" :key="feature.key" class="perm-row">
      <span class="perm-label">{{ feature.label }}</span>
      <select
        class="inp perm-select"
        :disabled="disabled"
        :value="draft[feature.key]"
        @change="onChange(feature.key, $event)"
      >
        <option v-for="option in FEATURE_ACCESS_OPTIONS" :key="option.value" :value="option.value">
          {{ option.label }}
        </option>
      </select>
    </div>
  </div>
</template>

<style scoped>
.perm-group-follow {
  margin-top: 18px;
}
.perm-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid #f0ece3;
}
.perm-label {
  font-size: 14px;
}
.perm-select {
  width: 132px;
  flex-shrink: 0;
}
</style>
