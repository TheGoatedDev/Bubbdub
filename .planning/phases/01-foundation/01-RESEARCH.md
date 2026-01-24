# Phase 1: Foundation - Research

**Researched:** 2026-01-24
**Domain:** Node.js/Express authentication with PostgreSQL
**Confidence:** HIGH

## Summary

Phase 1 establishes the authentication foundation using Better Auth (TypeScript-first auth framework), Drizzle ORM with PostgreSQL, Express, and Resend for transactional emails. The research confirms that Better Auth provides a modern, type-safe alternative to Passport.js with built-in support for email/password auth, OAuth providers (Discord), email verification, and password reset flows.

The standard stack for this phase is well-established: Better Auth handles authentication logic, Drizzle ORM provides type-safe database operations with PostgreSQL, Express serves as the HTTP layer, and Resend delivers transactional emails. This combination offers excellent TypeScript support, minimal boilerplate, and comprehensive auth features out of the box.

Key findings indicate that Better Auth requires ECMAScript modules (not CommonJS), uses cookie-based session management with configurable CORS support, and integrates seamlessly with Drizzle ORM through an official adapter. The framework follows modern security practices including scrypt password hashing, httpOnly/secure cookies, and CSRF protection.

**Primary recommendation:** Use Better Auth's CLI to generate the initial Drizzle schema, then customize it according to the user profile decisions (email-only signup, Discord OAuth auto-import, soft delete). Implement rate limiting on auth endpoints and separate email configuration using Resend with React Email for branded templates.

## Standard Stack

The established libraries/tools for this domain:

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| better-auth | Latest (1.4.0+) | Authentication framework | TypeScript-first, comprehensive auth features, modern architecture |
| drizzle-orm | Latest | PostgreSQL ORM | Type-safe, zero dependencies, SQL-like syntax, official Better Auth adapter |
| express | 4.x or 5.x | HTTP server | Industry standard, extensive ecosystem, Better Auth integration |
| resend | Latest | Transactional emails | Developer-friendly API, HTML template support, reliable delivery |
| @react-email/components | Latest | Email templates | React-based email templates, works with Resend, modern DX |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| cors | Latest | Cross-origin support | Required for separate frontend/backend (web app will be separate) |
| express-rate-limit | Latest | Rate limiting | Protect auth endpoints from brute force attacks |
| drizzle-kit | Latest | Migrations | Generate and run database migrations from Drizzle schema |
| pg | Latest | PostgreSQL driver | Required by Drizzle for PostgreSQL connections |
| dotenv | Latest | Environment variables | Manage BETTER_AUTH_SECRET, DATABASE_URL, etc. |
| tsx | Latest | TypeScript execution | Run TypeScript directly in development |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Better Auth | Passport.js | Passport.js is older, requires more boilerplate, not TypeScript-first |
| Better Auth | Auth.js (NextAuth) | Auth.js is more Next.js-focused, Better Auth is framework-agnostic |
| Resend | SendGrid/Mailgun | Resend has better DX for developers, simpler API |
| Drizzle | Prisma | Prisma has code generation, Drizzle stays in sync with TypeScript types |

**Installation:**
```bash
# In apps/server package
pnpm add better-auth drizzle-orm pg cors express-rate-limit dotenv
pnpm add -D drizzle-kit tsx @types/express @types/cors @types/pg

# For email templates (can be in shared package or server)
pnpm add resend @react-email/components
```

## Architecture Patterns

### Recommended Project Structure
```
apps/server/
├── src/
│   ├── auth/              # Better Auth configuration
│   │   ├── index.ts       # Export auth instance
│   │   └── config.ts      # Auth configuration (providers, plugins)
│   ├── db/                # Database setup
│   │   ├── index.ts       # Drizzle client export
│   │   ├── schema.ts      # Drizzle schema (generated then customized)
│   │   └── migrations/    # SQL migrations
│   ├── emails/            # Email templates
│   │   ├── verification.tsx   # Email verification template
│   │   ├── password-reset.tsx # Password reset template
│   │   └── lib/           # Resend client
│   ├── middleware/        # Express middleware
│   │   ├── rate-limit.ts  # Rate limiting configs
│   │   └── cors.ts        # CORS configuration
│   ├── routes/            # API routes (non-auth)
│   └── index.ts           # Express app entry
├── drizzle.config.ts      # Drizzle Kit configuration
├── tsconfig.json          # TypeScript config (module: "ESNext")
└── package.json           # "type": "module" required
```

