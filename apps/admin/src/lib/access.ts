import { computed, type ComputedRef } from 'vue'
import type { DataTableColumns } from 'naive-ui'
import type { AdminFeatureKey } from '@huayuan/shared'
import { useAuthStore } from '../stores/auth'

/** 目前登入者是否可寫入此功能(主人事恆為 true) */
export function useCanWrite(feature: AdminFeatureKey): ComputedRef<boolean> {
  const auth = useAuthStore()
  return computed(() => auth.canWrite(feature))
}

/** 瀏覽模式不顯示列表上的新增/編輯/刪除欄 */
export function columnsForAccess<Row>(
  columns: DataTableColumns<Row>,
  canWrite: boolean,
): DataTableColumns<Row> {
  if (canWrite) return columns
  return columns.filter((column) => !('key' in column) || column.key !== 'actions')
}
