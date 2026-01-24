# Architecture Research

**Domain:** Chrome Extension + Node.js Backend + React Web App (SaaS)
**Researched:** 2026-01-24
**Confidence:** HIGH

## Standard Architecture

### System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                         User's Browser                               │
├─────────────────────────────────────────────────────────────────────┤
│  ┌────────────────────┐  ┌─────────────────────────────────────┐    │
│  │  Chrome Extension  │  │      React Web App                  │    │
│  │                    │  │                                     │    │
│  │ ┌───────────────┐  │  │  ┌──────────┐  ┌────────────────┐ │    │
│  │ │ Content Script│──┼──┼─→│  Auth    │  │  Settings      │ │    │
│  │ │  (per site)   │  │  │  │  Page    │  │  Page          │ │    │
│  │ └───────┬───────┘  │  │  └──────────┘  └────────────────┘ │    │
│  │         │          │  │  ┌──────────┐  ┌────────────────┐ │    │
│  │ ┌───────▼───────┐  │  │  │ Account  │  │  Library       │ │    │
│  │ │ Service Worker│  │  │  │  Page    │  │  Page          │ │    │
│  │ │  (background) │  │  │  └──────────┘  └────────────────┘ │    │
│  │ └───────┬───────┘  │  │         │                           │    │
│  │         │          │  │         │                           │    │
│  └─────────┼──────────┘  └─────────┼───────────────────────────┘    │
│            │                       │                                │
│            └───────────┬───────────┘                                │
└────────────────────────┼────────────────────────────────────────────┘
                         │ HTTPS (fetch/REST)
                         ▼
