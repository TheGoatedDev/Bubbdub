# Phase 4: Server Hardening - Research

**Researched:** 2026-01-24
**Domain:** Express API rate limiting and request validation
**Confidence:** HIGH

## Summary

Server hardening for the Express API requires implementing per-user rate limiting on extraction endpoints and enhanced file validation beyond the current 10MB multer limit. The standard approach uses `express-rate-limit` middleware with custom key generation for authenticated users, combined with magic byte validation and image dimension checks using `sharp` (already a project dependency).

**Key findings:**
- `express-rate-limit` is the industry-standard middleware with 10M+ weekly downloads and built-in support for modern RateLimit headers (draft-8 IETF standard)
- Per-endpoint rate limiting achieved via multiple limiter instances with custom `keyGenerator` functions
- In-memory storage acceptable for v1 (per CONTEXT.md decision), Redis deferred for horizontal scaling
- Magic byte validation prevents MIME type spoofing attacks (file extensions/headers can be faked)
- Sharp's `metadata()` method provides zero-cost dimension checking without decoding pixel data
- Zod's `.trim()` transformation enforces strict string validation (reject leading/trailing whitespace per CONTEXT.md)

**Primary recommendation:** Use express-rate-limit with per-user keyGenerator, file-type for magic bytes, sharp.metadata() for dimensions, and enhanced Zod schemas with strict transformations.

## Standard Stack

The established libraries/tools for Express rate limiting and validation:

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| express-rate-limit | ^7.x | Rate limiting middleware | Industry standard (10M+ weekly downloads), supports modern IETF RateLimit headers, flexible per-endpoint configuration |
| file-type | ^19.x | Magic byte file validation | Most popular (17M+ weekly downloads), ESM-first, detects file types from buffer magic bytes (not extensions) |
| sharp | (existing) | Image metadata extraction | Already in project, high-performance native bindings, `metadata()` method checks dimensions without decoding |
| zod | (existing) | Request schema validation | Already in project for validation.ts, supports `.trim()` transformation |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| rate-limit-redis | ^4.x | Redis store for rate-limit | Horizontal scaling with multiple server instances (deferred per CONTEXT.md) |
| magic-bytes.js | ^1.x | Alternative magic byte detection | Browser + server support, but file-type is more established |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| express-rate-limit | rate-limiter-flexible | More algorithms (token bucket, sliding log) but heavier, overkill for v1 |
| file-type | mmmagic | Requires libmagic C bindings, harder to deploy, less maintained |
| sharp.metadata() | image-size | Lighter weight but less feature-complete, sharp already in dependencies |

**Installation:**
```bash
pnpm add express-rate-limit file-type
# sharp and zod already in dependencies
```

## Architecture Patterns

### Recommended Project Structure
```
apps/server/src/
├── middleware/
│   ├── upload.ts          # (existing) multer config
│   ├── require-auth.ts    # (existing) auth middleware
│   └── rate-limit.ts      # NEW: rate limiter instances
├── lib/
│   └── validation.ts      # (existing) Zod schemas - enhance here
└── index.ts               # Apply rate limiters before routes
```

### Pattern 1: Per-User Rate Limiting with Authentication
**What:** Use authenticated user ID as rate limit key instead of IP address
**When to use:** Protected endpoints where users are always authenticated
**Example:**
```typescript
// Source: Context7 express-rate-limit documentation
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';

const extractionLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  limit: 60, // 60 requests per minute
  standardHeaders: 'draft-8', // Modern RateLimit header (not X-RateLimit-*)
  legacyHeaders: false,

  // Custom key generator for per-user limiting
  keyGenerator: (req, res) => {
    // User always exists on protected routes (requireAuth middleware)
    if (req.user?.id) {
      return req.user.id; // Rate limit per user ID
    }
    // Fallback for unauthenticated (should never hit due to requireAuth)
    return ipKeyGenerator(req.ip); // IPv6-safe IP keying
  },

  // Custom error handler for detailed messages
  handler: (req, res) => {
    const retryAfter = Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000);
    res.status(429).json({
      error: 'Rate limit exceeded',
      message: `Too many requests. Try again in ${retryAfter} seconds.`,
      retryAfter,
      limit: req.rateLimit.limit,
      remaining: 0,
    });
  },

  // Skip rate limiting for health/status checks
  skip: (req) => req.path === '/health',
});
```

