# 作品集體驗第一批 — 設計

## 目的
讓面試官或任何看作品集的人，點開網址後**不必註冊**就能完整體驗，回到 GitHub 時看到的是
綠燈、有測試、資訊完整的 repo。

## 已決定（使用者）
- 訪客帳號是**純試用，24 小時後清除**，不做「升級成正式帳號、保留資料」。
- **刪掉**已不用的自動 PR 流程（`auto-pull-request`、`auto-pr-maintenance`、`dev-to-release`、
  `release-to-main` 四個 workflow）。`dev` 分支先保留。

## 做法比較（一鍵試用）
1. **Better Auth 內建 `anonymous` 外掛**（採用）— 官方支援、session/cookie/限流都沿用現有機制；
   訪客之後註冊或登入時，外掛會自動刪掉匿名帳號，正好符合「純試用」。
2. 固定一組公開的示範帳號密碼 — 最簡單，但所有訪客共用、互相看到與改動資料，也等於公開一組密碼。
3. 自己寫「建立臨時帳號」API — 重做外掛已有的事，沒有好處。

## 設計

### 1. 一鍵試用（訪客帳號）
- `user` 表加 `is_anonymous boolean not null default false`（drizzle schema + migration）。
- `auth.ts` 加 `anonymous({ generateName: () => '訪客', emailDomainName: 'guest.invalid' })`；
  Better Auth 限流加規則 `/sign-in/anonymous`：同一 IP 每 60 秒 3 次。
- 建立訪客時（user create after hook）：照常建立「我的看板」，並**刪掉建立超過 24 小時的訪客帳號**
  （看板、任務、session 隨外鍵一起刪）。不另開排程。
- 登入頁加「不註冊，直接試用」按鈕 → `signIn.anonymous()` → 前往 `/focus?welcome=guest`。
- 「今日焦點」若網址有 `welcome=guest` 且沒有任何任務，自動對第一個看板執行既有的
  `loadSamples`（用瀏覽器時區算日期），完成後把參數從網址拿掉。（實作時決定不另查是否為訪客：
  只有試用按鈕會帶這個參數，正式帳號手動帶上也只是載入範例。）
- 訪客畫面上方常駐提示列：「你正在使用試用帳號，資料會在 24 小時後刪除。」＋「註冊正式帳號」按鈕。
  按下會刪除試用帳號（外掛的 `deleteAnonymousUser`）並前往 `/login` 的註冊分頁。
- 訪客的使用者選單不顯示假 email，改顯示「試用帳號 · 24 小時後刪除」；「登出」改名「結束試用」，
  直接刪除試用帳號（刪除失敗時改為登出）。「註冊正式帳號」會先跳確認框，說明試用資料不會帶過去。
- `SessionUser` 多帶 `isAnonymous`。

### 2. 新帳號不再一片空白
- 「今日焦點」在使用者**完全沒有任務**時，顯示引導區塊：說明這頁的用途，附「載入範例任務」
  （對第一個看板執行 `loadSamples`）與「前往看板」兩個按鈕。正式帳號不自動塞範例，由使用者決定。

### 3. GitHub 登入
- 程式已支援，只差設定。由使用者在 GitHub 建立 OAuth App（callback
  `https://task-scheduler-rouge-gr925.vercel.app/api/auth/callback/github`），再用
  `vercel env add GITHUB_CLIENT_ID production` 等指令自己輸入。我只提供步驟，不經手任何密鑰。

### 4. 圖示與分享預覽
- `app/icon.svg`（看板圖示）與 `app/apple-icon.png`。
- `app/opengraph-image.png`（1200×630，由現有看板截圖裁切）。
- `app/layout.tsx` 的 metadata：`metadataBase`（正式網址）、title 範本 `%s · 任務排程器`、
  中文描述、openGraph 與 twitter card。

### 5. 消掉紅叉叉
- 刪除上述四個 workflow；更新 `daily-uptime.yml` 檔頭與 README 中提到它們的地方。

### 6. CI 跑測試
- 新增 `.github/workflows/ci.yml`：`pull_request` 與推到 `release`／`main` 時執行
  `npm ci` → `tsc --noEmit` → `eslint` → `vitest run` → `next build`（Node 版本用 `package.json`
  或 22 LTS）。只用內建 `GITHUB_TOKEN`、權限 `contents: read`。
- 每日健康檢查用 `GITHUB_TOKEN` 推送，不會觸發 CI（沿用既有設計）。
- README 最上方加 CI 與每日健康檢查的狀態徽章。

## 非目標
- 訪客資料搬到正式帳號、忘記密碼、email 驗證、英文介面（列在第二、三批）。

## 文件同步
README（開始使用、常見問題、資安、開發者區）、`.env.example`（若有新變數）、
被改動檔案的檔頭註解。