┌─────────────────────────────────────────────────────────────────────┐
│                         Node.js Server                               │
├─────────────────────────────────────────────────────────────────────┤
│  ┌────────────────────────────────────────────────────────────────┐ │
│  │                    Express + Better Auth                       │ │
│  └──────────┬──────────────────────────┬──────────────────────────┘ │
│             │                          │                             │
│  ┌──────────▼──────────┐    ┌──────────▼──────────┐                 │
│  │  Auth Endpoints     │    │  API Endpoints      │                 │
│  │  /api/auth/*        │    │  /api/dialog/*      │                 │
│  │                     │    │  /api/credits/*     │                 │
│  │  - Email/Password   │    │  /api/library/*     │                 │
│  │  - Discord OAuth    │    │                     │                 │
│  └─────────────────────┘    └──────────┬──────────┘                 │
│                                        │                             │
│                             ┌──────────▼──────────┐                  │
│                             │   AI Service Layer  │                  │
│                             │   (OpenRouter)      │                  │
│                             └──────────┬──────────┘                  │
│                                        │                             │
├────────────────────────────────────────┼─────────────────────────────┤
│                          PostgreSQL Database                         │
├─────────────────────────────────────────────────────────────────────┤
│  ┌──────────┐  ┌──────────┐  ┌───────────────┐  ┌─────────────┐    │
│  │  Users   │  │  Sessions│  │  Credits      │  │  Extractions│    │
│  └──────────┘  └──────────┘  └───────────────┘  └─────────────┘    │
└─────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Typical Implementation |
|-----------|----------------|------------------------|
| **Content Script** | Panel detection, UI injection, playback coordination | Injected per manga platform (Webtoon, Tapas, MangaDex), detects panels, captures images, sends to server, receives dialog |
| **Service Worker** | Message routing, authentication token management | Background script (Manifest V3), routes messages between content script and server, manages auth tokens in chrome.storage |
| **React Web App** | User account, settings, library browsing | TanStack Router for routing, Better Auth client for authentication, shadcn/ui components |
| **Express Server** | Authentication, AI orchestration, credit tracking | Better Auth integration, REST endpoints, PostgreSQL connection |
| **AI Service** | Dialog extraction from images | OpenRouter API calls with Mistral 14B, handles caching logic |
| **PostgreSQL** | User data, credits, cached extractions | Stores users, sessions, credit transactions, dialog extractions for deduplication |

## Recommended Project Structure

```
Bubbdub/
├── apps/
│   ├── extension/              # Chrome extension (existing)
│   │   ├── manifest.json       # Manifest V3
│   │   └── src/
│   │       ├── background/     # Service worker
│   │       │   ├── index.ts
│   │       │   ├── message-handler.ts
│   │       │   └── auth-client.ts       # NEW: server auth integration
│   │       ├── content/        # Content scripts per platform
│   │       │   ├── webtoon/
│   │       │   ├── tapas/
│   │       │   ├── mangadex/
│   │       │   └── shared/     # PlaybackUI, PanelDetector, etc.
│   │       └── popup/          # DEPRECATED: redirect to web app
│   │
│   ├── server/                 # NEW: Express backend
│   │   └── src/
│   │       ├── index.ts        # Server entry
│   │       ├── auth.ts         # Better Auth setup
│   │       ├── routes/
│   │       │   ├── auth.ts     # Better Auth handler
│   │       │   ├── dialog.ts   # POST /api/dialog/extract
│   │       │   ├── credits.ts  # GET /api/credits, transactions
│   │       │   └── library.ts  # GET /api/library
│   │       ├── services/
│   │       │   ├── ai-service.ts        # OpenRouter calls
│   │       │   ├── credit-service.ts    # Credit deduction
│   │       │   └── extraction-cache.ts  # Deduplication
│   │       └── db/
│   │           ├── schema.ts   # PostgreSQL schema
│   │           └── client.ts   # pg connection
│   │
│   └── web/                    # NEW: React web app
│       └── src/
│           ├── main.tsx
│           ├── router.tsx      # TanStack Router config
│           ├── routes/
│           │   ├── index.tsx   # Landing page
│           │   ├── auth/
│           │   │   ├── login.tsx
│           │   │   └── signup.tsx
│           │   ├── settings.tsx
│           │   ├── account.tsx
│           │   └── library.tsx
│           ├── components/     # shadcn/ui components
│           └── lib/
│               └── auth-client.ts  # Better Auth client
│
└── packages/
    └── shared/                 # Existing shared package
        └── src/
            ├── types/          # TypeScript types
            ├── core/           # PlaybackController, TTSEngine, DialogParser
            └── schemas/        # Zod schemas (shared with server)
```

### Structure Rationale

- **apps/extension/**: Existing Chrome extension becomes thin client - sends images, receives dialog, handles playback
- **apps/server/**: New Express backend handles auth, AI calls, credits, caching - all business logic moves server-side
- **apps/web/**: New React app for all user-facing pages - settings, account, library (replaces extension popup)
- **packages/shared/**: Extended to include API types, schemas shared between extension/server/web

## Architectural Patterns

### Pattern 1: Extension ↔ Server Communication

**What:** Content script sends panel images to server via service worker, receives extracted dialog

**When to use:** All dialog extraction flows (replaces client-side LLM calls)

**Trade-offs:**
- **Pro:** Enables credit tracking, caching, cost sharing
- **Pro:** Reduces extension bundle size (no AI SDK)
- **Con:** Network latency (mitigated by caching)
- **Con:** Requires authentication

**Example:**
```typescript
// Content script sends extraction request
const response = await chrome.runtime.sendMessage({
  type: 'EXTRACT_DIALOG_SERVER',
  payload: {
    panelId,
    imageData: base64Image,
    context: previousDialog
  }
});

// Service worker forwards to server
async function handleExtractDialogServer(message, sendResponse) {
  const authToken = await chrome.storage.local.get('authToken');

  const response = await fetch('https://api.bubbdub.com/api/dialog/extract', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${authToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      panelId: message.payload.panelId,
      imageData: message.payload.imageData,
      context: message.payload.context
    })
  });

  const result = await response.json();
  sendResponse({ type: 'EXTRACT_DIALOG_RESULT', payload: result });
}
```

### Pattern 2: Better Auth with Separate Frontend/Backend

**What:** Better Auth instance on Express server, Better Auth client on React web app and extension

**When to use:** When extension needs server authentication and web app manages user account

**Trade-offs:**
- **Pro:** Single auth system for extension + web app
- **Pro:** TypeScript-first, modern auth library
- **Con:** Must configure CORS correctly for cross-origin cookies
- **Con:** Extension needs separate auth flow (can't use redirects)

**Example:**
```typescript
// Server: Better Auth setup
import { betterAuth } from 'better-auth';

export const auth = betterAuth({
  database: pgClient,
  emailAndPassword: { enabled: true },
  socialProviders: {
    discord: {
      clientId: process.env.DISCORD_CLIENT_ID,
      clientSecret: process.env.DISCORD_CLIENT_SECRET
    }
  },
  trustedOrigins: [
    'https://bubbdub.com',
    'chrome-extension://*'  // Allow extension
  ],
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60 // 5 minutes
    }
  }
});

// Express route
app.all('/api/auth/*', auth.handler);

// Web app: Better Auth client
import { createAuthClient } from 'better-auth/client';

export const authClient = createAuthClient({
  baseURL: 'https://api.bubbdub.com',
  credentials: 'include'  // Cross-origin cookies
});

// Extension: Token-based auth (no cookies due to CORS)
// Extension opens web app for login, web app sends token back via postMessage
```

### Pattern 3: PostgreSQL Content Deduplication

**What:** Hash panel images, cache extractions by hash to avoid duplicate AI calls

**When to use:** When multiple users read the same manga chapters

**Trade-offs:**
- **Pro:** Massive cost savings (avoid duplicate extractions)
- **Pro:** Faster responses for cached content
- **Con:** Storage costs for cached extractions
- **Con:** Hash collisions (mitigated by good hash function)

**Example:**
```typescript
// Server: extraction-cache.ts
import crypto from 'crypto';

async function getOrExtractDialog(imageData: string, context?: string) {
  // Hash image for deduplication
  const imageHash = crypto
    .createHash('sha256')
    .update(imageData)
    .digest('hex');

  // Check cache
  const cached = await db.query(
    'SELECT dialog_json FROM extractions WHERE image_hash = $1',
    [imageHash]
  );

  if (cached.rows.length > 0) {
    // Cache hit - charge reduced credits (2 instead of 4)
    await deductCredits(userId, 2, { cached: true, imageHash });
    return { extraction: cached.rows[0].dialog_json, cached: true };
  }

  // Cache miss - call AI
  const extraction = await aiService.extractDialog(imageData, context);

  // Store in cache
  await db.query(
    'INSERT INTO extractions (image_hash, dialog_json, created_at) VALUES ($1, $2, NOW())',
    [imageHash, extraction]
  );

  // Charge full credits (4)
  await deductCredits(userId, 4, { cached: false, imageHash });

  return { extraction, cached: false };
}
```

### Pattern 4: Monorepo Shared Types

**What:** Shared package contains TypeScript types, Zod schemas used by extension, server, web app

**When to use:** Always - maintains type safety across all components

**Trade-offs:**
- **Pro:** Single source of truth for types
- **Pro:** Compile-time errors if components drift
- **Con:** Requires build step for shared package
- **Con:** Version coordination between apps

**Example:**
```typescript
// packages/shared/src/types/api.ts
export interface DialogExtractionRequest {
  panelId: string;
  imageData: string;
  context?: string;
}

export interface DialogExtractionResponse {
  extraction: DialogExtraction;
  cached: boolean;
  creditsCharged: number;
  remainingCredits: number;
}

// packages/shared/src/schemas/api.schema.ts
import { z } from 'zod';

export const dialogExtractionRequestSchema = z.object({
  panelId: z.string().min(1),
  imageData: z.string().min(1),
  context: z.string().optional()
});

// Server uses schema for validation
import { dialogExtractionRequestSchema } from '@bubbdub/shared/schemas';

app.post('/api/dialog/extract', async (req, res) => {
  const body = dialogExtractionRequestSchema.parse(req.body);
  // ...
});

// Extension uses types for messaging
import type { DialogExtractionResponse } from '@bubbdub/shared/types';

const result: DialogExtractionResponse = await sendToServer(...);
```

### Pattern 5: TanStack Router File-Based Routing

**What:** File-based routing with type-safe route params and search params

**When to use:** React web app navigation

**Trade-offs:**
- **Pro:** Type-safe navigation (compile-time errors)
- **Pro:** Automatic code splitting per route
- **Pro:** Built-in data loaders (no separate state management for route data)
- **Con:** Steeper learning curve than React Router
- **Con:** File-based routing requires specific folder structure

**Example:**
```typescript
// src/routes/__root.tsx
import { createRootRoute, Outlet } from '@tanstack/react-router';

export const Route = createRootRoute({
  component: () => (
    <div>
      <nav>{/* Header */}</nav>
      <Outlet />
    </div>
  )
});

