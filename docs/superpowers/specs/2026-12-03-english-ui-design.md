# 英文介面（作品集缺口清單第 14 項）— 設計

## 目的
讓**英文使用者能完整使用**網站：從登入、試用、看板操作、錯誤訊息到刪除帳號，畫面上不應出現
看不懂的中文。對作品集來說，履歷上可以放一個英文連結，外商面試官點開就是英文介面。

## 已決定（使用者）
- 目標是「英文使用者能完整使用」，不是只讓面試官看懂登入頁與 README。
- 採用做法 A：**網址不變，語言記在 cookie**，翻譯用自己寫的型別字典，不加套件。

## 做法比較
1. **Cookie＋型別字典**（採用）— 網址不變；root layout 已經在伺服器端讀 `theme` cookie，語言照同一個
   模式。英文字典的型別由中文字典推導，漏翻就過不了 `tsc`。不加套件、不搬路由。缺點是同一網址
   只有一種語言給搜尋引擎收錄；網站幾乎都在登入後，影響小。
2. **網址前綴 `/en/...`** — 每個語言有獨立網址、可分別被收錄，但所有頁面要搬進 `app/[lang]/`，
   站內連結、登入跳轉 `next`、proxy、e2e 都要改，工程量約兩倍，對登入後的工具網站好處不大。
3. **next-intl 等套件** — 能做到 1 的效果，但多一個依賴，還要確認與 Next 16.4 相容；這個規模
   （約 400 段字串）自己寫字典就夠。

## 範圍
- 語言：`zh-TW`（預設、原文）與 `en`。不做第三種語言。
- 翻譯所有介面文字：頁面、元件、對話框、toast、空狀態、快捷鍵說明、指令面板、到期通知、
  `metadata`（title、description、Open Graph）、`<html lang>`、AntD 元件內建文字（`ConfigProvider locale`）、
  隱私權說明頁全文。
- **不翻譯使用者的內容**：看板名稱、任務、標籤維持原樣；已建立的「我的看板」不會自動改名。
- 非目標：網址前綴、各語言分開的 SEO、翻譯 README 全文（README 維持中文為主，English summary 更新即可）。
- 反目標：英文模式下仍漏出中文介面字串；切換語言造成資料變動或需要重新登入。

## 設計

### 1. 語言決定與切換
- cookie 名稱 `lang`，值 `zh-TW` | `en`，`Path=/`、`SameSite=Lax`、一年，非 HttpOnly（前端切換時寫入，
  和 `theme` cookie 一樣）。
- 決定順序：網址的 `?lang=` → `lang` cookie → `Accept-Language`（第一個以 `zh` 開頭的語言排在任何
  `en` 之前 → `zh-TW`，否則 `en`）→ 都沒有則 `zh-TW`。
  - 解析與比較寫成純函式 `resolveLocale({ query, cookie, acceptLanguage })`（`src/lib/i18n/locale.ts`），單元測試覆蓋。
- `?lang=en|zh-TW` 由 `proxy.ts` 處理：寫入 `lang` cookie，並 **302 到去掉 `lang` 參數的同一網址**
  （保留其他 query）。這樣履歷可以放 `https://…/login?lang=en`。不合法的值忽略、不轉址。
  - （Claude 的決定）proxy 的 matcher 目前排除 `/login`。改成 matcher 涵蓋 `/login`（仍排除 `api/`、
    `_next/`、`favicon.ico`）；`?lang=` 處理放在最前面，有合法 `lang` 就直接回 302。其餘情況維持原行為，
    只是 `/login` 不設 `REQUEST_PATH_HEADER`（登入頁不需要 `next`，避免改變現有跳轉）。
- 切換入口：
  - 側欄帳號選單加「Language／語言」子選單（中文、English）。
  - 登入頁與隱私權頁頂端或底部加一個小切換連結（顯示另一種語言的名稱：「English」／「中文」）。
  - 指令面板加動作「切換語言」／「Switch language」。
  - 切換：寫 cookie → `router.refresh()`（伺服器元件重新以新語言渲染），不重新登入、不清 Redux 資料。

### 2. 字典與取用
- `src/lib/i18n/messages/zh-TW.ts`：原文字典，`as const` 的巢狀物件，依區域分組
  （`common`、`login`、`sidebar`、`board`、`taskCard`、`detail`、`focus`、`palette`、`dataMenu`、
  `deleteAccount`、`shortcuts`、`notifications`、`errors`、`privacy`、`metadata`…）。