### Pattern 1: Better Auth with Express Integration
**What:** Mount Better Auth as a catch-all route handler, avoiding conflicts with express.json()
**When to use:** Always for Better Auth in Express apps
**Example:**
```typescript
// Source: https://www.better-auth.com/docs/integrations/express
import express from 'express';
import { toNodeHandler } from 'better-auth/node';
import { auth } from './auth';

const app = express();

// CRITICAL: Mount Better Auth BEFORE express.json()
app.all("/api/auth/*", toNodeHandler(auth));

// Apply middleware AFTER Better Auth handler
app.use(express.json());

// Other routes here
app.use('/api', apiRoutes);
```

### Pattern 2: Drizzle Adapter Configuration
**What:** Connect Better Auth to PostgreSQL via Drizzle adapter with proper provider
**When to use:** Database setup for Better Auth
**Example:**
```typescript
// Source: https://www.better-auth.com/docs/adapters/drizzle
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "./db";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg", // PostgreSQL
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    sendResetPassword: async ({ user, url }) => {
      await sendPasswordResetEmail(user.email, url);
    },
  },
  socialProviders: {
    discord: {
      clientId: process.env.DISCORD_CLIENT_ID!,
      clientSecret: process.env.DISCORD_CLIENT_SECRET!,
    },
  },
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => {
      await sendVerificationEmail(user.email, url);
    },
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
  },
});
```

### Pattern 3: Modern PostgreSQL Identity Columns
**What:** Use identity columns instead of deprecated serial type for primary keys
**When to use:** All new PostgreSQL schemas (2025+ standard)
**Example:**
```typescript
// Source: https://dev.to/sameer_saleem/the-ultimate-guide-to-drizzle-orm-postgresql-2025-edition-22b
import { pgTable, integer, text, timestamp, boolean } from 'drizzle-orm/pg-core';

export const user = pgTable("user", {
  id: text("id").primaryKey(), // Better Auth uses text IDs
  name: text("name"),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  // Custom fields per context decisions
  displayName: text("display_name"),
  signupSource: text("signup_source"), // 'email' | 'discord'
  deletedAt: timestamp("deleted_at"), // Soft delete
});
```

### Pattern 4: Email Sending with Resend
**What:** Send transactional emails using Resend with React Email templates
**When to use:** Email verification, password reset, any transactional emails
**Example:**
```typescript
// Source: https://resend.com/docs/send-with-nodejs
import { Resend } from 'resend';
import { VerificationEmail } from './emails/verification';

const resend = new Resend(process.env.RESEND_API_KEY);

export async function sendVerificationEmail(email: string, url: string) {
  const { data, error } = await resend.emails.send({
    from: 'hello@bubbdub.com',
    to: email,
    subject: 'Verify your Bubbdub account',
    react: VerificationEmail({ verificationUrl: url }),
  });

  if (error) {
    console.error('Email send error:', error);
    throw error;
  }

  return data;
}
```

### Pattern 5: CORS Configuration for Cross-Origin Auth
**What:** Configure CORS to allow credentials (cookies) from frontend domain
**When to use:** When frontend and backend are on different origins
**Example:**
```typescript
// Source: https://www.better-auth.com/docs/concepts/cookies
import cors from 'cors';

app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true, // Required for cookies
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
}));
```

### Pattern 6: Rate Limiting for Auth Endpoints
**What:** Protect authentication endpoints from brute force attacks
**When to use:** All auth endpoints (login, signup, password reset)
**Example:**
```typescript
// Source: https://betterstack.com/community/guides/scaling-nodejs/rate-limiting-express/
import rateLimit from 'express-rate-limit';

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 attempts per window
  message: 'Too many authentication attempts, please try again later',
  standardHeaders: true,
  legacyHeaders: false,
});

// Apply to auth routes
app.use('/api/auth/sign-in', authLimiter);
app.use('/api/auth/sign-up', authLimiter);
app.use('/api/auth/reset-password', authLimiter);
```

