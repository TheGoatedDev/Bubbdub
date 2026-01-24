---
phase: 04-server-hardening
verified: 2026-01-24T19:45:00Z
status: passed
score: 13/13 must-haves verified
---

# Phase 04: Server Hardening Verification Report

**Phase Goal:** Server protects against abuse and invalid requests
**Verified:** 2026-01-24T19:45:00Z
**Status:** PASSED
**Re-verification:** No — initial verification

## Goal Achievement

All observable truths from the success criteria are verified as achievable based on the implemented code:

1. ✓ User hitting rate limit receives clear error message with retry timing
2. ✓ Server rejects images larger than 5MB with validation error
3. ✓ Unauthenticated requests are blocked with 401 (auth required for extraction endpoints)
4. ✓ Rate limit resets correctly after cooldown period expires

**Score:** 13/13 must-haves verified (100%)

## Must-Haves Verification

### Plan 04-01: Rate Limiting

#### Truth 1: "User hitting rate limit receives HTTP 429 with retry timing in seconds"
**Status:** ✓ VERIFIED

**Evidence:**
- File: `apps/server/src/middleware/rate-limit.ts` (72 lines)
- Lines 22-34: `createRateLimitHandler` function returns 429 status with calculated `retryAfter` in seconds
- Handler includes: `retryAfter`, `limit`, `remaining`, and descriptive message
- Formula: `Math.ceil((resetTime - Date.now()) / 1000)` provides retry timing

**Wiring:**
- ✓ Imported in `apps/server/src/routes/extraction.ts` (line 6-10)
- ✓ Applied to routes: sessionCreateLimiter (line 91), uploadLimiter (line 184), statusLimiter (line 305)

#### Truth 2: "Rate limit uses user ID as key for authenticated requests"
**Status:** ✓ VERIFIED

**Evidence:**
- File: `apps/server/src/middleware/rate-limit.ts`
- Lines 36-41: `userKeyGenerator` function extracts `req.user?.id ?? 'anonymous'`
- Lines 44-72: All three limiters use `keyGenerator: userKeyGenerator`
- Per-user isolation confirmed

#### Truth 3: "Health check endpoint is exempt from rate limiting"
**Status:** ✓ VERIFIED

**Evidence:**
- File: `apps/server/src/middleware/rate-limit.ts`
- Line 51: `skip: (req) => req.path === '/health'`
- Health endpoint explicitly exempted from session creation limiter
- Upload and status limiters don't need exemption (health is GET only)

#### Truth 4: "Different endpoints have different rate limits (30/60/120 req/min)"
**Status:** ✓ VERIFIED

**Evidence:**
- File: `apps/server/src/middleware/rate-limit.ts`
- Line 46: sessionCreateLimiter has `limit: 30` (expensive operation)
- Line 57: uploadLimiter has `limit: 60` (moderate expense)
- Line 68: statusLimiter has `limit: 120` (cheap operation, frequent polling)
- All use 60-second window (`windowMs: 60 * 1000`)

#### Artifact: `apps/server/src/middleware/rate-limit.ts`
**Status:** ✓ VERIFIED

**Level 1 - Existence:** ✓ EXISTS (72 lines)
**Level 2 - Substantive:** ✓ SUBSTANTIVE
  - Line count: 72 (well above 10-line minimum for middleware)
  - Exports: sessionCreateLimiter, uploadLimiter, statusLimiter
  - No stub patterns (TODO, placeholder, etc.)
  - Real implementation with error handler, key generator, and per-endpoint config

**Level 3 - Wired:** ✓ WIRED
  - Imported in extraction.ts (line 6-10)
  - Used in 3 route handlers: POST /sessions, POST /panels, GET /status
  - Applied BEFORE requireAuth as intended (rate limit → auth → handler order)

#### Artifact: `apps/server/src/routes/extraction.ts`
**Status:** ✓ VERIFIED

**Level 1 - Existence:** ✓ EXISTS (358 lines)
**Level 2 - Substantive:** ✓ SUBSTANTIVE
  - Contains rate limiter imports and applications
  - All three limiters applied in middleware chains

**Level 3 - Wired:** ✓ WIRED
  - Line 91: `sessionCreateLimiter` applied to POST /sessions
  - Line 184: `uploadLimiter` applied to POST /panels
  - Line 305: `statusLimiter` applied to GET /status
  - Correct order: rate-limit → requireAuth → handler

