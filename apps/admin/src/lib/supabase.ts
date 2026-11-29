import { createSupabaseClient } from '@huayuan/shared'

/**
 * Supabase client:僅用於 Auth 與 profiles(資料讀寫走 lib/api.ts)。
 * 邀請信在另一個瀏覽器打開,不支援 PKCE,所以固定 implicit,才能從網址片段建立設定密碼的 session。
 */
export const supabase = createSupabaseClient(
  {
    url: import.meta.env.VITE_SUPABASE_URL,
    anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  },
  {
    auth: {
      flowType: 'implicit',
      detectSessionInUrl: true,
    },
  },
)
