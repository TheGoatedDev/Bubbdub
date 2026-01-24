import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { db } from '../db/index.js';
import { env } from '../env.js';

export const auth = betterAuth({
  secret: env.betterAuthSecret,
  baseURL: env.betterAuthUrl,

  database: drizzleAdapter(db, {
    provider: 'pg',
  }),

  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days (in seconds)
    updateAge: 60 * 60 * 24, // Update session every 24 hours
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5, // 5 minutes
    },
  },

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    // Email verification will be added in Plan 05
    // Password reset will be added in Plan 06
  },

  // Additional user fields to store
  user: {
    additionalFields: {
      displayName: {
        type: 'string',
        required: false,
      },
      signupSource: {
        type: 'string',
        required: false,
        defaultValue: 'email',
      },
      deletedAt: {
        type: 'date',
        required: false,
      },
    },
  },

  // Rate limiting on auth endpoints
  rateLimit: {
    window: 60, // 1 minute
    max: 10, // 10 requests per minute
  },
});
