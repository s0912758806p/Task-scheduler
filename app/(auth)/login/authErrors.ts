// Message mapping for the login page (spec 2026-11-24-email-password-login-design §5.3); the text
// itself lives in the dictionaries (`auth.errors`, src/lib/i18n/messages).
// authErrorMessage(e, retryAfter, t) maps a Better Auth client error ({ code, status }) to the text
// shown under the form: an HTTP 429 says how many seconds to wait when retryAfter (the
// X-Retry-After header) is a positive whole number, else asks to try later; known codes get their
// own message; anything else, or no error object at all, the generic one.
import type { Messages } from '@/lib/i18n/messages';

type AuthErrorText = Messages['auth']['errors'];

export function authErrorMessage(
  e: { code?: string; status?: number } | null | undefined,
  retryAfter: string | null | undefined,
  t: AuthErrorText,
): string {
  if (e?.status === 429) return t.tooMany(retryAfter && /^[1-9]\d*$/.test(retryAfter) ? retryAfter : undefined);
  const byCode: Record<string, string> = {
    INVALID_EMAIL_OR_PASSWORD: t.invalidCredentials,
    USER_ALREADY_EXISTS: t.alreadyRegistered,
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: t.alreadyRegistered,
    PASSWORD_TOO_SHORT: t.passwordLength,
    PASSWORD_TOO_LONG: t.passwordLength,
    INVALID_EMAIL: t.invalidEmail,
    INVALID_NAME: t.invalidName,
    INVALID_IMAGE: t.invalidImage,
  };
  return (e?.code && Object.hasOwn(byCode, e.code) ? byCode[e.code] : undefined) ?? t.generic;
}