### Pattern 2: Per-Endpoint Rate Limiting (Separate Buckets)
**What:** Different rate limits for different endpoints using multiple limiter instances
**When to use:** When endpoints have different abuse patterns (create session vs upload vs status poll)
**Example:**
```typescript
// Source: Context7 express-rate-limit documentation
// Stricter limit for session creation (expensive operations)
const sessionCreateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30, // 30 sessions/min
  keyGenerator: (req) => req.user?.id || ipKeyGenerator(req.ip),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

// Moderate limit for panel uploads
const uploadLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60, // 60 uploads/min
  keyGenerator: (req) => req.user?.id || ipKeyGenerator(req.ip),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

// Lenient limit for status polling
const statusLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120, // 120 polls/min (client polls every 2 seconds)
  keyGenerator: (req) => req.user?.id || ipKeyGenerator(req.ip),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

// Apply to specific routes
app.post('/api/extraction/sessions', sessionCreateLimiter, handler);
app.post('/api/extraction/sessions/:id/panels', uploadLimiter, handler);
app.get('/api/extraction/sessions/:id/status', statusLimiter, handler);
```

### Pattern 3: Magic Byte Validation for File Upload Security
**What:** Validate file type using magic bytes (file header) instead of MIME type or extension
**When to use:** All file uploads to prevent MIME type spoofing attacks
**Example:**
```typescript
// Source: file-type npm documentation
import { fileTypeFromBuffer } from 'file-type';

async function validateImageFile(buffer: Buffer): Promise<void> {
  // Detect actual file type from magic bytes
  const type = await fileTypeFromBuffer(buffer);

  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];

  if (!type) {
    throw new Error('Invalid file type. Unable to detect image format.');
  }

  if (!allowedTypes.includes(type.mime)) {
    throw new Error(
      `Invalid file type. Only PNG, JPEG, WebP allowed. Detected: ${type.mime}`
    );
  }
}

// Use in multer middleware or route handler
app.post('/upload', upload.single('image'), async (req, res) => {
  const buffer = await fs.readFile(req.file.path);
  await validateImageFile(buffer); // Throws on invalid type
  // Continue processing...
});
```

### Pattern 4: Image Dimension Validation with Sharp
**What:** Check image dimensions using sharp.metadata() without decoding pixel data
**When to use:** Prevent excessively large images that could cause memory issues
**Example:**
```typescript
// Source: Context7 sharp documentation
import sharp from 'sharp';

async function validateImageDimensions(
  buffer: Buffer,
  maxWidth = 4000,
  maxHeight = 4000
): Promise<void> {
  const metadata = await sharp(buffer).metadata();

  if (!metadata.width || !metadata.height) {
    throw new Error('Unable to read image dimensions');
  }

  if (metadata.width > maxWidth || metadata.height > maxHeight) {
    throw new Error(
      `Image dimensions exceed ${maxWidth}x${maxHeight}px limit. ` +
      `Detected: ${metadata.width}x${metadata.height}px`
    );
  }
}
```

### Pattern 5: Enhanced Zod Validation with Strict String Handling
**What:** Use Zod transformations to reject strings with leading/trailing whitespace
**When to use:** All string inputs to enforce data hygiene per CONTEXT.md
**Example:**
```typescript
// Source: Zod GitHub issues and documentation
import { z } from 'zod';

// Reject strings with leading/trailing whitespace
const strictStringSchema = z.string()
  .refine(
    (val) => val === val.trim(),
    { message: 'String must not have leading or trailing whitespace' }
  )
  .min(1);

// Enhanced platform/series/chapter schemas
export const createSessionSchema = z.object({
  platform: z.enum(['webtoon', 'tapas', 'mangadex']),
  series: strictStringSchema.max(200).transform(s => s.toLowerCase()),
  chapter: strictStringSchema.max(100),
  panelCount: z.number().int().positive().max(500),
});
```

### Anti-Patterns to Avoid
- **Global rate limiter only:** Don't use single rate limit for all endpoints - different endpoints have different abuse patterns
- **IP-based limiting for authenticated APIs:** User ID provides more accurate limiting and prevents shared IP issues
- **MIME type trust:** Never trust `file.mimetype` from multer - client controls this header, use magic bytes
- **Extension-based validation:** File extensions are trivially spoofed (rename `.exe` to `.jpg`)
- **Decoding images for validation:** Don't use sharp.resize() or full decode just to check dimensions - use `.metadata()` only
- **Legacy X-RateLimit-\* headers:** Use standardHeaders: 'draft-8' for modern RateLimit header instead

## Don't Hand-Roll

