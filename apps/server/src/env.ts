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
  databaseUrl: getEnvVar('DATABASE_URL'),
} as const;