### Pattern 7: Session Retrieval in Protected Routes
**What:** Get user session from Better Auth in Express middleware
**When to use:** Protected API routes that require authentication
**Example:**
```typescript
// Source: https://www.better-auth.com/docs/integrations/express
import { fromNodeHeaders } from 'better-auth/node';
import { auth } from './auth';

async function requireAuth(req, res, next) {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers)
  });

  if (!session) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  req.user = session.user;
  req.session = session.session;
  next();
}
```

### Anti-Patterns to Avoid
- **Using express.json() before Better Auth handler:** Causes client API to hang in pending state
- **Using CommonJS (require/module.exports):** Better Auth requires ESM (import/export)
- **Awaiting email send in auth callbacks:** Creates timing attack vulnerability, use void keyword
- **Using serial type for PostgreSQL IDs:** Deprecated, use identity columns or text IDs
- **Hardcoding secrets in code:** Use environment variables for BETTER_AUTH_SECRET, database URLs, API keys
- **Skipping rate limiting on auth endpoints:** Leaves system vulnerable to brute force attacks
- **Not setting secure/httpOnly on cookies:** Better Auth handles this automatically, don't override
- **Using same rate limit for all endpoints:** Auth endpoints need stricter limits than general API

## Don't Hand-Roll

Problems that look simple but have existing solutions:

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Password hashing | Custom hash function | Better Auth's scrypt (default) | Scrypt is memory-hard, resistant to brute force; custom implementations often have vulnerabilities |
| Session management | JWT + refresh tokens manually | Better Auth cookies | Cookie-based sessions are simpler, more secure (httpOnly), automatic CSRF protection |
| Email verification tokens | Random string generator | Better Auth's built-in tokens | Handles expiration, cryptographic randomness, token validation automatically |
| OAuth flow | Manual OAuth implementation | Better Auth social providers | OAuth has many edge cases (PKCE, state parameter, token refresh); Better Auth handles all |
| Password reset flow | Custom reset logic | Better Auth password reset | Secure token generation, expiration, one-time use, timing attack prevention built-in |
| Email templates | Plain HTML strings | React Email components | React Email handles responsive design, dark mode, email client compatibility |
| Database migrations | Manual SQL files | Drizzle Kit generate/migrate | Type-safe migrations, automatic based on schema changes, rollback support |
| CORS configuration | Custom headers | cors middleware | Handles preflight requests, credentials, complex origin patterns correctly |

**Key insight:** Authentication has numerous security edge cases (timing attacks, token reuse, session fixation, CSRF, etc.). Better Auth, Drizzle, and supporting libraries handle these correctly out of the box. Custom implementations almost always have vulnerabilities.

## Common Pitfalls

### Pitfall 1: Module Type Mismatch
**What goes wrong:** Better Auth fails to load with "require is not defined" or "import not recognized" errors
**Why it happens:** Better Auth requires ESM (ECMAScript modules), but project defaults to CommonJS
**How to avoid:** Set `"type": "module"` in package.json AND configure tsconfig.json with `"module": "ESNext"` or `"NodeNext"`
**Warning signs:** Import statements cause syntax errors, .ts files treated as CommonJS

### Pitfall 2: Middleware Order Breaks Auth
**What goes wrong:** Client authentication requests hang indefinitely in "pending" state
**Why it happens:** express.json() middleware placed before Better Auth handler consumes request body
**How to avoid:** Always mount Better Auth handler BEFORE express.json() - use app.all("/api/auth/*", handler) first
**Warning signs:** Auth endpoints timeout, network requests show no response, body is empty in Better Auth

### Pitfall 3: Missing CORS Credentials
**What goes wrong:** Sessions don't persist across requests, user appears logged out immediately after login
**Why it happens:** Cookies not sent with cross-origin requests when credentials: true missing from CORS or client
**How to avoid:** Set credentials: true in both CORS middleware (server) and fetch options (client)
**Warning signs:** Set-Cookie header present but cookie not stored, authentication works on same origin but fails cross-origin

### Pitfall 4: Timing Attack via Email Send
**What goes wrong:** Attackers can enumerate registered emails by measuring response times
**Why it happens:** Awaiting email send in sendVerificationEmail creates timing difference between valid/invalid emails
**How to avoid:** Use void keyword before async email send: `void sendEmail(...)` to not await completion
**Warning signs:** Security audit flags timing differences, email lookup time visible in response times

