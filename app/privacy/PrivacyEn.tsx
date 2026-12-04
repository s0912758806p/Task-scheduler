// Privacy page body (English): intro + the six sections, a faithful translation of PrivacyZh with the
// same facts and the same order. The shared layout (h1, last-updated line, back link, language
// switch) is in page.tsx, whose header lists the code facts this text must match. Change this and
// PrivacyZh together.
import { ISSUES_URL } from './constants';

export function PrivacyEn() {
  return (
    <>
      <p>
        This is a personal portfolio project. This page explains what data the site stores, why, for how long, and how
        you can get it back or delete it.
      </p>

      <h2>What we store</h2>
      <ul>
        <li>
          <strong>Account:</strong> your name, email and creation time. If you sign up with email, we also store a hash
          of your password (scrypt; it cannot be turned back into the password). If you sign in with GitHub, we also
          store the account id GitHub provides, your avatar URL and the access token used to sign in.
        </li>
        <li>
          <strong>What you create:</strong> boards and tasks (title, description, priority, due date, tags, subtasks,
          prerequisites).
        </li>
        <li>
          <strong>Sign-in state:</strong> each sign-in creates a session record with its expiry time, the IP address and
          the browser version (User-Agent) at that moment. It keeps you signed in and expires after 7 days without use.
        </li>
        <li>
          <strong>Abuse-prevention counters:</strong> to limit attempts, sign-in, sign-up and trial-account creation are
          counted by IP address, and creating or changing data is counted by account id. We only keep the count and the
          time of the last request.
        </li>
      </ul>

      <h2>What&apos;s in your browser</h2>
      <ul>
        <li>
          <strong>Cookies:</strong> your sign-in state (HttpOnly, so scripts on the page cannot read it), your language,
          and the display theme (light / dark / follow system). There are no tracking or advertising cookies.
        </li>
        <li>
          <strong>localStorage:</strong> the ids of tasks you have already been reminded about, so the same thing is not
          notified twice. Data from the old version (which kept everything in the browser) is read and uploaded only if
          you choose to move it.
        </li>
        <li>Due-date reminders use the browser&apos;s built-in notifications and do not go through any push service.</li>
      </ul>

      <h2>What we don&apos;t do</h2>
      <ul>
        <li>No ads, no analytics, no behavior tracking.</li>
        <li>We do not sell your data or share it with any third party other than the services listed below.</li>
        <li>Server error logs do not include what you type, such as task titles.</li>
      </ul>

      <h2>Who handles your data</h2>
      <ul>
        <li>
          <strong>Vercel:</strong> hosts the site. Vercel keeps access logs under its own policy (for example IP
          addresses and requested URLs).
        </li>
        <li>
          <strong>Supabase:</strong> the Postgres database that holds the data above.
        </li>
        <li>
          <strong>GitHub:</strong> only if you choose to sign in with GitHub, GitHub hands your name, email and avatar to
          this site.
        </li>
      </ul>

      <h2>How long we keep it</h2>
      <ul>
        <li>A regular account and its data: until you delete the account.</li>
        <li>
          Deleted tasks: kept for 24 hours so you can restore them, then cleared the next time you add a task or import.
        </li>
        <li>
          Trial accounts: once a trial account is more than 24 hours old, it is deleted along with its data the next
          time a visitor creates a trial account. You can also delete it right away at any time with &quot;End trial&quot;.
        </li>
      </ul>

      <h2>Export and deletion</h2>
      <ul>
        <li>
          <strong>Export:</strong> in the sidebar, choose &quot;Import / Export&quot; → &quot;Export all data&quot; to
          download a JSON file with your account name, email, and all your boards and tasks.
        </li>
        <li>
          <strong>Delete:</strong> click your name at the bottom left → &quot;Delete account…&quot;. Your account,
          boards, tasks, sign-in records and the counters kept under your account id are deleted immediately and cannot
          be restored.
        </li>
        <li>
          <strong>Other questions:</strong>{' '}
          <a href={ISSUES_URL} target="_blank" rel="noreferrer">
            open an issue on the GitHub repo
          </a>
          . Issues are public, so please don&apos;t put your email or other personal data in them.
        </li>
      </ul>
    </>
  );
}