#### Key Link: extraction.ts → rate-limit.ts
**Status:** ✓ WIRED

**Pattern Verified:**
- Import present (line 6-10): `import { sessionCreateLimiter, uploadLimiter, statusLimiter }`
- Middleware chain order correct: rate limiter applied BEFORE requireAuth on all routes
- This prevents expensive auth operations for rate-limited users

---

### Plan 04-02: File Validation

#### Truth 1: "Server rejects images larger than 5MB with HTTP 413 and clear message"
**Status:** ✓ VERIFIED

**Evidence:**
- File: `apps/server/src/lib/file-validation.ts`
- Lines 36-42: Size check with status code 413
- Error includes actual size: `File exceeds 5MB limit. Size: ${sizeMB}MB`
- Two-layer defense: Multer (upload.ts line 27) + magic byte validation

**Wiring:**
- ✓ Imported in extraction.ts (line 33)
- ✓ Called in panel upload handler (line 248)
- ✓ Returns 413 status on ImageValidationError (line 251)

#### Truth 2: "Server rejects non-image files with HTTP 415 via magic byte detection"
**Status:** ✓ VERIFIED

**Evidence:**
- File: `apps/server/src/lib/file-validation.ts`
- Lines 44-59: Magic byte validation using `fileTypeFromBuffer`
- Status code 415 (Unsupported Media Type)
- Error includes detected type: `Detected: ${fileType.mime}`
- Cannot be spoofed by renaming file extension

#### Truth 3: "Server rejects images larger than 4000x4000px with HTTP 400"
**Status:** ✓ VERIFIED

**Evidence:**
- File: `apps/server/src/lib/file-validation.ts`
- Lines 61-77: Dimension check using sharp.metadata()
- Status code 400 (Bad Request)
- Error includes actual dimensions: `Image is ${metadata.width}x${metadata.height}px`
- MAX_DIMENSION constant set to 4000 (line 11)

#### Truth 4: "Error messages include actual file size or type detected"
**Status:** ✓ VERIFIED

**Evidence:**
- Size error (line 39): includes `${sizeMB}MB`
- Type error (line 56): includes `Detected: ${fileType.mime}`
- Dimension error (line 75): includes `${metadata.width}x${metadata.height}px`
- All errors provide actionable, specific details

#### Artifact: `apps/server/src/lib/file-validation.ts`
**Status:** ✓ VERIFIED

**Level 1 - Existence:** ✓ EXISTS (87 lines)
**Level 2 - Substantive:** ✓ SUBSTANTIVE
  - Line count: 87 (well above 10-line minimum)
  - Exports: validateImageBuffer, ImageValidationError
  - Real implementation with file-type and sharp integration
  - No stub patterns

**Level 3 - Wired:** ✓ WIRED
  - Imported in extraction.ts (line 33)
  - Called in upload handler (line 248): `await validateImageBuffer(imageBuffer)`
  - Error handling in place (line 249-254)

#### Artifact: `apps/server/src/middleware/upload.ts`
**Status:** ✓ VERIFIED

**Level 1 - Existence:** ✓ EXISTS (32 lines)
**Level 2 - Substantive:** ✓ SUBSTANTIVE
  - Contains required value: `fileSize: 5 * 1024 * 1024` (line 27)
  - Reduced from 10MB to 5MB as required

**Level 3 - Wired:** ✓ WIRED
  - Imported in extraction.ts (line 5)
  - Used in panel upload route (line 186): `upload.single('image')`

#### Key Link: extraction.ts → file-validation.ts
**Status:** ✓ WIRED

**Pattern Verified:**
- Import present (line 33): `import { validateImageBuffer, ImageValidationError }`
- Validation called after file read (line 248)
- Error handling extracts status code (line 251): `res.status(error.statusCode)`
- File cleaned up in finally block even on error (line 293)

---

### Plan 04-03: Validation Schemas

#### Truth 1: "Strings with leading/trailing whitespace are rejected with clear error"
**Status:** ✓ VERIFIED

