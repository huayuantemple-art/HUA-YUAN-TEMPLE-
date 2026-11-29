# database-security

## Purpose

資料庫安全:角色模型、RLS 權限與金鑰管理。

## Requirements

### Requirement: 角色模型

系統 SHALL 以 `profiles` 表定義管理者角色,角色值 MUST 為 `super_admin`(主人事)或 `admin`(副人事),且每筆 `profiles` 紀錄 MUST 對應一個 `auth.users` 帳號。RLS 授權判斷 SHALL 依角色,而非僅依「是否已登入」。`super_admin` SHALL 一律擁有全部功能。`admin` 的各項功能權限 SHALL 存在 `staff_permissions`(`edit` 可以使用 / `view` 只能瀏覽 / `none` 不開放);沒有列時視為 `none`。帳號管理 MUST NOT 出現在可指派功能中。

#### Scenario: 已登入帳號解析為對應角色
- **WHEN** 一個已通過 Supabase Auth 登入的帳號存取受保護資源
- **THEN** 系統依其 `profiles.role` 決定授權範圍

#### Scenario: 登入但無 profiles 紀錄的帳號視為無權限
- **WHEN** 一個已登入帳號在 `profiles` 表沒有對應紀錄
- **THEN** 系統拒絕其所有管理寫入操作

### Requirement: 內容資料表的匿名讀取限制

匿名(anon)角色 SHALL 僅能 `SELECT` `announcements` / `courses` / `videos` / `documents` 中狀態為「已發布/招生中/額滿」等公開狀態的資料列。`super_admin` SHALL 可對這些表完整 CRUD。`admin` SHALL 僅在對應功能為 `edit` 時可寫入,為 `view` 時僅可 `SELECT`,為 `none` 時不可讀取非公開資料。

#### Scenario: 匿名讀取已發布公告
- **WHEN** 匿名使用者查詢 `announcements`
- **THEN** 僅回傳狀態為「已發布」的資料列

#### Scenario: 匿名嘗試寫入公告被拒絕
- **WHEN** 匿名使用者以 anon key 對 `announcements` 發出 `INSERT` / `UPDATE` / `DELETE`
- **THEN** 資料庫拒絕該操作(RLS 阻擋)

#### Scenario: 主人事完整管理內容
- **WHEN** `super_admin` 對 `courses` 進行新增/修改/刪除
- **THEN** 操作成功

#### Scenario: 副人事只能瀏覽時寫入被拒絕
- **WHEN** `admin` 對課程功能的權限為 `view`,並對 `courses` 發出 `INSERT` / `UPDATE` / `DELETE`
- **THEN** 資料庫拒絕寫入,`SELECT` 仍可讀到課程

#### Scenario: 副人事不開放時讀不到管理資料
- **WHEN** `admin` 對課程功能的權限為 `none`,並查詢 `courses`
- **THEN** 不回傳僅供管理的資料列

### Requirement: 關於與聯絡資訊的權限

匿名角色 SHALL 可 `SELECT` `about` 與 `contact`。`super_admin` SHALL 可 `UPDATE` 這兩張表。`admin` SHALL 僅在「關於我們」或「聯絡與交通」功能為 `edit` 時,可 `UPDATE` 對應的那一張表。

#### Scenario: 匿名讀取聯絡資訊
- **WHEN** 匿名使用者查詢 `contact`
- **THEN** 回傳聯絡資訊資料列

#### Scenario: 匿名嘗試修改聯絡資訊被拒絕
- **WHEN** 匿名使用者對 `contact` 發出 `UPDATE`
- **THEN** 資料庫拒絕該操作

### Requirement: 報名資料的個資保護

`registrations` 表 SHALL 僅允許匿名角色 `INSERT`,MUST 禁止匿名角色 `SELECT`。`super_admin` SHALL 可 `SELECT` 與匯出報名資料。`admin` SHALL 僅在報名資料功能為 `view` 或 `edit` 時可 `SELECT` 與匯出;此表不因 `edit` 而新增管理端寫入。

#### Scenario: 匿名送出報名
- **WHEN** 匿名使用者透過報名表 `INSERT` 一筆報名資料
- **THEN** 寫入成功

#### Scenario: 匿名嘗試讀取報名資料被拒絕
- **WHEN** 匿名使用者查詢 `registrations`
- **THEN** 資料庫拒絕並回傳空集合或錯誤,不洩漏任何個資

