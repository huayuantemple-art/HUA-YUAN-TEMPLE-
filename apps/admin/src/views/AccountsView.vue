<script setup lang="ts">
import { h, onMounted, reactive, ref } from 'vue'
import { useDialog, type DataTableColumns } from 'naive-ui'
import {
  ADMIN_FEATURES,
  isAdminFeatureKey,
  isFeatureAccess,
  parseInviteGrants,
  type AdminFeatureKey,
  type FeatureAccess,
  type InviteGrant,
  type Profile,
} from '@huayuan/shared'
import AdminDataTable from '../components/AdminDataTable.vue'
import AppDrawer from '../components/AppDrawer.vue'
import FeatureAccessFields from '../components/FeatureAccessFields.vue'
import { useDrawer } from '../composables/useDrawer'
import { supabase } from '../lib/supabase'
import { toast } from '../lib/toast'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const { visible, open, openDrawer, closeDrawer } = useDrawer()
const perms = useDrawer()
const dialog = useDialog()

function blankAccess(): Record<AdminFeatureKey, FeatureAccess> {
  return Object.fromEntries(ADMIN_FEATURES.map((feature) => [feature.key, 'none'])) as Record<
    AdminFeatureKey,
    FeatureAccess
  >
}

const permTarget = ref<Profile | null>(null)
const permDraft = reactive(blankAccess())
const permSaving = ref(false)
const inviteDraft = reactive(blankAccess())

const profiles = ref<Profile[]>([])
const loading = ref(true)

async function fetchProfiles() {
  loading.value = true
  const { data } = await supabase.from('profiles').select('*').order('created_at')
  profiles.value = (data as Profile[] | null) ?? []
  loading.value = false
}

onMounted(fetchProfiles)

const form = reactive({ email: '' })
const inviting = ref(false)

function openNew() {
  form.email = ''
  Object.assign(inviteDraft, blankAccess())
  openDrawer()
}

function setInviteAccess(feature: AdminFeatureKey, access: FeatureAccess) {
  inviteDraft[feature] = access
}

function setPermAccess(feature: AdminFeatureKey, access: FeatureAccess) {
  permDraft[feature] = access
}

type AccountsResult = { user_id?: string; grants_saved?: boolean }

/** 建立/刪除一律走 Edge Function(前端不持有 service_role) */
async function invokeAccounts(body: {
  action: 'create' | 'delete'
  email?: string
  user_id?: string
  grants?: InviteGrant[]
}): Promise<AccountsResult> {
  const { data, error } = await supabase.functions.invoke('admin-accounts', { body })
  if (error) {
    let message = error.message
    try {
      const ctx = (error as { context?: Response }).context
      if (ctx) message = ((await ctx.json()) as { error?: string }).error ?? message
    } catch {
      // 回應非 JSON 時保留原訊息
    }
    throw new Error(message)
  }
  return (data ?? {}) as AccountsResult
}

async function writeGrants(profileId: string, grants: readonly InviteGrant[]) {
  return supabase.from('staff_permissions').upsert(
    grants.map((grant) => ({
      profile_id: profileId,
      feature: grant.feature,
      access: grant.access,
    })),
    { onConflict: 'profile_id,feature' },
  )
}

async function save() {
  const email = form.email.trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    toast('請填入有效的 Email', true)
    return
  }
  if (inviting.value) return
  const parsed = parseInviteGrants(
    ADMIN_FEATURES.map((feature) => ({
      feature: feature.key,
      access: inviteDraft[feature.key],
    })),
  )
  if (!parsed.ok) {
    toast(parsed.error, true)
    return
  }
  inviting.value = true
  try {
    const result = await invokeAccounts({ action: 'create', email, grants: parsed.grants })
    // 已部署的新函式會在建立帳號時寫入權限。尚未更新的函式忽略 grants,
    // 這裡立刻補寫,讓權限在對方設定密碼前就生效。
    if (result.grants_saved !== true) {
      let profileId = result.user_id
      if (!profileId) {
        await fetchProfiles()
        profileId = profiles.value.find(
          (row) => row.email.toLowerCase() === email.toLowerCase(),
        )?.id
      }
      const { error } = profileId
        ? await writeGrants(profileId, parsed.grants)
        : { error: { message: 'missing profile' } }
      if (error) {
        toast('已寄出邀請信，但權限尚未寫入，請按「權限」再儲存一次。', true)
        closeDrawer()
        await fetchProfiles()
        return
      }
    }
    toast('已寄出邀請信，權限已一併儲存')
    closeDrawer()
    await fetchProfiles()
  } catch (error) {
    toast('邀請失敗：' + (error as Error).message, true)
  } finally {
    inviting.value = false
  }
}

async function openPerms(row: Profile) {
  permTarget.value = row
  const next = blankAccess()
  const { data, error } = await supabase
    .from('staff_permissions')
    .select('feature, access')
    .eq('profile_id', row.id)
  if (error) {
    toast('讀取權限失敗：' + error.message, true)
    return
  }
  for (const grant of (data as { feature: string; access: string }[] | null) ?? []) {
    if (isAdminFeatureKey(grant.feature) && isFeatureAccess(grant.access)) {
      next[grant.feature] = grant.access
    }
  }
  Object.assign(permDraft, next)
  perms.openDrawer()
}

