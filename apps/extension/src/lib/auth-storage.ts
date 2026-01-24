import { AUTH_STORAGE_KEYS } from '../types/storage.js';

/**
 * Store auth token with expiry
 * @param token - Session token from Better Auth
 * @param expiresIn - Token lifetime in seconds (default 30 days)
 */
export async function storeAuthToken(
  token: string,
  expiresIn: number = 30 * 24 * 60 * 60
): Promise<void> {
  const expiry = Date.now() + expiresIn * 1000;
  await chrome.storage.local.set({
    [AUTH_STORAGE_KEYS.AUTH_TOKEN]: token,
    [AUTH_STORAGE_KEYS.TOKEN_EXPIRY]: expiry,
    [AUTH_STORAGE_KEYS.IS_AUTHENTICATED]: true,
  });
}

/**
 * Get stored auth token if valid (not expired)
 * @returns Token if valid, null if expired or missing
 */
export async function getAuthToken(): Promise<string | null> {
  const result = await chrome.storage.local.get([
    AUTH_STORAGE_KEYS.AUTH_TOKEN,
    AUTH_STORAGE_KEYS.TOKEN_EXPIRY,
  ]);

  const token = result[AUTH_STORAGE_KEYS.AUTH_TOKEN];
  const expiry = result[AUTH_STORAGE_KEYS.TOKEN_EXPIRY];

  // Check if token exists and hasn't expired
  if (token && expiry && expiry > Date.now()) {
    return token;
  }

  return null;
}

/**
 * Clear all auth-related storage
 * Call on logout or when token refresh fails
 */
export async function clearAuthToken(): Promise<void> {
  await chrome.storage.local.remove([
    AUTH_STORAGE_KEYS.AUTH_TOKEN,
    AUTH_STORAGE_KEYS.TOKEN_EXPIRY,
    AUTH_STORAGE_KEYS.IS_AUTHENTICATED,
  ]);
}

/**
 * Check if user is currently authenticated
 * Quick check without validating token expiry
 */
export async function isAuthenticated(): Promise<boolean> {
  const result = await chrome.storage.local.get([
    AUTH_STORAGE_KEYS.IS_AUTHENTICATED,
  ]);
  return result[AUTH_STORAGE_KEYS.IS_AUTHENTICATED] === true;
}

/**
 * Get token expiry timestamp
 * Used for refresh scheduling
 */
export async function getTokenExpiry(): Promise<number | null> {
  const result = await chrome.storage.local.get([AUTH_STORAGE_KEYS.TOKEN_EXPIRY]);
  return result[AUTH_STORAGE_KEYS.TOKEN_EXPIRY] || null;
}
