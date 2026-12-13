export type StaffOAuthProvider = 'google' | 'apple';
export type OAuthFailure = 'cancelled' | 'approval-required' | 'failed';

export const oauthCallbackPath = '/auth/callback';
const oauthReturnKey = 'drive-academy-oauth-return';

export function safeAuthReturnPath(value: unknown, origin = window.location.origin): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.includes('\\')) return '/';
  try {
    const url = new URL(value, origin);
    if (url.origin !== origin || value.startsWith('//') || url.pathname.startsWith('//')) return '/';
    const route = url.pathname.toLowerCase().replace(/\/+$/, '');
    if (['/auth', oauthCallbackPath, '/forgot-password', '/reset-password'].includes(route)) return '/';
    return url.pathname + url.search + url.hash;
  } catch {
    return '/';
  }
}

export function rememberOAuthReturn(value: unknown) {
  try {
    sessionStorage.setItem(oauthReturnKey, safeAuthReturnPath(value));
  } catch {
    // The callback can still open the dashboard.
  }
}

export function readOAuthReturn(): string {
  try {
    return safeAuthReturnPath(sessionStorage.getItem(oauthReturnKey));
  } catch {
    return '/';
  }
}

export function clearOAuthReturn() {
  try {
    sessionStorage.removeItem(oauthReturnKey);
  } catch {
    // Browser storage is optional for the destination.
  }
}

export function readOAuthFailure(search: string, hash: string): OAuthFailure | null {
  for (const value of [search, hash]) {
    const params = new URLSearchParams(value.replace(/^[?#]/, ''));
    const error = params.get('error');
    const code = params.get('error_code');
    if (code === 'signup_disabled' || code === 'user_not_found') return 'approval-required';
    if (error === 'access_denied' && (!code || code === 'access_denied')) return 'cancelled';
    if (error || code || params.has('error_description')) return 'failed';
  }
  return null;
}

export async function isOAuthProviderEnabled(provider: StaffOAuthProvider): Promise<boolean> {
  const response = await fetch(new URL('/auth/v1/settings', import.meta.env.VITE_SUPABASE_URL), {
    headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Could not read sign-in methods.');
  const settings = await response.json();
  return settings?.external?.[provider] === true;
}
