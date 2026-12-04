// Connection-string helpers shared by the app (getDb), migrations (drizzle.config.ts) and the E2E
// setup (e2e/global-setup.ts).
// - isLocalDatabaseUrl(url): the host is `localhost` or `127.0.0.1`; unparseable input → false.
// - withTls(url): postgres-js connects without TLS unless told otherwise, so a non-local database
//   whose URL sets no `sslmode` gets `sslmode=require` (encrypted; the certificate is not verified,
//   since Supabase's CA is not in Node's default store — set `sslmode=verify-full` yourself with a CA
//   to go further). A local database, a URL that already sets sslmode, and unparseable input are
//   returned unchanged.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

export function isLocalDatabaseUrl(url: string): boolean {
  const parsed = parse(url);
  return parsed !== null && LOCAL_HOSTS.has(parsed.hostname);
}

export function withTls(url: string): string {
  const parsed = parse(url);
  if (!parsed || LOCAL_HOSTS.has(parsed.hostname) || parsed.searchParams.has('sslmode')) return url;
  return `${url}${parsed.search ? '&' : '?'}sslmode=require`;
}
