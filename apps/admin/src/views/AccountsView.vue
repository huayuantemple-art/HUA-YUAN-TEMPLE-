<script setup lang="ts">
import { computed, h, onMounted, reactive, ref } from 'vue'
import { useDialog, type DataTableColumns } from 'naive-ui'
import {
  ADMIN_FEATURES,
  FEATURE_ACCESS_OPTIONS,
  isAdminFeatureKey,
  isFeatureAccess,
  type AdminFeatureKey,
  type FeatureAccess,
  type Profile,
} from '@huayuan/shared'
import AdminDataTable from '../components/AdminDataTable.vue'
import AppDrawer from '../components/AppDrawer.vue'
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
const contentFeatures = computed(() =>
  ADMIN_FEATURES.filter((feature) => feature.group === 'content'),
)
const settingsFeatures = computed(() =>
  ADMIN_FEATURES.filter((feature) => feature.group === 'settings'),
)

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
  openDrawer()
}

/** 建立/刪除一律走 Edge Function(前端不持有 service_role) */
async function invokeAccounts(body: Record<string, string>): Promise<void> {
  const { error } = await supabase.functions.invoke('admin-accounts', { body })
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
}

async function save() {
  const email = form.email.trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    toast('請填入有效的 Email', true)
    return
  }
  if (inviting.value) return
  inviting.value = true
  try {
    await invokeAccounts({ action: 'create', email })
  } catch (error) {
    toast('邀請失敗：' + (error as Error).message, true)
    return
  } finally {
    inviting.value = false
  }
  toast('已寄出邀請信，請設定功能權限')
  closeDrawer()
  await fetchProfiles()
  const created = profiles.value.find((row) => row.email.toLowerCase() === email.toLowerCase())
  if (created) await openPerms(created)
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
  const rows = ADMIN_FEATURES.map((feature) => ({
    profile_id: profileId,
    feature: feature.key,
    access: permDraft[feature.key],
  }))
  const { error } = await supabase.from('staff_permissions').upsert(rows, {
    onConflict: 'profile_id,feature',
  })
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
        主人事可使用全部功能。新增副人事只填
        Email，系統會寄信讓對方自行設定密碼。新帳號預設不開放任何功能，請按「權限」逐項設定。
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
      <template #save>
        <button class="btn btn-gold" :disabled="inviting" @click="save">寄出邀請</button>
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
      <div class="sec-title mb-2">內容管理</div>
      <div
        v-for="feature in contentFeatures"
        :key="feature.key"
        style="
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 8px 0;
          border-bottom: 1px solid #f0ece3;
        "
      >
        <span style="font-size: 14px">{{ feature.label }}</span>
        <select v-model="permDraft[feature.key]" class="inp" style="width: 132px">
          <option
            v-for="option in FEATURE_ACCESS_OPTIONS"
            :key="option.value"
            :value="option.value"
          >
            {{ option.label }}
          </option>
        </select>
      </div>
      <div class="sec-title mb-2" style="margin-top: 18px">網站設定</div>
      <div
        v-for="feature in settingsFeatures"
        :key="feature.key"
        style="
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 8px 0;
          border-bottom: 1px solid #f0ece3;
        "
      >
        <span style="font-size: 14px">{{ feature.label }}</span>
        <select v-model="permDraft[feature.key]" class="inp" style="width: 132px">
          <option
            v-for="option in FEATURE_ACCESS_OPTIONS"
            :key="option.value"
            :value="option.value"
          >
            {{ option.label }}
          </option>
        </select>
      </div>
      <template #save>
        <button class="btn btn-gold" :disabled="permSaving" @click="savePerms">儲存權限</button>
      </template>
    </AppDrawer>
  </div>
</template>
