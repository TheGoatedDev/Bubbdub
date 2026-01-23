# Bubbdub Architecture

## Overview

Bubbdub is a Chrome extension that automatically dubs manga/manhwa by detecting panels, extracting dialog with vision AI, and playing it back with text-to-speech.

## Monorepo Structure

```
bubbdub/
├── apps/
│   └── extension/              # Chrome extension (Manifest V3)
│       ├── src/
│       │   ├── background/     # Service worker
│       │   ├── content/        # Site-specific content scripts
│       │   ├── popup/          # Extension popup UI
│       │   ├── options/        # Settings page
│       │   └── lib/            # Shared utilities
│       └── public/
│           └── rules/          # declarativeNetRequest rules
│
├── packages/
│   └── shared/                 # Shared types and core modules
│       └── src/
│           ├── types/          # TypeScript types
│           ├── core/           # Business logic
│           └── schemas/        # Zod schemas for LLM
│
└── AI_NOTES/                   # Project documentation
```

## Data Flow

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  Content Script │────▶│  Service Worker  │────▶│   OpenRouter    │
│  (Panel Detect) │     │  (Image Fetch)   │     │   (Vision LLM)  │
└─────────────────┘     └──────────────────┘     └─────────────────┘
        │                        │                        │
        │                        │                        ▼
        │                        │               ┌─────────────────┐
        │                        │               │  Dialog Schema  │
        │                        │               │  (Zod validated)│
        │                        │               └─────────────────┘
        │                        │                        │
        ▼                        ▼                        ▼
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   Playback UI   │◀────│ PlaybackController│◀────│   DialogParser  │
│   (Overlay)     │     │  (State Machine) │     │  (Sort/Store)   │
└─────────────────┘     └──────────────────┘     └─────────────────┘
        │
        ▼
┌─────────────────┐
│   TTS Engine    │
│ (Single Voice)  │
└─────────────────┘
```

## Key Components

### packages/shared

| Module | Purpose |
|--------|---------|
| `DialogParser` | Processes LLM extraction results, stores/retrieves by panel index |
| `TTSEngine` | Web Speech API wrapper with warmup and speak methods |
| `PlaybackController` | State machine for playback queue and panel transitions |
| `DialogExtractionSchema` | Zod schema for LLM structured output |

### apps/extension

| Component | Purpose |
|-----------|---------|
| `llm-service.ts` | OpenRouter + Vercel AI SDK integration |
| `message-handler.ts` | Chrome messaging between contexts |
| `panel-detector.ts` | Detects visible panels on page |
| `playback-ui.ts` | Floating playback controls overlay |

## Supported Sites

| Site | Selector Pattern | CDN Domain |
|------|------------------|------------|
| Webtoon | `#_imageList img` | `*.pstatic.net` |
| Tapas | `.js-episode-article img` | `*.tapas.io` |
| MangaDex | `.reader-main img` | `uploads.mangadex.org` |

## Extension Permissions

- `activeTab` — Access current tab
- `storage` — Persist settings
- `declarativeNetRequest` — Add Referer headers to CDN requests
- `host_permissions` — Access to supported sites and CDNs
