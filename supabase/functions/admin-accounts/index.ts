/**
 * 帳號管理 Edge Function(admin-account-management spec)。
 * 先驗證呼叫者 JWT 對應 profiles.role = super_admin,才以 service_role
 * 邀請/刪除 auth.users 與對應 profiles;service_role 只存在於此執行環境
 * (SUPABASE_SERVICE_ROLE_KEY 由 Supabase 平台注入,不進前端/版控)。
 *
 * 邀請信的 redirectTo 必須已列入 Supabase Auth 的 Redirect URLs,
 * 否則 Auth 會拒絕寄信。預設導向正式後台的設定密碼頁。
 */
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { parseInviteGrants } from '../../../packages/shared/src/staffAccess.ts'

const DEFAULT_INVITE_REDIRECT = 'https://huayuan-admin-delta.vercel.app/set-password'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

function isAlreadyRegistered(message: string | undefined): boolean {
  return /already (?:been )?registered|already exists/i.test(message ?? '')
}

function inviteFailureMessage(message: string | undefined): string {
  const text = message ?? ''
  if (/redirect/i.test(text)) return '邀請連結的導向網址尚未加入 Supabase 允許清單'
  if (/rate limit/i.test(text)) return '寄信過於頻繁，請稍後再試'
  return '邀請信寄出失敗，請稍後再試'
}

/** 寄信失敗時清掉尚未寫入 profiles 的 auth 使用者,讓主人事可以重寄。 */
async function deleteOrphanInvite(admin: SupabaseClient, email: string): Promise<void> {
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (error) return
  const user = data.users.find((row) => row.email?.toLowerCase() === email.toLowerCase())
  if (!user) return
  const { data: profile } = await admin
    .from('profiles')
    .select('id')
    .eq('id', user.id)
    .maybeSingle()
  if (profile) return
  await admin.auth.admin.deleteUser(user.id)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' })

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  )

  // 驗證呼叫者:需為有效使用者 JWT,且 profiles 角色為 super_admin
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return json(401, { error: 'unauthorized' })
  const { data: userData, error: userError } = await admin.auth.getUser(token)
  if (userError || !userData.user) return json(401, { error: 'unauthorized' })

  const { data: caller } = await admin
    .from('profiles')
    .select('role')
    .eq('id', userData.user.id)
    .maybeSingle()
  if (caller?.role !== 'super_admin') return json(403, { error: 'forbidden' })

  let payload: { action?: string; email?: string; user_id?: string; grants?: unknown }
  try {
    payload = await req.json()
  } catch {
    return json(400, { error: 'invalid json' })
  }

  if (payload.action === 'create') {
    const email = String(payload.email ?? '').trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json(400, { error: '請填入有效的 Email' })
    }
    // 舊版後台不帶 grants:維持不寫入,沒有列即全部不開放。
    // 新版邀請視窗會帶上每個側欄功能;先驗證再寄信,避免寄出後才發現權限不合法。
    const grantsProvided = Object.prototype.hasOwnProperty.call(payload, 'grants')
    const parsedGrants = grantsProvided ? parseInviteGrants(payload.grants) : null
    if (parsedGrants && !parsedGrants.ok) return json(400, { error: parsedGrants.error })

    const redirectTo = Deno.env.get('ADMIN_INVITE_REDIRECT_URL') || DEFAULT_INVITE_REDIRECT
    const { data: invited, error } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo,
    })
    if (error || !invited.user) {
      if (isAlreadyRegistered(error?.message)) return json(400, { error: '此 Email 已有帳號' })
      // 寄信失敗時使用者可能已建立。沒有 profile 的話刪掉,主人事才能重寄。
      await deleteOrphanInvite(admin, email)
      return json(400, { error: inviteFailureMessage(error?.message) })
    }
    const { error: profileError } = await admin
      .from('profiles')
      .insert({ id: invited.user.id, email, role: 'admin' })
    if (profileError) {
      await admin.auth.admin.deleteUser(invited.user.id)
      return json(400, { error: profileError.message })
    }
    if (parsedGrants?.ok) {
      const { error: grantError } = await admin.from('staff_permissions').insert(
        parsedGrants.grants.map((grant) => ({
          profile_id: invited.user.id,
          feature: grant.feature,
          access: grant.access,
        })),
      )
      if (grantError) {
        await admin.auth.admin.deleteUser(invited.user.id)
        return json(400, { error: '功能權限儲存失敗，邀請已取消，請再試一次' })
      }
    }
    return json(200, { user_id: invited.user.id, grants_saved: parsedGrants?.ok === true })
  }

  if (payload.action === 'delete') {
    const userId = String(payload.user_id ?? '')
    if (!userId) return json(400, { error: 'user_id 為必填' })
    if (userId === userData.user.id) return json(400, { error: '不可刪除自己的帳號' })
    const { data: target } = await admin
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle()
    // 保留既有最高權限帳號:super_admin 不可經此流程刪除
    if (target?.role === 'super_admin') return json(400, { error: '不可刪除 super_admin 帳號' })
    const { error } = await admin.auth.admin.deleteUser(userId) // profiles 由 on delete cascade 移除
    if (error) return json(400, { error: error.message })
    return json(200, { ok: true })
  }

  return json(400, { error: 'unknown action' })
})