Problems that look simple but have existing solutions:

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Rate limiting algorithm | Custom sliding window with timestamps | express-rate-limit | Handles edge cases (clock skew, memory leaks, concurrent requests), battle-tested with 10M+ weekly usage |
| File type detection | Check file extension or MIME header | file-type with magic bytes | Extensions/MIME can be faked, magic bytes are cryptographically consistent |
| IP address handling | Use req.ip directly | ipKeyGenerator helper | Handles IPv6 subnet collapsing (prevents /128 bypass attacks), proxy headers |
| Image dimension checks | Load image into Canvas/Jimp | sharp.metadata() | Metadata reading is 100x faster than full decode, no pixel data in memory |
| Rate limit headers | Manual Retry-After calculation | express-rate-limit standardHeaders | Implements IETF draft-8 spec correctly, handles all edge cases |

**Key insight:** Rate limiting seems simple (count requests in window) but production edge cases are complex: distributed clocks, memory management, IPv6 subnets, proxy detection, concurrent increment races. Use proven libraries.

## Common Pitfalls

### Pitfall 1: In-Memory Rate Limit State Loss on Restart
**What goes wrong:** Server restart clears all rate limit counters, allowing users to bypass limits
**Why it happens:** Default MemoryStore stores hits in Node.js process memory
**How to avoid:** For v1, acceptable per CONTEXT.md (in-memory only, Redis deferred). Document that server restart resets limits. For production scaling, use rate-limit-redis.
**Warning signs:** Users report rate limits not persisting, abuse spikes after deployments

### Pitfall 2: IPv6 Subnet Bypass Attacks
**What goes wrong:** Users rotate IPv6 addresses to bypass IP-based rate limits
**Why it happens:** Default req.ip returns full /128 address, users can easily rotate within their /64 subnet
**How to avoid:** Always use `ipKeyGenerator(req.ip)` helper which applies IPv6 subnet collapsing (default /56)
**Warning signs:** Rate limits ineffective for IPv6 users, single user generating many IPs

### Pitfall 3: MIME Type Spoofing
**What goes wrong:** Malicious files uploaded by setting fake MIME type header
**Why it happens:** Trusting `file.mimetype` from multer, which reads client-provided Content-Type header
**How to avoid:** Always validate with magic bytes using file-type after upload
**Warning signs:** Server processing non-image files, unexpected file format errors in downstream processing

### Pitfall 4: Rate Limit Header Inconsistency
**What goes wrong:** Clients don't know when to retry, parse wrong header format
**Why it happens:** Mixing legacy X-RateLimit-* with modern RateLimit headers, or using outdated draft specs
**How to avoid:** Use `standardHeaders: 'draft-8'` and `legacyHeaders: false` for consistent modern headers
**Warning signs:** Client retry logic broken, header parsing errors, inconsistent retry-after values

### Pitfall 5: File Size Validation After Processing
**What goes wrong:** Large file consumes server memory before rejection
**Why it happens:** Validating file size after reading full buffer into memory
**How to avoid:** Multer's `limits.fileSize` rejects during upload stream (already implemented at 10MB), reduce to 5MB per requirements
**Warning signs:** Memory spikes on large file uploads, OOM errors before validation

### Pitfall 6: Whitespace in Cache Keys
**What goes wrong:** Cache misses for logically identical content due to whitespace differences
**Why it happens:** Not normalizing series/chapter strings before using in cache keys
**How to avoid:** Use Zod transformations to trim and normalize strings before reaching business logic
**Warning signs:** Cache hit rate lower than expected, duplicate extractions for same content

### Pitfall 7: Rate Limiting After Expensive Operations
**What goes wrong:** Attacker triggers expensive work before rate limit blocks them
**Why it happens:** Applying rate limiter after multer upload or database queries
**How to avoid:** Apply rate limiter as first middleware, before requireAuth, before upload
**Warning signs:** Server load spikes during attacks, rate limits not preventing abuse

## Code Examples

Verified patterns from official sources:

