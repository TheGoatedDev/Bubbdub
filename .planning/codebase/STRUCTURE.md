# Codebase Structure

**Analysis Date:** 2026-01-24

## Directory Layout

```
bubbdub/
├── AI_NOTES/                          # Persistent knowledge base (decisions, learnings, questions)
│   ├── MASTER_INDEX.md
│   ├── DECISIONS_LOG.md
│   ├── LEARNINGS.md
│   ├── QUESTIONS.md
│   └── QUICK_REFERENCE.md
├── .planning/
│   └── codebase/                      # GSD codebase analysis documents
├── .claude/                           # Claude IDE settings
├── apps/
│   └── extension/                     # Chrome extension application
│       ├── src/
│       │   ├── background/            # Service worker and LLM integration
│       │   ├── content/               # Content scripts for each platform
│       │   ├── lib/                   # Extension utilities (messaging, storage)
│       │   ├── options/               # Options page (voice selection, API key)
│       │   └── popup/                 # Extension popup UI
│       ├── public/                    # Static assets (icons, declarativeNetRequest rules)
│       ├── manifest.json              # Chrome extension manifest (Manifest V3)
│       └── vite.config.ts             # Vite build config with CRXJS plugin
├── packages/
│   └── shared/                        # Shared types and core logic
│       └── src/
│           ├── core/                  # Core business logic modules
│           ├── types/                 # TypeScript interfaces and types
│           └── schemas/               # Zod validation schemas
├── package.json                       # Monorepo root (Turborepo)
├── turbo.json                         # Turborepo configuration
└── pnpm-workspace.yaml                # pnpm workspaces (monorepo structure)
```

## Directory Purposes

**AI_NOTES/:**
- Purpose: Persistent knowledge layer across sessions
- Contains: Architecture decisions, learnings, open/resolved questions, quick lookup reference
- Key files: MASTER_INDEX.md (central hub), DECISIONS_LOG.md (architectural choices), LEARNINGS.md (insights)

**apps/extension/:**
- Purpose: Chrome extension source code
- Contains: Background service worker, content scripts, UI components, extension configuration
- Key files: manifest.json (entry point for Chrome), vite.config.ts (build configuration)

**apps/extension/src/background/:**
- Purpose: Extension service worker and LLM integration
- Contains: LLM API calls, image fetching, message routing, settings management
- Key files:
  - `index.ts` - Service worker entry point, initialization hooks
  - `llm-service.ts` - OpenRouter integration, image fetching, extraction caching
  - `message-handler.ts` - Message routing and response formatting

**apps/extension/src/content/:**
- Purpose: Platform-specific content scripts for panel detection and playback orchestration
- Contains: Three site-specific implementations, shared utilities
- Structure:
  - `webtoon/index.ts` - Webtoon.com implementation
  - `tapas/index.ts` - Tapas.io implementation
  - `mangadex/index.ts` - MangaDex.org implementation
  - `shared/` - Platform-independent utilities

**apps/extension/src/content/shared/:**
- Purpose: Shared utilities for all content scripts
- Contains: Panel detection, image analysis, playback orchestration, UI components
- Key files:
  - `panel-detector.ts` - DOM querying and panel identification (position-based IDs)
  - `chapter-preloader.ts` - Controlled scrolling to ensure all lazy-loaded images load
  - `playback-ui.ts` - In-page overlay with play/pause/stop/skip controls
  - `auto-scroller.ts` - Auto-scroll current panel into view during playback
  - `parallel-processor.ts` - Concurrency-limited parallel task executor
  - `image-capturer.ts` - Image analysis (placeholder detection)

**apps/extension/src/lib/:**
- Purpose: Extension-specific utilities
- Key files:
  - `messaging.ts` - Chrome messaging API wrapper and request builders
  - `storage.ts` - chrome.storage.local wrapper with typed API

**apps/extension/src/options/:**
- Purpose: Extension options page (configuration UI)
- Contains: React components for settings
- Key files:
  - `App.tsx` - Main options page component (voice selection, API key)
  - `index.tsx` - React mount point

