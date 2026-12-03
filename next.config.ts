// Next.js config.
// - poweredByHeader: false — no `X-Powered-By: Next.js` on responses.
// - headers(): security headers on every path (pages, API, assets):
//   CSP limited to the directives that cannot break the app — no framing (frame-ancestors
//   'none', plus X-Frame-Options for old browsers), no <base> or plugin injection, forms only post
//   to this origin. script-src / style-src are deliberately not restricted: Next's inline bootstrap
//   scripts and Ant Design's runtime styles would need per-request nonces.
//   Also nosniff, a strict-origin referrer and a Permissions-Policy that turns off device APIs the
//   app never uses. HSTS comes from Vercel.
import type { NextConfig } from 'next';

const CSP = ["frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'"].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: CSP },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