// src/routes/library.tsx
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/library')({
  loader: async () => {
    const response = await fetch('/api/library', {
      credentials: 'include'
    });
    return response.json();
  },
  component: LibraryPage
});

function LibraryPage() {
  const data = Route.useLoaderData();
  // data is typed automatically
}
```

## Data Flow

### Request Flow: Dialog Extraction (New Architecture)

```
[User reads manga panel]
         ↓
[Content Script detects panel]
         ↓
[Content Script captures image]
         ↓
[Content Script → Service Worker]: chrome.runtime.sendMessage(EXTRACT_DIALOG_SERVER)
         ↓
[Service Worker → Express Server]: POST /api/dialog/extract
    - Headers: Authorization: Bearer <token>
    - Body: { panelId, imageData, context }
         ↓
[Express Auth Middleware]: Verify JWT, get userId
         ↓
[Dialog Route Handler]: Check credits
         ↓
[Extraction Cache Service]: Check if imageHash exists
         ↓         ↓
    [Cache HIT]   [Cache MISS]
         ↓         ↓
[Deduct 2 credits] [AI Service → OpenRouter API]
         ↓         ↓
         ↓    [Parse response]
         ↓         ↓
         ↓    [Store in cache]
         ↓         ↓
         ↓    [Deduct 4 credits]
         ↓         ↓
         └─────────┘
                ↓