**apps/extension/src/popup/:**
- Purpose: Extension popup (shown on extension icon click)
- Contains: React components for quick actions and status
- Key files:
  - `App.tsx` - Main popup component
  - `index.tsx` - React mount point

**apps/extension/public/:**
- Purpose: Static assets bundled with extension
- Contains: Icons, declarativeNetRequest rules
- Key files:
  - `icons/` - SVG extension icons (16x16, 32x32, 48x48, 128x128)
  - `rules/referer-rules.json` - Network request header modification rules (adds Referer for CDN requests)

**packages/shared/:**
- Purpose: Build-time shared package for types and core logic
- Contains: Core business logic, TypeScript interfaces, validation schemas
- Key files:
  - `package.json` - Defines exports for types, core, schemas
  - `src/index.ts` - Barrel file exporting public API

**packages/shared/src/core/:**
- Purpose: Reusable business logic modules
- Key files:
  - `playback-controller.ts` - Manages playback state, queue, callbacks
  - `tts-engine.ts` - Web Speech API wrapper with warmup and Chrome quirk handling
  - `dialog-parser.ts` - Validates and processes LLM responses
  - `index.ts` - Barrel export for core modules

**packages/shared/src/types/:**
- Purpose: TypeScript interfaces used across extension
- Key files:
  - `dialog.ts` - DialogLine, Character, DialogExtraction, ProcessedDialog
  - `panel.ts` - PanelInfo, BoundingBox, PanelDetectionResult
  - `voice.ts` - VoiceAssignment, AvailableVoice, TTSOptions
  - `messages.ts` - ExtensionMessage types and payloads for Chrome messaging
  - `index.ts` - Barrel export for all types

**packages/shared/src/schemas/:**
- Purpose: Zod validation schemas for LLM responses
- Key files:
  - `dialog.schema.ts` - Zod schemas for DialogLine, Character, DialogExtraction with parsing functions

## Key File Locations

**Entry Points:**
- Extension service worker: `apps/extension/src/background/index.ts`
- Content script (Webtoon): `apps/extension/src/content/webtoon/index.ts`
- Content script (Tapas): `apps/extension/src/content/tapas/index.ts`
- Content script (MangaDex): `apps/extension/src/content/mangadex/index.ts`
- Options page: `apps/extension/src/options/index.tsx`
- Popup: `apps/extension/src/popup/index.tsx`

**Configuration:**
- Extension manifest: `apps/extension/manifest.json`
- Vite build: `apps/extension/vite.config.ts`
- Turborepo: `turbo.json`
- Shared package exports: `packages/shared/package.json`

**Core Logic:**
- Playback state machine: `packages/shared/src/core/playback-controller.ts`
- TTS engine: `packages/shared/src/core/tts-engine.ts`
- LLM integration: `apps/extension/src/background/llm-service.ts`
- Panel detection: `apps/extension/src/content/shared/panel-detector.ts`
- Message routing: `apps/extension/src/background/message-handler.ts`

**Types & Schemas:**
- Dialog types: `packages/shared/src/types/dialog.ts`
- Panel types: `packages/shared/src/types/panel.ts`
- Message types: `packages/shared/src/types/messages.ts`
- Dialog schema (validation): `packages/shared/src/schemas/dialog.schema.ts`

**Utilities:**
- Chrome messaging: `apps/extension/src/lib/messaging.ts`
- Chrome storage: `apps/extension/src/lib/storage.ts`
- Parallel processor: `apps/extension/src/content/shared/parallel-processor.ts`
- Auto-scroller: `apps/extension/src/content/shared/auto-scroller.ts`
- Chapter preloader: `apps/extension/src/content/shared/chapter-preloader.ts`

## Naming Conventions

**Files:**
- Service/class files: camelCase with .ts extension (e.g., `llm-service.ts`, `panel-detector.ts`)
- React components: PascalCase.tsx for component files (e.g., `App.tsx`)
- Index files: `index.ts` or `index.tsx` for barrel exports and entry points
- Schemas: `.schema.ts` suffix for Zod validation files (e.g., `dialog.schema.ts`)

