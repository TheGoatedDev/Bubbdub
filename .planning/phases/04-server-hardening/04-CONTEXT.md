# Phase 4: Server Hardening - Context

**Gathered:** 2026-01-24
**Status:** Ready for planning

<domain>
## Phase Boundary

Protect the extraction API against abuse and invalid requests. Rate limiting, request validation, and clear error messaging. Does not include authentication changes, new endpoints, or content verification.

</domain>

<decisions>
## Implementation Decisions

### Rate Limit Thresholds
- 60 requests/minute for authenticated users on extraction endpoints
- Anonymous/unauthenticated requests blocked entirely (401 required)
- Per-endpoint rate limits (separate buckets for session create, upload, status)
- 1-minute sliding window for rate limit reset

### Error Messaging
- Helpful verbosity: include retry-after time (e.g., "Try again in 45 seconds")
- Rate limit info in headers only (X-RateLimit-* headers, REST standard)
- HTTP 413 Payload Too Large for file size violations
- HTTP 415 Unsupported Media Type for invalid formats
- Error messages include the actual limit (e.g., "File exceeds 5MB limit")
- Malformed JSON returns specific parse error details

### Request Validation
- Accepted formats: JPEG, PNG, WebP (validated via magic bytes, not just extension)
- Max file size: 5MB (per roadmap success criteria)
- Max image dimensions: 4000px on either side
- Chapter/panel identifiers validated against platform:series:chapter pattern
- No panel count limit per session
- No content verification (accept any valid image, extraction handles non-manga)
- Strict string handling: reject strings with leading/trailing whitespace

### Bypass Policies
- No admin/developer bypass — everyone follows same rules
- Health check and status endpoints exempt from rate limiting
- No internal service-to-service calls expected (monolithic)
- Rate limit state in-memory only (resets on server restart)

### Claude's Discretion
- Rate limit algorithm implementation (token bucket, sliding window log, etc.)
- Exact header names and formats for rate limit info
- Validation error response structure
- Magic byte detection library choice

</decisions>

<specifics>
## Specific Ideas

- Image trust/verification is an open problem — extension could send arbitrary images claiming to be from manga sites. For now, accept any valid image format; users pay credits regardless and get poor results for non-manga. Broader extension-to-server trust is a separate investigation.

</specifics>

<deferred>
## Deferred Ideas

- Extension-to-server trust verification (ensuring images actually come from manga sites)
- Redis-backed rate limiting for horizontal scaling
- Admin/developer rate limit bypass for testing

</deferred>

---

*Phase: 04-server-hardening*
*Context gathered: 2026-01-24*
