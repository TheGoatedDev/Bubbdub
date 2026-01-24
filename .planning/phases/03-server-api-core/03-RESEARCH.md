# Phase 3: Server API Core - Research

**Researched:** 2026-01-24
**Domain:** Server-side image processing, multipart uploads, vision AI integration, session-based workflows
**Confidence:** HIGH

## Summary

Phase 3 implements a session-based workflow for preprocessing entire manga chapters. The server receives panel images via multipart uploads, extracts dialog using OpenRouter's vision API, and caches results in PostgreSQL for cost sharing across users. The architecture uses Express with Multer for file handling, Drizzle ORM for JSONB storage, and a polling-based async pattern for long-running AI extractions.

Key technical challenges include managing temporary files, coordinating parallel uploads within a session lifecycle, generating image hashes for cache validation, and integrating vision models with proper error handling. The per-chapter billing model (4 credits new / 2 cached) differs from Phase 2's per-panel design and will require reconciliation.

**Primary recommendation:** Use Multer with disk storage + manual cleanup, JSONB columns with GIN indexes for cache data, SHA-256 for image hashing, polling for async status updates, and express-async-errors for cleaner error handling in TypeScript.

## Standard Stack

The established libraries/tools for this domain:

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| multer | ^1.4.5-lts.1 | Multipart form data handling | Industry standard for Express file uploads, 40M+ weekly downloads, high reputation on Context7 |
| drizzle-orm | 0.30.x (existing) | PostgreSQL ORM with JSONB support | Already in use, excellent TypeScript support, native JSONB column types |
| express-async-errors | ^3.1.1 | Async error handling | Simplifies async/await error handling in Express, alternative to manual try/catch |
| openrouter-api | N/A (direct fetch) | Vision model API gateway | Unified API for 400+ models including vision, no markup pricing |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| zod | ^3.22.0+ | Request validation | Validate multipart metadata (platform, series, chapter, panelIndex) |
| node:crypto | Built-in | SHA-256 hashing | Generate image hashes for cache validation (no external deps needed) |
| multer-autoreap | ^1.0.0 | Temp file cleanup | Alternative to manual cleanup (optional enhancement) |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Polling | Server-Sent Events | SSE better for real-time but adds complexity; polling simpler for batch preprocessing |
| SHA-256 hash | Perceptual hash (imghash) | Perceptual hash detects similar images; SHA-256 simpler and sufficient for exact match detection |
| JSONB | Separate panels table | JSONB keeps chapter atomic, easier to ensure all-or-nothing caching |

**Installation:**
```bash
pnpm add multer zod express-async-errors
pnpm add -D @types/multer
```

## Architecture Patterns

### Recommended Project Structure
```
apps/server/src/
├── routes/
│   └── extraction.ts         # Session + upload endpoints
├── lib/
│   ├── extraction.ts          # AI extraction logic (update from Phase 2)
│   ├── credits.ts             # Credit service (update for per-chapter billing)
│   ├── cache.ts               # Cache lookup and storage
│   └── validation.ts          # Zod schemas for request validation
├── middleware/
│   ├── upload.ts              # Multer configuration
│   └── error.ts               # Error handling middleware
└── db/
    └── schema.ts              # Add cache table schema
```

### Pattern 1: Session-Based Upload Workflow

**What:** Explicit session lifecycle where client declares panel count upfront, uploads in parallel, then polls for completion.

**When to use:** Long-running batch operations where results aren't available immediately (preprocessing entire chapters before user reads).

**Example:**
```typescript
// Source: Phase 3 CONTEXT.md decisions

// 1. Start session (client declares intent)
POST /api/extraction/sessions
Body: { platform, series, chapter, panelCount }
Response: { sessionId, cached: boolean, cost: number }

// 2. Upload panels (parallel)
POST /api/extraction/sessions/:sessionId/panels
FormData: { image: File, panelIndex: number }
Response: 202 Accepted

// 3. Poll for completion
GET /api/extraction/sessions/:sessionId/status
Response: {
  status: 'pending' | 'processing' | 'completed' | 'failed',
  progress: { uploaded: 5, total: 10 },
  results?: DialogBox[][]
}
```