### Pitfall 5: Database Schema Mismatch
**What goes wrong:** Better Auth fails to create sessions, user data missing fields, foreign key errors
**Why it happens:** Custom schema doesn't match Better Auth's expected table structure and relations
**How to avoid:** Use `npx @better-auth/cli generate` to create initial schema, then carefully extend with custom fields
**Warning signs:** "Table not found", "Column not found", migration failures, auth operations fail silently

### Pitfall 6: Password Reset Token Reuse
**What goes wrong:** Password reset links work multiple times, allowing token theft and reuse
**Why it happens:** Not invalidating tokens after use or checking if already used
**How to avoid:** Better Auth handles this automatically, don't bypass with custom implementation
**Warning signs:** Same reset link works after password changed, security audit flags token reuse

### Pitfall 7: Environment Variable Exposure
**What goes wrong:** Secrets leaked in client bundles, logged in errors, or committed to git
**Why it happens:** Using process.env on client-side, logging config objects, forgetting .gitignore
**How to avoid:** Keep .env files in .gitignore, validate env vars at server startup, never send to client
**Warning signs:** BETTER_AUTH_SECRET in network requests, .env in git history, secrets in error messages

### Pitfall 8: Missing Rate Limiting
**What goes wrong:** Brute force attacks succeed, service degraded by spam signup/login attempts
**Why it happens:** Not implementing rate limiting on authentication endpoints
**How to avoid:** Use express-rate-limit with 5 attempts per 15 minutes on auth endpoints
**Warning signs:** Unusual login patterns, multiple failed attempts from same IP, server load spikes

### Pitfall 9: Soft Delete Not Implemented
**What goes wrong:** User accounts permanently deleted, no recovery option, data loss
**Why it happens:** Using hard delete (DELETE FROM users) instead of soft delete (UPDATE deletedAt)
**How to avoid:** Add deletedAt timestamp field, filter out soft-deleted users in queries, implement recovery window
**Warning signs:** Users can't recover accounts, support requests for deleted account access, no audit trail

### Pitfall 10: Discord OAuth Scope Issues
**What goes wrong:** Discord username or avatar not imported, email missing after OAuth
**Why it happens:** Not requesting sufficient scopes (identify, email) in Discord OAuth configuration
**How to avoid:** Better Auth requests correct scopes by default for Discord provider
**Warning signs:** user.image is null after Discord login, displayName not populated, email verification required after OAuth

## Code Examples

Verified patterns from official sources:

### CLI Schema Generation
```bash
# Source: https://www.better-auth.com/docs/adapters/drizzle
# Generate Better Auth schema for Drizzle
npx @better-auth/cli@latest generate

# Generate migration from schema
npx drizzle-kit generate

# Apply migration to database
npx drizzle-kit migrate
```

### Drizzle Configuration
```typescript
// drizzle.config.ts
// Source: https://orm.drizzle.team/docs/get-started/postgresql-new
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
```

### Database Client Setup
```typescript
// src/db/index.ts
// Source: https://orm.drizzle.team/docs/get-started/postgresql-new
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export const db = drizzle(pool, { schema });
```

### Environment Variable Validation
```typescript
// Source: Best practices from community guides
import { config } from 'dotenv';
config();

const requiredEnvVars = [
  'BETTER_AUTH_SECRET',
  'BETTER_AUTH_URL',
  'DATABASE_URL',
  'DISCORD_CLIENT_ID',
  'DISCORD_CLIENT_SECRET',
  'RESEND_API_KEY',
] as const;

for (const envVar of requiredEnvVars) {
  if (!process.env[envVar]) {
    throw new Error(`Missing required environment variable: ${envVar}`);
  }
}

export const env = {
  betterAuthSecret: process.env.BETTER_AUTH_SECRET!,
  betterAuthUrl: process.env.BETTER_AUTH_URL!,
  databaseUrl: process.env.DATABASE_URL!,
  discordClientId: process.env.DISCORD_CLIENT_ID!,
  discordClientSecret: process.env.DISCORD_CLIENT_SECRET!,
  resendApiKey: process.env.RESEND_API_KEY!,
};
```

