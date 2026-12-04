# 任務排程器 Task Scheduler

[![CI](https://github.com/s0912758806p/Task-scheduler/actions/workflows/ci.yml/badge.svg?branch=release)](https://github.com/s0912758806p/Task-scheduler/actions/workflows/ci.yml)
[![Daily Uptime Check](https://github.com/s0912758806p/Task-scheduler/actions/workflows/daily-uptime.yml/badge.svg)](docs/uptime.md)

一個用看板管理待辦事項的網站。把工作分成「待處理／進行中／已完成」三欄，拖曳就能換狀態；「今日焦點」會把所有看板裡逾期、今天到期、快到期的事情排在一起，打開就知道今天該先做什麼。資料存在雲端，換電腦或用手機登入，看到的都是同一份。

**網站入口：<https://task-scheduler-rouge-gr925.vercel.app/>**（不用註冊，按「不註冊，直接試用」就能操作）

![操作示範：從今日焦點進入看板，用「修正登入頁錯誤 !高 #前端 明天」快速新增任務，把「完成專案需求分析」拖到進行中，再按 ⌘K 搜尋 API 跳到該任務的詳細內容](./docs/demo.gif)

> 想看技術面，直接跳到[技術亮點](#技術亮點)與[架構](#架構)。
>
> 截圖說明：操作示範、手機版與登入頁在本機用試用帳號與內建的範例任務拍攝（2026-12-03，登入頁同日重拍以加入「隱私權說明」連結）；其餘畫面在本機用示範帳號拍攝（2026-11-26）。英文介面截圖（`docs/screenshot-en.png`）同日在本機用試用帳號與英文範例任務拍攝。都不含任何真實使用者的資料。

## English summary

A kanban task manager with a cross-board **Today** view that groups everything overdue, due today and due this week, so you know what to do first. The UI is available in English and Traditional Chinese: <https://task-scheduler-rouge-gr925.vercel.app/login?lang=en> (your choice is remembered in a `lang` cookie).

- **Quick add in English:** the quick-add box understands `!urgent` / `!high` / `!medium` / `!low`, `#tags`, `today`, `tomorrow`, full weekday names (`friday` = the next Friday) and `next monday`, in any UI language and case-insensitive. Words must be whitespace-delimited (`today's` stays in the title) and abbreviations such as `Mon` are not parsed. Chinese keywords keep working too.
- **Try it without signing up:** the login page's "Try it without signing up" (「不註冊，直接試用」) button creates a guest account with sample tasks; guests and their data are deleted after 24 hours.
- **Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Ant Design · Redux Toolkit / RTK Query · Better Auth · Drizzle ORM · Supabase Postgres · Vercel. Tested with Vitest + PGlite (in-memory Postgres) and Playwright; CI runs type-check, lint, tests and build on every pull request, plus the Playwright end-to-end suite against the production build on a throw-away Postgres (no secrets needed).
- **Engineering highlights** (details in [技術亮點](#技術亮點)):
  - Optimistic updates with rollback, plus a command-based undo / redo stack.
  - Fractional card positions: a drag usually writes one row; a column is renumbered only when the gap runs out.
  - Dependency-cycle checks: a DFS from the new edge on edit, and a single linear pass over a whole imported file.
  - Rate limits stored in Postgres, so they hold across serverless instances.
  - Per-user data isolation on every query, zod validation, same-origin + JSON checks against CSRF, and security headers.
- **Your data:** export the whole account as one JSON file, delete the account yourself (password-confirmed), and a plain-language [privacy page](https://task-scheduler-rouge-gr925.vercel.app/privacy).
- **Lighthouse:** 100 in accessibility, best practices and SEO on every page; performance 94–100 (see [Lighthouse 分數](#lighthouse-分數)).
- **Monitoring:** a daily GitHub Action probes production and logs the result to [`docs/uptime.md`](docs/uptime.md).

## 開始使用

<img src="./docs/screenshot-login.png" alt="登入頁：最上方是「不註冊，直接試用」按鈕，下面是登入／註冊兩個分頁，註冊需要填名稱、Email、密碼與確認密碼，最下方是「隱私權說明」連結" width="320" align="right">

1. 打開上面的網站入口，會看到登入頁。
   **只想先看看？** 按最上面的「不註冊，直接試用」，會立刻建立一個試用帳號並放好一組範例任務，可以直接拖曳、編輯、刪除。試用帳號和裡面的資料會在 24 小時後自動刪除；畫面上方的「註冊正式帳號」可以隨時改註冊（試用資料不會帶過去）。
2. **第一次使用**：切到「註冊」分頁，填名稱、Email、密碼（8 到 128 個字元），再輸入一次密碼確認，按「註冊」。
3. 註冊完會直接登入並進到「今日焦點」。系統已經幫你建好一個「我的看板」；還沒有任何任務時，「今日焦點」會說明這頁的用途，並提供「載入範例任務」和「前往看板」兩個按鈕。
4. 點左側的「我的看板」。看板是空的時候可以按「載入範例任務」先看看效果，或直接在任一欄頂端輸入任務標題、按 Enter 新增。
5. **之後再來**：在「登入」分頁輸入 Email 和密碼即可。要登出，點左下角你的名稱，選「登出」；同一個選單裡也有「隱私權說明」和「刪除帳號…」。

登入頁如果有出現「使用 GitHub 登入」或「使用 Google 登入」按鈕，也可以直接用那個帳號登入；沒有出現就表示目前網站沒有開放這種方式。

<br clear="right">

## 怎麼用

### 今日焦點

| 今日焦點（深色模式） | 手機版 |
|:---:|:---:|
| ![今日焦點：已逾期、今天到期、接下來 7 天、等待前置任務四組，右側是建議先處理、看板進度與過去 7 天完成數](./docs/screenshot-focus-dark.png) | <img src="./docs/screenshot-mobile.png" alt="手機版看板：頂列有選單、看板名稱、復原、重做與搜尋，下面一排是篩選、排序、選取，再用分頁切換待處理、進行中、已完成，右下角有圓形新增按鈕" width="240"> |

把所有看板的任務分成「已逾期／今天到期／接下來 7 天／等待前置任務」四組，右側會建議你先處理哪一件，並顯示各看板的完成進度和過去 7 天完成了幾件。點每列前面的圓圈就能把那件事標記為完成。

### 看板與任務

![看板頁：左側是看板清單，中間是待處理、進行中、已完成三欄任務卡片，右側開著「設計資料庫結構」的詳細內容](./docs/screenshot.png)

英文介面（同一個看板，範例任務為英文版）：

![English UI: the My board page with the To do, In progress and Done columns and the detail panel open on "Design the database schema"](./docs/screenshot-en.png)

- **新增看板**：左側「新增看板」，例如工作一個、私事一個。
- **新增任務**：每一欄頂端的「快速新增」輸入框，或右上角「新增任務」按鈕。
- **換狀態、排順序**：直接拖曳卡片。
- **看詳細內容**：點卡片，右側會打開詳細欄，可以改標題、描述、優先級、截止日、標籤、子任務和前置任務，改完立即儲存，不會擋住看板。
- **篩選**：看板上方的「逾期」「今天到期」「緊急」等統計標籤點一下就會篩選；另有「篩選」「排序」和搜尋。
- **一次處理多筆**：按「選取」勾選多張卡片，一起換狀態或刪除。
- **前置任務**：設定「A 要等 B 做完才能開始」。B 還沒完成時，A 會標示「等待前置任務」，不能被移到進行中。
- **刪錯了也沒關係**：刪除任務不會再問一次，畫面下方會出現約 6 秒的「復原」按鈕；任何修改都能用 `⌘Z`（Windows 用 `Ctrl+Z`）復原。只有刪除整個看板時會先確認。

### 快速新增的寫法

在「快速新增」框裡可以一次寫好優先級、標籤和截止日，輸入時會即時預覽解析結果。

| 寫法 | 效果 | 範例 |
|------|------|------|
| `!緊急` `!高` `!中` `!低`（或 `!0`–`!3`，全形 `！` 也可） | 優先級，沒寫就是「中」 | `!高` |
| `#標籤`（全形 `＃` 也可），可以寫好幾個 | 標籤 | `#前端 #bug` |
| `今天` `明天` `後天` | 截止日 | `明天` |
| `下週一` … `下週日` | 下週的那一天 | `下週五` |
| `!urgent` `!high` `!medium` `!low` | 優先級（英文，不分大小寫） | `!high` |
| `today` `tomorrow` | 截止日（英文） | `tomorrow` |
| `monday` … `sunday` | 今天之後最近的那一天（1–7 天後；若今天就是週四，`thursday` 是下週四） | `friday` |
| `next monday` … `next sunday` | 和 `下週一` … `下週日` 一樣：下週的那一天 | `next friday` |
| `月/日` | 今年的那天；已經過了就是明年 | `12/25` |
| 其他文字 | 任務標題 | |

例如輸入 `修 bug !高 #前端 明天`，會建立標題「修 bug」、優先級高、標籤「前端」、明天到期的任務。`!` 和 `#` 要放在開頭或空格後面才會被當成語法（所以 `C#` 仍是標題的一部分）。

英文寫法（上表的 `!urgent`、`today`、`monday`、`next monday` 等）不分大小寫，**不論介面是中文還是英文都能用**，也可以和中文寫法混用。規則：英文字必須前後是空白或在整句的開頭／結尾，所以 `today's` 不會被當成日期；星期只認完整名稱，`Mon`、`Sat` 這類縮寫不算。同一種語法重複時，同一種語言取最後一個，中英文混用時英文優先（`x !high !低` 是高、`x 明天 today` 是今天）。注意這是行為改變：中文標題裡獨立出現的英文星期或 `today`／`tomorrow`（例如「準備 Monday 會議」）現在會被當成截止日；不想被解析時，把它和相鄰的字連在一起寫，或加上不是空白的字元（例如 `Monday's`）。

### 指令面板（⌘K）

![指令面板：輸入「API」後列出符合的任務「撰寫 API 規格文件」](./docs/screenshot-palette.png)

按 `⌘K`（Windows 用 `Ctrl+K`）或點左上角搜尋框，可以搜尋所有看板的任務並直接跳過去，也能執行常用動作：新增任務、前往今日焦點、切換看板或主題、匯入／匯出、開啟到期提醒、復原。找不到符合的任務時按 Enter，會用你輸入的文字新增一個任務。

### 其他功能

- **語言：English／中文**：介面有繁體中文與英文兩種。第一次進站依瀏覽器語言決定（中文用中文，其他語言用英文，沒有語言資訊時用中文）；之後在登入頁與隱私權說明頁的語言按鈕（登入頁在最下面一排）、左下角你的名稱選單的「語言」，或指令面板的「切換語言」切換，選擇會記在 `lang` cookie（保存一年）。網址加上 `?lang=en` 或 `?lang=zh-TW` 也能直接指定，例如 <https://task-scheduler-rouge-gr925.vercel.app/login?lang=en>。你自己建立的看板、任務、標籤不會被翻譯；內建的範例任務與新帳號的預設看板（「我的看板」／`My board`）則依建立當下的語言。
- **深色模式**：左下角可切換淺色／深色／跟隨系統。
- **手機**：側欄收進左上角選單、復原／重做在頂列右側、看板一次顯示一欄（用上方分頁切換）、任務詳細內容從下方滑出，右下角有新增按鈕。
- **到期提醒**：預設關閉，網站不會一打開就跟你要通知權限。在左下角或指令面板按「開啟到期提醒」並允許通知後，只要分頁開著，每 10 分鐘會檢查一次已逾期和 24 小時內到期的任務，同一件只提醒一次。
- **匯入／匯出**：左下角「匯入／匯出」可以把目前看板存成 JSON 檔備份，或按「匯出全部資料」把帳號名稱、email、所有看板與任務存成一個檔案（在今日焦點也能用）。匯入只接受單一看板的檔案，而且**只會取代目前這個看板**的任務，其他看板不受影響，匯入後也能用 `⌘Z` 復原。
- **刪除帳號**：點左下角你的名稱 →「刪除帳號…」。用 email＋密碼註冊的帳號要輸入密碼，用 GitHub／Google 登入的帳號要輸入「刪除」兩個字確認。帳號、所有看板與任務會立即永久刪除，無法復原，所以對話框裡有「先下載全部資料」的連結。試用帳號沒有這個選項，改用「結束試用」。
- **舊版資料搬家**：如果你用過舊版（資料存在瀏覽器裡的那一版），登入後頁面上方會詢問要不要匯入。按「略過」也不會刪掉舊資料。

### 快捷鍵

在輸入框裡打字時，單一按鍵的快捷鍵不會觸發。按 `?` 隨時可以看這張表。

| 按鍵 | 功能 |
|------|------|
| `⌘K` / `Ctrl+K` | 開啟指令面板 |
| `N` | 新增任務 |
| `/` | 跳到搜尋 |
| `Esc` | 關閉詳細欄或視窗 |
| `1`–`9` | 切換到第幾個看板 |
| `G` 再按 `F` | 前往今日焦點 |
| `⌘Z` / `Ctrl+Z` | 復原 |
| `⌘⇧Z` / `Ctrl+Y` | 重做 |
| `?` | 快捷鍵說明 |

## 常見問題

**忘記密碼怎麼辦？**
目前沒有「忘記密碼」功能，請聯絡網站管理者協助。

**試用帳號是什麼？資料會留多久？**
登入頁的「不註冊，直接試用」會建立一個只屬於你的試用帳號（附範例任務），別人看不到。它在建立 24 小時後連同所有看板和任務一起刪除；在左下角選「結束試用」或按上方的「註冊正式帳號」則會立刻刪除。試用資料不會搬到正式帳號。

**出現「嘗試太多次，請 N 秒後再試」？**
為了防止有人亂猜密碼，同一個網路位址（IP）每分鐘最多嘗試登入 5 次、註冊 3 次、建立試用帳號 3 次。等畫面上的秒數過了再試就好。

**出現「操作太頻繁，請稍後再試」？**
為了保護網站，每個帳號每分鐘最多做 120 次新增、修改、移動或刪除，匯入最多 5 次。等一分鐘再試就好，正常使用不會碰到。

**出現「每個帳號最多 100 個看板」或「任務數量已達上限」？**
每個帳號最多 100 個看板、20,000 筆任務。刪除的任務在 24 小時內還能復原，這段期間也算在 20,000 筆裡，24 小時後才會真正清掉。

**出現「email 或密碼錯誤」？**
可能是 email 打錯，也可能是密碼錯。為了不讓別人藉此打聽誰有註冊，畫面不會告訴你是哪一個。注意密碼前後的空白也算在密碼裡。

**出現「這個 email 已經用另一種方式註冊過……」？**
代表這個 email 之前用另一種方式（例如 email＋密碼）註冊過，請改用當初的方式登入。如果你**從來沒有**用這個 email 註冊過，可能是別人搶先用了你的 email，請聯絡網站管理者處理。

**怎麼把資料全部帶走，或刪除帳號？**
「匯入／匯出」→「匯出全部資料」會下載一個包含所有看板與任務的 JSON 檔。刪除帳號在左下角你名稱的選單裡（見上方[其他功能](#其他功能)）。網站存了哪些資料、存多久，寫在[隱私權說明](https://task-scheduler-rouge-gr925.vercel.app/privacy)。

**刪除帳號時出現「為了安全，請先登出再重新登入」？**
用 GitHub／Google 登入的帳號沒有密碼可以確認，所以只允許在登入 24 小時內刪除。登出再登入一次，就可以刪除。

**我的資料別人看得到嗎？**
看不到。每個帳號的看板和任務完全分開，只有你登入後才看得到自己的資料。

**換電腦或用手機也能看到嗎？**
可以。資料存在雲端，用同一個帳號登入就是同一份。

## 你的資料與安全

- **只有你看得到你的資料**：每一次讀寫都會先確認是你本人登入，別人的看板對你來說就像不存在。
- **密碼不會以明文保存**：密碼經過單向雜湊（scrypt）才存起來，連管理者也看不到你的密碼。網站不會用任何方式向你索取密碼，請不要把密碼告訴任何人。
- **試用帳號會自動清除**：試用帳號和它的資料在 24 小時後刪除，不會一直留在網站上。
- **防暴力破解與濫用**：登入、註冊與建立試用帳號都有嘗試次數限制；新增、修改和匯入也有每分鐘次數與每個帳號的數量上限（見上方常見問題）。
- **帳號不會被亂合併**：只有兩邊都確認過的同一個 email，才會把 GitHub 和 Google 登入視為同一人；用 email＋密碼註冊的帳號不會被自動合併。
- **資料隨時帶走、隨時刪除**：可以一次匯出所有資料，也可以自己刪除帳號；刪除後帳號、看板、任務與登入紀錄都會立即刪除。完整說明見[隱私權說明](https://task-scheduler-rouge-gr925.vercel.app/privacy)（不放廣告、不做追蹤）。
- **發現安全問題？** 請私下聯絡作者，不要開公開的 issue。

---

## 技術亮點

給想了解實作的人：每一項都附上程式碼位置。

- **樂觀更新與復原／重做。** 新增、修改、刪除、批次操作都先更新畫面再送 API，失敗就把畫面改回來（`src/client/api.ts`）。每個操作同時記成一組「復原／重做」指令，最多保留 30 步；復原時任務已被刪掉（404）就捨棄這一步，網路錯誤則保留讓你再試（`src/client/undo.tsx`）。
- **拖曳排序只寫一筆。** 卡片位置取前後兩張卡片的中點，初始間距 1024，所以一次拖曳通常只更新被拖的那張；只有間距小到 1e-6 以下時，才重新編號整欄（`src/lib/position.ts`）。
- **前置任務的循環檢查。** 編輯單一任務時，新的循環一定會經過這個任務，所以只要從它的前置任務往回找有沒有繞回自己（`src/server/services/tasks.ts`）。匯入整個檔案時，用一次線性掃描（O(任務數 + 相依數)）移除會形成循環的相依，惡意的大檔案也拖不慢伺服器（`dropCycleEdges`，`src/server/services/importExport.ts`）。
- **serverless 也有效的頻率限制。** Vercel 的多個執行個體不共享記憶體，所以登入嘗試和每位使用者的寫入次數都記在 Postgres 的 `rate_limit` 表；Better Auth 的 IP 計數與自家的使用者計數共用同一張表、key 不會衝突（`src/server/rateLimit.ts`）。
- **試用帳號不需要排程。** 用 Better Auth 的 `anonymous` 外掛建立試用帳號；每建立一個新的，就順手刪掉超過 24 小時的舊帳號，看板與任務隨外鍵一起刪除（`src/server/services/guests.ts`）。
- **資安補強。** 每個查詢都以登入者 id 篩選、所有輸入經 zod 驗證、寫入請求必須同源且是 JSON（擋跨站偽造請求）、加上安全標頭、錯誤日誌不記使用者資料。細節見下方的[資安設計](#資安設計技術細節)。
- **測試不需要外部資料庫。** API 測試用 PGlite（在記憶體裡跑的 Postgres）執行真正的 SQL 與 migration；Playwright 端對端測試走完主要流程；CI 在每個 pull request 跑型別檢查、lint、測試與建置，並在拋棄式的 Postgres 上對正式版建置跑完整組端對端測試（不需要任何密鑰）。

## Lighthouse 分數

| 頁面 | 手機（效能／無障礙／最佳做法／SEO） | 桌面 |
|------|------|------|
| 登入頁 `/login` | 100／100／100／100 | 100／100／100／100 |
| 隱私權說明 `/privacy` | 100／100／100／100 | 100／100／100／100 |
| 今日焦點 `/focus` | 98／100／100／100 | 94／100／100／100 |
| 看板 `/b/…`（範例任務） | 97／100／100／100 | 100／100／100／100 |

量測方式：2026-12-03 用 Lighthouse 13.7.0（headless Chrome，預設的手機模擬與 `--preset=desktop`），對本機的正式版建置（`npm run build && npm run start`）測量；需要登入的頁面用一個新的試用帳號。正式網站的登入頁同日以手機模擬測得 99／100／100／100。今日焦點與看板的資料在瀏覽器端載入，所以效能分數略低於靜態頁面。加入英文介面後（同日），用 `lang` cookie 分別設成 `zh-TW` 與 `en`，以同樣的方式重測登入頁與隱私權說明（手機）：四次都是 100／100／100／100，所以上表沒有另列英文。這是當天的快照，之後改版不會自動更新。

為了這份分數修正的地方：側欄帳號按鈕的頭像加上 `aria-hidden`，讓按鈕的名稱只有一個；任務卡片標題的可點擊高度補到 24px 以上（版面不變）。

## 給開發者

以下是架設和維護這個網站需要的資訊，一般使用者可以略過。

### 架構

前端與 API 在同一個 Next.js 專案裡，部署在 Vercel，資料存在 Supabase 的 Postgres（只用它當資料庫主機；登入由 Better Auth 處理，不用 Supabase Auth）。

```mermaid
flowchart LR
  subgraph Browser["瀏覽器"]
    UI["React 19 + Ant Design"]
    Store["Redux Toolkit / RTK Query<br/>樂觀更新 · 復原堆疊"]
    UI --> Store
  end
  subgraph Vercel["Vercel · Next.js App Router"]
    Pages["頁面（Server Components）<br/>未登入導向 /login"]
    API["/api/* Route Handlers<br/>zod · 同源檢查 · 每人頻率限制"]
    Auth["/api/auth/*<br/>Better Auth"]
    Services["services<br/>查詢一律帶使用者 id"]
    API --> Services
  end
  DB[("Supabase Postgres<br/>Drizzle ORM")]
  Store -->|fetch| API
  UI -->|登入／試用| Auth
  Browser -->|頁面請求| Pages
  Pages -->|讀取 session| Auth
  API -->|讀取 session| Auth
  Services --> DB
  Auth --> DB
  subgraph GH["GitHub Actions"]
    CI["CI：tsc · lint · Vitest · build"]
    Uptime["每日健康檢查"]
  end
  Uptime -->|探測 /login、/api/health| Vercel
```

```
app/            頁面（(auth)/login、(app)/ 今日焦點與看板、privacy 隱私權說明）與 API（app/api/*）
src/server/     資料庫 schema、Better Auth 設定、各資源的 service（所有查詢都帶使用者 id）
src/client/     Redux store、RTK Query、復原／重做、快捷鍵
src/components/ 介面元件
src/lib/        前後端共用的純函式（快速新增解析、日期、排序位置、輸入檢查）；src/lib/i18n/ 是中英字典與範例任務
drizzle/        資料庫 migration
test/  e2e/     Vitest 單元與 API 測試、Playwright 端對端測試
```

技術棧：Next.js 16.4.6（App Router）、React 19.3.1、TypeScript 5.9.3、Ant Design 6.7.2、SCSS、Redux Toolkit 2.15.0（RTK Query）、@hello-pangea/dnd 18.0.1、Better Auth 1.7.27、zod 4.6.7、Drizzle ORM 0.45.4、postgres-js（`postgres` 4.2.0）、Vitest 5.1.1 + PGlite、Playwright 1.65.1。

### 多語系

- **語言只有兩種**：`zh-TW`（預設）與 `en`，型別 `Locale`（`src/lib/i18n/locale.ts`）。決定順序：`lang` cookie → `Accept-Language` → `zh-TW`；`proxy.ts` 看到 `?lang=` 就寫入 cookie 並 302 到去掉參數的網址。伺服器端用 `getLocale()`／`getServerMessages()`（`src/lib/i18n/server.ts`），API route 用 `localeFromHeaders(req.headers)`；用戶端用 `useT()`／`useLocale()`／`useSetLocale()`（`src/client/i18n.tsx`）。
- **字典**：`src/lib/i18n/messages/zh-TW.ts` 是來源，`en.ts` 是翻譯；範例任務在 `src/lib/i18n/samples/`，用 `sampleTasks(locale)` 取。要新增一句畫面文字：先加到 `zh-TW.ts` 的對應區塊（需要帶變數的寫成函式），再在 `en.ts` 補英文，元件用 `t.區塊.key`，不要把中文或英文直接寫在元件裡。
- **`Widen` 型別**：`Messages = Widen<typeof zhTW>`（`messages/index.ts`）把字面值放寬成 `string`、函式保留參數，`en` 以它為型別。少一個 key、多一個 key 或函式參數的型別不同，`npx tsc --noEmit` 都會失敗；函式參數的個數（參數比較少的函式仍能通過 tsc）則由 `test/i18n/messages.test.ts` 在執行期比對 `.length` 把關，同時也比對 key。
- **防漏翻關卡**：`test/i18n/no-hardcoded-cjk.test.ts` 掃 `app/`、`src/` 與 `proxy.ts` 的程式碼（去掉註解後），出現中日韓文字就失敗並列出 `檔案:行號`；只有白名單裡的檔案可以含中文（中文字典、中文範例、中文隱私權說明、快速新增與日期的中文關鍵字、資料庫裡固定存中文的 `訪客`／`我的看板`）。新增畫面文字走字典就不會被擋。
- **伺服器只回代碼**：API 的 `message` 一律英文，畫面上的文字由用戶端依 `code` 從字典取（見下方「資安設計」的「錯誤與匯入警告只傳代碼」）。
- **分享預覽圖**：`app/layout.tsx` 的 `generateMetadata()` 依語言指向 `public/og-zh.png` 或 `public/og-en.png`（1200×630）。

### 資安設計（技術細節）

- **密鑰不進版本庫。** 連線字串與 OAuth 密鑰只放在環境變數：本機在 `.env.local`（已被 `.gitignore` 排除），正式環境在 Vercel 專案設定。版本庫只有不含任何值的 `.env.example`。不要把真實的值寫進 README、issue、PR、commit 或截圖。
- **資料隔離。** 每個 API 都先確認登入（未登入回 401），所有資料庫查詢都以登入者的 id 篩選，別人的看板或任務 id 一律當作不存在（404）。
- **登入。** Better Auth：email／密碼在所有環境啟用（密碼 8–128 字元、以 scrypt 雜湊、不驗證 email）；GitHub／Google 只有 client id 與 secret 都設定時才啟用並顯示按鈕。帳號合併需要雙方 email 都已驗證，所以 email／密碼帳號不會和 GitHub／Google 自動合併。
- **試用帳號。** Better Auth 的 `anonymous` 外掛（`POST /api/auth/sign-in/anonymous`）建立名稱為「訪客」、email 為 `…@guest.invalid` 的使用者（`user.is_anonymous = true`）。每建立一個新的試用帳號，就先刪掉建立超過 24 小時的試用帳號，看板、任務、session 隨外鍵一起刪除（`src/server/services/guests.ts`，不需要排程）。試用者之後註冊或登入正式帳號時，外掛會刪掉試用帳號，資料不會合併。
- **嘗試次數限制。** 同一個 IP 每 60 秒最多登入 5 次、註冊 3 次、建立試用帳號 3 次，超過回 429 並帶 `X-Retry-After`。計數存在資料庫的 `rate_limit` 表，serverless 的多個實例共用。登入失敗不區分 email 不存在或密碼錯誤；註冊時會告知 email 已註冊（受上述次數限制）。
- **每位使用者的次數與數量上限。** 所有 POST／PATCH／DELETE 的 `/api/*` 以使用者 id 計數：一般寫入每 60 秒 120 次，兩個匯入端點每 60 秒 5 次，超過回 429 `RATE_LIMITED` 並帶 `Retry-After`（`src/server/rateLimit.ts`，同樣存在 `rate_limit` 表，key 為 `user:<id>|<bucket>`）。每個帳號最多 100 個看板、20,000 筆任務列（含軟刪除），超過回 409 `BOARD_LIMIT_REACHED`／`TASK_LIMIT_REACHED`；檢查前先清掉軟刪除超過 24 小時的任務（`src/server/services/quota.ts`）。
- **匯入的成本上限。** 每筆任務最多 50 個前置任務（API 與匯入都適用，匯入多的會略過並警告）；循環檢查對整個檔案只做一次線性掃描；舊版 localStorage 匯入最多 100 個看板，超過回 413 `TOO_MANY_BOARDS`。
- **GitHub Actions。** 只有兩個 workflow：`ci.yml`（唯讀權限、不使用任何密鑰）與 `daily-uptime.yml`。外部可控的值（分支名稱、commit 訊息等）一律不直接展開在 `run:` 指令裡。
- **輸入檢查。** API 請求一律經過 zod 驗證並限制長度與數量；登入後的跳轉只接受站內路徑。email／密碼註冊與修改個人資料（含 Better Auth 內建的 `/api/auth/update-user`）時，名稱去頭尾空白後須為 1–60 字、email 最多 254 字元（僅 email／密碼註冊）、頭像只接受 `https://` 開頭且最多 2048 字元的網址（email／密碼註冊不收頭像）。GitHub／Google 建立的帳號名稱一樣截到 60 字，email 與頭像照 provider 提供的值儲存。
- **錯誤與匯入警告只傳代碼。** API 錯誤一律是 `{ error: { code, message, details? } }`：`code` 只能是 `src/lib/apiErrorCodes.ts` 列出的值（打錯過不了 `tsc`），`message` 是給開發者與紀錄看的英文短句，不是給使用者看的文字（畫面上的錯誤與匯入警告由用戶端依 `code` 從字典 `errors`／`auth.errors`／`deleteAccount.errors`／`importWarnings` 取字，隨介面語言切換，不顯示伺服器的 `message`）；Better Auth 的名稱／頭像錯誤帶 `INVALID_NAME`／`INVALID_IMAGE`。匯入回應的 `warnings` 是 `{ code, row, limit? }` 物件（`row` 從 1 起算，`src/lib/importWarnings.ts`）。`test/serverMessages.test.ts` 掃描伺服器原始碼，確保錯誤訊息不含中日韓文字。新帳號（含試用帳號）自動建立的看板，以及舊資料匯入時沒有名稱的看板，名稱依當下請求的語言（`lang` cookie，其次 `Accept-Language`）：「我的看板」或 `My board`。
- **安全標頭。** 所有回應都帶 `Content-Security-Policy`（`frame-ancestors 'none'`、`base-uri 'self'`、`form-action 'self'`、`object-src 'none'`）、`X-Frame-Options: DENY`、`X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin` 與關閉相機／麥克風／定位等的 `Permissions-Policy`，不送 `X-Powered-By`（`next.config.ts`）。CSP 沒有限制 script／style 來源，因為 Next 的內嵌腳本和 Ant Design 的執行期樣式需要逐次請求的 nonce。
- **跨站請求防護。** 自家 API 的 POST／PATCH／DELETE 若來自其他網站（`Sec-Fetch-Site` 不是 same-origin，或 `Origin` 與網站主機不同）一律回 403 `CROSS_ORIGIN`；請求內容必須是 `Content-Type: application/json`，否則回 415。這兩項加上 `SameSite=Lax` cookie，即使日後改用自訂網域也擋得住跨站偽造請求。
- **匯出與刪除帳號。** `GET /api/export` 回傳登入者的名稱、email 與所有看板和任務（`format: "task-scheduler-account"`，`exportAccount`，`src/server/services/importExport.ts`），以附件下載。刪除走 Better Auth 的 `POST /api/auth/delete-user`：有密碼的帳號一定要帶正確的密碼，沒帶就由 `hooks.before` 回 400 `PASSWORD_REQUIRED`，不會退回「登入不久就免密碼」的規則；沒有密碼的 GitHub／Google 帳號只有在 session 建立 24 小時內才能刪除（否則 `SESSION_EXPIRED`）。session、帳號連結、看板、任務隨外鍵一起刪除，`afterDelete` 再清掉 `rate_limit` 裡 `user:<id>|*` 的計數（`src/server/auth.ts`）。
- **日誌不記使用者資料。** 伺服器錯誤只記錯誤類型、SQL 本身與呼叫堆疊，不記查詢參數（任務標題等）。
- **預覽部署受保護。** Vercel 的 Preview 網址開啟部署保護，只有專案成員能看；Preview 與 Production 使用不同的資料庫。

### 本機開發

需要 Node.js 20.9+ 與 npm。

1. 安裝相依套件：`npm install`
2. 準備資料庫：最簡單是用「端對端測試」一節的本機 Docker Postgres（`DATABASE_URL=postgres://postgres:postgres@localhost:55432/e2e`）；也可以用 Vercel 上 Preview／Development 共用的那個非正式 Supabase 專案（`vercel env pull .env.local` 會下載它的連線字串）。**不要用正式資料庫。**
3. （選填，不設定就只有 email／密碼登入）建立 GitHub OAuth App：Homepage URL `http://localhost:3000`、callback `http://localhost:3000/api/auth/callback/github`。
4. （選填）建立 Google OAuth 用戶端（類型「網頁應用程式」）：重新導向 URI `http://localhost:3000/api/auth/callback/google`。
5. 複製環境變數範本並填值：`cp .env.example .env.local`。用 `vercel env pull` 產生的 `.env.local` 裡，`DATABASE_URL` 是 Vercel 上 Development 環境的值；請確認它不是正式資料庫。
6. 建立資料表：`npm run db:migrate`。drizzle-kit 只讀 `.env`、不讀 `.env.local`，請先在 shell 設定 `DATABASE_URL`（有 `DATABASE_URL_MIGRATE` 就一起設定，migration 會優先用它），例如 `export $(grep -E '^DATABASE_URL(_MIGRATE)?=.' .env.local)`。
7. 啟動：`npm run dev`，開啟 `http://localhost:3000`。
8. 檢查：`npm test`、`npx tsc --noEmit`、`npm run lint`、`npm run build`。

### 環境變數

本機寫在 `.env.local`，正式環境在 Vercel 專案設定中設定同名變數。

| 變數 | 說明 |
|------|------|
| `DATABASE_URL` | 網站執行時用的 Postgres 連線字串。正式環境是 Supabase 的 transaction pooler（埠 6543）；驅動是 postgres-js（關閉 prepared statement，transaction pooler 不支援），任何 Postgres 都連得上，例如端對端測試的本機容器。非本機的資料庫若網址沒寫 `sslmode`，會自動加上 `sslmode=require`（一定加密；不驗證憑證）；`npm test` 用 PGlite，不需要 |
| `DATABASE_URL_MIGRATE` | 只給 migration 用（`npm run db:migrate`，Vercel 建置時也會跑）：Supabase 的 session pooler（埠 5432）。沒設定時 migration 改用 `DATABASE_URL`，本機與端對端測試只有一個資料庫，留空即可 |
| `BETTER_AUTH_SECRET` | 簽署登入 session 的密鑰，以 `openssl rand -base64 32` 產生；Production 與 Preview 各用一組，類型設為 Secret |
| `BETTER_AUTH_URL` | 網站的公開網址：本機 `http://localhost:3000`，正式環境 `https://task-scheduler-rouge-gr925.vercel.app` |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | 選填，兩個都有值才啟用 GitHub 登入 |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | 選填，兩個都有值才啟用 Google 登入 |

本專案只讀 `DATABASE_URL` 與 `DATABASE_URL_MIGRATE`；Vercel 上若有資料庫整合自動加上的 `POSTGRES_*`、`PG*` 等變數，本專案都沒有用到。

### npm scripts

| 指令 | 說明 |
|------|------|
| `npm run dev` | 開發伺服器 |
| `npm run build` | 正式建置 |
| `npm start` | 執行建置後的版本 |
| `npm run lint` | ESLint |
| `npm test` | 單元與 API 測試（Vitest + PGlite，不需要資料庫） |
| `npm run test:e2e` | 端對端測試（Playwright），見下節 |
| `npm run db:generate` | 依 schema 變更產生 migration |
| `npm run db:migrate` | 套用 migration（`DATABASE_URL_MIGRATE` 或 `DATABASE_URL` 需在 shell 設定） |
| `npm run db:studio` | Drizzle Studio |

### 端對端測試

`e2e/main-flow.spec.ts` 走完主要流程：快速新增 → 拖到進行中 → 詳細欄改優先級 → 刪除再復原 → 建第二個看板 → ⌘K 跳到另一個看板的任務 → 今日焦點 → 重新整理後資料仍在 → 全程沒有請求通知權限。`e2e/signup.spec.ts` 從登入頁的「註冊」分頁實際註冊，確認跳到 `/focus` 且側欄顯示新帳號名稱。`e2e/english.spec.ts` 走英文介面：`/login?lang=en` → 試用 → 範例任務 → 今日焦點與看板上沒有任何中日韓文字 → 用指令面板切回中文 →「結束試用」。中文的兩個 spec 把瀏覽器語言固定為 `zh-TW`（Playwright 預設是 en-US）。

**用本機 Docker 跑（建議，不需要雲端資料庫）**：`e2e/docker-compose.yml` 起一個拋棄式 Postgres 17（`localhost:55432`），網站用的 postgres-js driver 直接連進去；映像釘死版本，埠只綁在 `127.0.0.1`。`DATABASE_URL` 指向本機（`localhost`／`127.0.0.1`）時，`e2e/global-setup.ts` 會先套用 migration（重複套用沒關係）；指向雲端資料庫時不會自動套用。

```bash
docker compose -f e2e/docker-compose.yml up -d --wait
npx playwright install chromium   # 第一次才需要
DATABASE_URL=postgres://postgres:postgres@localhost:55432/e2e \
  BETTER_AUTH_SECRET="$(openssl rand -base64 32)" BETTER_AUTH_URL=http://localhost:3000 npm run test:e2e
docker compose -f e2e/docker-compose.yml down -v   # 用完刪掉容器與資料
```

- 帳密 `postgres`／`postgres` 是只存在這個容器裡的拋棄值，不是密鑰。
- 55432 被占用時 `up` 會失敗：先停掉占用的程式，或改 compose 檔的主機埠並同步改上面的 `DATABASE_URL`。
- 執行前先確認 3000 埠沒有其他 `npm run dev` 在跑：本機會沿用已在跑的伺服器，那台可能接的是別的資料庫。
- 註冊每個 IP 每分鐘限 3 次，一次執行會用掉 2 次；一分鐘內重跑可能遇到 429，等一分鐘或 `down -v` 換一個新資料庫即可。

**CI**：`.github/workflows/ci.yml` 的 `e2e` job 用同一個 compose 檔，`npm run build` 後以 `npm run start` 跑整組測試；`BETTER_AUTH_SECRET` 每次現場產生並遮蔽，不用 GitHub Secrets。失敗時到該次執行的 Artifacts 下載 `playwright-traces`（保留 7 天），用 `npx playwright show-trace <檔案>` 看每一步的畫面與網路請求。

**改用雲端資料庫**：開一個測試專用、可以丟掉的資料庫，先自己套用 migration（`export DATABASE_URL=…` 後 `npm run db:migrate`），其餘變數同上。每次執行都會在資料庫留下測試帳號（`english.spec.ts` 用的試用帳號會自己結束），請不要用正式或共用的資料庫。

沒有設定 `DATABASE_URL` 時整組測試會自動略過，`npm run test:e2e` 仍以 0 結束；在 CI（有 `CI` 環境變數）則直接報錯，不會整組略過變成綠燈。

### 部署到 Vercel

1. 把專案匯入 Vercel。`vercel.json` 已指定 framework（Next.js）、輸出目錄 `.next`、build 指令 `npm run db:migrate && npm run build`，以及 `ignoreCommand`（commit 只改了 `docs/uptime.md` 時跳過建置）。
2. 在 [Supabase](https://supabase.com) 開兩個專案，**正式與非正式各用一個資料庫**：`task-scheduler`（Production）與 `task-scheduler-preview`（Preview 與本機開發），區域選和 Vercel 函式同一區（Vercel 專案設定的 Functions 頁面）。每個專案的 Dashboard「Connect」頁面有兩個要用的連線字串：
   - `DATABASE_URL`：**Transaction pooler**（埠 6543）。Vercel 的 serverless 函式每次冷啟動都開新連線，直連很快就會用光連線數。
   - `DATABASE_URL_MIGRATE`：**Session pooler**（埠 5432）。免費方案的直連（Direct connection）只有 IPv6，Vercel 的建置環境連不上。
   - 兩條連線都會自動要求 TLS（見環境變數表）。建議同時在 Supabase 的 Database 設定開啟「Enforce SSL」，讓未加密的連線直接被拒絕。

   用 `vercel env add DATABASE_URL production`（Preview 與 Development 同理）在終端機輸入，不要寫進任何檔案。每次部署都會先對該環境的資料庫跑 migration。若 Preview 和 Production 共用資料庫，任何分支的預覽部署都會把未合併的 migration 套到正式資料庫，所以一定要分開。
3. 設定其餘環境變數（見上節）。密鑰用 `vercel env add <名稱> --environment <環境>` 在終端機輸入，不要寫進任何檔案。
4. （選填）要提供 GitHub／Google 登入時，把 OAuth 的 callback 設成正式網域：`https://task-scheduler-rouge-gr925.vercel.app/api/auth/callback/github`、`…/api/auth/callback/google`。Preview 網址每次部署都不同，所以 OAuth 登入只在正式網址可用。
5. 部署。migration 失敗會讓部署失敗，不會上線。
6. 部署後檢查執行期 log 沒有 `Rate limiting could not determine a client IP`。讀不到用戶端 IP 時，Better Auth 會讓所有人共用同一個計數，任何人每分鐘送 5 次登入就能把所有人鎖住；若出現這行，請在 Better Auth 設定的 `advanced.ipAddress.ipAddressHeaders` 指定 `x-vercel-forwarded-for` 等 Vercel 提供的標頭。
7. Supabase 免費專案一段時間沒有活動會被暫停（網站會連不上資料庫，`/api/health` 回 503）。每日健康檢查每天查詢一次資料庫，預期可以避免（Supabase 是否把它算成活動尚待確認）；若仍被暫停，到 Supabase Dashboard 按「Resume project」恢復。

### 持續整合（CI）

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) 在每個 pull request、推到 `release`／`main` 時平行跑兩個 job（Node 22）：

- `check`：依序執行 `npm ci`、`tsc --noEmit`、`npm run lint`、`npm test`、`npm run build`。測試用記憶體中的 PGlite，build 不連資料庫。
- `e2e`：用 `e2e/docker-compose.yml` 起拋棄式 Postgres，`npm run build` 後對 `npm run start` 跑整組 Playwright 端對端測試；`CI` 環境下少了 `DATABASE_URL` 會直接失敗，不會整組略過。失敗時上傳 trace（細節見「端對端測試」）。

只用內建的 `GITHUB_TOKEN`、權限 `contents: read`，不用 GitHub Secrets：資料庫帳密是寫死的拋棄值，`BETTER_AUTH_SECRET` 每次現場產生並遮蔽。結果顯示在 README 最上方的徽章。

### 每日健康檢查

[`.github/workflows/daily-uptime.yml`](.github/workflows/daily-uptime.yml) 每天台北時間 09:17 左右檢查正式網站的 `/login` 與 `/api/health`（公開端點，執行 `select 1`，成功回 200、資料庫連不上回 503，不帶錯誤細節；每天這一次查詢預期也能讓 Supabase 免費專案不因閒置被暫停，尚待確認），把結果追加到 [`docs/uptime.md`](docs/uptime.md) 並 commit 到 `release`。

- 也可以在 GitHub 的 Actions 頁面選「Daily Uptime Check」手動執行。
- 這個 commit 只改 `docs/uptime.md`，`vercel.json` 的 `ignoreCommand` 會讓 Vercel 跳過建置；它用內建的 `GITHUB_TOKEN` 推送，也不會觸發其他 workflow。
- 任一項檢查不是 200 時，照樣記錄，但這次執行會標成失敗，GitHub 會寄通知信。
- 所以 commit 紀錄裡每天會有一筆 `chore(uptime): <日期> ✅`：這是監控紀錄，不是程式改動。想只看程式的變更，可以用 `git log --invert-grep --grep='^chore(uptime)'`。

### 管理者：處理被搶註的 email

因為不驗證 email，別人可能先用某人的 email 註冊，讓本人之後用 GitHub／Google 登入時被拒絕。收到申訴時，先用自己的方式確認申訴者真的擁有該 email，再把搶註帳號的 email 改成作廢值（例如 `released+<帳號 id>@invalid`）並刪除它的所有 session，email 就空出來了。

## Contributing

歡迎提交 Pull Request。請勿在 PR、issue 或 commit 中附上任何連線字串、密鑰或 `.env.local` 的內容。

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Author

Created by Gorman (2025.03)
