import { createRouter, createWebHistory } from 'vue-router'
import type { AdminFeatureKey } from '@huayuan/shared'
import { useAuthStore } from '../stores/auth'
import AdminLayout from '../components/AdminLayout.vue'
import LoginView from '../views/LoginView.vue'

/** meta.title 同舊站 PAGE_TITLES */
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: LoginView, meta: { public: true } },
    {
      path: '/set-password',
      name: 'set-password',
      component: () => import('../views/SetPasswordView.vue'),
      meta: { public: true, stayWhenAuthed: true },
    },
    {
      path: '/',
      component: AdminLayout,
      children: [
        {
          path: '',
          name: 'dashboard',
          component: () => import('../views/DashboardView.vue'),
          meta: { title: '總覽', feature: 'dashboard' },
        },
        {
          path: 'announcements',
          name: 'announcements',
          component: () => import('../views/AnnouncementsView.vue'),
          meta: { title: '最新公告管理', feature: 'announcements' },
        },
        {
          path: 'courses',
          name: 'courses',
          component: () => import('../views/CoursesView.vue'),
          meta: { title: '課程管理', feature: 'courses' },
        },
        {
          path: 'registrations',
          name: 'registrations',
          component: () => import('../views/RegistrationsView.vue'),
          meta: { title: '報名資料', feature: 'registrations' },
        },
        {
          path: 'questions',
          name: 'questions',
          component: () => import('../views/QuestionsView.vue'),
          meta: { title: '問題提問', feature: 'questions' },
        },
        {
          path: 'videos',
          name: 'videos',
          component: () => import('../views/VideosView.vue'),
          meta: { title: '法師說法管理', feature: 'videos' },
        },
        {
          path: 'documents',
          name: 'documents',
          component: () => import('../views/DocumentsView.vue'),
          meta: { title: '佛法文檔管理', feature: 'documents' },
        },
        {
          path: 'sutras',
          name: 'sutras',
          component: () => import('../views/SutrasView.vue'),
          meta: { title: '經文管理', feature: 'sutras' },
        },
        {
          path: 'site-copy',
          name: 'site-copy',
          component: () => import('../views/SiteCopyView.vue'),
          meta: { title: '網站文案', feature: 'site-copy' },
        },
        {
          path: 'about',
          name: 'about',
          component: () => import('../views/AboutView.vue'),
          meta: { title: '關於我們', feature: 'about' },
        },
        {
          path: 'contact',
          name: 'contact',
          component: () => import('../views/ContactView.vue'),
          meta: { title: '聯絡與交通', feature: 'contact' },
        },
        {
          path: 'accounts',
          name: 'accounts',
          component: () => import('../views/AccountsView.vue'),
          meta: { title: '帳號管理', superAdminOnly: true },
        },
        {
          path: 'no-access',
          name: 'no-access',
          component: () => import('../views/NoAccessView.vue'),
          meta: { title: '尚未開放' },
        },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

/**
 * 路由守衛:未登入(或無 profile)一律導向登入。
 * 帳號管理僅主人事。其餘功能依 staff_permissions:不開放則擋下直接網址。
 */
router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.init()
  if (to.meta.public) {
    if (!auth.isAuthed || to.meta.stayWhenAuthed) return true
    return { name: auth.firstAllowedRoute() ?? 'no-access' }
  }
  if (!auth.isAuthed) return '/login'

  const feature = to.meta.feature as AdminFeatureKey | undefined
  const blocked =
    (to.meta.superAdminOnly && !auth.isSuperAdmin) ||
    (feature !== undefined && !auth.canRead(feature))
  if (!blocked && to.name !== 'no-access') return true

  const next = auth.firstAllowedRoute()
  if (next && next !== to.name) return { name: next }
  if (to.name === 'no-access') return true
  return { name: 'no-access' }
})
