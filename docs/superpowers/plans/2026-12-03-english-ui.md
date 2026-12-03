# 英文介面 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 讓英文使用者能完整使用網站：語言記在 `lang` cookie，所有介面文字、錯誤訊息、日期與 AntD 元件都依語言顯示。

**Architecture:** 純函式 `resolveLocale` 決定語言；`proxy.ts` 處理 `?lang=`；root layout 在伺服器讀 cookie，把 locale 交給 `I18nProvider`。兩份型別字典（英文的型別由中文推導），元件用 `useT()`、伺服器用 `getServerMessages()`。API 只回錯誤代碼與英文訊息，用戶端依代碼翻譯。

**Tech Stack:** Next.js 16.4.6 App Router（`proxy.ts`）、React 19、AntD 6（`ConfigProvider locale`）、dayjs、Better Auth 1.7.27、Vitest + PGlite、Playwright。

**Spec:** `docs/superpowers/specs/2026-12-03-english-ui-design.md`

## Global Constraints

- 語言只有 `zh-TW`（預設）與 `en`；型別 `Locale = 'zh-TW' | 'en'`。
- cookie：名稱 `lang`，`path=/; max-age=31536000; SameSite=Lax`，非 HttpOnly（與 `theme` cookie 相同寫法）。
- 不加任何 npm 套件（dayjs 的 `dayjs/locale/zh-tw` 與 AntD 的 `antd/locale/en_US` 是既有套件內的檔案，可以用）。
- 英文字典型別 = `Widen<typeof zhTW>`；少 key、多 key 或函式參數不同都必須過不了 `tsc`。
- 術語：board、task、To do／In progress／Done、Today（今日焦點）、Quick add、Command palette；
  優先級 Urgent／High／Medium／Low。
- 不翻譯使用者內容（看板、任務、標籤）；已存在的資料不改。資料庫的 `GUEST_NAME` 仍存 `訪客`。
- 伺服器 API 的 `message` 一律英文；用戶端**只依 `code`** 顯示文字。
- 匯入警告 `row` 從 1 起算。
- 每個 task 結束前：`npx tsc --noEmit`、`npm run lint`、`npm test` 全綠；改到的檔案檔頭註解同步更新（使用者規則：改行為就改文件）。
- commit：`git -c user.email='46482724+s0912758806p@users.noreply.github.com' commit`，訊息結尾
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`。分支 `feat/english-ui`（從 `release` 開）。
- 不印出、不提交 `.env.local` 的任何值。

## Review Focus

1. **英文頁面某處仍漏出中文**（AntD 內建文字、toast、確認框、空狀態、`title`／`aria-label` 屬性）→ Task 9 的 CJK 關卡測試掃字串與樣板字串（含屬性值），e2e 檢查 `/focus` 與看板的 `innerText`。
2. **快速新增把一般英文單字當成日期**（`Review today's PR`、`Sun cream`、`Monday notes` 中的 `Monday` 仍算日期是刻意的）→ Task 3 測試 `today's` 不解析、`sun`／`sat`／`wed` 不解析。
3. **`?lang=` 轉址弄丟其他 query 或造成迴圈**（`/b/x?task=1&lang=en`、`?lang=fr`、`?lang=en&lang=zh-TW`）→ Task 2 proxy 測試。
4. **切換語言後 Redux 送出的 toast 仍是舊語言**（store 只建立一次）→ Task 5 測試：切換 locale 後 `errorMessage` 用新字典。
5. **伺服器在 build 或無 cookie 的請求下決定語言**（爬蟲、OG 抓取、PGlite 測試沒有 headers）→ Task 1 `resolveLocale` 對空值回 `zh-TW`；Task 4 `ensureDefaultBoard` 預設 `zh-TW`。

---

### Task 1: 語言決定與字典骨架

**Files:**
- Create: `src/lib/i18n/locale.ts`、`src/lib/i18n/messages/zh-TW.ts`、`src/lib/i18n/messages/en.ts`、`src/lib/i18n/messages/index.ts`
- Test: `test/i18n/locale.test.ts`、`test/i18n/messages.test.ts`

**Interfaces:**
- Produces（`src/lib/i18n/locale.ts`）：
  - `type Locale = 'zh-TW' | 'en'`；`const LOCALES: readonly Locale[]`；`const LANG_COOKIE = 'lang'`
  - `parseLocale(v: string | null | undefined): Locale | null`
  - `resolveLocale(input: { query?: string | null; cookie?: string | null; acceptLanguage?: string | null }): Locale`
  - `localeFromHeaders(h: Headers): Locale`（讀 `Cookie` 的 `lang` 與 `Accept-Language`，沒有 query）
  - `htmlLang(l: Locale): 'zh-Hant' | 'en'`
- Produces（`src/lib/i18n/messages/index.ts`）：`zhTW`（`as const`）、`type Messages`、`en: Messages`、`getMessages(l: Locale): Messages`。
  初始 section：`common: { appName, guestName, languageName, switchLanguage }`
  （zh：`任務排程器`、`訪客`、`中文`、`English`；en：`Task Scheduler`、`Guest`、`English`、`中文`）。
  之後每個 task 往兩份字典加自己的 section。

- [ ] **Step 1: 寫失敗的測試** `test/i18n/locale.test.ts`

```ts
it.each([
  [{ query: 'en', cookie: 'zh-TW' }, 'en'],
  [{ query: 'fr', cookie: 'en' }, 'en'],
  [{ cookie: 'en' }, 'en'],
  [{ acceptLanguage: 'zh-TW,zh;q=0.9,en;q=0.8' }, 'zh-TW'],
  [{ acceptLanguage: 'en-US,en;q=0.9' }, 'en'],
  [{ acceptLanguage: 'en;q=0.5, zh-TW;q=0.9' }, 'zh-TW'],
  [{ acceptLanguage: 'zh-CN' }, 'zh-TW'],
  [{ acceptLanguage: 'ja-JP,ja;q=0.9' }, 'en'],
  [{ acceptLanguage: '' }, 'zh-TW'],
  [{ acceptLanguage: '*' }, 'zh-TW'],
  [{}, 'zh-TW'],
])('resolveLocale(%o) → %s', (input, want) => expect(resolveLocale(input)).toBe(want));