### Pattern 2: Multipart Upload with Validation

**What:** Use Multer for file reception, Zod for metadata validation, manual cleanup for temp files.

**When to use:** Single-file endpoints with required metadata fields.

**Example:**
```typescript
// Source: Context7 /expressjs/multer + DEV Community Zod validation guide

import multer from 'multer';
import { z } from 'zod';

const upload = multer({
  dest: 'tmp/uploads/',
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB
});

const panelMetadataSchema = z.object({
  panelIndex: z.coerce.number().int().positive(),
});

app.post('/sessions/:id/panels',
  upload.single('image'),
  async (req, res) => {
    try {
      // Validate metadata
      const metadata = panelMetadataSchema.parse(req.body);

      // Process file
      const file = req.file!;
      // ... handle upload

      // Clean up temp file after processing
      await fs.unlink(file.path);

      res.status(202).json({ accepted: true });
    } catch (err) {
      // Clean up on error
      if (req.file) await fs.unlink(req.file.path);
      throw err;
    }
  }
);
```

### Pattern 3: JSONB Cache Storage

**What:** Store entire chapter's extraction results as a single JSONB row with GIN index for queries.

**When to use:** Atomic data (all panels processed together), complex nested structures, need for provenance metadata.

**Example:**
```typescript
// Source: Context7 /drizzle-team/drizzle-orm-docs + PostgreSQL GIN index best practices

import { pgTable, text, jsonb, timestamp, integer } from 'drizzle-orm/pg-core';

interface DialogBox {
  text: string;
  sequence: number;
  type: 'speech' | 'thought' | 'narration' | 'sfx' | 'whisper' | 'shout';
}

interface PanelExtraction {
  panelIndex: number;
  imageHash: string;
  dialogs: DialogBox[];
}

export const chapterCache = pgTable('chapter_cache', {
  // Composite key: platform:series:chapter
  cacheKey: text('cache_key').primaryKey(),

  // JSON blob with all panels
  extractions: jsonb('extractions').$type<PanelExtraction[]>().notNull(),

  // Provenance
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  modelVersion: text('model_version').notNull(),
  accessCount: integer('access_count').default(0).notNull(),
  lastAccessed: timestamp('last_accessed'),
});

// Create GIN index in migration for JSONB queries
// CREATE INDEX idx_cache_extractions ON chapter_cache USING GIN(extractions);
```

### Pattern 4: Image Hash Generation

**What:** Use Node.js crypto module to generate SHA-256 hash of image buffer for cache validation.

**When to use:** Need to detect if uploaded image differs from cached version (user uploaded different scan).

**Example:**
```typescript
// Source: Node.js crypto documentation + FutureStud tutorial

import crypto from 'node:crypto';
import fs from 'node:fs/promises';

async function hashImage(filePath: string): Promise<string> {
  const buffer = await fs.readFile(filePath);
  return crypto
    .createHash('sha256')
    .update(buffer)
    .digest('hex');
}

// Usage in upload handler
const imageHash = await hashImage(req.file.path);

// Compare with cached hash
if (cachedPanel.imageHash !== imageHash) {
  console.warn(`Image hash mismatch for ${cacheKey}:${panelIndex}`);
  // Log but don't fail - user might have different scan quality
}
```

### Pattern 5: OpenRouter Vision API Integration

**What:** Call OpenRouter's multimodal API with base64-encoded images to extract dialog text.

**When to use:** Vision-based AI extraction tasks (OCR, dialog detection, scene understanding).

