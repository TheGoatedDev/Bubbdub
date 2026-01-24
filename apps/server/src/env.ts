import { config } from 'dotenv';

config();

function getEnvVar(key: string, defaultValue?: string): string {
  const value = process.env[key] || defaultValue;
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

export const env = {
  port: parseInt(getEnvVar('PORT', '3001'), 10),
  frontendUrl: getEnvVar('FRONTEND_URL', 'http://localhost:5173'),
  nodeEnv: getEnvVar('NODE_ENV', 'development'),
  // DATABASE_URL will be required in later plans when database is set up
  databaseUrl: getEnvVar('DATABASE_URL', 'postgresql://postgres:password@localhost:5432/bubbdub'),
  resendApiKey: getEnvVar('RESEND_API_KEY'),
  // Better Auth configuration
  betterAuthSecret: getEnvVar('BETTER_AUTH_SECRET'),
  betterAuthUrl: getEnvVar('BETTER_AUTH_URL'),
  // Discord OAuth configuration
  discordClientId: getEnvVar('DISCORD_CLIENT_ID'),
  discordClientSecret: getEnvVar('DISCORD_CLIENT_SECRET'),
  // OpenRouter API for dialog extraction (optional for development)
  openrouterApiKey: process.env.OPENROUTER_API_KEY || '',
  // Chrome extension ID (set after extension published, or use * for development)
  extensionId: process.env.EXTENSION_ID || '',
} as const;

/**
 * Check if AI extraction is configured
 * Server will start without OPENROUTER_API_KEY, but extraction endpoints will fail
 */
export function isAiConfigured(): boolean {
  return !!env.openrouterApiKey;
}