it('localeFromHeaders reads the lang cookie', () => {
  expect(localeFromHeaders(new Headers({ cookie: 'theme=dark; lang=en' }))).toBe('en');
  expect(localeFromHeaders(new Headers({ 'accept-language': 'en-GB' }))).toBe('en');
  expect(localeFromHeaders(new Headers())).toBe('zh-TW');
});
```

規則：依 q 值由高到低（同 q 保持原順序），第一個 `zh*` → `zh-TW`、`en*` → `en`；都沒有時，
header 非空且不是只有 `*` → `en`，否則 `zh-TW`。

`test/i18n/messages.test.ts`：遞迴比對 `zhTW` 與 `en` 的 key 集合完全相同；每個函式葉節點 `en` 與 `zhTW` 的 `.length` 相同；`en` 的每個字串葉節點、以及每個函式葉節點用 `(1, 2, 3)` 呼叫的結果，都不含 `/[　-〿一-鿿＀-￯]/`（`common.switchLanguage` 例外，它本來就是「中文」）。

- [ ] **Step 2: 跑測試確認失敗**：`npx vitest run test/i18n` → FAIL（模組不存在）
- [ ] **Step 3: 實作上述介面**。`Widen<T>`：字串 → `string`；`(...a: A) => string` → 保留參數；物件遞迴。
- [ ] **Step 4: 跑測試確認通過**：`npx vitest run test/i18n` → PASS；`npx tsc --noEmit` 通過
- [ ] **Step 5: Commit** `feat(i18n): locale resolution and typed dictionaries`

### Task 2: 接上 proxy、layout、Provider 與語言切換元件

**Files:**
- Create: `src/lib/i18n/server.ts`、`src/client/i18n.tsx`、`src/components/LanguageSwitch/LanguageSwitch.tsx`（＋`.module.scss`）
- Modify: `proxy.ts`、`app/layout.tsx`、`app/providers.tsx`
- Test: `test/proxy.test.ts`、`test/client/i18n.test.tsx`

**Interfaces:**
- Consumes: Task 1 全部。
- Produces：
  - `getLocale(): Promise<Locale>`、`getServerMessages(): Promise<{ locale: Locale; t: Messages }>`（`src/lib/i18n/server.ts`，用 `cookies()`／`headers()`）
  - `I18nProvider({ locale, children })`、`useLocale(): Locale`、`useT(): Messages`、`useSetLocale(): (l: Locale) => void`（`src/client/i18n.tsx`）。
    context 預設值是 `{ locale: 'zh-TW', t: zhTW }`，**沒有 Provider 時不 throw**（既有元件測試不用改）。
    `useSetLocale` 寫 cookie、立即更新 context、`router.refresh()`。
  - `<LanguageSwitch />`：一個文字按鈕，顯示 `t.common.switchLanguage`，點了切到另一種語言。
  - 字典新增 `metadata: { siteName, titleTemplate, description, ogLocale }`
    （en：`Task Scheduler`、`%s · Task Scheduler`、一句英文描述、`en_US`；zh 沿用 `app/layout.tsx` 現有文字、`zh_TW`）。

- [ ] **Step 1: 寫失敗的測試** `test/proxy.test.ts`（用 `new NextRequest(url)` 呼叫 `proxy`）

```ts
it('?lang=en on /login: 302 to the same URL without lang, sets the cookie', () => {
  const res = proxy(new NextRequest('http://localhost:3000/login?lang=en'));
  expect(res.status).toBe(302);
  expect(res.headers.get('location')).toBe('http://localhost:3000/login');
  expect(res.headers.get('set-cookie')).toMatch(/lang=en/);
});
it('keeps other query params', () => {
  const res = proxy(new NextRequest('http://localhost:3000/b/x?task=1&lang=zh-TW'));
  expect(res.headers.get('location')).toBe('http://localhost:3000/b/x?task=1');
});
it('ignores an unknown lang', () => {
  const res = proxy(new NextRequest('http://localhost:3000/login?lang=fr'));
  expect(res.status).toBe(200);
  expect(res.headers.get('set-cookie')).toBeNull();
});
it('still forwards the path header for guarded pages, but not for /login', () => {
  expect(proxy(new NextRequest('http://localhost:3000/focus?x=1')).headers.get(`x-middleware-request-${REQUEST_PATH_HEADER}`)).toBe('/focus?x=1');
  expect(proxy(new NextRequest('http://localhost:3000/login')).headers.get(`x-middleware-request-${REQUEST_PATH_HEADER}`)).toBeNull();
});
```

多個 `lang` 參數時取第一個，並把全部 `lang` 參數去掉。
matcher 改為 `['/((?!api/|_next/|favicon\\.ico).*)']`。

`test/client/i18n.test.tsx`：一個用 `useT()` 顯示 `t.common.guestName` 的小元件，不包 Provider → `訪客`；包 `<I18nProvider locale="en">` → `Guest`；按 `<LanguageSwitch />`（mock `next/navigation` 的 `useRouter`）→ `document.cookie` 含 `lang=en`，且顯示變成 `Guest`、`refresh` 被呼叫一次。

- [ ] **Step 2: 跑測試確認失敗**：`npx vitest run test/proxy.test.ts test/client/i18n.test.tsx`
- [ ] **Step 3: 實作**
  - `app/layout.tsx`：`<html lang={htmlLang(locale)}>`；`metadata` 改 `generateMetadata()` 讀字典；`locale` 傳給 `Providers`。
  - `app/providers.tsx`：`I18nProvider` 包在最外層；AntD `locale` 依 locale 選 `zh_TW`／`en_US`；`dayjs.locale(locale === 'en' ? 'en' : 'zh-tw')`（import `dayjs/locale/zh-tw`）。
- [ ] **Step 4: 跑測試確認通過**，再跑 `npm test` 全部 → PASS
- [ ] **Step 5: Commit** `feat(i18n): ?lang= handling, server/client locale providers, language switch`

### Task 3: 日期文字與快速新增的英文

**Files:**
- Modify: `src/lib/dates.ts`、`src/lib/quickAddParser.ts`、`src/components/FocusView/FocusView.tsx`（只把日期標題換成 `formatLongDate`）
- Test: `test/dates.test.ts`、`test/quickAddParser.test.ts`

**Interfaces:**
- Produces（`locale` 參數預設 `'zh-TW'`，既有呼叫與測試不用改）：
  - `formatMonthDay(iso, locale?)`：en `Dec 3`
  - `weekdayLabel(iso, locale?)`：en `Thu`
  - `relativeDue(iso, today, locale?)`：en `Today`／`Tomorrow`／`In 3 days`／`1 day overdue`／`2 days overdue`
  - `formatLongDate(iso, locale?)`（新）：zh `12月3日 星期四`（就是 FocusView 現有的輸出）、en `Thursday, December 3`
  - `parseQuickAdd(input, today, locale?)`：解析不看 locale；只有 `chips` 文字依 locale（en：`Priority High`、`#tag`、`Tomorrow · Dec 4`）。