[Response: { extraction, cached, creditsCharged, remainingCredits }]
         ↓
[Service Worker → Content Script]: sendResponse(EXTRACT_DIALOG_RESULT)
         ↓
[Content Script]: Parse dialog
         ↓
[PlaybackController]: Queue dialog for TTS
         ↓
[TTSEngine]: Speak dialog
```

### Authentication Flow: Extension Login

```
[User clicks "Sign In" in extension]
         ↓
[Extension]: chrome.tabs.create('https://bubbdub.com/auth/login')
         ↓
[Web App Login Page]: User enters credentials
         ↓
[Web App → Server]: POST /api/auth/email/login
         ↓
[Better Auth]: Verify credentials, create session
         ↓
[Server → Web App]: Set session cookie, return session data
         ↓
[Web App]: Detect extension origin (chrome.runtime.sendMessage)
         ↓
[Web App → Extension]: chrome.runtime.sendMessage({ type: 'AUTH_SUCCESS', token })
         ↓
[Extension Service Worker]: Store token in chrome.storage.local
         ↓
[Extension]: Close auth tab, notify content script
         ↓
[Content Script]: Show "Signed in as <user>" UI
```

### State Management Flow

```
[Server State]
    ↓ (PostgreSQL)
[Users, Sessions, Credits, Extractions]
    ↓
[Express API Endpoints]
    ↓ (HTTPS/JSON)
[Extension Service Worker] ←→ [React Web App]
    ↓                              ↓
[chrome.storage.local]      [TanStack Router loaders]
    ↓                              ↓
[Content Script]            [React components]
    ↓
[PlaybackController (in-memory state)]
```

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|--------------------------|
| **0-1k users** | Monolith is perfect. Single Express server + PostgreSQL on same machine. Extension/web app call single API. Keep all components in monorepo. |
| **1k-10k users** | Separate server from database. Add Redis for session caching (Better Auth supports Redis sessions). Add CDN for web app static assets. Database indexes on frequently queried fields (userId, imageHash). Connection pooling for PostgreSQL (pg-pool). |
| **10k-100k users** | Horizontal scaling: multiple Express servers behind load balancer. Redis for distributed session storage and extraction cache (reduce DB reads). Database read replicas for library queries. Consider separating AI service into dedicated workers (queue-based with BullMQ). Rate limiting per user (prevent abuse). |

### Scaling Priorities

1. **First bottleneck:** AI API rate limits and cost
   - **Fix:** Aggressive caching (PostgreSQL extractions table), content-based deduplication, rate limiting per user
   - **Monitoring:** Track cache hit rate, AI cost per user, extraction latency

2. **Second bottleneck:** Database connections under load
   - **Fix:** Connection pooling (pg-pool with max 20-50 connections), read replicas for library/history queries
   - **Monitoring:** Track active connections, slow queries, connection wait time

3. **Third bottleneck:** Server CPU (parsing images, JSON processing)
   - **Fix:** Horizontal scaling (multiple Express instances), offload AI calls to worker queue
   - **Monitoring:** CPU usage, request queue depth, response times

## Anti-Patterns

### Anti-Pattern 1: Storing Auth Tokens in chrome.storage.sync

**What people do:** Store authentication tokens in chrome.storage.sync for cross-device sync

**Why it's wrong:**
- Security risk - tokens can leak via sync
- Violates principle of least privilege
- Sessions should be device-specific for security

**Do this instead:** Store tokens in chrome.storage.local only. Use server-side session management for cross-device state.

### Anti-Pattern 2: Long-Lived WebSocket from Service Worker

**What people do:** Open persistent WebSocket connection from extension service worker to server for "real-time updates"

**Why it's wrong:**
- Service workers have 30-second idle timeout (terminates connection)
- Keeping service worker alive burns battery
- WebSocket requires keep-alive pings (complexity)
- Chrome explicitly recommends against this pattern

**Do this instead:** Use REST API with short-lived requests. For notifications, use Chrome Push API (Web Push standard). Service worker wakes on demand for messages.

### Anti-Pattern 3: Sending Full Image Data in GET Requests

**What people do:** Encode image as base64 and send in query string or headers

**Why it's wrong:**
- URL length limits (2048 chars in many browsers)
- GET requests shouldn't have side effects
- Caching nightmares (CDN caches wrong data)
- No request body means huge headers

**Do this instead:** Use POST requests with JSON body containing base64 image data. For very large images, consider multipart/form-data or direct image upload to S3 with presigned URLs.

### Anti-Pattern 4: Sharing Database Connection Across Requests

**What people do:** Create single PostgreSQL client instance, reuse across all requests

```typescript
// WRONG
const client = new Client(dbConfig);
await client.connect();

