<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const router = useRouter()
const password = ref('')
const confirm = ref('')
const error = ref('')
const saving = ref(false)

async function save() {
  error.value = ''
  if (password.value.length < 8) {
    error.value = '密碼至少 8 碼。'
    return
  }
  if (password.value !== confirm.value) {
    error.value = '兩次輸入的密碼不相同。'
    return
  }
  if (!auth.session) {
    error.value = '邀請連結無效或已過期。請聯絡主人事重新寄出邀請。'
    return
  }
  saving.value = true
  const { error: updateError } = await supabase.auth.updateUser({ password: password.value })
  saving.value = false
  if (updateError) {
    error.value = '密碼設定失敗，請再試一次。'
    return
  }
  await auth.logout()
  await router.replace({ name: 'login', query: { notice: 'password-set' }, hash: '' })
}
</script>

<template>
  <div id="loginScreen">
    <div class="login-box">
      <div class="login-logo">覺</div>
      <h1>華圓覺苑</h1>
      <p>設定登入密碼</p>
      <template v-if="auth.session">
        <p class="login-note" style="margin-top: 0; margin-bottom: 18px">
          請設定至少 8 碼的密碼。完成後會回到登入頁，用 Email 與這個密碼登入管理後台。
        </p>
        <input
          v-model="password"
          type="password"
          placeholder="新密碼"
          autocomplete="new-password"
        />
        <input
          v-model="confirm"
          type="password"
          placeholder="再輸入一次"
          autocomplete="new-password"
          @keyup.enter="save"
        />
        <button :disabled="saving" @click="save">{{ saving ? '設定中…' : '設定密碼' }}</button>
      </template>
      <template v-else>
        <p class="login-note" style="margin-top: 0">
          邀請連結無效或已過期。請聯絡主人事從帳號管理重新寄出邀請。
        </p>
        <button @click="router.push({ name: 'login' })">回到登入</button>
      </template>
      <div class="login-err">{{ error }}</div>
    </div>
  </div>
</template>