### React Email Template
```typescript
// src/emails/verification.tsx
// Source: https://react.email/templates
import {
  Body,
  Button,
  Container,
  Head,
  Html,
  Preview,
  Section,
  Text,
} from '@react-email/components';

interface VerificationEmailProps {
  verificationUrl: string;
}

export function VerificationEmail({ verificationUrl }: VerificationEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>Verify your Bubbdub account</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section>
            <Text style={heading}>Welcome to Bubbdub!</Text>
            <Text style={paragraph}>
              You're in! Time to hear your manga come to life.
            </Text>
            <Text style={paragraph}>
              Click the button below to verify your email and get started:
            </Text>
            <Button href={verificationUrl} style={button}>
              Verify Email
            </Button>
            <Text style={paragraph}>
              Or copy and paste this URL into your browser:
            </Text>
            <Text style={link}>{verificationUrl}</Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

// Styles
const main = { backgroundColor: '#f6f9fc', fontFamily: 'sans-serif' };
const container = { margin: '0 auto', padding: '20px 0 48px' };
const heading = { fontSize: '24px', fontWeight: 'bold' };
const paragraph = { fontSize: '16px', lineHeight: '26px' };
const button = {
  backgroundColor: '#5469d4',
  borderRadius: '4px',
  color: '#fff',
  fontSize: '16px',
  textDecoration: 'none',
  textAlign: 'center' as const,
  display: 'block',
  padding: '12px',
};
const link = { color: '#5469d4', fontSize: '14px' };
```