- 字典不需要新 section（這兩個檔案是純函式，英文寫在檔內；它們的中文由 Task 9 的白名單處理）。

- [ ] **Step 1: 寫失敗的測試**（today = `2026-12-03`，星期四）

```ts
expect(formatLongDate('2026-12-03', 'en')).toBe('Thursday, December 3');
expect(formatLongDate('2026-12-03')).toBe('12月3日 星期四');
expect(relativeDue('2026-12-01', '2026-12-03', 'en')).toBe('2 days overdue');
expect(relativeDue('2026-12-02', '2026-12-03', 'en')).toBe('1 day overdue');
expect(relativeDue('2026-12-06', '2026-12-03', 'en')).toBe('In 3 days');

const p = (s: string) => parseQuickAdd(s, '2026-12-03', 'en');
expect(p('Fix bug !high #frontend tomorrow')).toMatchObject({ title: 'Fix bug', priority: 1, tags: ['frontend'], dueDate: '2026-12-04', chips: ['Priority High', '#frontend', 'Tomorrow · Dec 4'] });
expect(p('Ship !URGENT today').priority).toBe(0);
expect(p('Plan friday').dueDate).toBe('2026-12-04');
expect(p('Plan thursday').dueDate).toBe('2026-12-10');           // 今天之後最近的那天（1–7 天後）
expect(p('Plan next monday').dueDate).toBe('2026-12-07');        // 同「下週一」
expect(p('Plan 下週一').dueDate).toBe('2026-12-07');              // 中文在英文介面也能用
expect(parseQuickAdd('修 bug !high 明天', '2026-12-03').dueDate).toBe('2026-12-04'); // 英文在中文介面也能用
expect(p("Review today's PR")).toMatchObject({ title: "Review today's PR", dueDate: null });
expect(p('Buy sun cream sat').dueDate).toBeNull();               // 不接受縮寫
```

