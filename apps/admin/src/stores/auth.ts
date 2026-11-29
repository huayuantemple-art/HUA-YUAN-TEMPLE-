import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { Session } from '@supabase/supabase-js'
import {
  ADMIN_FEATURES,
  canReadFeature,
  canWriteFeature,
  isFeatureAccess,
  type AdminFeatureKey,
  type FeatureGrant,
  type Profile,
} from '@huayuan/shared'
import { supabase } from '../lib/supabase'

/**
 * 登入狀態與角色(admin-console / admin-account-management spec)。
 * 「登入但無 profiles 紀錄」視為無權限,直接登出(database-security 1.7 防呆)。
 */
export const useAuthStore = defineStore('auth', () => {
  const session = ref<Session | null>(null)
  const profile = ref<Profile | null>(null)
  const grants = ref<FeatureGrant[]>([])
  const loginError = ref('')
  let initPromise: Promise<void> | null = null

  const isAuthed = computed(() => session.value !== null && profile.value !== null)
  const isSuperAdmin = computed(() => profile.value?.role === 'super_admin')

  function canRead(feature: AdminFeatureKey): boolean {
    return canReadFeature(profile.value?.role, grants.value, feature)
  }

  function canWrite(feature: AdminFeatureKey): boolean {
    return canWriteFeature(profile.value?.role, grants.value, feature)
  }

  /** 側欄順序中第一個可進入的功能;皆不開放時為 null */
  function firstAllowedRoute(): AdminFeatureKey | null {
    if (!isAuthed.value) return null
    return ADMIN_FEATURES.find((feature) => canRead(feature.key))?.key ?? null
  }

  async function loadGrants(): Promise<void> {
    if (profile.value?.role !== 'admin') {
      grants.value = []
      return
    }
    const { data, error } = await supabase
      .from('staff_permissions')
      .select('feature, access')
      .eq('profile_id', profile.value.id)
    if (error) {
      // 權限表尚未建立(migration 還沒套用)時維持舊行為:副人事仍可使用全部功能。
      // 表已存在後,沒有列才是不開放;其他錯誤則收斂為不開放。
      const message = error.message ?? ''
      const missingTable =
        error.code === 'PGRST205' || error.code === '42P01' || message.includes('staff_permissions')
      if (missingTable) {
        grants.value = ADMIN_FEATURES.map((feature) => ({ feature: feature.key, access: 'edit' }))
        return
      }
      console.error('load staff permissions failed', error)
      grants.value = []
      return
    }
    grants.value = ((data as { feature: string; access: string }[] | null) ?? []).flatMap((row) =>
      isFeatureAccess(row.access) ? [{ feature: row.feature, access: row.access }] : [],
    )
  }

  async function loadProfile(): Promise<void> {
    const uid = session.value?.user.id
    if (!uid) {
      profile.value = null
      grants.value = []
      return
    }
    const { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle()
    profile.value = (data as Profile | null) ?? null
    await loadGrants()
  }

  async function rejectWithoutProfile(): Promise<void> {
    await supabase.auth.signOut()
    session.value = null
    profile.value = null
    grants.value = []
    loginError.value = '此帳號無後台權限。'
  }

  /** 開機:讀既有 session 自動進入(同舊站),並監聽登出事件 */
  function init(): Promise<void> {
    initPromise ??= (async () => {
      const { data } = await supabase.auth.getSession()
      session.value = data.session
      if (session.value) {
        await loadProfile()
        if (!profile.value) await rejectWithoutProfile()
      }
      supabase.auth.onAuthStateChange((event, s) => {
        session.value = s
        if (event === 'SIGNED_OUT') {
          profile.value = null
          grants.value = []
        }
      })
    })()
    return initPromise
  }

  async function login(email: string, password: string): Promise<boolean> {
    loginError.value = ''
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      // 同舊站錯誤訊息
      loginError.value = '帳號或密碼錯誤，請重試。'
      return false
    }
    session.value = data.session
    await loadProfile()
    if (!profile.value) {
      await rejectWithoutProfile()
      return false
    }
    return true
  }

  async function logout(): Promise<void> {
    await supabase.auth.signOut()
    session.value = null
    profile.value = null
    grants.value = []
  }

  return {
    session,
    profile,
    grants,
    loginError,
    isAuthed,
    isSuperAdmin,
    canRead,
    canWrite,
    firstAllowedRoute,
    init,
    login,
    logout,
  }
})
