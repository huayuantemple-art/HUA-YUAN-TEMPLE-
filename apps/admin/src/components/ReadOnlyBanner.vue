<script setup lang="ts">
defineProps<{ show: boolean }>()
</script>

<template>
  <p v-if="show" class="readonly-banner" role="status">
    目前為瀏覽模式，無法新增、修改、刪除、上傳或儲存。
  </p>
</template>

<style scoped>
.readonly-banner {
  margin-bottom: 14px;
  padding: 10px 14px;
  border-radius: 8px;
  background: var(--warn-bg);
  color: var(--warn-c);
  font-size: 13px;
  line-height: 1.7;
}
</style>
