# 資料庫主機改用 Supabase — 設計

日期：2026-12-04　狀態：已確認（2026-12-04）

## 為什麼

使用者想把正式與非正式的 Postgres 從 Neon 搬到 Supabase。範圍已選定：**只換主機**，帳號系統
（Better Auth）、資料存取（Drizzle）、API 與畫面一律不動。

- **目標**：正式（Production）與非正式（Preview／Development）各一個 Supabase 專案，網站改連它們；
  既有資料完整搬過去，搬完後行為和現在一樣。E2E 與單元測試照常綠燈。
- **非目標**：Supabase Auth、supabase-js、RLS、Storage、Realtime（之後要用再另開設計）；schema 變更；
  效能調校。
- **反目標**：使用者被登出或帳號不見；正式資料庫在 Preview 部署時被套用未合併的 migration（現在靠
  兩個資料庫分開來避免，搬家後必須維持）；任何連線字串出現在 repo、log 或對話裡；Vercel 的 serverless
  函式把 Supabase 的連線數用光。

## 做法（已選 A：只換主機）

| | 做法 | 取捨 |
|---|---|---|
| **A（採用）** | Supabase 只當 Postgres 主機，driver 從 `@neondatabase/serverless` 換成 `postgres`（postgres-js），其餘不動 | 改動集中在 `src/server/db/` 與 E2E 設定，約半天到一天；Supabase 的帳號／API 功能都不用 |
| B | 連帳號與資料存取都改用 Supabase（Supabase Auth＋supabase-js＋RLS） | 等於重寫 `auth.ts`（訪客帳號、GitHub／Google 連結、註冊 hook、速率限制）與大部分測試，數天以上，丟掉已測好的功能 |

A 裡面 driver 的選擇（**我的判斷**）：Neon 的 serverless driver 只能經 WebSocket proxy 連線，Supabase
沒有提供，所以一定要換。選 postgres-js 而不是 `pg`：Drizzle 與 Supabase 的官方文件都以它為範例，
且能用 `prepare: false` 直接配合 Supabase 的 transaction pooler。專案沒有任何 Edge runtime 路由
（`proxy.ts` 不碰資料庫），所以 Node 專用的 driver 沒問題。

## 連線方式（由 Supabase 的限制決定）

Supabase 每個專案有三種連線字串，用途不同：

| 用途 | 連線 | 原因 |
|---|---|---|
| 網站執行期（Vercel 函式） | **transaction pooler**（pooler 主機，埠 6543），driver 設 `prepare: false` | serverless 每次冷啟動都開新連線，直連會很快用光連線數；transaction 模式不支援 prepared statement |
| migration（Vercel build 的 `npm run db:migrate`、本機手動） | **session pooler**（pooler 主機，埠 5432） | DDL 與 drizzle-kit 需要完整 session；Supabase 的直連在免費方案只有 IPv6，Vercel build 環境連不上 |
| 搬資料（`pg_dump`／`pg_restore`） | session pooler 或直連 | 一次性，由使用者在自己的終端機執行 |

因此環境變數變成兩個：`DATABASE_URL`（執行期，transaction pooler）與新的 `DATABASE_URL_MIGRATE`
（session pooler）；`drizzle.config.ts` 讀 `DATABASE_URL_MIGRATE`，沒設定時退回 `DATABASE_URL`
（本機 Docker 與 E2E 只有一個連線字串，兩者相同）。

> 上表的埠號、免費方案的 IPv6 限制與 `prepare: false` 是依 Supabase 2025 年的文件；實作前要再對一次
> 目前的 Supabase 文件與 Dashboard 的「Connect」頁面，不符就以現況為準並更新本表。

## 程式改動

- `src/server/db/index.ts`：`getDb()` 改成 `drizzle(postgres(url, { prepare: false }), { schema })`
  （`drizzle-orm/postgres-js`）。`DB` 型別不變，services、`auth.ts`、PGlite 測試都不用改。
- 刪除 `src/server/db/wsProxy.ts`、`test/dbWsProxy.test.ts`、`DATABASE_WS_PROXY`：它們只為了讓 Neon
  driver 連本機 Postgres，換 driver 後本機 Postgres 直接就能連。
- `e2e/docker-compose.yml`：移除 `wsproxy` 服務，只留 Postgres（埠 55432、只綁 `127.0.0.1`、digest
  不變）。
- `e2e/global-setup.ts`：有 `DATABASE_URL` 就用 `drizzle-orm/postgres-js/migrator` 套 migration（原本
  是「有 `DATABASE_WS_PROXY` 才套」，改成連的是 localhost 才套，避免對雲端資料庫自動跑 migration）。
