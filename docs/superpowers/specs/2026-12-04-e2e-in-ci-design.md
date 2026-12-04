# E2E 進 CI — 設計（作品集缺口第 16 項）

> ⚠ 已被 commit a9d9fb5 推翻：主機埠由 5432／5433 改為 55432／55433，且只綁 `127.0.0.1`（5432 常被本機其他 Postgres 占用；連線字串與 `DATABASE_WS_PROXY` 隨之改變）（2026-12-04）

> ⚠ 已被 docs/superpowers/specs/2026-12-04-supabase-host-design.md 推翻：E2E 不再經 Neon WebSocket proxy——driver 改為 postgres-js 直接連本機 Postgres，`wsproxy` 容器、`src/server/db/wsProxy.ts` 與 `DATABASE_WS_PROXY` 已移除，global-setup 改為只對 localhost 資料庫自動套用 migration（2026-12-04）

日期：2026-12-04　狀態：已確認（2026-12-04）

## 為什麼

三個 Playwright spec（中文主流程、註冊、英文介面）目前只在有人手動接上 Neon branch 時才會跑，CI 裡
沒有 `DATABASE_URL`，所以它們每次都「略過」——README 寫的「端對端測試走完主要流程」沒有任何自動化
證據，中文兩個 spec 在英文介面改版後也還沒對資料庫跑過。目標：每個 pull request 與 push 到
`release`／`main` 都真的跑完三個 spec，失敗就擋下。

- **目標**：CI 自動跑 E2E；同一套設定也能在本機用 Docker 跑，不必開 Neon branch。
- **非目標**：改 E2E 測什麼（spec 內容只在跑不過時修）；跨瀏覽器；視覺回歸；把 check 設為必過
  （分支保護是使用者在 GitHub 設定裡的決定）。
- **反目標**：CI 需要任何密鑰或碰到真實資料；E2E 沒跑卻顯示綠燈；正式環境的連線行為因此改變。

## 做法（已選 A）

| | 做法 | 取捨 |
|---|---|---|
| **A（採用）** | CI 裡起臨時 Postgres ＋ Neon 官方 WebSocket proxy（`ghcr.io/neondatabase/wsproxy`），同一個 `@neondatabase/serverless` driver 經 proxy 連 | 不需密鑰、每次空資料庫並順便驗證 migration；代價是 `db/index.ts` 多一段只在本機 proxy 時生效的設定、多一個外部映像（釘 digest） |
| B | 每次開一個臨時 Neon branch | 最接近正式環境；但要把能控制整個 Neon 帳號的 API key 放進 GitHub Secrets、從正式 branch 分出會複製真實使用者資料、免費方案有 branch 數量上限 |
| C | 偵測到 localhost 時改用 `pg` driver | 多一個執行期依賴，且 E2E 不再走正式 driver |

**已驗證（2026-12-04 本機 spike）**：`postgres:17-alpine` ＋ `wsproxy`（`APPEND_PORT=<postgres>:5432`），
driver 設 `wsProxy`、`useSecureWebSocket=false`、`pipelineTLS=false`、`pipelineConnect=false` 後，
查詢、交易、`drizzle-orm/neon-serverless/migrator` 套用全部 5 個 migration（約 170 ms）都正常。
`drizzle-kit migrate` 不行（它的 Neon driver 不吃這些設定，會卡住），所以 migration 改走 drizzle-orm 的 migrator。

## 設計

1. **`src/server/db/index.ts`**：新環境變數 `DATABASE_WS_PROXY`（例 `localhost:5433`）。有設定時才把
   driver 指向該 proxy（`ws://<值>/v1`、不加密、不 pipeline）。**只接受 `localhost`／`127.0.0.1` 主機**，
   其他值直接丟錯——明文 WebSocket 只能留在本機，正式環境不設這個變數，行為完全不變。
2. **`e2e/docker-compose.yml`**：`postgres`（17-alpine，帶 healthcheck，帳密是寫死的拋棄值 `postgres`，
   不是密鑰）＋ `wsproxy`，兩個映像都釘 digest，埠 5432／5433。本機與 CI 共用這一份
   （`docker compose -f e2e/docker-compose.yml up -d --wait`）。
3. **migration**：`e2e/global-setup.ts` 在 `DATABASE_WS_PROXY` 有設定時（也就是只對本機臨時資料庫），
   先用 drizzle-orm 的 migrator 套用 `drizzle/`，再註冊共用測試帳號。對 Neon branch 跑時維持現狀
   （使用者自己 `npm run db:migrate`）。
4. **`playwright.config.ts`**：
   - `CI` 有設定但沒有 `DATABASE_URL` 就直接丟錯（fail-closed：E2E 不能在 CI 裡默默略過變綠燈）；`forbidOnly` 在 CI 開啟。
   - CI 用正式版建置跑（`npm run start`，前一步先 `npm run build`），本機維持 `npm run dev`。
   - 不重試（`retries: 0`）：不穩就修，不用重試蓋掉。
5. **`.github/workflows/ci.yml`**：新增與 `check` 平行的 `e2e` job——`npm ci` → 起 compose → 安裝
   Chromium（`npx playwright install --with-deps chromium`）→ build → `npm run test:e2e`。
   `BETTER_AUTH_SECRET` 每次用 `openssl rand` 現場產生並 `::add-mask::`，不用 GitHub Secrets；
   `permissions: contents: read` 不變。失敗時把 `test-results/`（trace）上傳成 artifact，保留 7 天。
6. **文件（同一次提交）**：README「端對端測試」改寫成本機 Docker 為主、Neon branch 為選項，
   第 185 行的 CI 描述加上 E2E；`.env.example` 加 `DATABASE_WS_PROXY` 並修正「plain local Postgres
   不能用」那句；`ci.yml`、`playwright.config.ts`、`global-setup.ts`、`db/index.ts`、三個 spec 的略過
   訊息與檔頭註解同步。

## 留給實作者

- 註冊每 IP 每分鐘 3 次：一次執行用 2 次，CI 每次都是全新資料庫，不會撞到；若撞到再處理。
- Playwright 瀏覽器要不要快取（`~/.cache/ms-playwright`）——先不快取，跑太慢再加。
- 三個 spec 在 CI 上第一次跑若失敗，屬於本項範圍：查清楚是測試本身還是產品的問題再修。