**Evidence:**
- File: `apps/server/src/lib/validation.ts`
- Lines 9-13: `strictString` helper uses refine to check `val === val.trim()`
- Lines 24-27: Series field rejects whitespace with message: "must not have leading or trailing whitespace"
- Lines 32-35: Chapter field rejects whitespace with same pattern
- Validation happens BEFORE transform (line 28 toLowerCase)

#### Truth 2: "Malformed JSON returns specific parse error details"
**Status:** ✓ VERIFIED

**Evidence:**
- File: `apps/server/src/index.ts`
- Lines 76-82: JSON parse error handler
- Returns 400 with specific message: `Malformed JSON in request body: ${err.message}`
- Consistent error structure: `{ error, message }`

#### Truth 3: "Multer file type errors return 415 Unsupported Media Type"
**Status:** ✓ VERIFIED

**Evidence:**
- File: `apps/server/src/index.ts`
- Lines 60-66: Multer file type error handler
- Returns 415 status code
- Error structure: `{ error: 'Unsupported Media Type', message: err.message }`

#### Truth 4: "All validation errors include helpful detail messages"
**Status:** ✓ VERIFIED

**Evidence:**
- Whitespace errors (validation.ts lines 26, 34): Include field name and constraint
- Zod errors (validation.ts lines 37-39): All constraints have custom messages
- JSON errors (index.ts line 79): Include parse details
- File errors (index.ts lines 62-65, 70-73): Include error type and limit

#### Artifact: `apps/server/src/lib/validation.ts`
**Status:** ✓ VERIFIED

**Level 1 - Existence:** ✓ EXISTS (58 lines)
**Level 2 - Substantive:** ✓ SUBSTANTIVE
  - Line count: 58 (above 10-line minimum)
  - Contains required pattern: `.refine((val) => val === val.trim()` appears on lines 25, 33
  - Exports: platformSchema, createSessionSchema, sessionIdParamSchema, uploadPanelBodySchema
  - No stub patterns

**Level 3 - Wired:** ✓ WIRED
  - Imported in extraction.ts (line 17-21)
  - Used in routes: createSessionSchema.safeParse (line 93), uploadPanelBodySchema.safeParse (line 201), sessionIdParamSchema.safeParse (line 192, 307)

#### Artifact: `apps/server/src/index.ts`
**Status:** ✓ VERIFIED

**Level 1 - Existence:** ✓ EXISTS (99 lines)
**Level 2 - Substantive:** ✓ SUBSTANTIVE
  - Contains required status code: 415 (line 62)
  - Error handling middleware (lines 52-89) with specific handlers
  - No stub patterns

**Level 3 - Wired:** ✓ WIRED
  - Error middleware is last in chain (line 52)
  - Catches errors from all routes including extraction endpoints

#### Key Link: extraction.ts → validation.ts
**Status:** ✓ WIRED

**Pattern Verified:**
- Import present (line 17-21): All schemas imported
- safeParse called on routes:
  - POST /sessions: line 93 (createSessionSchema)
  - POST /panels: line 192 (sessionIdParamSchema), line 201 (uploadPanelBodySchema)
  - GET /status: line 307 (sessionIdParamSchema)
- Error responses return 400 with Zod error details (lines 95-98, 194-197, 202-206, 309-312)

---

## Requirements Coverage

Phase 04 requirements from ROADMAP success criteria:

| Requirement | Status | Supporting Evidence |
|-------------|--------|---------------------|
| Rate limiting with clear retry timing | ✓ SATISFIED | createRateLimitHandler returns retryAfter in seconds |
| 5MB file size limit | ✓ SATISFIED | upload.ts line 27 + file-validation.ts lines 36-42 |
| Unauthenticated requests blocked | ✓ SATISFIED | requireAuth applied to all extraction routes after rate limiters |
| Rate limit resets after cooldown | ✓ SATISFIED | express-rate-limit handles window reset automatically |

**All requirements satisfied.**

---

## Anti-Patterns Scan

**Files scanned:**
- apps/server/src/middleware/rate-limit.ts
- apps/server/src/lib/file-validation.ts
- apps/server/src/middleware/upload.ts
- apps/server/src/lib/validation.ts
- apps/server/src/index.ts
- apps/server/src/routes/extraction.ts

**Result:** ✓ NO BLOCKING ANTI-PATTERNS FOUND

- No TODO/FIXME/placeholder comments
- No empty implementations (return null, return {}, etc.)
- No console.log-only handlers
- All files substantive (10+ lines with real logic)
- All exports properly wired

