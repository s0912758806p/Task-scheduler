// /privacy — 隱私權說明, a static page outside the (app) guard, so it opens signed in or out (linked
// from the login page and the sidebar user menu). It must match what the code actually does: the
// tables in src/server/db/schema.ts, the cookies (Better Auth session, `theme`), localStorage keys
// (useNotifications, LegacyImportBanner), retention (quota.ts trash purge, guests.ts) and the
// self-service export (GET /api/export) / delete (DeleteAccountDialog). Change it with them.
import Link from 'next/link';
import styles from './privacy.module.scss';

export const metadata = { title: '隱私權說明' };

const ISSUES_URL = 'https://github.com/s0912758806p/Task-scheduler/issues';

export default function PrivacyPage() {
  return (
    <main className={styles.page}>
      <article className={styles.article}>
        <h1>隱私權說明</h1>
        <p className={styles.meta}>最後更新：2026-12-03</p>
        <p>這是一個個人作品集專案。這一頁說明網站存了哪些資料、為什麼存、存多久，以及你怎麼取回或刪除它們。</p>

        <h2>存了哪些資料</h2>
        <ul>
          <li>
            <strong>帳號：</strong>名稱、email、建立時間。用 email 註冊時另存密碼的雜湊值（scrypt，無法還原成密碼）；用
            GitHub 登入時，另存 GitHub 提供的帳號 id、頭像網址與登入用的存取權杖。
          </li>
          <li>
            <strong>你建立的內容：</strong>看板與任務（標題、說明、優先級、截止日、標籤、子任務、前置任務）。
          </li>
          <li>
            <strong>登入狀態：</strong>每次登入會建立一筆登入紀錄，含到期時間、當時的 IP 位址與瀏覽器版本（User-Agent），用來維持登入；7
            天沒有使用就會失效。
          </li>
          <li>
            <strong>防濫用計數：</strong>為了限制嘗試次數，登入、註冊、建立試用帳號會以 IP 位址計數，新增或修改資料會以帳號
            id 計數，只記次數與最後一次請求的時間。
          </li>
        </ul>

        <h2>瀏覽器裡存的東西</h2>
        <ul>
          <li>
            <strong>Cookie：</strong>登入狀態（HttpOnly，網頁上的程式讀不到）與畫面主題（淺色／深色／跟隨系統）。沒有追蹤或廣告用的
            cookie。
          </li>
          <li>
            <strong>localStorage：</strong>已經提醒過的任務 id，避免同一件事重複通知。舊版（資料只存在瀏覽器）的資料只會在你選擇「搬移」時讀取並上傳。
          </li>
          <li>到期提醒用的是瀏覽器內建的通知，不經過任何推播服務。</li>
        </ul>

        <h2>不做的事</h2>
        <ul>
          <li>不放廣告、不做使用分析或行為追蹤。</li>
          <li>不出售資料，也不提供給下面列出的服務以外的第三方。</li>
          <li>伺服器的錯誤記錄不寫入任務標題等你輸入的內容。</li>
        </ul>

        <h2>誰會經手你的資料</h2>
        <ul>
          <li>
            <strong>Vercel：</strong>網站主機。Vercel 會依它的政策保留存取記錄（例如 IP 位址與請求的網址）。
          </li>
          <li>
            <strong>Neon：</strong>存放上述資料的 Postgres 資料庫。
          </li>
          <li>
            <strong>GitHub：</strong>只有你選擇用 GitHub 登入時，GitHub 才會把你的名稱、email 與頭像交給本網站。
          </li>
        </ul>

        <h2>保留多久</h2>
        <ul>
          <li>正式帳號與它的資料：直到你刪除帳號。</li>
          <li>刪除的任務：保留 24 小時讓你復原，之後在你下次新增任務或匯入時清除。</li>
          <li>
            試用帳號：建立超過 24 小時後，會在下一位訪客建立試用帳號時連同資料刪除；你也可以隨時按「結束試用」立即刪除。
          </li>
        </ul>

        <h2>匯出與刪除</h2>
        <ul>
          <li>
            <strong>匯出：</strong>側欄的「匯入／匯出」→「匯出全部資料」，下載一個包含帳號名稱、email、所有看板與任務的
            JSON 檔。
          </li>
          <li>
            <strong>刪除：</strong>點左下角你的名稱 →「刪除帳號…」。帳號、看板、任務、登入紀錄與以帳號 id
            記錄的計數會立即刪除，無法復原。
          </li>
          <li>
            <strong>其他問題：</strong>到{' '}
            <a href={ISSUES_URL} target="_blank" rel="noreferrer">
              GitHub repo 開 issue
            </a>
            。issue 是公開的，請不要在裡面寫出 email 等個人資料。
          </li>
        </ul>

        <p className={styles.back}>
          <Link href="/">回到網站</Link>
        </p>
      </article>
    </main>
  );
}
