/**
 * The signed-in session. Signing in gives a short-lived access token, held here in memory only, and a
 * refresh token in an httpOnly cookie that the browser keeps and scripts never see. When the access
 * token is missing (after a reload) or about to expire, `getAccessToken` gets a new one from the
 * cookie; without a valid cookie the user is signed out.
 */
import { refresh } from '@/api/sdk.gen';
import type { Token } from '@/api/types.gen';

/** Refresh this long before the access token expires, so that none runs out on its way. */
const EXPIRY_MARGIN_MS = 30_000;

let accessToken: { value: string; expiresAt: number } | undefined;
let refreshing: Promise<string | undefined> | undefined;

/** Keep the access token that signing in or refreshing returned. */
export function startSession(token: Token): void {
  accessToken = { value: token.access_token, expiresAt: Date.now() + token.expires_in * 1000 };
}

/** Forget the access token; the server ends the session itself on logout. */
export function endSession(): void {
  accessToken = undefined;
}

/** The access token, refreshed first when needed, or undefined when the user is signed out. */
export async function getAccessToken(): Promise<string | undefined> {
  if (accessToken && accessToken.expiresAt - EXPIRY_MARGIN_MS > Date.now()) {
    return accessToken.value;
  }
  // Requests that need a token at the same time share one refresh.
  refreshing ??= refreshAccessToken().finally(() => {
    refreshing = undefined;
  });
  return refreshing;
}

async function refreshAccessToken(): Promise<string | undefined> {
  const { data, error, response } = await refresh();
  if (data) {
    startSession(data);
    return data.access_token;
  }
  endSession();
  // 401: no cookie, or its session has ended. Anything else (the server is down) is an error.
  if (response?.status === 401) {
    return undefined;
  }
  throw new Error('Could not check whether you are signed in', { cause: error });
}
