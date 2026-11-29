# admin-account-management

## Purpose

管理員帳號的建立與刪除:由持有 service_role 的 Edge Function 執行,僅 super_admin 可操作。

## Requirements

### Requirement: 帳號管理介面僅限 super_admin

後台 SHALL 提供帳號管理 CRUD 介面,且此介面 MUST 僅對 `super_admin` 角色可見與可用;`admin` 角色 MUST NOT 存取帳號管理功能。

#### Scenario: super_admin 看見帳號管理
- **WHEN** `super_admin` 登入後台
- **THEN** 導覽中出現帳號管理入口

#### Scenario: 一般 admin 看不到帳號管理
- **WHEN** 一般 `admin` 登入後台
- **THEN** 導覽中不出現帳號管理入口,直接存取也被拒絕

### Requirement: 透過 Edge Function 建立與刪除子帳號

建立/刪除 Supabase Auth 帳號 SHALL 透過持有 `service_role` 的 Supabase Edge Function 執行;該函式 MUST 先驗證呼叫者為 `super_admin` 才執行操作。前端 MUST NOT 直接持有或使用 `service_role`。

#### Scenario: super_admin 邀請子帳號
- **WHEN** `super_admin` 在邀請視窗填好 Email,並為每個側欄功能選擇可以使用、只能瀏覽或不開放後寄出邀請
- **THEN** Edge Function 驗證其身分後,以 `service_role` 寄出邀請信,建立 `auth.users` 與對應 `profiles`(role=`admin`),並寫入所選的 `staff_permissions`。主人事不設定初始密碼。對方從信件連結自行設定密碼後,才能用該 Email 與密碼登入後台。未改動的功能為不開放。帳號管理不在可選功能中。

#### Scenario: 邀請當下的權限在對方設定密碼前就生效
- **WHEN** `super_admin` 寄出邀請,且該副人事尚未設定密碼
- **THEN** `staff_permissions` 已有這次選擇的授權,對方之後登入即依此權限使用後台

#### Scenario: 非 super_admin 呼叫 Edge Function 被拒絕
- **WHEN** 非 `super_admin`(或匿名)直接呼叫帳號管理 Edge Function
- **THEN** 函式回傳未授權錯誤,不執行任何帳號操作

#### Scenario: super_admin 刪除子帳號
- **WHEN** `super_admin` 刪除某子帳號
- **THEN** Edge Function 移除該 `auth.users` 與其 `profiles` 紀錄

### Requirement: 主人事設定副人事功能權限

帳號管理 SHALL 讓 `super_admin` 為每個 `admin`、每個可指派功能設定 `edit`(可以使用)、`view`(只能瀏覽)或 `none`(不開放)。邀請副人事時 SHALL 在同一視窗先設定這些權限再寄出邀請,並在建立帳號時寫入 `staff_permissions`;之後仍可從該副人事的權限編輯調整。`super_admin` 列不提供權限編輯。可指派功能的分組、名稱與順序 MUST 與後台側欄的內容管理、網站設定一致,且 MUST NOT 包含帳號管理。後台導覽 MUST 只顯示 `view` 或 `edit` 的功能;直接開啟 `none` 的網址 MUST 被拒絕。`view` MUST 能看資料,且 MUST NOT 提供新增、修改、刪除、上傳或儲存。邀請表單的預設值 MUST 為全部 `none`(不預先建立帳號)。既有 `admin` 在權限表第一次建立時 SHALL 回填為 `edit`,直到主人事改掉。

#### Scenario: 主人事把某功能設成只能瀏覽
- **WHEN** `super_admin` 將某副人事的課程管理設為 `view` 並儲存
- **THEN** 該副人事看得到課程、不能改課程,且資料庫拒絕其寫入

#### Scenario: 不開放的功能不出現也不能直連
- **WHEN** 某副人事的問題提問為 `none`
- **THEN** 側欄沒有問題提問,直接開啟該網址會被導離

### Requirement: 保留既有最高權限帳號

系統 SHALL 沿用資料庫中既有的最高權限帳號,並將其標記為 `super_admin`;帳號管理流程 MUST NOT 破壞或降權此帳號。

#### Scenario: 既有帳號標記為 super_admin
- **WHEN** 遷移完成
- **THEN** 既有最高權限帳號在 `profiles` 中的 role 為 `super_admin`
