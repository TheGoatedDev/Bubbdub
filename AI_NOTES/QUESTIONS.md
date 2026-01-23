# Questions

Open unknowns and resolved answers.

---

## Open

### [TTS] How to improve voice differentiation between characters?

- **Why it matters:** Different characters should have distinct voices for immersion
- **Current understanding:** VoiceManager auto-assigns based on character description and suggested voice type from LLM
- **Potential sources:** Web Speech API voice options, possibly cloud TTS later
- **Added:** 2026-01-20

---

## Resolved

### [Performance] Should we pre-fetch upcoming panels?

- **Answer:** Yes, implemented via user-triggered chapter preloading. When user clicks "Start Dubbing", the entire chapter is pre-scrolled to trigger lazy loading, all panels are detected at once, then processed before playback begins.
- **Source:** Implementation in `apps/extension/src/content/shared/chapter-preloader.ts`
- **Resolved:** 2026-01-22
- **See also:** [DECISIONS_LOG.md](./DECISIONS_LOG.md) — "User-Triggered Chapter Preloading"

### [Vision Model] Does Ministral 14B support vision/images?

- **Answer:** Yes, `mistralai/ministral-14b-2512` via OpenRouter successfully extracts dialog from manga panel images.
- **Source:** Confirmed through testing on Webtoon panels
- **Resolved:** 2026-01-20

### [CORS] How to fetch images from CDNs in service worker?

- **Answer:** Use `declarativeNetRequest` to add Referer header at network level. Service workers with host_permissions bypass CORS but CDNs still check Referer.
- **Source:** Trial and error during implementation
- **Resolved:** 2026-01-20
- **See also:** [DECISIONS_LOG.md](./DECISIONS_LOG.md) — "Use declarativeNetRequest for CDN Referer Headers"

### [LLM] Why does OpenRouter return 404?

- **Answer:** Model IDs must match OpenRouter's exact format (e.g., `google/gemini-2.0-flash-001` not `google/gemini-flash-1.5`)
- **Source:** OpenRouter model documentation
- **Resolved:** 2026-01-20
- **See also:** [LEARNINGS.md](./LEARNINGS.md) — "OpenRouter Model ID Format"