**Example:**
```typescript
// Source: OpenRouter multimodal documentation

import fs from 'node:fs/promises';

interface DialogBox {
  text: string;
  sequence: number;
  type: 'speech' | 'thought' | 'narration' | 'sfx' | 'whisper' | 'shout';
}

async function extractDialogFromPanel(
  imagePath: string
): Promise<DialogBox[]> {
  // Read and encode image
  const imageBuffer = await fs.readFile(imagePath);
  const base64Image = imageBuffer.toString('base64');

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'anthropic/claude-3.5-sonnet', // Or other vision model
      messages: [{
        role: 'user',
        content: [
          {
            type: 'image_url',
            image_url: `data:image/jpeg;base64,${base64Image}`
          },
          {
            type: 'text',
            text: 'Extract all dialog from this manga panel. Return as JSON array with {text, sequence, type} where type is speech/thought/narration/sfx/whisper/shout.'
          }
        ]
      }]
    })
  });

  const data = await response.json();
  return JSON.parse(data.choices[0].message.content);
}
```

### Pattern 6: In-Memory Session Store

**What:** Track active sessions in memory with Map, auto-expire on timeout.

**When to use:** Temporary coordination state (not persisted to DB), single-server deployment.

**Example:**
```typescript
// Session state management pattern

interface SessionState {
  userId: string;
  cacheKey: string;
  panelCount: number;
  uploadedPanels: Set<number>;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  createdAt: Date;
  expiresAt: Date;
}

class SessionStore {
  private sessions = new Map<string, SessionState>();

  create(sessionId: string, state: SessionState) {
    this.sessions.set(sessionId, state);

    // Auto-expire after timeout (e.g., 30 minutes)
    setTimeout(() => {
      if (this.sessions.has(sessionId)) {
        console.log(`Session ${sessionId} expired`);
        this.sessions.delete(sessionId);
      }
    }, 30 * 60 * 1000);
  }

  get(sessionId: string): SessionState | undefined {
    return this.sessions.get(sessionId);
  }

  markPanelUploaded(sessionId: string, panelIndex: number) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.uploadedPanels.add(panelIndex);
    }
  }

  isComplete(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    return session ? session.uploadedPanels.size === session.panelCount : false;
  }
}
```

### Anti-Patterns to Avoid

- **Don't return results from upload endpoint:** Individual panel uploads should return 202 Accepted, not extraction results. Client polls status endpoint for results.
- **Don't store images in database:** Store image hashes only; images are temporary and deleted after extraction.
- **Don't use MemoryStore for sessions in production:** In-memory is fine for MVP, but plan migration to Redis if multi-server deployment needed.
- **Don't forget temp file cleanup:** Multer does not auto-delete uploaded files. Always clean up after processing or on error.
- **Don't allow partial cache:** Chapters are atomic - either all panels cached or none. Reject mixed cache scenarios.

## Don't Hand-Roll

Problems that look simple but have existing solutions:

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Async error handling | Manual try/catch in every route | express-async-errors | Automatically catches rejected promises in async route handlers, cleaner code |
| Request validation | Custom validation logic | Zod schemas | Type-safe validation with automatic TypeScript inference, better error messages |
| Multipart parsing | Custom buffer parsing | Multer | Handles edge cases (malformed uploads, size limits, concurrent requests), battle-tested |
| Image hashing | Custom hash implementation | crypto.createHash() | Built-in, optimized, no dependencies |
| JSONB queries | String manipulation | Drizzle's JSONB operators | Type-safe, SQL injection protection, proper indexing support |

**Key insight:** File upload handling has many edge cases (concurrent uploads, partial transfers, malicious payloads, disk space). Multer handles these correctly. Don't reimplement.

## Common Pitfalls

### Pitfall 1: Memory Leaks from Unhandled Temp Files

**What goes wrong:** Multer stores uploaded files to disk but never deletes them. Over time, disk fills up with orphaned images.

**Why it happens:** Developers assume Multer auto-cleans like memory storage. It doesn't for disk storage.

**How to avoid:**
- Always `fs.unlink()` temp files after processing
- Use try/finally to ensure cleanup even on errors
- Consider `multer-autoreap` for automatic cleanup
- Monitor disk usage in production

**Warning signs:** Disk usage grows steadily, `/tmp` or upload directory fills with old files.

### Pitfall 2: Race Conditions in Concurrent Uploads

**What goes wrong:** Multiple panels uploaded simultaneously can corrupt session state (duplicate panel indexes, wrong counts).

**Why it happens:** In-memory session store updated from concurrent requests without synchronization.

