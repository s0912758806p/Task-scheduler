// Better Auth setup (spec §8; email/password per 2026-11-24-email-password-login-design §5.1).
// - buildAuthOptions(env, db): pure option builder. Four ways to sign in:
//   * Email/password, enabled in every environment: passwords 8–128 characters, no email
//     verification (users are created with emailVerified = false), signed in right after sign-up.
//     Emails are stored lower-cased, so sign-in matches them case-insensitively.
//   * GitHub and Google OAuth, each only when both its client id and secret are set
//     (getEnabledSocialProviders).
//   * One-click trial (anonymous plugin, POST /sign-in/anonymous): creates a guest user named
//     「訪客」 with a placeholder @guest.invalid email and is_anonymous = true. Guests live 24 hours
//     (services/guests.ts); creating a guest first deletes the expired ones. When a guest signs up
//     or signs in for real, the plugin deletes the guest account (nothing is carried over).
//   Implicit account linking is on but no provider is "trusted": a new GitHub/Google identity
//   joins an existing user only when the provider reports the email as verified AND the existing
//   user's email is verified (Better Auth's requireLocalEmailVerified default). Password users are
//   unverified, so they are never merged; Better Auth refuses the sign-in (account_not_linked;
//   user.email is unique, so no second user is created).
//   Rate limiting (off when NODE_ENV === 'test') keeps its counters in the rate_limit table,
//   keyed by client IP (x-forwarded-for) + path: 100 requests / 60 s by default, 5 for
//   /sign-in/email and 3 each for /sign-up/email and /sign-in/anonymous; over the limit Better Auth answers 429 with
//   X-Retry-After (seconds). Rate limiting only applies to requests through auth.handler, not
//   to direct auth.api calls.
//   The user.create.before hook trims the name: email sign-ups with a blank or over-60-character
//   name are rejected (400), OAuth users are repaired instead (normalizeUserName). Email sign-ups
//   also have their image forced to null (the client's value is ignored) and are rejected with
//   400 INVALID_EMAIL "Invalid email" (Better Auth's own code and text) when the email is over 254
//   characters. A rejected name is 400 INVALID_NAME.
//   The user.update.before hook (checkUserUpdate) applies the same rules to later writes: on
//   /update-user (the signed-in user's own profile endpoint) a name that is blank or over 60
//   characters after trimming, or an image that is not null / an https:// URL of at most 2048
//   characters, is rejected with 400 INVALID_NAME / INVALID_IMAGE; on any other path (Better
//   Auth's own writes, e.g. an OAuth sign-in) nothing is rejected — the name is trimmed and cut
//   to 60, a blank name or a bad image is left out so the stored value stays.
//   Every newly created user (guests too) gets an empty default board via the user.create.after
//   hook, named for the sign-up request's language (localeFromHeaders on the hook context's
//   headers — lang cookie, then Accept-Language; no headers → zh-TW): 「我的看板」 or "My board"
//   (services/boards.ts DEFAULT_BOARD_NAMES). The nextCookies() plugin (must stay last) lets
//   server actions/components set session cookies.
//   Every error message here is short English for developers and logs, not UI copy.
//   Deleting an account (POST /delete-user, user.deleteUser.enabled): an account with a password
//   must send it — without one the hooks.before guard answers 400 PASSWORD_REQUIRED
//   (Better Auth alone would accept any session under a day old), a wrong one 400
//   INVALID_PASSWORD. An account without a password (GitHub/Google only) relies on Better Auth's
//   freshness check: its session must be under a day old, else 400 SESSION_EXPIRED. Boards, tasks,
//   sessions and linked accounts go with the user row (foreign keys); afterDelete also drops the
//   user's own rate_limit rows (key "user:<id>|…").
// - getEnabledSocialProviders(env): the configured OAuth providers, github first; the login page
//   uses it to decide which buttons to show.
// - normalizeUserName(name, email, isEmailSignUp): the create-time name rule above.
// - isAllowedImage(image): the image rule above.
// - getAuth(): the Better Auth instance, built on first call from process.env + getDb() and cached.
//   Nothing is constructed at import time, so `next build` works without any env.
// - getSessionUser(): current user from the request cookies (next/headers), or null; isAnonymous
//   tells a trial account apart.
// - requireUser(): same, but throws ApiError(401, 'UNAUTHENTICATED') when signed out; every API
//   handler calls it first.
import {
  betterAuth,
  type BetterAuthOptions,
  type GenericEndpointContext,
  type User,
} from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { anonymous } from 'better-auth/plugins';
import { like } from 'drizzle-orm';
import { headers } from 'next/headers';
import { localeFromHeaders } from '@/lib/i18n/locale';
import { getDb, type DB } from '@/server/db';
import * as schema from '@/server/db/schema';
import { ApiError } from '@/server/errors';
import { ensureDefaultBoard } from '@/server/services/boards';
import { GUEST_NAME, purgeExpiredGuests } from '@/server/services/guests';

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  image: string | null;
  /** True for a one-click trial account (deleted 24 h after creation). */
  isAnonymous?: boolean;
};