async function savePerms() {
  if (!permTarget.value || permSaving.value) return
  const profileId = permTarget.value.id
  permSaving.value = true
  const { error } = await writeGrants(
    profileId,
    ADMIN_FEATURES.map((feature) => ({
      feature: feature.key,
      access: permDraft[feature.key],
    })),
  )
  permSaving.value = false
  if (error) {
    toast('儲存權限失敗：' + error.message, true)
    return
  }
  toast('權限已儲存')
  perms.closeDrawer()
}

function deletable(p: Profile): boolean {
  return p.role !== 'super_admin' && p.id !== auth.profile?.id
}

async function del(p: Profile) {
  dialog.warning({
    title: '確認刪除帳號',
    content: `確定刪除「${p.email}」？此操作無法復原。`,
    positiveText: '刪除',
    negativeText: '取消',
    autoFocus: false,
    positiveButtonProps: { type: 'error', secondary: true },
    negativeButtonProps: { secondary: true },
    async onPositiveClick() {
      try {
        await invokeAccounts({ action: 'delete', user_id: p.id })
      } catch (error) {
        toast('刪除失敗：' + (error as Error).message, true)
        return
      }
      toast('已刪除')
      await fetchProfiles()
    },
  })
}

const columns: DataTableColumns<Profile> = [
  {
    title: 'Email',
    key: 'email',
    ellipsis: { tooltip: true },
  },
  {
    title: '角色',
    key: 'role',
    width: 120,
    render: (row) =>
      h(
        'span',
        { class: ['badge', row.role === 'super_admin' ? 'b-warn' : 'b-draft'] },
        row.role === 'super_admin' ? '主人事' : '副人事',
      ),
  },
  {
    title: '建立時間',
    key: 'created_at',
    width: 130,
    render: (row) =>
      h(
        'span',
        { class: 'text-xs text-muted' },
        row.created_at ? row.created_at.slice(0, 10) : '—',
      ),
  },
  {
    title: '操作',
    key: 'actions',
    width: 150,
    align: 'right',
    render: (row) =>
      deletable(row)
        ? h(
            'span',
            { class: 'inline-flex items-center justify-end gap-[10px] whitespace-nowrap' },
            [
              h(
                'button',
                {
                  type: 'button',
                  class:
                    'edit-link appearance-none border-0 bg-transparent p-0 font-[inherit] leading-[inherit]',
                  onClick: () => openPerms(row),
                },
                '權限',
              ),
              h('span', { class: 'divider' }, '|'),
              h('button', { type: 'button', class: 'btn-del', onClick: () => del(row) }, '刪除'),
            ],
          )
        : h('span', { class: 'text-[13px] text-muted' }, '—'),
  },
]
</script>

<template>
  <div>
    <div class="row-between">
      <div class="text-muted text-sm">
        主人事可使用全部功能。邀請副人事時先設定各項功能權限，再寄出邀請信，對方自行設定密碼。沒有改過的功能預設不開放；已建立的副人事可再按「權限」調整。
      </div>
      <button class="btn btn-dark" @click="openNew">＋ 邀請副人事</button>
    </div>

    <AdminDataTable
      :columns="columns"
      :data="profiles"
      :loading="loading"
      item-label="帳號"
      empty-text="尚無帳號"
    />

    <AppDrawer title="邀請副人事" :visible="visible" :open="open" @close="closeDrawer">
      <div class="fr">
        <label class="lbl">Email</label>
        <input v-model="form.email" class="inp" type="email" placeholder="deputy@example.com" />
      </div>
      <p class="text-muted" style="font-size: 13px; line-height: 1.8">
        不會在這裡設定密碼。對方會收到邀請信，自己設定密碼後，就能用這個 Email 登入後台。
      </p>
      <p class="text-muted" style="font-size: 13px; line-height: 1.8">
        每個功能預設不開放。可以使用可以改資料；只能瀏覽可以看、不能改。帳號管理僅主人事可用，不會出現在這裡。
      </p>
      <FeatureAccessFields :draft="inviteDraft" :disabled="inviting" @change="setInviteAccess" />
      <template #save>
        <button class="btn btn-gold" :disabled="inviting" @click="save">
          {{ inviting ? '寄出中…' : '寄出邀請' }}
        </button>
      </template>
    </AppDrawer>

    <AppDrawer
      :title="permTarget ? `${permTarget.email} 的權限` : '功能權限'"
      :visible="perms.visible.value"
      :open="perms.open.value"
      @close="perms.closeDrawer"
    >
      <p class="text-muted mb-2" style="font-size: 13px; line-height: 1.8">
        可以使用可以改資料；只能瀏覽可以看、不能改；不開放不會出現在選單，直接開啟網址也會被拒絕。帳號管理僅主人事可用。
      </p>
      <FeatureAccessFields :draft="permDraft" :disabled="permSaving" @change="setPermAccess" />
      <template #save>
        <button class="btn btn-gold" :disabled="permSaving" @click="savePerms">儲存權限</button>
      </template>
    </AppDrawer>
  </div>
</template>