---

## Dependencies Verification

**Required packages in package.json:**

| Package | Version | Status | Purpose |
|---------|---------|--------|---------|
| express-rate-limit | ^8.2.1 | ✓ INSTALLED | Rate limiting middleware |
| file-type | ^21.3.0 | ✓ INSTALLED | Magic byte detection |
| sharp | ^0.34.5 | ✓ INSTALLED | Image dimension validation |
| zod | ^3.23.0 | ✓ INSTALLED | Schema validation (already present) |

All required dependencies installed.

---

## Human Verification Required

The following items require manual testing to fully confirm goal achievement:

### 1. Rate Limit Behavior Under Load

**Test:** Make 31 rapid authenticated requests to POST /api/extraction/sessions with valid credentials and payload.

**Expected:**
- First 30 requests: Return 201 Created
- Request 31: Return 429 with JSON body:
  ```json
  {
    "error": "Rate limit exceeded",
    "message": "Too many requests to session creation. Try again in N seconds.",
    "retryAfter": <seconds>,
    "limit": 30,
    "remaining": 0
  }
  ```
- RateLimit headers present in response (draft-8 format)

**Why human:** Requires running server and making actual HTTP requests to verify runtime behavior.

### 2. File Size Rejection (413)

**Test:** Upload an image > 5MB to POST /api/extraction/sessions/:sessionId/panels

**Expected:**
- Return 413 Payload Too Large
- Error message includes actual file size in MB: `File exceeds 5MB limit. Size: X.XXMB`

**Why human:** Requires creating/uploading actual large file.

### 3. Magic Byte Detection (415)

**Test:** Create a text file, rename it to `.jpg`, upload to panel endpoint

**Expected:**
- Return 415 Unsupported Media Type
- Error includes detected type: `Detected: text/plain` (or similar)
- Not fooled by file extension

**Why human:** Requires file manipulation and upload.

### 4. Dimension Limit (400)

**Test:** Upload a valid image larger than 4000x4000px (e.g., 5000x3000px PNG)

**Expected:**
- Return 400 Bad Request
- Error includes actual dimensions: `Image is 5000x3000px`

**Why human:** Requires creating/obtaining large-dimension test image.

### 5. Whitespace Validation (400)

**Test:** POST /api/extraction/sessions with body:
```json
{
  "platform": "webtoon",
  "series": " tower-of-god ",
  "chapter": "1",
  "panelCount": 10
}
```

**Expected:**
- Return 400 Bad Request
- Error details include: `Series name must not have leading or trailing whitespace`

**Why human:** Requires making HTTP request with specific payload.

### 6. Unauthenticated Request Blocking (401)

**Test:** Make POST /api/extraction/sessions request WITHOUT authentication cookie/header

**Expected:**
- Return 401 Unauthorized
- Blocked by requireAuth middleware BEFORE processing

**Why human:** Requires testing without auth credentials.

### 7. Rate Limit Reset After Cooldown

**Test:**
1. Hit rate limit (31 requests to session creation)
2. Note the `retryAfter` value (e.g., 45 seconds)
3. Wait for that duration
4. Make another request

**Expected:**
- After waiting, request succeeds (201 Created)
- Rate limit counter has reset

**Why human:** Requires waiting for time-based reset and verifying behavior.

---

## Verification Summary

**Phase Goal:** Server protects against abuse and invalid requests
**Status:** ✓ PASSED (with human verification pending)

**Automated Verification:**
- ✓ All 13 must-haves verified against actual code
- ✓ All artifacts exist, are substantive, and are wired correctly
- ✓ All key links verified (imports + usage)
- ✓ No blocking anti-patterns found
- ✓ All dependencies installed

**Human Verification Pending:**
- 7 runtime behavior tests require manual execution
- These verify the implemented code works correctly in practice
- Automated checks confirm the infrastructure is in place

The phase has achieved its goal from a code structure perspective. The server has all protections implemented:
- Rate limiting with retry timing
- File validation (size, type, dimensions)
- Enhanced error messages
- Proper authentication checks

Human testing will confirm these protections work correctly at runtime.

---

_Verified: 2026-01-24T19:45:00Z_
_Verifier: Claude (gsd-verifier)_
