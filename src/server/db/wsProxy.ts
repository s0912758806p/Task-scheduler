// Neon driver setup, plus an opt-in local WebSocket proxy for the E2E database.
// - Production and normal dev: DATABASE_WS_PROXY is unset; the driver talks TLS WebSocket to Neon.
// - E2E (local Docker or CI): e2e/docker-compose.yml runs a plain Postgres behind Neon's official
//   wsproxy. DATABASE_WS_PROXY=<host>:<port> points the same driver at it over plain, unpipelined
//   WebSocket. Because that traffic is unencrypted, only `localhost` and `127.0.0.1` are accepted;
//   any other value throws instead of connecting.
import { neonConfig } from '@neondatabase/serverless';
import ws from 'ws';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1']);

/** `null` when unset or empty; the value itself when it is a loopback `host:port`; throws otherwise. */
export function parseWsProxy(value: string | undefined): string | null {
  if (!value) return null;
  const match = /^([^:/]+):(\d{1,5})$/.exec(value);
  const port = match ? Number(match[2]) : 0;
  if (!match || !LOOPBACK_HOSTS.has(match[1]) || port < 1 || port > 65535) {
    throw new Error('DATABASE_WS_PROXY must be localhost:<port> or 127.0.0.1:<port> (local E2E database only)');
  }
  return value;
}

/** Configures the Neon driver for this process; call before creating a Pool. */
export function configureNeon(env: Record<string, string | undefined> = process.env): void {
  // Node has no global WebSocket constructor the Neon driver can use.
  neonConfig.webSocketConstructor = ws;
  const proxy = parseWsProxy(env.DATABASE_WS_PROXY);
  if (!proxy) return;
  neonConfig.wsProxy = () => `${proxy}/v1`;
  neonConfig.useSecureWebSocket = false;
  neonConfig.pipelineTLS = false;
  neonConfig.pipelineConnect = false;
}