### Comprehensive Rate Limiter Setup
```typescript
// Source: Context7 express-rate-limit documentation
// apps/server/src/middleware/rate-limit.ts

import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import type { Request, Response } from 'express';

// Helper to create consistent error responses
function createRateLimitHandler(endpoint: string) {
  return (req: Request, res: Response) => {
    const retryAfter = Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000);
    res.status(429).json({
      error: 'Rate limit exceeded',
      message: `Too many requests to ${endpoint}. Try again in ${retryAfter} seconds.`,
      retryAfter,
      limit: req.rateLimit.limit,
      remaining: 0,
    });
  };
}

// Per-user key generator (requireAuth ensures req.user exists)
function userKeyGenerator(req: Request) {
  return req.user?.id || ipKeyGenerator(req.ip);
}

// Session creation: 30 req/min per user
export const sessionCreateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: userKeyGenerator,
  handler: createRateLimitHandler('session creation'),
  skip: (req) => req.path === '/health', // Exempt health checks
});

// Panel upload: 60 req/min per user
export const uploadLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: userKeyGenerator,
  handler: createRateLimitHandler('panel upload'),
});

// Status polling: 120 req/min per user
export const statusLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: userKeyGenerator,
  handler: createRateLimitHandler('status check'),
});
```

### Enhanced File Validation
```typescript
// Source: file-type npm docs + Context7 sharp documentation
// apps/server/src/lib/file-validation.ts

import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';

const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_DIMENSION = 4000; // pixels

export class ImageValidationError extends Error {
  constructor(message: string, public statusCode: number = 400) {
    super(message);
    this.name = 'ImageValidationError';
  }
}

export async function validateImageBuffer(buffer: Buffer): Promise<void> {
  // 1. Check file size
  if (buffer.length > MAX_FILE_SIZE) {
    throw new ImageValidationError(
      `File exceeds 5MB limit. Size: ${(buffer.length / 1024 / 1024).toFixed(2)}MB`,
      413 // Payload Too Large
    );
  }

  // 2. Validate file type via magic bytes
  const fileType = await fileTypeFromBuffer(buffer);

  if (!fileType) {
    throw new ImageValidationError(
      'Unable to detect file type. File may be corrupted.',
      415 // Unsupported Media Type
    );
  }

  if (!ALLOWED_MIME_TYPES.includes(fileType.mime)) {
    throw new ImageValidationError(
      `Invalid file type. Only PNG, JPEG, WebP allowed. Detected: ${fileType.mime}`,
      415 // Unsupported Media Type
    );
  }

  // 3. Validate image dimensions (fast metadata-only check)
  try {
    const metadata = await sharp(buffer).metadata();

    if (!metadata.width || !metadata.height) {
      throw new ImageValidationError('Unable to read image dimensions');
    }

    if (metadata.width > MAX_DIMENSION || metadata.height > MAX_DIMENSION) {
      throw new ImageValidationError(
        `Image dimensions exceed ${MAX_DIMENSION}x${MAX_DIMENSION}px limit. ` +
        `Image is ${metadata.width}x${metadata.height}px`
      );
    }
  } catch (error) {
    if (error instanceof ImageValidationError) throw error;
    throw new ImageValidationError('Failed to parse image metadata. File may be corrupted.');
  }
}
```

### Enhanced Validation Schemas
```typescript
// Source: Zod documentation and GitHub issues
// apps/server/src/lib/validation.ts (enhanced)

import { z } from 'zod';

// Helper for strict strings (no leading/trailing whitespace)
const strictString = z.string().refine(
  (val) => val === val.trim(),
  { message: 'Must not have leading or trailing whitespace' }
);

export const platformSchema = z.enum(['webtoon', 'tapas', 'mangadex']);

export const createSessionSchema = z.object({
  platform: platformSchema,
  series: strictString
    .min(1, 'Series name required')
    .max(200, 'Series name too long')
    .transform(s => s.toLowerCase()),
  chapter: strictString
    .min(1, 'Chapter identifier required')
    .max(100, 'Chapter identifier too long'),
  panelCount: z.number()
    .int('Panel count must be integer')
    .positive('Panel count must be positive')
    .max(500, 'Panel count exceeds limit'),
});

export const sessionIdParamSchema = z.object({
  sessionId: z.string().uuid('Invalid session ID format'),
});

export const uploadPanelBodySchema = z.object({
  panelIndex: z.coerce.number()
    .int('Panel index must be integer')
    .min(1, 'Panel index must be at least 1')
    .max(500, 'Panel index exceeds limit'),
});
```

