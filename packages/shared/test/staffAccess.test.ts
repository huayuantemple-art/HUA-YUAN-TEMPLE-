import { describe, expect, it } from 'vitest'
import {
  ADMIN_FEATURES,
  canReadFeature,
  canWriteFeature,
  resolveFeatureAccess,
  type FeatureGrant,
} from '../src/staffAccess'

const viewCourses: FeatureGrant[] = [{ feature: 'courses', access: 'view' }]

describe('ADMIN_FEATURES', () => {
  it('涵蓋可指派的選單,且不含帳號管理', () => {
    expect(ADMIN_FEATURES.map((feature) => feature.label)).toEqual([
      '總覽',
      '最新公告',
      '課程管理',
      '報名資料',
      '問題提問',
      '法師說法',
      '佛法文檔',
      '經文管理',
      '網站文案',
      '關於我們',
      '聯絡與交通',
    ])
    expect(ADMIN_FEATURES.some((feature) => feature.label.includes('帳號'))).toBe(false)
    expect(new Set(ADMIN_FEATURES.map((feature) => feature.key)).size).toBe(ADMIN_FEATURES.length)
  })
})

describe('resolveFeatureAccess', () => {
  it('主人事一律可編輯', () => {
    expect(resolveFeatureAccess('super_admin', [], 'registrations')).toBe('edit')
    expect(resolveFeatureAccess('super_admin', viewCourses, 'courses')).toBe('edit')
  })

  it('副人事未設定視為不開放,且只看該功能', () => {
    expect(resolveFeatureAccess('admin', [], 'courses')).toBe('none')
    expect(resolveFeatureAccess('admin', viewCourses, 'courses')).toBe('view')
    expect(resolveFeatureAccess('admin', viewCourses, 'about')).toBe('none')
  })

  it('沒有角色時不採用授權列', () => {
    expect(resolveFeatureAccess(null, [{ feature: 'courses', access: 'edit' }], 'courses')).toBe(
      'none',
    )
    expect(resolveFeatureAccess(undefined, viewCourses, 'courses')).toBe('none')
  })
})

describe('canReadFeature / canWriteFeature', () => {
  it('可以使用可讀可寫', () => {
    const grants: FeatureGrant[] = [{ feature: 'announcements', access: 'edit' }]
    expect(canReadFeature('admin', grants, 'announcements')).toBe(true)
    expect(canWriteFeature('admin', grants, 'announcements')).toBe(true)
  })

  it('只能瀏覽可讀不可寫', () => {
    expect(canReadFeature('admin', viewCourses, 'courses')).toBe(true)
    expect(canWriteFeature('admin', viewCourses, 'courses')).toBe(false)
  })

  it('不開放不可讀也不可寫', () => {
    const grants: FeatureGrant[] = [{ feature: 'videos', access: 'none' }]
    expect(canReadFeature('admin', grants, 'videos')).toBe(false)
    expect(canWriteFeature('admin', grants, 'videos')).toBe(false)
  })

  it('主人事可讀可寫', () => {
    expect(canReadFeature('super_admin', [], 'contact')).toBe(true)
    expect(canWriteFeature('super_admin', [], 'contact')).toBe(true)
  })
})
