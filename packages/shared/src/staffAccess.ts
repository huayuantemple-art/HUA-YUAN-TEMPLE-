/**
 * 後台功能權限(主人事 / 副人事)。
 * 角色仍是 profiles.role:super_admin=主人事、admin=副人事。
 * 帳號管理不在此清單,僅主人事可用,不可指派給副人事。
 */

export const FEATURE_ACCESS_OPTIONS = [
  { value: 'edit', label: '可以使用' },
  { value: 'view', label: '只能瀏覽' },
  { value: 'none', label: '不開放' },
] as const

export type FeatureAccess = (typeof FEATURE_ACCESS_OPTIONS)[number]['value']

export const ADMIN_FEATURES = [
  { key: 'dashboard', label: '總覽', group: 'content' },
  { key: 'announcements', label: '最新公告', group: 'content' },
  { key: 'courses', label: '課程管理', group: 'content' },
  { key: 'registrations', label: '報名資料', group: 'content' },
  { key: 'questions', label: '問題提問', group: 'content' },
  { key: 'videos', label: '法師說法', group: 'content' },
  { key: 'documents', label: '佛法文檔', group: 'content' },
  { key: 'sutras', label: '經文管理', group: 'content' },
  { key: 'site-copy', label: '網站文案', group: 'settings' },
  { key: 'about', label: '關於我們', group: 'settings' },
  { key: 'contact', label: '聯絡與交通', group: 'settings' },
] as const

export type AdminFeatureKey = (typeof ADMIN_FEATURES)[number]['key']
export type AdminFeatureGroup = (typeof ADMIN_FEATURES)[number]['group']

export interface FeatureGrant {
  feature: string
  access: FeatureAccess
}

const FEATURE_KEYS = new Set<string>(ADMIN_FEATURES.map((feature) => feature.key))
const ACCESS_VALUES = new Set<string>(FEATURE_ACCESS_OPTIONS.map((option) => option.value))

export function isAdminFeatureKey(value: string): value is AdminFeatureKey {
  return FEATURE_KEYS.has(value)
}

export function isFeatureAccess(value: string): value is FeatureAccess {
  return ACCESS_VALUES.has(value)
}

/** 未設定的功能視為不開放。主人事不受清單限制,一律可編輯。 */
export function resolveFeatureAccess(
  role: 'super_admin' | 'admin' | null | undefined,
  grants: readonly FeatureGrant[],
  feature: AdminFeatureKey,
): FeatureAccess {
  if (role === 'super_admin') return 'edit'
  if (role !== 'admin') return 'none'
  const grant = grants.find((row) => row.feature === feature)
  return grant && isFeatureAccess(grant.access) ? grant.access : 'none'
}

export function canReadFeature(
  role: 'super_admin' | 'admin' | null | undefined,
  grants: readonly FeatureGrant[],
  feature: AdminFeatureKey,
): boolean {
  const access = resolveFeatureAccess(role, grants, feature)
  return access === 'edit' || access === 'view'
}

export function canWriteFeature(
  role: 'super_admin' | 'admin' | null | undefined,
  grants: readonly FeatureGrant[],
  feature: AdminFeatureKey,
): boolean {
  return resolveFeatureAccess(role, grants, feature) === 'edit'
}

export interface InviteGrant {
  feature: AdminFeatureKey
  access: FeatureAccess
}

export type InviteGrantsResult = { ok: true; grants: InviteGrant[] } | { ok: false; error: string }

/**
 * 邀請當下的功能授權。未列出的功能視為不開放。
 * 帳號管理等非清單項目會被拒絕,不可指派給副人事。
 * 沒有帶入(undefined)時,每個可指派功能都是不開放。
 */
export function parseInviteGrants(input: unknown): InviteGrantsResult {
  if (input === undefined) {
    return {
      ok: true,
      grants: ADMIN_FEATURES.map((feature) => ({ feature: feature.key, access: 'none' })),
    }
  }
  if (!Array.isArray(input)) return { ok: false, error: '功能權限格式不正確' }

  const chosen = new Map<AdminFeatureKey, FeatureAccess>()
  for (const item of input) {
    if (!item || typeof item !== 'object') return { ok: false, error: '功能權限格式不正確' }
    const record = item as { feature?: unknown; access?: unknown }
    const feature = typeof record.feature === 'string' ? record.feature : ''
    const access = typeof record.access === 'string' ? record.access : ''
    if (!isAdminFeatureKey(feature)) return { ok: false, error: '含有不可指派的功能' }
    if (!isFeatureAccess(access)) {
      return { ok: false, error: '功能權限只能是可以使用、只能瀏覽或不開放' }
    }
    if (chosen.has(feature)) return { ok: false, error: '功能權限重複' }
    chosen.set(feature, access)
  }

  return {
    ok: true,
    grants: ADMIN_FEATURES.map((feature) => ({
      feature: feature.key,
      access: chosen.get(feature.key) ?? 'none',
    })),
  }
}