- [ ] **Step 2: 跑測試確認失敗**：`npx vitest run test/dates.test.ts test/quickAddParser.test.ts`
- [ ] **Step 3: 實作**。英文關鍵字不分大小寫，前後必須是字串開頭／結尾或空白（同 `!`、`#` 的規則）。只接受週幾的完整英文名稱（`monday`…`sunday`）與 `next <完整名稱>`；不接受 `mon`／`sat`／`sun` 等縮寫（它們也是一般英文單字）。Date 用 ISO 的年月日組出來，不要被伺服器時區影響。
- [ ] **Step 4: 跑測試確認通過**
- [ ] **Step 5: Commit** `feat(i18n): English dates and quick-add keywords`

### Task 4: 伺服器只說英文與代碼；結構化匯入警告；預設看板名稱依語言

**Files:**
- Create: `src/lib/importWarnings.ts`
- Modify: `src/server/http.ts`、`src/server/rateLimit.ts`、`src/server/auth.ts`、`src/server/services/{tasks,quota,boards,importExport,guests}.ts`、`src/lib/legacy.ts`、`src/lib/validation.ts`、`app/api/boards/route.ts`
- Test: `test/legacy.test.ts`、`test/api/*.test.ts`、`test/auth.test.ts`、`test/http.test.ts`、`test/validation.test.ts`

**Interfaces:**
- Produces：
  - `type ImportWarningCode = 'INVALID_ROW' | 'MISSING_TITLE' | 'TITLE_TRUNCATED' | 'DESCRIPTION_TRUNCATED' | 'INVALID_STATUS' | 'INVALID_PRIORITY' | 'INVALID_DUE_DATE' | 'SUBTASKS_TRUNCATED' | 'TAGS_TRUNCATED' | 'DEPENDENCIES_TRUNCATED' | 'CYCLE_DROPPED'`
  - `interface ImportWarning { code: ImportWarningCode; row: number; limit?: number }`（`row` 從 1 起算；`limit` 只在 `*_TRUNCATED` 帶上限值）
  - 匯入與舊資料匯入回應的 `warnings: ImportWarning[]`
  - `DEFAULT_BOARD_NAMES: Record<Locale, string>` = `{ 'zh-TW': '我的看板', en: 'My board' }`（`boards.ts`）；`ensureDefaultBoard(db, userId, locale: Locale = 'zh-TW')`；`listBoards(db, userId, locale: Locale = 'zh-TW')`
  - 舊資料匯入（`src/lib/legacy.ts` 與 `app/api/import/local`）沒有看板名稱的資料，改用 `DEFAULT_BOARD_NAMES[localeFromHeaders(req.headers)]`；`legacy.ts` 刪掉自己的 `DEFAULT_BOARD_NAME`。
  - `API_ERROR_CODES`（`as const` 陣列）與 `type ApiErrorCode`，放在新檔 `src/lib/apiErrorCodes.ts`：18 個 `ApiError` 代碼＋`VALIDATION_ERROR`、`INTERNAL_ERROR`。`ApiError` 建構子的 `code` 參數改成 `ApiErrorCode`，打錯代碼就過不了 `tsc`。
  - Better Auth 名稱／頭像錯誤帶代碼 `INVALID_NAME`／`INVALID_IMAGE`。
  - `src/server/services/guests.ts` 的 `GUEST_NAME` 不變（資料庫值）。

