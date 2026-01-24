# Phase 3: Server API Core - Context

**Gathered:** 2026-01-24
**Status:** Ready for planning

<domain>
## Phase Boundary

Server can extract dialog from manga images and cache results. This includes the session-based workflow for preprocessing entire chapters, the extraction API calling OpenRouter, and caching results in Postgres. Rate limiting and request validation are Phase 4.

</domain>

<decisions>
## Implementation Decisions

### Session workflow
- Explicit session lifecycle: client starts session (declares panel count) → uploads panels → polls for completion → gets all results
- Preprocess entire chapter upfront before user reads (not on-demand)
- Panel uploads happen in parallel for speed
- Individual uploads don't return results; client polls status endpoint until complete
- Sessions auto-expire if not all panels uploaded (timeout for abandoned sessions)
- If chapter is already fully cached, skip uploads and return cached results immediately on session start
- Partial cache should never occur — chapters are atomic (all or nothing)

### Billing model
- Per-chapter flat rate, NOT per-panel
- 4 credits for new chapter (never processed)
- 2 credits for cached chapter (already in database)
- Credits charged only on successful completion of full chapter processing
- **Note:** This changes the credit system design from Phase 2 — may need adjustment

### Image reception
- Multipart form data for image upload
- Required metadata: platform, series, chapter, panelIndex
- Platform validated against enum: webtoon, tapas, mangadex
- Series slug as string (e.g., "tower-of-god")
- Chapter identifier as string (e.g., "ep-523", "chapter-45")
- Panel index as sequential integer (1, 2, 3...)
- Accepted formats: PNG, JPEG, WebP
- Single panel per request (no batch endpoint)
- Enforce max length on series/chapter identifiers
- URL-encode special characters in slugs

### Cache keying
- Composite string key: `platform:series:chapter:panelIndex` (e.g., `webtoon:tower-of-god:ep-523:1`)
- Metadata-only lookup (no image hash in key)
- Store image hash alongside for mismatch detection/logging
- Keys normalized to lowercase
- Exact match only — no normalization of chapter formats
- Primary key lookup only (no secondary indexes)

### Extraction response
- Array of dialog boxes per panel
- Each dialog object contains: text, reading order (sequence number), type
- Dialog types: speech, thought, narration, sfx, whisper, shout
- Empty array `[]` for panels with no dialog (200 OK)
- No cache indicator in response (client doesn't need to know)
- No confidence scores
- No credit info in response (client knows rates)
- 422 status for unprocessable images, 500 for API failures

### Cache storage
- Same Postgres database (no Redis)
- Per-chapter JSON blob (one row per chapter, all panel extractions in JSON)
- Forever retention (no expiry)
- Store extraction results + image hashes (not full images)
- Full provenance metadata: who created, when, model version, access count, last accessed
- Track who first processed (recognition only, no credit benefit)
- Admin-only cache invalidation

### Claude's Discretion
- Session timeout duration
- Exact max length limits for identifiers
- Polling interval recommendations
- Database schema details
- Error message wording

</decisions>

<specifics>
## Specific Ideas

- Chapter-level caching enables the "second user pays less" value prop — entire chapters cached together
- Session model supports the "preprocess then read" UX where user waits for chapter to be ready
- Provenance tracking enables future features like "processed by X" recognition

</specifics>

<deferred>
## Deferred Ideas

- **Credit system revision:** Phase 2 designed per-panel billing (4 new / 2 cached per panel). Phase 3 uses per-chapter billing. Need to reconcile — possibly update credit service in Phase 3 or add follow-up phase.
- **Batch upload endpoint:** Currently single panel per request. Could add batch endpoint later for efficiency.
- **Re-extraction on AI improvement:** Currently no mechanism. Could allow users to pay full price to get fresh extraction with newer model.

</deferred>

---

*Phase: 03-server-api-core*
*Context gathered: 2026-01-24*