app.get('/api/user', async (req, res) => {
  const result = await client.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
  res.json(result.rows[0]);
});
```

**Why it's wrong:**
- Single connection becomes bottleneck
- Blocks concurrent requests
- If connection drops, entire server fails
- No automatic reconnection

**Do this instead:** Use connection pooling (pg-pool). Pool manages multiple connections, assigns per request.

```typescript
// CORRECT
const pool = new Pool(dbConfig);

app.get('/api/user', async (req, res) => {
  const client = await pool.connect();
  try {
    const result = await client.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    res.json(result.rows[0]);
  } finally {
    client.release(); // Return to pool
  }
});
```

### Anti-Pattern 5: Client-Side Credit Checks

**What people do:** Check credit balance in extension before sending request

```typescript
// WRONG
const credits = await getCreditsFromServer();
if (credits >= 4) {
  await extractDialog(); // Race condition!
}
```

**Why it's wrong:**
- Race condition: credits could be spent between check and use
- Client can be tampered with (bypass check)
- Server still needs to check (duplicate logic)

**Do this instead:** Server-side atomic operations. Check and deduct in single transaction.

```typescript
// Server-side
await db.query('BEGIN');
try {
  const { rows } = await db.query(
    'UPDATE users SET credits = credits - $1 WHERE id = $2 AND credits >= $1 RETURNING credits',
    [cost, userId]
  );

  if (rows.length === 0) {
    throw new Error('Insufficient credits');
  }

  // Proceed with extraction
  await db.query('COMMIT');
} catch (err) {
  await db.query('ROLLBACK');
  throw err;
}
```

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| **OpenRouter API** | REST API (fetch) from Express server | Store API key server-side only. Rate limiting per user. Cache responses by image hash. Model: Mistral 14B. |
| **Better Auth** | Express middleware + React client | Server handles all auth flows. Extension uses token-based auth (no cookies). Web app uses cookie sessions. CORS configured for cross-origin. |
| **PostgreSQL** | pg-pool connection pooling | Connection string in env vars. Migrations with db-migrate or Prisma. Use prepared statements ($1, $2) to prevent SQL injection. |
| **TanStack Router** | Client-side routing in React | File-based routes. Data loaders fetch from API. Type-safe navigation. SSR not needed (SPA sufficient). |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| **Extension ↔ Server** | REST API (fetch via service worker) | Auth: Bearer token in Authorization header. Content-Type: application/json. HTTPS only. CORS configured. |
| **Web App ↔ Server** | REST API (fetch) | Auth: Cookie-based sessions (Better Auth). Credentials: 'include' for cross-origin. CORS configured. |
| **Extension Content Script ↔ Service Worker** | chrome.runtime.sendMessage | Typed messages (ExtensionMessage union). Service worker routes to server or handles locally. |
| **Shared Package ↔ All Apps** | TypeScript imports | Built as ESM. Types, schemas, core logic. Versioned together in monorepo. |
| **Server Routes ↔ Services** | Direct function calls | Services are singleton instances. Dependency injection for testability. |

## Build Order Implications

Based on component dependencies, recommended build order for new milestone:

### Phase 1: Database Schema + Auth Foundation
**Why first:** All subsequent components depend on users, sessions, credits
**Components:**
- PostgreSQL schema (users, sessions, credits, extractions tables)
- Better Auth configuration
- Basic Express server structure

**Validation:** Can create user, login, get session

### Phase 2: Server API Endpoints
**Why second:** Extension and web app both depend on API
**Components:**
- Dialog extraction endpoint (POST /api/dialog/extract)
- Credit endpoints (GET /api/credits, GET /api/credits/transactions)
- Library endpoints (GET /api/library)
- AI service integration (OpenRouter)
- Extraction caching

**Validation:** Can extract dialog, deduct credits, retrieve from cache

### Phase 3: Extension Auth Integration
**Why third:** Extension needs auth to call server API
**Components:**
- Auth client in service worker
- Token storage in chrome.storage.local
- Message routing (EXTRACT_DIALOG_SERVER type)
- Web app integration (postMessage for token passing)

**Validation:** Extension can sign in, store token, make authenticated API calls

### Phase 4: Extension Server Communication
**Why fourth:** Requires auth from Phase 3
**Components:**
- Update message handlers to call server instead of client-side LLM
- Handle server responses (cached flag, credits charged)
- Error handling for network failures
- Fallback logic if server unavailable

**Validation:** Extension extracts dialog via server, shows cache status, displays credits

### Phase 5: React Web App
**Why last:** Independent of extension, can be built in parallel with Phase 4
**Components:**
- TanStack Router setup
- Landing page
- Auth pages (login, signup)
- Settings page (replaces extension popup)
- Account page (credits, billing)
- Library page (history, all dubbed content)

**Validation:** Can sign in on web, view settings, see credit balance, browse library

### Dependency Graph

```
Phase 1 (Database + Auth)
    │
    ├─────────────┬─────────────┐
    │             │             │