- `src/lib/i18n/messages/en.ts`：型別為 `Messages`（由 zh-TW 推導出的同形狀、值為 `string`
  或同參數簽章的函式），**少一個 key 或多一個 key 都過不了 `tsc`**。
- 帶參數的句子寫成函式：`overdueDays: (n: number) => \`逾期 ${n} 天\``／
  `(n) => \`${n} day${n === 1 ? '' : 's'} overdue\``。英文複數在函式裡處理，不引入 ICU。
- 取用：
  - 伺服器元件：`getMessages()`（`src/lib/i18n/server.ts`）讀 cookie／標頭得到 locale 與字典。
  - 用戶端：root layout 把 `locale` 傳給 `Providers`，`I18nProvider` 提供 `useT()`（回傳字典）與
    `useLocale()`。字典兩份都很小，直接打包，不做動態載入。
- 隱私權頁：中英兩版內容各自是一個元件（法律性文字不適合拆成碎片 key），依 locale 選一個渲染；
  兩版「最後更新」日期相同。

### 3. 日期與數字
- `src/lib/dates.ts` 中會產生文字的函式（`formatMonthDay`、`weekdayLabel`、`relativeDue`）多一個
  `locale` 參數；中文輸出維持現狀（測試不變），英文用 `Intl.DateTimeFormat('en-US')`：
  `Dec 3`、`Thursday`、`Today`／`Tomorrow`／`In 3 days`／`2 days overdue`。
- 今日焦點頂部的日期（目前「12月3日 星期四」）英文為 `Thursday, December 3`。

### 4. 快速新增
- 解析器**同時接受中英兩種寫法，不看目前語言**（換語言不會讓已習慣的寫法失效）：
  - 優先級：`!緊急 !高 !中 !低`、`!urgent !high !medium !low`（不分大小寫）、`!0`–`!3`。
  - 日期：`今天 明天 後天 下週一…下週日`、`today tomorrow`、週幾的完整英文名稱
    （`monday`…`sunday`，指「今天之後最近的那一天」，1–7 天後）、`next monday`…（下週那一天，同中文「下週一」的規則）、`M/D`。
  - （寫計畫時的修正）**不接受** `mon`／`sat`／`sun` 等縮寫：`sat`、`sun`、`wed` 也是一般英文單字，
    「Buy sun cream」不該變成星期日到期。英文關鍵字前後必須是空白或字串開頭／結尾，`today's` 不算日期。
  - 標籤 `#tag` 不變。
- 解析結果的提示 chips 與輸入框 placeholder 依介面語言顯示。

### 5. 錯誤訊息：API 說代碼，介面說人話
- 用戶端只依 `error.code` 顯示字典裡的訊息（`errors.<CODE>`），不再直接顯示伺服器的 `message`；
  未知代碼顯示 `errors.generic(status)`。涵蓋 `src/server` 的 18 個 `ApiError` 代碼、`VALIDATION_ERROR`、
  `INTERNAL_ERROR`，以及登入頁與刪除帳號用到的 Better Auth 代碼。
- 伺服器的 `message` 改成英文（給 API 使用者與日誌看的），不再是介面文字。範圍是 `src/server/**` 與
  `app/api/**` 所有 `ApiError`、`APIError`、zod 錯誤與 500 訊息（含 `rateLimit.ts`、`quota.ts`、
  `importExport.ts`、`tasks.ts`、`http.ts`、`auth.ts` 的刪除帳號守衛）。斷言中文 `message` 的 API 測試改成斷言
  `code`（必要時再加英文 message）；這是預期中的測試變更。
- 匯入回應的 `warnings` 從中文字串改成結構化 `{ code: 'CYCLE_DROPPED' | …, row: number }[]`，
  由用戶端翻譯。`row` 是**從 1 起算**（直接給使用者看的第幾筆，和現在的「第 N 筆」一致）。這個回應只有
  本專案的用戶端使用，不是匯出檔案格式的一部分，匯出檔不受影響；README 若有描述一併更新。
- Better Auth 代碼（Claude 的決定）：字典涵蓋目前登入頁與刪除帳號對話框已經判斷的代碼（實作時從
  `LoginForm.tsx`、`DeleteAccountDialog.tsx` 與 `authClient.ts` 列出）加上 429；其他未知代碼一律顯示
  `errors.generic`。
