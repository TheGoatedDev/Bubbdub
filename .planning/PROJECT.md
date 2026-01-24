# Bubbdub

## What This Is

A manga/manhwa dubbing service that extracts dialog from comic panels and reads them aloud. Currently a Chrome extension with client-side AI processing. Evolving into a SaaS with server-side AI, user authentication, and a credit-based payment model. Users install the extension, sign in, and hear their manga dubbed as they read.

## Core Value

Users can read manga and hear dialog spoken aloud without manual effort — the system extracts text from panels and dubs it automatically.

## Requirements

### Validated

- Panel detection on Webtoon, Tapas, and MangaDex platforms — existing
- Dialog extraction via vision LLM (OpenRouter/Ministral 14B) — existing
- Browser TTS playback with user-selected voice — existing
- Playback controls (play, pause, next, previous) — existing
- Auto-scroll to current panel during playback — existing
- Chapter preloading to ensure all panels are loaded — existing
- In-page playback UI overlay — existing
- Settings storage for voice and playback preferences — existing

### Active

- [ ] Server receives images from extension and extracts dialog
- [ ] Server returns extracted dialog text to extension
- [ ] User authentication via email/password
- [ ] User authentication via Discord OAuth
- [ ] Credit system tracks usage (4 credits for new dub, 2 for cached)
- [ ] Server stores dubbed content for subsequent users
- [ ] React web app with TanStack Router
- [ ] Landing page with marketing and sign-up
- [ ] Settings page (replaces extension popup)
- [ ] Account page showing credit balance and history
- [ ] Library page showing personal history and all dubbed content
- [ ] Extension redirects to web app for settings (no popup)
- [ ] Extension authenticates with server
- [ ] Free credit allowance for v1 (payments deferred)

### Out of Scope

- Server-side TTS generation — deferred, browser TTS sufficient for v1
- Payment processing — deferred, focus on core auth + extraction flow
- Mobile app — web-first approach
- Additional OAuth providers (Google, GitHub, Apple) — Discord only for v1
- Real-time collaboration features — single-user experience

## Context

**Existing codebase:**
- Monorepo with Turborepo + pnpm workspaces
- Chrome extension (Manifest V3) with content scripts per platform
- Shared package (`@bubbdub/shared`) with PlaybackController, TTSEngine, DialogParser
- Currently all processing client-side via extension service worker
- Uses Vercel AI SDK + OpenRouter for dialog extraction

**New architecture:**
- Server handles AI inferencing (dialog extraction from images)
- Extension becomes thin client — sends images, receives dialog
- Web app handles all settings and account management
- Credits tracked server-side, cached extractions shared across users

**Platforms supported:**
- Webtoon (webtoons.com)
- Tapas (tapas.io)
- MangaDex (mangadex.org)

## Constraints

- **Tech stack (server)**: Node.js/Express with TypeScript — consistency with existing codebase
- **Tech stack (web)**: React + TanStack Router + shadcn/ui + Better Auth
- **Database**: PostgreSQL for users, credits, cached extractions
- **AI provider**: OpenRouter with Mistral 14B for dialog extraction
- **Hosting**: Coolify (self-hosted)
- **Auth library**: Better Auth integrated into Express server

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Server-side AI extraction | Enables credit system and caching for cost sharing | — Pending |
| Better Auth over Passport.js | Modern, TypeScript-first auth library | — Pending |
| TanStack Router over React Router | User preference, want to explore it | — Pending |
| Discord-only OAuth for v1 | Simpler scope, can add providers later | — Pending |
| Credits tracked but free in v1 | Test the flow before adding payments | — Pending |
| No extension popup | Cleaner UX, all settings in web app | — Pending |

---
*Last updated: 2026-01-24 after initialization*
