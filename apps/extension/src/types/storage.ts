/**
 * Auth token storage schema for chrome.storage.local
 */
export interface AuthStorage {
  /** The session token from Better Auth */
  authToken: string | null;
  /** Token expiry timestamp in milliseconds since epoch */
  tokenExpiry: number | null;
  /** Whether user is currently authenticated */
  isAuthenticated: boolean;
}

/** Storage keys for auth data */
export const AUTH_STORAGE_KEYS = {
  AUTH_TOKEN: 'bubbdub_auth_token',
  TOKEN_EXPIRY: 'bubbdub_token_expiry',
  IS_AUTHENTICATED: 'bubbdub_is_authenticated',
} as const;
