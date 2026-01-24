import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { db } from '../db/index.js';
import { env } from '../env.js';
import { sendVerificationEmail, sendPasswordResetEmail } from '../emails/index.js';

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
    sendResetPassword: async ({ user, url }) => {
      // CRITICAL: Use void to prevent timing attacks
      // Don't await - return immediately regardless of email success
      void sendPasswordResetEmail(user.email, url);
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      // CRITICAL: Use void to prevent timing attacks
      // Don't await - return immediately regardless of email success
      void sendVerificationEmail(user.email, url);
    },
  },

  socialProviders: {
    discord: {
      clientId: env.discordClientId,
      clientSecret: env.discordClientSecret,
      // Better Auth automatically requests email and identify scopes
      // The identify scope includes avatar and username
    },
  },

  // Account creation callback to set signupSource for OAuth
  account: {
    accountLinking: {
      enabled: true, // Allow linking OAuth to existing email accounts
    },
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

  // Database hooks to set custom fields on user creation
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          // Detect signup source:
          // - OAuth signups have user.name set (from provider)
          // - Email/password signups have no name initially
          const isOAuthSignup = !!user.name;

          return {
            data: {
              ...user,
              displayName: user.name || null,
              signupSource: isOAuthSignup ? 'discord' : 'email',
            },
          };
        },
      },
    },
  },

  // Rate limiting on auth endpoints
  rateLimit: {
    window: 60, // 1 minute
    max: 10, // 10 requests per minute
  },
});
