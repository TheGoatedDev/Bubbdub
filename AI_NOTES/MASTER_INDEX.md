# Bubbdub AI_NOTES Master Index

> Central hub for project knowledge. Check here first when starting work.

## Knowledge Domains

| Topic | File | Status | Last Updated |
|-------|------|--------|--------------|
| Architecture | [ARCHITECTURE.md](./ARCHITECTURE.md) | 🟢 Current | 2026-01-20 |
| Decisions Log | [DECISIONS_LOG.md](./DECISIONS_LOG.md) | 🟢 Current | 2026-01-20 |
| Learnings | [LEARNINGS.md](./LEARNINGS.md) | 🟢 Current | 2026-01-20 |
| Quick Reference | [QUICK_REFERENCE.md](./QUICK_REFERENCE.md) | 🟢 Current | 2026-01-20 |
| Questions | [QUESTIONS.md](./QUESTIONS.md) | 🟢 Current | 2026-01-20 |

## Project Overview

**Bubbdub** - Chrome extension for automatic manga/manhwa dubbing using AI vision models.

### Core Flow
1. Content scripts detect panels on supported sites (Webtoon, Tapas, MangaDex)
2. Background service worker fetches images (bypasses CORS)
3. Vision LLM extracts dialog via OpenRouter
4. Web Speech API plays back dialog with auto-assigned voices

### Tech Stack
- **Monorepo:** Turborepo + pnpm workspaces
- **Extension:** Vite + @crxjs/vite-plugin + Manifest V3
- **LLM:** OpenRouter + Vercel AI SDK (`generateObject` with Zod schemas)
- **TTS:** Web Speech API (SpeechSynthesis)
- **UI:** React for popup/options pages

## Status Legend

- 🟢 **Current** — Validated and actively useful
- 🟡 **Needs Review** — Recently added, not yet validated
- 🔴 **Outdated** — Needs update or archival