export type SocialProvider = 'github' | 'google';

const SOCIAL_PROVIDER_ENV = {
  github: { clientId: 'GITHUB_CLIENT_ID', clientSecret: 'GITHUB_CLIENT_SECRET' },
  google: { clientId: 'GOOGLE_CLIENT_ID', clientSecret: 'GOOGLE_CLIENT_SECRET' },
} as const satisfies Record<SocialProvider, { clientId: string; clientSecret: string }>;

/** OAuth providers whose client id and secret are both non-empty, github first. */
export function getEnabledSocialProviders(env: NodeJS.ProcessEnv): SocialProvider[] {
  return (['github', 'google'] as const).filter((provider) => {
    const keys = SOCIAL_PROVIDER_ENV[provider];
    return Boolean(env[keys.clientId]) && Boolean(env[keys.clientSecret]);
  });
}

const MAX_NAME_LENGTH = 60;
const MAX_EMAIL_LENGTH = 254;
const MAX_IMAGE_LENGTH = 2048;
const NAME_ERROR = 'Name must be 1 to 60 characters';
const IMAGE_ERROR = 'Image must be an https:// URL of at most 2048 characters';

/**
 * Trims a new user's name. Email sign-up: blank or over 60 characters → null (the caller
 * rejects it). OAuth: never rejected — cut to 60 characters, or the email's part before `@` if
 * blank.
 */
export function normalizeUserName(
  name: string,
  email: string,
  isEmailSignUp: boolean,
): string | null {
  const trimmed = name.trim();
  if (isEmailSignUp) {
    return trimmed.length === 0 || trimmed.length > MAX_NAME_LENGTH ? null : trimmed;
  }
  if (trimmed.length === 0) return email.split('@')[0] ?? email;
  return trimmed.slice(0, MAX_NAME_LENGTH);
}

/** A profile image the user may set: null (no image) or an https URL of at most 2048 characters. */
export function isAllowedImage(image: unknown): boolean {
  return (
    image === null ||
    (typeof image === 'string' && image.startsWith('https://') && image.length <= MAX_IMAGE_LENGTH)
  );
}

/**
 * user.update.before: checks `name` / `image` when present (other fields pass through).
 * On /update-user a bad value is rejected with 400; on any other path (Better Auth's own writes,
 * e.g. during an OAuth sign-in) it is repaired instead — name trimmed and cut to 60, a blank name
 * or a bad image dropped so the stored value stays.
 */
async function checkUserUpdate(
  user: Partial<User> & Record<string, unknown>,
  ctx: GenericEndpointContext | null,
) {
  const strict = ctx?.path === '/update-user';
  const data: Partial<User> & Record<string, unknown> = { ...user };
  if (user.name !== undefined) {
    const trimmed = typeof user.name === 'string' ? user.name.trim() : '';
    if (trimmed.length > 0 && trimmed.length <= MAX_NAME_LENGTH) data.name = trimmed;
    else if (strict) throw new APIError('BAD_REQUEST', { code: 'INVALID_NAME', message: NAME_ERROR });
    else data.name = trimmed.length > 0 ? trimmed.slice(0, MAX_NAME_LENGTH) : undefined;
  }
  if (user.image !== undefined && !isAllowedImage(user.image)) {
    if (strict) throw new APIError('BAD_REQUEST', { code: 'INVALID_IMAGE', message: IMAGE_ERROR });
    data.image = undefined;
  }
  return { data };
}