- [ ] **Step 1: 改測試成新的契約**
  - `test/legacy.test.ts`：`expect(r.warnings).toContainEqual({ code: 'INVALID_PRIORITY', row: 2 })`、`{ code: 'MISSING_TITLE', row: 1 }`、`{ code: 'SUBTASKS_TRUNCATED', row: 1, limit: 50 }`、`toEqual([{ code: 'INVALID_DUE_DATE', row: 1 }])`。
  - 匯入 API：含循環的檔案 → `warnings` 含 `{ code: 'CYCLE_DROPPED', row: <該筆從 1 起算> }`。
  - 找出所有斷言中文 `message` 的 API 測試（`grep -rnP '[\x{4e00}-\x{9fff}]' test/api test/auth.test.ts test/http.test.ts test/validation.test.ts`），改成斷言 `code`；保留中文的只能是使用者內容（任務標題、看板名稱）。
  - `test/auth.test.ts`：帶 `cookie: lang=en` 註冊 → 新帳號唯一的看板叫 `My board`；不帶 → `我的看板`；名稱太長 → `code: 'INVALID_NAME'`。
  - 新增：一個沒有看板的使用者，`GET /api/boards` 帶 `accept-language: en` → `My board`。
  - 新增：所有 `ApiError`／`APIError` 的 `message` 不含中日韓文字（掃 `src/server`、`src/lib/legacy.ts`、`src/lib/validation.ts` 的原始碼，抓 `new ApiError(` 與 `new APIError(` 起頭的呼叫，含跨行的參數；至少要抓到 15 個呼叫，否則失敗）。
  - 新增：舊資料匯入帶 `accept-language: en`、資料裡沒有看板名稱 → 建立的看板叫 `My board`。
- [ ] **Step 2: 跑測試確認失敗**：`npm test`
- [ ] **Step 3: 實作**。所有伺服器訊息改英文（例：`Task not found`、`Too many requests, try again later`、`Invalid input`、`Internal server error`）。Better Auth user create `after(user, ctx)` 用 `ctx?.headers ?? ctx?.request?.headers` 取 locale（沒有就 `zh-TW`）。`api.ts` 的 `warnings` 型別改成 `ImportWarning[]`（只改型別；顯示在 Task 5）。
- [ ] **Step 4: 跑測試確認通過**：`npm test`、`npx tsc --noEmit`
- [ ] **Step 5: Commit** `feat(api)!: English API messages, structured import warnings, localized default board`

### Task 5: 用戶端依代碼顯示錯誤與警告

**Files:**
- Modify: `src/client/api.ts`、`src/client/store.ts`、`app/providers.tsx`、`app/(auth)/login/authErrors.ts`、`src/components/Sidebar/DeleteAccountDialog.tsx`（只改 `deleteErrorMessage`）、`src/components/DataMenu/DataMenu.tsx`（只改警告清單）、`src/components/LegacyImportBanner/LegacyImportBanner.tsx`（只改警告清單）
- Test: `test/authErrors.test.ts`、`test/client/errorMessage.test.ts`（新）、`test/components/DataMenu.test.tsx`、`test/components/DeleteAccountDialog.test.tsx`

**Interfaces:**
- Consumes: Task 1 `Messages`、Task 2 `useT`、Task 4 `ImportWarning`。
- Produces：
  - 字典 `errors: { generic: (status: number | string) => string; taskGone; codes: Record<ApiErrorCode, string> }`，`ApiErrorCode` 來自 Task 4 的 `src/lib/apiErrorCodes.ts`。`RATE_LIMITED` 用現有的「操作太頻繁，請稍後再試」。
  - 字典 `auth.errors`：`generic`、`notLinked`、`alreadyRegistered`、`passwordLength`、`invalidCredentials`、`invalidEmail`、`invalidName`、`invalidImage`、`tooMany: (seconds?: string) => string`；字典 `deleteAccount.errors`：`invalidPassword`、`passwordRequired`、`sessionExpired`、`tooMany`、`generic`。
  - 字典 `importWarnings: Record<ImportWarningCode, (row: number, limit?: number) => string>`（zh 照現有句子，例：`第 2 筆：優先級無效，已設為「中」`）。
  - `errorMessage(error: unknown, t: Messages): string`（`api.ts`）；store 的 thunk extra 加 `t: () => Messages`，Providers 傳一個讀 ref 的 getter，所以換語言不用重建 store。
  - `authErrorMessage(e, retryAfter, t: Messages['auth']['errors'])`；`deleteErrorMessage(error, t: Messages['deleteAccount']['errors'])`。
  - 伺服器的 `message` 不再出現在畫面上。