**How to avoid:**
- Use Set (not Array) for tracking uploaded panels - handles duplicates
- Validate panelIndex is within expected range (1 to panelCount)
- Use atomic operations for state updates
- Consider adding request serialization per session

**Warning signs:** Session.uploadedPanels.size > session.panelCount, missing panels in final results.

### Pitfall 3: Base64 Encoding Overhead

**What goes wrong:** Base64 encoding increases image size by ~33%, leading to slow API calls and higher costs.

**Why it happens:** OpenRouter supports both URLs and base64. Base64 seems simpler.

**How to avoid:**
- Use URL-based image passing when possible (requires public URLs)
- For base64, optimize image size before encoding (resize, compress)
- Consider streaming large images instead of loading entire buffer
- Monitor API latency and costs

**Warning signs:** API calls timing out, unexpected high costs, memory spikes during extraction.

### Pitfall 4: Missing Image Hash Validation

**What goes wrong:** User uploads different scan quality than cached version. Cache returns wrong extraction.

**Why it happens:** Cache lookup by metadata only (platform:series:chapter:panel), not image content.

**How to avoid:**
- Always generate and store image hash alongside extractions
- Log hash mismatches for monitoring
- Don't block on mismatch (different scans are valid) but flag for review
- Consider admin invalidation endpoint for bad cache entries

**Warning signs:** Users report wrong dialog text, cache hit rate unexpectedly high, complaints about translation quality.

### Pitfall 5: Session Timeout Without Cleanup

**What goes wrong:** User starts session but never completes uploads. Session stays in memory forever.

**Why it happens:** No auto-expiration mechanism for abandoned sessions.

**How to avoid:**
- Set timeout on session creation (e.g., 30 minutes)
- Use setTimeout to auto-delete expired sessions
- Track session.expiresAt and validate on every operation
- Consider background job to sweep old sessions

**Warning signs:** Memory usage grows over time, sessions Map never shrinks, user complaints about "session not found" on resume.

### Pitfall 6: Charging Before Successful Extraction

**What goes wrong:** Credit deduction happens before AI extraction. If extraction fails, user charged for nothing.

**Why it happens:** Misunderstanding post-deduct pattern from Phase 2.

**How to avoid:**
- Pre-check balance before starting extraction (fail fast)
- Perform expensive AI operation
- Deduct credits only after successful completion
- Use database transaction to ensure atomicity

**Warning signs:** User complaints about lost credits, support tickets about failed extractions, negative reviews.

### Pitfall 7: Ignoring OpenRouter Rate Limits

**What goes wrong:** Parallel panel processing hits rate limits, causing 429 errors and failed extractions.

**Why it happens:** Free tier has 20 req/min limit. Uploading 50 panels simultaneously exceeds limit.

**How to avoid:**
- Implement request queuing for AI calls
- Respect OpenRouter's rate limit headers
- Use paid tier for production (no platform limits)
- Add retry logic with exponential backoff

**Warning signs:** 429 errors in logs, inconsistent extraction results, slow processing times.

## Code Examples

Verified patterns from official sources:

### Multer Configuration with Limits

```typescript
// Source: https://expressjs.com/en/resources/middleware/multer.html

import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';

const storage = multer.diskStorage({
  destination: 'tmp/uploads/',
  filename: (req, file, cb) => {
    // Generate unique filename to prevent collisions
    const uniqueSuffix = crypto.randomUUID();
    cb(null, `${uniqueSuffix}${path.extname(file.originalname)}`);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
    files: 1, // Single file per request
  },
  fileFilter: (req, file, cb) => {
    // Accept only image formats
    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only PNG, JPEG, WebP allowed.'));
    }
  }
});

export { upload };
```

### Zod Request Validation Middleware

