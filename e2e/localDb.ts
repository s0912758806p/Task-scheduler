// Whether a connection string points at a database on this machine (`localhost` or `127.0.0.1`).
// e2e/global-setup.ts migrates automatically only then, so a cloud DATABASE_URL (for example one
// pulled into .env.local) is never migrated by running the E2E suite. Unparseable input → false.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

export function isLocalDatabaseUrl(url: string): boolean {
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}
