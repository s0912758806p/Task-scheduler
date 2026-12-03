// Better Auth browser client (same origin, /api/auth). signIn.social starts the GitHub/Google
// OAuth redirect (the login page only offers the providers configured on the server);
// signIn.email / signUp.email are the login page's 登入／註冊 tabs (always shown; requests go
// through the HTTP handler, so its rate limits apply); signIn.anonymous is the 「直接試用」 button
// (one-click trial account); signOut ends the session and deleteAnonymousUser removes a trial
// account with all its data (sidebar user menu, guest banner). listAccounts tells whether the
// user has a password (a 'credential' account) and deleteUser removes a real account with all its
// data (the user menu's 刪除帳號 dialog).
import { anonymousClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

export const authClient = createAuthClient({ plugins: [anonymousClient()] });
export const { signIn, signUp, signOut } = authClient;
export const deleteAnonymousUser = () => authClient.deleteAnonymousUser();
export const listAccounts = () => authClient.listAccounts();
export const deleteUser = (body: { password?: string }) => authClient.deleteUser(body);