```typescript
// Source: https://dev.to/osalumense/validating-request-data-in-expressjs-using-zod-a-comprehensive-guide-3a0j

import { z } from 'zod';
import { Request, Response, NextFunction } from 'express';

const validateRequest = (schema: z.ZodSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      schema.parse({
        body: req.body,
        params: req.params,
        query: req.query,
      });
      next();
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({
          error: 'Validation failed',
          details: err.errors,
        });
      } else {
        next(err);
      }
    }
  };
};

// Usage
const createSessionSchema = z.object({
  body: z.object({
    platform: z.enum(['webtoon', 'tapas', 'mangadex']),
    series: z.string().min(1).max(200),
    chapter: z.string().min(1).max(100),
    panelCount: z.number().int().positive().max(500),
  }),
});

app.post('/sessions',
  validateRequest(createSessionSchema),
  async (req, res) => {
    // req.body is validated and typed
  }
);
```

### Express Async Error Handling

```typescript
// Source: https://www.npmjs.com/package/express-async-errors

// Import at app entry point (index.ts)
import 'express-async-errors';
import express from 'express';

const app = express();

// Now async route handlers automatically catch errors
app.post('/sessions/:id/panels',
  upload.single('image'),
  async (req, res) => {
    // No try/catch needed - errors auto-forwarded to error middleware
    const file = req.file!;
    const hash = await hashImage(file.path);
    await processPanel(file, hash);
    await fs.unlink(file.path);
    res.status(202).json({ accepted: true });
  }
);

// Error handling middleware (must be last)
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('Error:', err);

  // Clean up uploaded file on error
  if (req.file) {
    fs.unlink(req.file.path).catch(console.error);
  }

  res.status(500).json({
    error: err.message || 'Internal server error',
  });
});
```

### JSONB Query with GIN Index

```typescript
// Source: https://orm.drizzle.team/docs/column-types/pg + Crunchy Data GIN index guide

import { eq, sql } from 'drizzle-orm';
import { db } from '../db';
import { chapterCache } from '../db/schema';

// Lookup by cache key (primary key - O(1))
async function getCachedChapter(cacheKey: string) {
  const [result] = await db
    .select()
    .from(chapterCache)
    .where(eq(chapterCache.cacheKey, cacheKey));

  return result;
}

// Update access tracking
async function recordCacheAccess(cacheKey: string) {
  await db
    .update(chapterCache)
    .set({
      accessCount: sql`${chapterCache.accessCount} + 1`,
      lastAccessed: new Date(),
    })
    .where(eq(chapterCache.cacheKey, cacheKey));
}

// Query JSONB (uses GIN index if created)
async function findChaptersByImageHash(imageHash: string) {
  // GIN index enables fast @> containment queries
  const results = await db
    .select()
    .from(chapterCache)
    .where(sql`${chapterCache.extractions} @> '[{"imageHash": ${imageHash}}]'`);

  return results;
}
```

### Polling Status Endpoint