- `.github/workflows/ci.yml`：`e2e` job 拿掉 `DATABASE_WS_PROXY`，其餘不變。
- `package.json`：移除 `@neondatabase/serverless` 與 `ws`（`ws` 只有 `wsProxy.ts` 在用），加入 `postgres`。
- 單元測試：`getDb()` 沒設定 `DATABASE_URL` 時照樣丟錯（現有行為），新增一個測試鎖住「建立 client 時
  帶 `prepare: false`」，避免日後被改掉而只在正式環境（transaction pooler）才壞。

## 搬家步驟（使用者在自己的終端機與 Dashboard 執行，連線字串不經過我）

1. 在 Supabase 開兩個專案：`task-scheduler`（正式）與 `task-scheduler-preview`（非正式），區域選和
   Vercel 函式同一區（實作時到 Vercel 專案設定確認目前的函式區域）。
2. 先切非正式：把 Vercel 的 Preview／Development 的 `DATABASE_URL`、`DATABASE_URL_MIGRATE` 換成
   preview 專案的值，部署一個 Preview，build 時的 migration 會建好空資料表；手動走一次註冊、建看板、
   拖拉。非正式資料不搬。
3. 正式切換（預估停機幾分鐘）：
   1. 從 Neon 正式資料庫 `pg_dump --no-owner --no-privileges -n public -n drizzle`（`drizzle` schema
      存 migration 紀錄，一起搬才不會重跑 migration）。
   2. `pg_restore` 進 Supabase 正式專案。
   3. 比對每張表的筆數（users、sessions、accounts、boards、tasks…）一致。
   4. 換 Production 的兩個環境變數，重新部署。
   5. 用既有帳號登入（含 GitHub／Google 若有），確認看板與任務都在、沒有被登出。
4. Neon 先保留至少 7 天當退路；要退回只需把 Production 的 `DATABASE_URL` 改回 Neon 並重新部署
   （這段期間的新資料會留在 Supabase，需要時再反向搬）。確認沒問題後，由使用者移除 Vercel 的 Neon
   整合與 `POSTGRES_*`／`PG*`／`NEON_*` 變數。

**我的判斷**：搬既有資料而不是從零開始——`pg_dump` 成本很低，而使用者的帳號與看板消失正是反目標。
若正式環境其實沒有真實使用者，可略過 3.1–3.3，直接讓 migration 建空資料表。

## 免費方案暫停的處理

Supabase 免費專案在一段時間（文件寫 7 天）沒有活動會被暫停，要到 Dashboard 手動恢復；Neon 則是收到
請求就自動醒來。作品集網站可能好幾天沒人看，正式專案被暫停就等於網站壞掉。

**我的判斷**：每日健康檢查（`daily-uptime.yml`）多探一個會實際查資料庫的端點。現有的兩個探測點
（`/login`、`/api/auth/ok`）都不碰資料庫。新增 `GET /api/health`：執行 `select 1`，成功回 200
`{ ok: true }`、失敗回 503，不帶任何資料、不需登入；探測結果照樣寫進 `docs/uptime.md`。
需要實作時確認「每天一次查詢」在 Supabase 的定義下算活動；若不算，就在設計裡改記錄為已知風險，
並在 README 說明如何恢復被暫停的專案。非正式專案被暫停可以接受。

## 文件（同一個 PR 一起改）

- `README.md`：技術棧與架構圖的 Neon → Supabase、環境變數表（`DATABASE_URL` 改寫、新增
  `DATABASE_URL_MIGRATE`、刪 `DATABASE_WS_PROXY`、Neon 整合變數那段）、本機開發與部署步驟、
  端對端測試段落（不再有 proxy）、CI 段落、健康檢查段落。
- `.env.example`、各改動檔案的檔頭註解、`daily-uptime.yml` 的檔頭。
- 有日期的舊 spec／plan 不改內文，只在頂端加 `> ⚠ 已被 …推翻` 一行：
  `2026-12-04-e2e-in-ci-design.md`（及其 plan）、`2026-11-23-focus-cockpit-nextjs-design.md`（及其
  plan）中關於 Neon driver 與 wsproxy 的結論。

## 留給實作者

postgres-js 的連線池大小（serverless 下建議小，例如 `max` 個位數）、`/api/health` 的檔案位置與測試
寫法、搬資料時 `pg_dump` 用的格式（custom 或 plain）。