Phase 2       Phase 3       Phase 5
(Server API)  (Ext Auth)    (Web App)
    │             │
    └──────┬──────┘
           │
       Phase 4
    (Ext Server Comm)
```

**Critical path:** 1 → 2 → 3 → 4 (extension functionality)
**Parallel path:** 1 → 5 (web app can be built concurrently)

## Sources

### Chrome Extension Architecture
- [Real-time updates in Extensions | Chrome for Developers](https://developer.chrome.com/docs/extensions/develop/concepts/real-time)
- [Message passing | Chrome for Developers](https://developer.chrome.com/docs/extensions/develop/concepts/messaging)
- [The extension service worker lifecycle | Chrome for Developers](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)
- [Longer extension service worker lifetimes | Blog | Chrome for Developers](https://developer.chrome.com/blog/longer-esw-lifetimes)
- [chrome.identity | API | Chrome for Developers](https://developer.chrome.com/docs/extensions/reference/api/identity)

### Better Auth Integration
- [Express Integration | Better Auth](https://www.better-auth.com/docs/integrations/express)
- [Has anyone used Better Auth with a separate frontend and backend? · Discussion #5578](https://github.com/better-auth/better-auth/discussions/5578)

### TanStack Router
- [TanStack Router](https://tanstack.com/router/latest)
- [Overview | TanStack Router React Docs](https://tanstack.com/router/latest/docs/framework/react/overview)
- [TanStack Router Setup in Our React SaaS Template - 2026](https://dev.to/kiran_ravi_092a2cfcf60389/tanstack-router-setup-in-our-react-saas-template-2026-4b67)
- [TanStack in 2026: From Query to Full-Stack - A Developer's Decision Guide](https://www.codewithseb.com/blog/tanstack-ecosystem-complete-guide-2026)

### PostgreSQL & Caching
- [SaaS Credits System Guide 2026: Billing Models & Implementation](https://colorwhistle.com/saas-credits-system-guide/)
- [Designing your SaaS Database for Scale with Postgres](https://www.citusdata.com/blog/2016/10/03/designing-your-saas-database-for-high-scalability/)
- [PostgreSQL Just Got Its Biggest Upgrade That Will Change Database Performance in 2026](https://medium.com/@DevBoostLab/postgresql-17-performance-upgrade-2026-f4222e71f577)
- [You Don't Need a Dedicated Cache Service - PostgreSQL as a Cache](https://martinheinz.dev/blog/105)

### Monorepo Architecture
- [Structuring a repository | Turborepo](https://turborepo.dev/docs/crafting-your-repository/structuring-a-repository)
- [Internal Packages | Turborepo](https://turborepo.dev/docs/core-concepts/internal-packages)
- [Building a Production-Ready Monorepo with Turborepo: Architecture Patterns and Best Practices](https://mavro.dev/blog/building-production-monorepo-turborepo)

---
*Architecture research for: Chrome Extension + Node.js Backend + React Web App (SaaS)*
*Researched: 2026-01-24*