**Directories:**
- Feature/domain directories: camelCase or lowercase (e.g., `background`, `content`, `shared`)
- Platform-specific: lowercase platform name (e.g., `webtoon`, `tapas`, `mangadex`)
- Page components: UI purpose in directory name (e.g., `options`, `popup`)

**TypeScript:**
- Interfaces: PascalCase with leading `I` optional (e.g., `DialogExtraction`, `PanelInfo`)
- Types: PascalCase (e.g., `PlaybackState`, `Platform`)
- Functions: camelCase (e.g., `extractDialog`, `createPanelDetector`)
- Classes: PascalCase (e.g., `PlaybackController`, `TTSEngine`)
- Constants: UPPER_SNAKE_CASE (e.g., `DEFAULT_MODEL`, `MAX_BLOB_SIZE`)
- Enum-like: PascalCase values (e.g., `'webtoon'`, `'playing'`)

## Where to Add New Code

**New Platform Support (e.g., NyaaSi):**
- Primary code: `apps/extension/src/content/nyaasi/index.ts`
  - Copy from existing platform file (e.g., webtoon/index.ts)
  - Update CSS selectors in panel detector config
  - Update initialization guard flag (e.g., `__BUBBDUB_NYAASI_INITIALIZED__`)
- Manifest update: Add content script entry to `apps/extension/manifest.json`
- No changes needed to shared package (types/logic reused)

**New Feature (e.g., Bookmark chapters):**
- Types: Add to `packages/shared/src/types/` (new file or extend existing)
- Schemas: Add Zod validation to `packages/shared/src/schemas/dialog.schema.ts` if needed
- Core logic: Add to `packages/shared/src/core/` as new class (e.g., `bookmark-service.ts`)
- UI: Add React component to `apps/extension/src/options/` or embed in existing component
- Storage: Extend `apps/extension/src/lib/storage.ts` with getter/setter functions
- Tests: Create `.test.ts` or `.spec.ts` co-located with implementation

**New Utility (e.g., Image preprocessing):**
- Shared utility: `packages/shared/src/core/image-processor.ts`
  - No DOM dependencies (can be imported in service worker)
- Extension-specific utility: `apps/extension/src/lib/dom-helper.ts` or similar
  - Can use DOM APIs (only imported in content scripts)
- Location guidelines:
  - If used by service worker → `packages/shared/src/core/`
  - If used by content script only → `apps/extension/src/content/shared/`
  - If platform-specific → `apps/extension/src/content/{platform}/`

**New Message Type (for background ↔ content communication):**
- Message type definition: Extend `packages/shared/src/types/messages.ts`
  - Define request interface (e.g., `GetBookmarksMessage`)
  - Define response interface (e.g., `GetBookmarksResultMessage`)
  - Add union type to `ExtensionMessage`
- Handler: Add case to switch statement in `apps/extension/src/background/message-handler.ts`
- Request builder: Add function to `apps/extension/src/lib/messaging.ts` (e.g., `requestGetBookmarks()`)
- Content script: Call via imported function from `messaging.ts`

## Special Directories

**apps/extension/dist/:**
- Purpose: Build output directory
- Generated: Yes (by Vite)
- Committed: No (in .gitignore)
- Contains: Compiled extension bundle, assets, source maps

**apps/extension/.turbo/:**
- Purpose: Turborepo cache directory
- Generated: Yes (by Turbo)
- Committed: No (in .gitignore)
- Contains: Task execution cache

**packages/shared/dist/:**
- Purpose: Build output for shared package
- Generated: Yes (by tsup)
- Committed: No (in .gitignore)
- Contains: Compiled TypeScript, type definitions, source maps

**node_modules/, .turbo/:**
- Purpose: Package manager and build tool caches
- Generated: Yes (automatically)
- Committed: No (in .gitignore)
- Note: Each workspace (root, apps/extension, packages/shared) has its own node_modules via pnpm hoisting

---

*Structure analysis: 2026-01-24*