### Custom Schema Extensions
```typescript
// src/db/schema.ts (after CLI generation)
// Source: https://www.better-auth.com/docs/adapters/drizzle
import { pgTable, text, timestamp, boolean } from 'drizzle-orm/pg-core';

// Better Auth base schema (generated by CLI)
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name"),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),

  // Custom extensions per Phase 1 context decisions
  displayName: text("display_name"), // Optional, auto-import from Discord
  signupSource: text("signup_source"), // 'email' | 'discord'
  deletedAt: timestamp("deleted_at"), // Soft delete support
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id),
  accountId: text("account_id").notNull(), // Provider's user ID
  providerId: text("provider_id").notNull(), // 'discord', 'email'
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  expiresAt: timestamp("expires_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| serial type for IDs | identity columns or text IDs | PostgreSQL 10+ (2017), widely adopted 2024+ | Better standard compliance, more control over sequences |
| Passport.js | Better Auth / Auth.js | 2023-2024 | TypeScript-first, less boilerplate, modern features built-in |
| Manual JWT handling | Cookie-based sessions | Ongoing shift 2023+ | Simpler, more secure (httpOnly), automatic CSRF protection |
| Plain HTML emails | React Email components | 2022+ | Better DX, responsive design, component reusability |
| MD5/SHA1 hashing | scrypt/Argon2 | 2010s (still issues in 2020s) | Memory-hard algorithms resistant to GPU cracking |
| trust/password auth | SCRAM-SHA-256 | PostgreSQL 10+ (2017) | Secure, modern, prevents password interception |

**Deprecated/outdated:**
- **Passport.js for new projects:** Still works but requires extensive boilerplate, not TypeScript-first, Better Auth offers better DX
- **serial/bigserial types:** Replaced by identity columns in modern PostgreSQL schemas
- **CommonJS (require/module.exports):** Modern Node.js libraries (Better Auth) require ESM
- **Plain text/HTML email strings:** React Email provides much better developer experience and maintainability

## Open Questions

Things that couldn't be fully resolved:

1. **Better Auth Plugin Ecosystem Maturity**
   - What we know: Better Auth has plugin system (organization, two-factor, etc.), version 1.4.0+ is stable
   - What's unclear: Long-term maintenance, community plugin availability, plugin compatibility
   - Recommendation: Stick to official plugins, evaluate third-party plugins carefully, prepare to fork if needed

2. **Coolify Deployment Specifics**
   - What we know: Coolify supports Docker deployments, environment variables, PostgreSQL databases
   - What's unclear: Specific configuration for Express apps, best practices for Better Auth on Coolify
   - Recommendation: Research Coolify deployment in Phase 8 (Deployment), prepare Docker setup, test in staging first

3. **Discord OAuth Profile Picture Hosting**
   - What we know: Discord provides avatar URLs via OAuth, Better Auth auto-imports to user.image
   - What's unclear: Discord CDN reliability, URL expiration, whether to cache locally
   - Recommendation: Start with Discord CDN URLs directly, add local caching only if issues arise

4. **Email Delivery Quotas and Costs**
   - What we know: Resend has free tier, pricing scales with volume
   - What's unclear: Expected email volume, quota limits for verification/reset emails
   - Recommendation: Monitor usage in Phase 1, implement email queuing if volume becomes issue

## Sources

### Primary (HIGH confidence)
- [Better Auth Official Docs](https://www.better-auth.com/docs/installation) - Installation, configuration, concepts
- [Better Auth Express Integration](https://www.better-auth.com/docs/integrations/express) - Express setup
- [Better Auth Drizzle Adapter](https://www.better-auth.com/docs/adapters/drizzle) - Database integration
- [Better Auth Discord Provider](https://www.better-auth.com/docs/authentication/discord) - OAuth configuration
- [Better Auth Email & Password](https://www.better-auth.com/docs/authentication/email-password) - Auth method setup
- [Better Auth Email Concepts](https://www.better-auth.com/docs/concepts/email) - Email verification, password reset
- [Better Auth Session Management](https://www.better-auth.com/docs/concepts/session-management) - Session handling
- [Better Auth Cookies](https://www.better-auth.com/docs/concepts/cookies) - Cookie configuration, CORS
- [Drizzle ORM PostgreSQL Docs](https://orm.drizzle.team/docs/get-started/postgresql-new) - Database setup
- [Drizzle ORM Overview](https://orm.drizzle.team/docs/overview) - Core concepts
- [Resend Node.js Docs](https://resend.com/docs/send-with-nodejs) - Email sending
- [React Email](https://react.email) - Template components
- [Express Security Best Practices](https://expressjs.com/en/advanced/best-practice-security.html) - Official guide

### Secondary (MEDIUM confidence)
- [Drizzle ORM PostgreSQL Best Practices Guide (2025)](https://gist.github.com/productdevbook/7c9ce3bbeb96b3fabc3c7c2aa2abc717) - Identity columns, schema patterns
- [Building Full-Stack with Next.js, Drizzle ORM, Neon PostgreSQL, and Better Auth](https://medium.com/@abgkcode/building-a-full-stack-application-with-next-js-drizzle-orm-neon-postgresql-and-better-auth-6d7541fba48a) - Complete schema examples
- [The Ultimate Guide to Drizzle ORM + PostgreSQL (2025 Edition)](https://dev.to/sameer_saleem/the-ultimate-guide-to-drizzle-orm-postgresql-2025-edition-22b) - Modern patterns
- [Better Stack: Rate Limiting in Express.js](https://betterstack.com/community/guides/scaling-nodejs/rate-limiting-express/) - Verified implementation guide
- [Better Stack: Better Auth vs NextAuth vs Auth0](https://betterstack.com/community/guides/scaling-nodejs/better-auth-vs-nextauth-authjs-vs-autho/) - Framework comparison
- [freeCodeCamp: Create and Send Email Templates Using React Email and Resend](https://www.freecodecamp.org/news/create-and-send-email-templates-using-react-email-and-resend-in-nextjs/) - Template patterns
- [Auth0 Blog: Node.js and TypeScript Tutorial: Secure an Express API](https://auth0.com/blog/node-js-and-typescript-tutorial-secure-an-express-api/) - Security practices
- [EnterpriseDB: How to Secure PostgreSQL](https://www.enterprisedb.com/blog/how-to-secure-postgresql-security-hardening-best-practices-checklist-tips-encryption-authentication-vulnerabilities) - Database security

### Tertiary (LOW confidence)
- WebSearch results on Express TypeScript project structure (general guidance, not framework-specific)
- WebSearch results on authentication common mistakes (generic, not Better Auth-specific)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - All libraries verified through official documentation, active development, clear version info
- Architecture: HIGH - Better Auth official docs provide Express integration patterns, Drizzle patterns well-documented
- Pitfalls: MEDIUM-HIGH - Most pitfalls derived from official warnings and community issues, some inferred from general auth patterns

**Research date:** 2026-01-24
**Valid until:** 2026-02-24 (30 days) - Better Auth and Drizzle are stable, but check for security updates