- [ ] **Step 1: 寫失敗的測試**
  - `errorMessage({ status: 409, data: { error: { code: 'DEPENDENCY_CYCLE', message: 'x' } } }, en)` → `en.errors.codes.DEPENDENCY_CYCLE`；未知代碼 `'WHATEVER'`、status 418 → `en.errors.generic(418)`；`'FETCH_ERROR'` → `en.errors.generic('FETCH_ERROR')`。
  - 換語言：用同一個 store，extra 的 getter 先回 zhTW 再回 en，兩次 toast 的文字分別是中文和英文。
  - `authErrors.test.ts`：既有中文案例改成傳 `zhTW.auth.errors`，再加 en：429＋`'30'` → `Too many attempts. Try again in 30 seconds.`；`INVALID_NAME` → `en.auth.errors.invalidName`。
  - DataMenu：匯入回 `warnings: [{ code: 'CYCLE_DROPPED', row: 3 }]` → 對話框顯示 `第 3 筆：前置任務形成循環，已移除`；包 en Provider 時 → `Row 3: a dependency formed a cycle and was removed`。
- [ ] **Step 2: 跑測試確認失敗**
- [ ] **Step 3: 實作**
- [ ] **Step 4: 跑測試確認通過**：`npm test`
- [ ] **Step 5: Commit** `feat(i18n): client-side error and import-warning text by code`

### Task 6: 登入頁、隱私權說明、橫幅

**Files:**
- Modify: `app/(auth)/login/LoginForm.tsx`、`app/(auth)/login/page.tsx`、`app/(auth)/login/login.module.scss`、`app/privacy/page.tsx`、`src/components/GuestBanner/GuestBanner.tsx`、`src/components/LegacyImportBanner/LegacyImportBanner.tsx`
- Create: `app/privacy/PrivacyZh.tsx`（現有內容原封不動搬進來）、`app/privacy/PrivacyEn.tsx`
- Test: `test/app/login.test.tsx`、`test/app/privacy.test.tsx`、`test/components/GuestBanner.test.tsx`、`test/components/LegacyImportBanner.test.tsx`

**Interfaces:**
- Consumes: `useT`、`getServerMessages`、`<LanguageSwitch />`。
- Produces：字典 `login`、`guestBanner`、`legacyImport`、`privacy: { title }` section。

- [ ] **Step 1: 寫失敗的測試**（每個檔案加 en 案例，用 `<I18nProvider locale="en">` 包住）
  - 登入頁：按鈕 `Try it without signing up`、分頁 `Sign in`／`Sign up`、`Privacy` 連結指向 `/privacy`、`LanguageSwitch` 顯示 `中文`；中文模式顯示 `English`。
  - 隱私權頁：en 的 `h1` 是 `Privacy`，有 `Last updated: 2026-12-03`；zh 的既有斷言不變。
  - GuestBanner en：`Sign up for a real account`（對應「註冊正式帳號」）。
- [ ] **Step 2: 跑測試確認失敗**
- [ ] **Step 3: 實作**。登入頁的語言切換放在卡片底部「隱私權說明」旁，不能擋到「不註冊，直接試用」；隱私權頁放在 `回到網站` 旁。`page.tsx` 用 `generateMetadata` 給各語言的 `title`。`PrivacyEn` 內容與中文版逐段對應（同樣的 6 個 h2）。
- [ ] **Step 4: 跑測試確認通過**
- [ ] **Step 5: Commit** `feat(i18n): login, privacy and banners in English`

### Task 7: 側欄、帳號選單、指令面板、資料對話框、復原提示

**Files:**
- Modify: `src/components/Sidebar/{Sidebar,BoardItem,NewBoardModal,ShortcutsDialog,UserMenu,DeleteAccountDialog}.tsx`、`src/lib/theme.ts`（刪 `THEME_LABEL`，改字典 `theme`）、`src/components/CommandPalette/CommandPalette.tsx`、`src/client/commands.ts`（只動面板動作與 undo 標籤）、`src/components/DataMenu/DataMenu.tsx`、`src/components/UndoToast/UndoToast.tsx`、`src/client/undo.tsx`
- Test: `test/components/{Sidebar,CommandPalette,DataMenu,DeleteAccountDialog}.test.tsx`