#### Scenario: 有權限的副人事讀取報名資料
- **WHEN** `admin` 對報名資料功能為 `view` 或 `edit`,並查詢 `registrations`
- **THEN** 回傳完整報名資料供檢視與匯出

#### Scenario: 不開放報名資料時讀取被拒絕
- **WHEN** `admin` 對報名資料功能為 `none`,並查詢 `registrations`
- **THEN** 資料庫不回傳報名個資

### Requirement: sutras 表的權限

匿名角色 SHALL 僅能 `SELECT` `sutras` 中狀態為「已發布」的資料列。`super_admin` SHALL 可完整 CRUD。`admin` SHALL 僅在經文管理為 `edit` 時可寫入,為 `view` 時僅可 `SELECT`。

#### Scenario: 匿名僅見已發布經文
- **WHEN** 匿名使用者查詢 `sutras`
- **THEN** 僅回傳「已發布」資料列

#### Scenario: 匿名嘗試寫入被拒絕
- **WHEN** 匿名使用者對 `sutras` 發出寫入操作
- **THEN** 資料庫拒絕該操作(RLS 阻擋)

### Requirement: site_content 表的權限

匿名角色 SHALL 僅能 `SELECT` `site_content`。`super_admin` SHALL 可 `INSERT` / `UPDATE` / `DELETE`。`admin` SHALL 僅在網站文案為 `edit` 時可寫入全部文案;最新公告為 `edit` 時 SHALL 可寫入 `news_marquee` 這一列。`view` 僅可讀,`none` 不可讀非公開範圍。

#### Scenario: 匿名讀取文案
- **WHEN** 匿名使用者查詢 `site_content`
- **THEN** 回傳文案資料列

#### Scenario: 匿名嘗試寫入被拒絕
- **WHEN** 匿名使用者對 `site_content` 發出寫入操作
- **THEN** 資料庫拒絕該操作(RLS 阻擋)

### Requirement: 圖片儲存桶的權限

系統 SHALL 建立 `images` storage bucket 存放站台圖片(道場照片、道場 icon):匿名角色 SHALL 僅能讀取(public read)。`super_admin` SHALL 可上傳、覆寫與刪除。`admin` SHALL 僅在關於我們或聯絡與交通為 `edit` 時可上傳、覆寫與刪除。`pdfs` bucket 的寫入 SHALL 僅限 `super_admin`,或佛法文檔為 `edit` 的 `admin`。

#### Scenario: 匿名讀取圖片
- **WHEN** 前台以公開網址載入 `images` bucket 內的圖片
- **THEN** 圖片正常回應

#### Scenario: 匿名嘗試上傳被拒絕
- **WHEN** 匿名使用者以 anon key 對 `images` bucket 上傳檔案
- **THEN** 儲存服務拒絕該操作

#### Scenario: 可編輯關於我們的副人事上傳圖片
- **WHEN** `admin` 對關於我們為 `edit` 並上傳圖片
- **THEN** 上傳成功並可取得公開網址

#### Scenario: 只能瀏覽時上傳圖片被拒絕
- **WHEN** `admin` 對關於我們與聯絡與交通皆非 `edit`,並上傳圖片
- **THEN** 儲存服務拒絕該操作

### Requirement: contact 表欄位調整

`contact` 表 SHALL 新增 `icon_url` 與 `icon_url2`(text,nullable)存放道場 icon 公開網址。未使用的 `email` 與 `hours` 欄位 SHALL 自 schema 移除。

#### Scenario: icon 欄位可讀寫
- **WHEN** admin 更新 `icon_url` 且匿名使用者查詢 `contact`
- **THEN** 寫入成功且匿名可讀取到該網址

#### Scenario: 移除欄位無殘留引用
- **WHEN** 檢視全庫程式碼與型別
- **THEN** 不存在 `contact.email` / `contact.hours` 的讀寫或型別定義

### Requirement: anon key 輪替

專案 SHALL 輪替(換掉)已洩漏於 git 歷史的舊 anon key,所有前端呼叫 MUST 改用新的 anon key。`service_role` key MUST 絕不出現在任何前端程式碼或 git 追蹤檔案。

#### Scenario: 舊 key 失效
- **WHEN** 使用已輪替掉的舊 anon key 呼叫 API
- **THEN** 呼叫被拒絕

#### Scenario: service_role 不進前端
- **WHEN** 檢視前端建置產物與版控檔案
- **THEN** 找不到 `service_role` key