export function buildAuthOptions(env: NodeJS.ProcessEnv, db: DB): BetterAuthOptions {
  const socialProviders: NonNullable<BetterAuthOptions['socialProviders']> = {};
  for (const provider of getEnabledSocialProviders(env)) {
    const keys = SOCIAL_PROVIDER_ENV[provider];
    socialProviders[provider] = {
      clientId: env[keys.clientId] as string,
      clientSecret: env[keys.clientSecret] as string,
    };
  }

  return {
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    socialProviders,
    account: {
      // No trustedProviders: trusting a provider skips its email_verified check when linking.
      accountLinking: { enabled: true },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
      requireEmailVerification: false,
    },
    rateLimit: {
      // Off in tests so they cannot lock each other out; the handler tests use NODE_ENV=production.
      enabled: env.NODE_ENV !== 'test',
      storage: 'database',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/sign-up/email': { window: 60, max: 3 },
        '/sign-in/anonymous': { window: 60, max: 3 },
      },
    },
    user: {
      deleteUser: {
        enabled: true,
        afterDelete: async (deleted) => {
          await db.delete(schema.rateLimit).where(like(schema.rateLimit.key, `user:${deleted.id}|%`));
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/delete-user' || ctx.body?.password || ctx.body?.token) return;
        const session = await getSessionFromCtx(ctx);
        if (!session) return; // the endpoint itself answers 401
        const credential = await ctx.context.internalAdapter.findCredentialAccount(session.user.id);
        if (credential?.password) {
          throw new APIError('BAD_REQUEST', { code: 'PASSWORD_REQUIRED', message: 'Password required' });
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user, ctx) => {
            const isEmailSignUp = ctx?.path === '/sign-up/email';
            const name = normalizeUserName(user.name, user.email, isEmailSignUp);
            if (name === null) throw new APIError('BAD_REQUEST', { code: 'INVALID_NAME', message: NAME_ERROR });
            if (!isEmailSignUp) return { data: { ...user, name } };
            // Same code and text as Better Auth's own bad-email error (the login page maps it).
            if (user.email.length > MAX_EMAIL_LENGTH) {
              throw new APIError('BAD_REQUEST', { code: 'INVALID_EMAIL', message: 'Invalid email' });
            }
            // The sign-up form never sends an image; never store one a client made up.
            return { data: { ...user, name, image: null } };
          },
          after: async (user, ctx) => {
            const requestHeaders = ctx?.headers ?? ctx?.request?.headers;
            const locale = requestHeaders ? localeFromHeaders(requestHeaders) : 'zh-TW';
            await ensureDefaultBoard(db, user.id, locale);
            if ((user as { isAnonymous?: boolean | null }).isAnonymous) await purgeExpiredGuests(db);
          },
        },
        update: { before: checkUserUpdate },
      },
    },
    plugins: [
      anonymous({ generateName: () => GUEST_NAME, emailDomainName: 'guest.invalid' }),
      nextCookies(),
    ],
  };
}

function createAuth() {
  return betterAuth(buildAuthOptions(process.env, getDb()));
}

let cached: ReturnType<typeof createAuth> | undefined;

export function getAuth(): ReturnType<typeof createAuth> {
  cached ??= createAuth();
  return cached;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  // Read headers before touching getAuth(): during `next build` this marks the page dynamic
  // instead of building the auth instance (which needs DATABASE_URL).
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const { id, email, name, image } = session.user;
  const isAnonymous = Boolean((session.user as { isAnonymous?: boolean | null }).isAnonymous);
  return { id, email, name, image: image ?? null, isAnonymous };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Sign in required');
  return user;
}