**Interfaces:**
- Consumes: `useT`、`useLocale`、`useSetLocale`。
- Produces：字典 `sidebar`、`userMenu`、`theme`、`shortcuts`、`palette`、`dataMenu`、`deleteAccount`（除 errors 外）、`undo` section。
  - 帳號選單新增子選單 `t.userMenu.language`（zh `語言`、en `Language`），兩個選項各用自己的語言名稱 `中文`、`English`，目前語言打勾。
  - 指令面板新增動作 `t.palette.switchLanguage`（zh `切換語言（English）`、en `Switch language (中文)`），id `switch-language`。
  - 試用帳號名稱顯示：`user.isAnonymous ? t.common.guestName : user.name`（側欄與帳號選單都是）。

- [ ] **Step 1: 寫失敗的測試**（en Provider）
  - Sidebar：帳號選單有 `Privacy`、`Sign out`、`Delete account…`、`Language`；選 `English`／`中文` 呼叫 `useSetLocale`（mock）；試用帳號顯示 `Guest`，選單裡有 `End trial`、沒有 `Delete account…`。
  - CommandPalette：輸入 `lang` 出現 `Switch language (中文)`，Enter 後 setLocale 收到 `'zh-TW'`；`Import / Export` 動作存在且可用。
  - DeleteAccountDialog en：標題 `Delete account`、按鈕 `Delete account permanently`、輸入 `delete` 確認（en 模式的確認字是 `delete`，zh 仍是 `刪除`）。
  - DataMenu en：`Export everything`、`Export this board`、`Import`。
- [ ] **Step 2: 跑測試確認失敗**
- [ ] **Step 3: 實作**
- [ ] **Step 4: 跑測試確認通過**：`npm test`
- [ ] **Step 5: Commit** `feat(i18n): sidebar, menus, command palette and dialogs in English`

### Task 8: 看板、卡片、詳細欄、今日焦點、通知、範例任務

**Files:**
- Modify: `src/components/{BoardView/BoardView,TaskColumn/TaskColumn,TaskCard/TaskCard,QuickAdd/QuickAdd,StatsStrip/StatsStrip,TopBar/TopBar,TopBar/FilterPanel,TaskDetailPanel/TaskDetailPanel,TaskDetailPanel/TaskFields,TaskDetailPanel/SubtaskList,FocusView/FocusView}.tsx`、`src/client/useNotifications.ts`、`src/client/commands.ts`（`STATUS_LABEL` 改字典、`loadSamples` 用目前語言）、`src/lib/sampleTasks.ts`
- Create: `src/lib/i18n/samples/zh-TW.ts`（現有 `SAMPLE_TASKS` 搬過來）、`src/lib/i18n/samples/en.ts`
- Test: `test/sampleTasks.test.ts`、`test/components/{BoardView,TaskCard,TaskDetailPanel,FocusView,QuickAdd,StatsStrip}.test.tsx`

**Interfaces:**
- Consumes: Task 3 的日期函式（傳 `useLocale()`）、`parseQuickAdd(…, locale)`。
- Produces：`sampleTasks(locale: Locale): SampleTask[]`；字典 `status`（`To do`／`In progress`／`Done`）、`priority`（`Urgent`／`High`／`Medium`／`Low`）、`board`、`taskCard`、`quickAdd`、`stats`、`topBar`、`filters`、`detail`、`focus`、`notifications` section；`detail.createdAtFormat`（dayjs 格式字串：zh `YYYY年M月D日 HH:mm`、en `MMM D, YYYY HH:mm`）。

- [ ] **Step 1: 寫失敗的測試**
  - `sampleTasks`：兩種語言筆數相同；逐筆 `status`、`priority`、`dueInDays`、`completedInDays`、`subtasks.length`、`subtasks[i].done` 相同；每個 `dependsOnTitles` 都對得到同一語言清單裡的標題；en 的標題、描述、標籤、子任務不含中日韓文字。
  - TaskCard en：逾期 2 天的卡片顯示 `2 days overdue`；已完成顯示 `Done`／`Completed Dec 1`。
  - FocusView en：標題日期 `Thursday, December 3`（today 固定 2026-12-03），空狀態按鈕 `Load sample tasks`、`Go to board`。
  - QuickAdd en：placeholder 是英文，輸入 `Fix !high tomorrow` 顯示 chip `Priority High`。
  - BoardView en：三欄標題 `To do`、`In progress`、`Done`。
  - useNotifications en：逾期任務的通知標題是 `Task overdue`、即將到期是 `Task due soon`（mock `Notification`）。