### Integration Example
```typescript
// Source: Express patterns + Context7 documentation
// apps/server/src/routes/extraction.ts (updated upload route)

import { validateImageBuffer, ImageValidationError } from '../lib/file-validation.js';

extractionRouter.post(
  '/sessions/:sessionId/panels',
  uploadLimiter, // Rate limit FIRST
  upload.single('image'), // Then file upload
  async (req: Request, res: Response) => {
    const file = req.file;

    try {
      // ... existing param/body validation ...

      if (!file) {
        return res.status(400).json({ error: 'No image file provided' });
      }

      // Read file buffer
      const imageBuffer = await fs.readFile(file.path);

      // Validate file (magic bytes + dimensions)
      try {
        await validateImageBuffer(imageBuffer);
      } catch (error) {
        if (error instanceof ImageValidationError) {
          return res.status(error.statusCode).json({ error: error.message });
        }
        throw error;
      }

      // ... rest of upload logic ...
    } finally {
      // Always cleanup
      if (file) {
        await fs.unlink(file.path).catch(console.error);
      }
    }
  }
);
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| X-RateLimit-* headers | RateLimit (combined) header | IETF draft-8 (2025) | Single header instead of 3 separate, better client parsing |
| MIME type validation | Magic byte validation | Industry shift ~2020 | Prevents MIME spoofing attacks |
| Full image decode for dimensions | metadata() extraction | Sharp 0.20+ (2018) | 100x faster, no memory overhead |
| Global rate limiting | Per-endpoint limiting | express-rate-limit 6.0+ (2022) | More granular control, better UX |
| Fixed window | Sliding window (default) | express-rate-limit 6.0+ (2022) | Smoother limits, prevents reset gaming |

**Deprecated/outdated:**
- `legacyHeaders: true` (X-RateLimit-*): Use standardHeaders: 'draft-8' instead
- `rate-limit-redis < 3.0`: Old versions don't support express-rate-limit 7.x, use 4.x
- `file-type < 16.0`: Pre-ESM versions, use 19.x for modern Node.js

## Open Questions

Things that couldn't be fully resolved:

1. **Rate Limit Algorithm Choice (Fixed vs Sliding Window)**
   - What we know: express-rate-limit 7.x uses sliding window by default, smoother than fixed window
   - What's unclear: CONTEXT.md specifies "1-minute sliding window" but doesn't specify algorithm (sliding window counter vs sliding window log)
   - Recommendation: Use default (sliding window counter) - balances accuracy and memory, standard for express-rate-limit

2. **HTTP Status Codes for Different Validation Failures**
   - What we know: 413 for file size, 415 for invalid format, 429 for rate limit, 400 for validation
   - What's unclear: Should dimension violations be 413 or 400?
   - Recommendation: Use 400 for dimension violations (it's a validation error, not payload size), 413 only for file size bytes

3. **Rate Limit Reset Strategy on Server Restart**
   - What we know: In-memory store loses state on restart per CONTEXT.md decision
   - What's unclear: Should we log a warning? Track restart time to prevent abuse detection false positives?
   - Recommendation: Log server startup with timestamp, acceptable for v1, document in deployment notes

## Sources

### Primary (HIGH confidence)
- Context7 /express-rate-limit/express-rate-limit - Rate limiting configuration, keyGenerator, skip patterns
- Context7 /lovell/sharp - Image metadata extraction without decoding
- [IETF RateLimit Headers Draft](https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/) - Standard header specification
- [express-rate-limit GitHub](https://github.com/express-rate-limit/express-rate-limit) - Official documentation

### Secondary (MEDIUM confidence)
- [MDN: Securing APIs with express-rate-limit](https://developer.mozilla.org/en-US/blog/securing-apis-express-rate-limit-and-slow-down/) - Best practices guide
- [Better Stack: Rate Limiting in Express.js](https://betterstack.com/community/guides/scaling-nodejs/rate-limiting-express/) - Implementation patterns
- [Sharp documentation](https://sharp.pixelplumbing.com/) - Official API reference
- [file-type npm package](https://www.npmjs.com/package/file-type) - Magic byte detection
- [LogRocket: Rate limiting in Node.js](https://blog.logrocket.com/rate-limiting-node-js/) - Architecture patterns

### Tertiary (LOW confidence)
- WebSearch: Redis vs in-memory tradeoffs - Multiple sources agree Redis needed for horizontal scaling
- WebSearch: Zod trim validation - GitHub issues confirm `.trim()` and `.refine()` patterns
- WebSearch: Rate limiting algorithms - Sliding window vs fixed window tradeoffs

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - express-rate-limit and file-type verified via Context7 and npm stats
- Architecture: HIGH - Patterns verified in Context7 documentation and official examples
- Pitfalls: MEDIUM - Common issues documented across multiple sources, some from community experience

**Research date:** 2026-01-24
**Valid until:** 2026-02-24 (30 days - stable ecosystem, slow-moving standards)