- 429 的「請 N 秒後再試」沿用現有的秒數來源，只換句子。

### 6. 伺服器端建立的內容
- **預設看板名稱**：新帳號建立時依當下請求的 locale 命名（`我的看板`／`My board`）。Better Auth 的
  user create hook 從請求的 cookie／`Accept-Language` 取 locale（同 `resolveLocale`，沒有 query）。
- **範例任務**：`SAMPLE_TASKS` 改成依 locale 取兩份（`sampleTasks(locale)`），內容對應、相依關係相同。
  試用帳號建立時用請求的 locale；看板的「載入範例任務」按鈕用目前介面語言。
- 舊版 localStorage 搬家的預設名稱（`src/lib/legacy.ts`）照介面語言。
- **已建立的內容不跟著換語言**：預設看板名稱、已載入的範例任務都屬於使用者資料，之後切換語言不改。
  e2e 的「英文模式沒有中文」檢查用 `?lang=en` 後**新建**的試用帳號，所以它的看板與範例任務是英文。
- **試用帳號的顯示名稱**（Claude 的決定）：資料庫照存 `訪客`（`GUEST_NAME`，不動 schema、不影響既有資料），
  畫面上只要 `isAnonymous` 就顯示字典的 `common.guestName`（訪客／Guest），所以切換語言也會跟著變。

### 6.5 其他介面相關
- （Claude 的決定）`app/providers.tsx` 依 locale 切換 AntD `zh_TW`／`en_US`；用到 dayjs 的地方同步切換 dayjs locale。
- （Claude 的決定）`metadata` 改用 `generateMetadata` 依 locale 產生。root layout 原本就讀 `theme` cookie，
  頁面本來就是動態渲染（`/privacy` 建置結果已是 ƒ），所以不會改變快取行為；完成後重跑 `/login`、`/privacy`
  的 Lighthouse 確認分數沒掉。
- （Claude 的決定）Open Graph 圖片：確認 `app/opengraph-image.png` 上的文字，若含中文就另做英文版，
  英文模式的 `metadata.openGraph.images` 指向英文圖。社群平台抓預覽時通常沒有 cookie，會看到預設語言的圖；
  `?lang=en` 的連結會先 302，所以英文預覽不保證，這點可接受。

### 7. 防漏翻的關卡（fail-closed）
- 新增測試 `test/i18n/no-hardcoded-cjk.test.ts`：掃描 `app/**/*.tsx` 與 `src/**/*.{ts,tsx}`，
  **去掉註解後**若出現中日韓文字就失敗；白名單只有 `src/lib/i18n/messages/zh-TW.ts`、中文隱私權頁元件、
  快速新增解析器的中文關鍵字表、`src/lib/legacy.ts` 讀舊資料用的固定字串（若有）。
  白名單之外的新中文字串會讓 CI 變紅。測試要先確認至少掃到 N 個檔案（抓不到檔案時是紅，不是綠）。
  - 白名單另含 `src/server/services/guests.ts` 的 `GUEST_NAME`（資料庫值，見 §6）與 `src/server/services/boards.ts`
    的中文預設看板名稱（字典以外唯一允許的伺服器中文，或改從字典取用，實作者擇一）。字串與樣板字串都要掃。
- 元件測試預設以 `zh-TW` 渲染，現有斷言大多不變；每個主要畫面（登入、側欄、看板、今日焦點、
  指令面板、刪除帳號、隱私權頁）加至少一個 `en` 斷言。
- e2e 加一條：`/login?lang=en` → 英文登入頁 → 一鍵試用 → 今日焦點與看板是英文。

### 8. 文件
- README：「其他功能」加語言切換說明與 `?lang=en` 連結；English summary 改成說明介面支援英文，並把
  網站入口寫成英文連結；給開發者加一節 i18n（字典位置、怎麼新增字串、關卡測試）。
- 各被改動檔案的檔頭註解同步。
- 補一張英文介面的截圖（看板或今日焦點），README 英文摘要使用。

## 留給實作者決定
- 字典分組的細節與 key 命名。
- 語言切換元件在登入頁的確切位置與樣式（不能擋到「不註冊，直接試用」）。
- 英文文案的用字，以簡短、一般使用者看得懂為準；術語統一：board、task、To do／In progress／Done、
  Today（今日焦點）、Quick add、Command palette。