- [ ] **Step 2: 跑測試確認失敗**
- [ ] **Step 3: 實作**
- [ ] **Step 4: 跑測試確認通過**：`npm test`
- [ ] **Step 5: Commit** `feat(i18n): board, cards, details, Today view and sample tasks in English`

### Task 9: 防漏翻關卡、e2e、分享預覽圖、文件

**Files:**
- Create: `test/i18n/no-hardcoded-cjk.test.ts`、`e2e/english.spec.ts`、`public/og-zh.png`（由 `app/opengraph-image.png` 移過來）、`public/og-en.png`
- Delete: `app/opengraph-image.png`（Next 的檔案式 metadata 會蓋過 `generateMetadata`，所以兩張圖都改由 `generateMetadata` 指定）
- Modify: `app/layout.tsx`（`openGraph.images`、`twitter.images` 依語言）、`README.md`、被改動檔案的檔頭註解

**Interfaces:**
- Consumes: 前面所有 task。

- [ ] **Step 1: 寫關卡測試** `test/i18n/no-hardcoded-cjk.test.ts`
  - 掃 `app/**/*.{ts,tsx}`、`src/**/*.{ts,tsx}`、`proxy.ts`；去掉 `//` 與 `/* */` 註解後，若任何一行含 `/[　-〿一-鿿＀-￯]/` 就失敗，訊息列出 `檔案:行號`。
  - 白名單（完整路徑）：`src/lib/i18n/messages/zh-TW.ts`、`src/lib/i18n/samples/zh-TW.ts`、`app/privacy/PrivacyZh.tsx`、`src/lib/quickAddParser.ts`、`src/lib/dates.ts`、`src/server/services/guests.ts`、`src/server/services/boards.ts`、`src/client/i18n.tsx`（若用到 `中文` 作為語言名稱則改從字典取，這行可刪）。
  - 先斷言掃到的檔案數 ≥ 60，否則失敗（glob 寫錯時要紅不是綠）。
  - 加一個自我測試：對一段含中文字串的假原始碼，掃描函式回報 1 筆；同一段只在註解裡有中文 → 0 筆。
- [ ] **Step 2: 跑 `npx vitest run test/i18n`**。若有漏網的字串，回到所屬元件改成字典，直到通過。
- [ ] **Step 3: e2e** `e2e/english.spec.ts`（`test.use({ storageState: { cookies: [], origins: [] } })`）：`/login?lang=en` → 網址變成 `/login`、看到 `Try it without signing up` → 按下 → 到 `/focus` 等範例任務出現 → `document.body.innerText` 不含中日韓文字 → 點側欄 `My board` → 同樣檢查 → `Switch language` 從指令面板切回中文 → 看到 `今日焦點`。沒有 `DATABASE_URL` 時照既有慣例自動略過。
- [ ] **Step 4: 分享預覽圖**：`public/og-en.png` 1200×630，版面同中文版（左側標題 `Task Scheduler`、三行英文說明、四個技術標籤；右側英文介面截圖，用試用帳號與英文範例任務拍）。`generateMetadata` 依語言指向 `/og-zh.png`／`/og-en.png`。用 `curl -s localhost:3000/login | grep og:image` 確認兩種 cookie 各指向正確的圖。
- [ ] **Step 5: 文件**
  - README：「其他功能」加「語言：English／中文」與 `?lang=en` 連結；English summary 改成「The UI is available in English and Traditional Chinese」並附 `https://task-scheduler-rouge-gr925.vercel.app/login?lang=en`；給開發者新增「多語系」一節（字典位置、新增字串的方法、`Widen` 型別、CJK 關卡、伺服器只回代碼）；`api` 的匯入回應說明改成結構化 `warnings`；截圖說明加一張英文介面截圖（`docs/screenshot-en.png`，看板或今日焦點，試用帳號）。
  - 檔頭註解：Task 1–8 動過的檔案逐一確認描述與行為一致。
- [ ] **Step 6: 全部驗證**：`npx tsc --noEmit`、`npm run lint`、`npm test`、`npm run build` 全綠；本機正式版用 Lighthouse 13.7.0 重跑 `/login` 與 `/privacy`（中英各一次、手機），四項分數不低於 README 現有數字。
- [ ] **Step 7: Commit** `feat(i18n): CJK guard, English e2e, English share image, docs`