```typescript
// Session status polling pattern

interface SessionStatus {
  sessionId: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: {
    uploaded: number;
    total: number;
  };
  results?: DialogBox[][];
  error?: string;
}

app.get('/sessions/:id/status', async (req, res) => {
  const session = sessionStore.get(req.params.id);

  if (!session) {
    return res.status(404).json({ error: 'Session not found' });
  }

  const status: SessionStatus = {
    sessionId: req.params.id,
    status: session.status,
    progress: {
      uploaded: session.uploadedPanels.size,
      total: session.panelCount,
    },
  };

  // Only include results when completed
  if (session.status === 'completed') {
    const cached = await getCachedChapter(session.cacheKey);
    status.results = cached.extractions.map(p => p.dialogs);
  }

  res.json(status);
});
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| express-fileupload | Multer | 2020+ | Multer is de facto standard, better TypeScript support, more active maintenance |
| Manual JSON parsing | Zod validation | 2021+ | Type safety, automatic inference, better error messages |
| Try/catch everywhere | express-async-errors | 2018+ (widely adopted 2023+) | Cleaner async/await code, centralized error handling |
| PostgreSQL json type | jsonb type | 2014+ | Better query performance, indexing support, binary storage |
| Manual polling with setInterval | Polling with backoff | 2024+ | Better UX, less server load, respects rate limits |

**Deprecated/outdated:**
- **express-fileupload**: Less maintained than Multer, fewer features
- **Manual try/catch in async routes**: express-async-errors or Express 5 native support preferred
- **PostgreSQL json type**: jsonb offers better performance and indexing

## Open Questions

Things that couldn't be fully resolved:

1. **OpenRouter Vision Model Selection**
   - What we know: OpenRouter supports 400+ models including vision-capable ones (Claude, GPT-4o, Qwen, Yi Vision)
   - What's unclear: Which specific model offers best price/performance for manga dialog extraction, what are current rates
   - Recommendation: Start with documented model from existing codebase (OpenRouter + Mistral 14B per PROJECT.md), benchmark against Claude 3.5 Sonnet for accuracy

2. **Session Timeout Duration**
   - What we know: Sessions should auto-expire if uploads not completed
   - What's unclear: Optimal timeout value (too short = user frustration, too long = memory waste)
   - Recommendation: Start with 30 minutes based on estimated chapter size (50 panels @ 5-10 seconds upload = ~10 min + buffer)

3. **Polling Interval**
   - What we know: Client polls status endpoint to check completion
   - What's unclear: Recommended polling interval (too frequent = server load, too slow = poor UX)
   - Recommendation: Start with 2 seconds, increase to 5 seconds with exponential backoff if not complete after 30 seconds

4. **Per-Chapter vs Per-Panel Credit System Reconciliation**
   - What we know: Phase 2 designed per-panel (4 new / 2 cached per panel), Phase 3 uses per-chapter (4 new / 2 cached per chapter)
   - What's unclear: Whether to update Phase 2 credit service or create new service
   - Recommendation: Update existing credit service to support both modes, use per-chapter for Phase 3 as per CONTEXT.md decisions

## Sources

### Primary (HIGH confidence)
- [Multer Documentation (Context7)](https://github.com/expressjs/multer) - File upload handling
- [Drizzle ORM Docs (Context7)](https://github.com/drizzle-team/drizzle-orm-docs) - JSONB column types and queries
- [OpenRouter Multimodal Documentation](https://openrouter.ai/docs/guides/overview/multimodal/overview) - Vision API integration
- [Node.js Crypto Documentation](https://nodejs.org/api/crypto.html) - SHA-256 hashing
- [Express Error Handling](https://expressjs.com/en/guide/error-handling.html) - Official error handling guide

### Secondary (MEDIUM confidence)
- [Validating Request Data in Express.js using Zod (DEV Community)](https://dev.to/osalumense/validating-request-data-in-expressjs-using-zod-a-comprehensive-guide-3a0j) - Zod validation patterns
- [Indexing JSONB in Postgres (Crunchy Data)](https://www.crunchydata.com/blog/indexing-jsonb-in-postgres) - GIN index best practices
- [PostgreSQL JSONB Index (Neon)](https://neon.com/postgresql/postgresql-indexes/postgresql-json-index) - JSONB indexing guide
- [OpenRouter API Rate Limits](https://openrouter.ai/docs/api/reference/limits) - Rate limit information
- [Handling File Uploads in Node.js with Multer (Better Stack)](https://betterstack.com/community/guides/scaling-nodejs/multer-in-nodejs/) - Multer best practices

### Tertiary (LOW confidence)
- [WebSockets vs Server-Sent Events vs Polling (DEV Community)](https://dev.to/crit3cal/websockets-vs-server-sent-events-vs-polling-a-full-stack-developers-guide-to-real-time-3312) - Polling vs alternatives discussion
- [Node.js Image Hash Libraries (npm search)](https://www.npmjs.com/search?q=perceptual) - Alternative hashing approaches
- [Express Session Best Practices (Medium)](https://medium.com/@kasongokakumbiguy/here-are-security-best-practices-for-session-management-nodejs-and-express-3257c2799f46) - Session security considerations

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - Multer and Drizzle verified through Context7, OpenRouter through official docs
- Architecture: HIGH - Patterns verified through official documentation and established best practices
- Pitfalls: MEDIUM - Based on community discussions and production experience reports, not all officially documented

**Research date:** 2026-01-24
**Valid until:** 2026-02-24 (30 days - stable ecosystem, Express/Multer mature)
