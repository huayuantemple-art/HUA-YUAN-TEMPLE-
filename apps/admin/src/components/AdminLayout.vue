<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ADMIN_FEATURES, type AdminFeatureKey } from '@huayuan/shared'
import { SITE_URL } from '../lib/site'
import { useAuthStore } from '../stores/auth'
import { useDataStore } from '../stores/data'
import logoUrl from '../assets/huayuan-logo.png'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const data = useDataStore()

const NAV_ICONS: Record<AdminFeatureKey, string> = {
  dashboard: '▦',
  announcements: '✦',
  courses: '✎',
  registrations: '✓',
  questions: '?',
  videos: '▷',
  documents: '▤',
  sutras: '經',
  'site-copy': '✎',
  about: '⌂',
  contact: '⌖',
}

const contentNav = computed(() =>
  ADMIN_FEATURES.filter((feature) => feature.group === 'content' && auth.canRead(feature.key)),
)
const settingsNav = computed(() =>
  ADMIN_FEATURES.filter((feature) => feature.group === 'settings' && auth.canRead(feature.key)),
)

const pageTitle = computed(() => (route.meta.title as string) ?? '')

// 手機版側欄抽屜:桌機無作用(漢堡按鈕以 CSS 隱藏)
const navOpen = ref(false)
function go(name: string) {
  navOpen.value = false
  void router.push({ name })
}
// 換頁時自動收起(含瀏覽器上一頁)
watch(
  () => route.name,
  () => {
    navOpen.value = false
  },
)

// 同舊站 setDate():YYYY.MM.DD 週X
const p2 = (n: number) => String(n).padStart(2, '0')
const d = new Date()
const today = `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())} 週${
  ['日', '一', '二', '三', '四', '五', '六'][d.getDay()]
}`

onMounted(() => {
  if (!data.loaded) void data.loadAll()
})

// session 失效/他分頁登出 → 回登入頁
watch(
  () => auth.isAuthed,
  (authed) => {
    if (!authed) void router.push('/login')
  },
)

async function doLogout() {
  await auth.logout()
}
</script>

<template>
  <div class="layout">
    <div class="nav-backdrop" :class="{ show: navOpen }" @click="navOpen = false"></div>
    <aside class="sidebar" :class="{ 'nav-open': navOpen }">
      <div class="s-head">
        <img class="s-logo" :src="logoUrl" alt="華圓覺苑 logo" />
        <div>
          <div class="s-title">華圓覺苑</div>
          <div class="s-sub">管理後台</div>
        </div>
      </div>
      <nav class="s-nav">
        <template v-if="contentNav.length">
          <div class="nav-group">內容管理</div>
          <div
            v-for="item in contentNav"
            :key="item.key"
            class="nav-item"
            :class="{ active: route.name === item.key }"
            @click="go(item.key)"
          >
            <span class="nav-icon">{{ NAV_ICONS[item.key] }}</span>
            {{ item.label }}
          </div>
        </template>
        <template v-if="settingsNav.length">
          <div class="nav-group" style="margin-top: 8px">網站設定</div>
          <div
            v-for="item in settingsNav"
            :key="item.key"
            class="nav-item"
            :class="{ active: route.name === item.key }"
            @click="go(item.key)"
          >
            <span class="nav-icon">{{ NAV_ICONS[item.key] }}</span>
            {{ item.label }}
          </div>
        </template>
        <!-- 帳號管理僅主人事(super_admin)可見,不可指派給副人事 -->
        <template v-if="auth.isSuperAdmin">
          <div class="nav-group" style="margin-top: 8px">系統</div>
          <div
            class="nav-item"
            :class="{ active: route.name === 'accounts' }"
            @click="go('accounts')"
          >
            <span class="nav-icon">⚙</span>
            帳號管理
          </div>
        </template>
      </nav>
      <div class="s-foot">
        <div class="s-avatar">師</div>
        <div style="flex: 1; min-width: 0">
          <div class="s-name">管理員</div>
          <div class="s-email">{{ auth.session?.user.email ?? '—' }}</div>
        </div>
        <span class="logout" @click="doLogout">登出</span>
      </div>
    </aside>

    <div class="main">
      <header class="topbar">
        <div class="topbar-l">
          <button class="nav-toggle" aria-label="開啟選單" @click="navOpen = true">☰</button>
          <div class="page-title">{{ pageTitle }}</div>
        </div>
        <div class="topbar-r">
          <a :href="SITE_URL" target="_blank" class="preview-btn">↗ 預覽前台</a>
          <div class="text-muted" style="font-size: 13px">{{ today }}</div>
        </div>
      </header>
      <div class="content">
        <router-view />
      </div>
    </div>
  </div>
</template>
