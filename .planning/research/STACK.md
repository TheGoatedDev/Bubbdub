# Stack Research

**Domain:** SaaS backend + React web app for manga dubbing service
**Researched:** 2026-01-24
**Confidence:** HIGH

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Node.js | 24.x LTS | Backend runtime | Active LTS through April 2028, production-ready with modern async support. Node 24 is the current recommended LTS version for 2026 production systems. |
| Express.js | 4.x | HTTP server framework | Battle-tested stability, massive middleware ecosystem, well-suited for traditional server deployments on Coolify. While Hono/Fastify are faster, Express remains the pragmatic choice for monolithic backends with proven production patterns. |
| PostgreSQL | 16.x | Primary database | Industry standard for SaaS applications, excellent ACID compliance, robust support for complex queries. Native JSON support for flexible schema evolution. |
| Drizzle ORM | 0.x (latest) | Database ORM | TypeScript-first ORM with zero code generation overhead, keeps queries close to SQL while maintaining type safety. Official Better Auth adapter exists. Preferred over Prisma for SQL control and instant TypeScript feedback. |
| React | 19.x | Frontend UI library | Latest stable version with improved concurrent features and automatic batching. Industry standard for complex web applications. |
| Vite | 6.x | Build tool | Next-generation frontend tooling with <300ms dev server start, near-instant HMR. Official recommendation from React team after CRA deprecation in Feb 2025. Built on native ESM and Rollup for optimized production builds. |
| TypeScript | 5.9.x | Type system | Latest stable version (5.9.3). Enables compile-time safety across full stack. TypeScript 7 is in preview but not production-ready for 2026. |
| pnpm | 9.x | Package manager | Already configured in monorepo. Fast, disk-efficient, strict dependency resolution. Works seamlessly with Turborepo for monorepo management. |
| Turborepo | 2.x | Build orchestration | Already in use. Intelligent caching and parallelization for monorepo builds. Can reduce CI time by 5+ hours/week with proper cache configuration. |

### Authentication & Authorization

| Library | Version | Purpose | Why Recommended |
|---------|---------|---------|-----------------|
| Better Auth | 1.4.15+ | Authentication framework | Framework-agnostic TypeScript auth with built-in OAuth (Discord), email/password, magic links, and passkeys. Auto-generates database schema with Drizzle adapter. More comprehensive than NextAuth for standalone backends. Active development (published 12 hours ago as of research). |
| @better-auth/drizzle | Latest | Database adapter | Official adapter for Drizzle integration. Handles schema generation and migrations automatically, reducing boilerplate. |

### Frontend Framework & Routing

| Library | Version | Purpose | Why Recommended |
|---------|---------|---------|-----------------|
| TanStack Router | 1.151.6+ | Type-safe routing | 100% type-safe routing with automatic route awareness, integrated data loading with SWR caching, automatic code splitting, and search params as first-class citizens. File-based routing with compile-time validation eliminates entire categories of routing bugs. Once you use it, hard to go back to alternatives. |
| TanStack Query | 5.90.19+ | Server state management | De facto standard for server state in React (80% of new React apps per 2025 State of JS). 3x faster than Redux for sync operations. Provides intelligent caching, optimistic updates, and background refetching. Pairs perfectly with TanStack Router's data loading. |

### UI Components & Styling

| Library | Version | Purpose | Why Recommended |
|---------|---------|---------|-----------------|
| shadcn/ui | Latest | Component library | Not a traditional component library but a code distribution platform. Copies components directly into your codebase for full customization. Built on Radix UI primitives for WCAG accessibility, supports dark/light themes, works with AI tools due to consistent API. Industry standard for 2026 polished design systems. |
| Tailwind CSS | 4.0+ | Utility-first CSS | v4.0 is ground-up rewrite with 5x faster full builds, 100x faster incremental builds (measured in microseconds). Built on modern CSS features (cascade layers, @property, color-mix). Single-line setup with Vite plugin, auto-discovery, zero configuration. |
| Radix UI | Latest | Headless UI primitives | Foundation for shadcn/ui. Provides unstyled, accessible components (Dialog, Dropdown, etc.) with full keyboard navigation and ARIA compliance. |

### Validation & Type Safety

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Zod | 3.x | Runtime validation | Bridge TypeScript's compile-time types with runtime validation. Use for API request/response validation, form validation, env variable validation. Integrates with Better Auth, TanStack Router, and Hono. Tested against TypeScript 5.5+. |

### AI Integration

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| @openrouter/ai-sdk-provider | Latest | OpenRouter integration | Vercel AI SDK provider for OpenRouter. Access to 300+ AI models through single endpoint with OpenAI-compatible API. Enables easy model switching without code changes. Supports streaming responses. |
| OpenAI SDK | Latest alternative | Direct API client | Alternative if not using Vercel AI SDK. OpenRouter is OpenAI-compatible, so official OpenAI SDK works with https://openrouter.ai/api/v1 endpoint. |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| tsx | TypeScript execution | Fast TypeScript runner for development and scripts. No compilation step needed. |
| Drizzle Kit | Schema migrations | CLI for Drizzle schema generation and migrations. Run `drizzle-kit generate` after schema changes. |
| @better-auth/cli | Auth schema generation | CLI to generate database schema for Better Auth. Supports Drizzle relationships. Run `npx @better-auth/cli@latest generate`. |
| TanStack Router CLI | Route generation | Generates type-safe route trees from file-based routing. Auto-generates routes on file changes in dev mode. |

### Production Infrastructure

| Technology | Purpose | Notes |
|------------|---------|-------|
| Coolify | Self-hosted PaaS | Open-source Heroku alternative. Deploys Docker-based apps (Node.js via Nixpacks), provides managed PostgreSQL, automatic HTTPS, secrets management, and logs. One-click installation. |
| PM2 | Process manager | Recommended for Node.js process management in production. Restarts on crashes, monitors performance, supports clustering. |
| Helmet | Security headers | Prevents well-known web vulnerabilities by setting/removing HTTP headers. Essential for production Express apps. |
| compression | Response compression | Express middleware for gzip compression. Always recommended for production. |

## Installation

```bash
# Backend Core
pnpm add express better-auth drizzle-orm pg zod
pnpm add @better-auth/drizzle
pnpm add @openrouter/ai-sdk-provider

# Backend Dev Dependencies
pnpm add -D @types/express @types/node tsx drizzle-kit @better-auth/cli
pnpm add -D helmet compression

# Frontend Core
pnpm add react react-dom
pnpm add @tanstack/react-router @tanstack/react-query
pnpm add zod

# Frontend UI
pnpm add tailwindcss autoprefixer postcss
# Note: shadcn/ui components are added via CLI: npx shadcn@latest add [component]

# Frontend Dev Dependencies
pnpm add -D vite @vitejs/plugin-react typescript
pnpm add -D @tanstack/router-cli @tanstack/router-plugin
pnpm add -D @types/react @types/react-dom

# Shared/Monorepo
# Already installed: pnpm@9.0.0, turbo@^2.3.0, typescript@^5.5.0
```

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Express.js | Fastify | If building greenfield Node.js API focused on maximum throughput (76k req/s). Better JSON handling and built-in schema validation. Good migration path from Express. |
| Express.js | Hono | If targeting edge/serverless deployment (Vercel Edge, Cloudflare Workers). Tiny footprint, better cold-start performance, multi-runtime support. Use if deploying to edge instead of Coolify. |
| Drizzle ORM | Prisma | If team prefers schema-first approach over TypeScript-first. Prisma has GUI (Prisma Studio), migration tooling (Prisma Migrate), and tools like Accelerate/Pulse. Better for teams less comfortable with SQL. |
| Better Auth | NextAuth/Auth.js | If using Next.js framework. NextAuth is tightly coupled to Next.js and less suitable for standalone Express backends. |
| TanStack Router | React Router | If team is already deeply familiar with React Router v6+. Requires giving up type safety and integrated data loading, but has larger ecosystem and more learning resources. |
| Vite | Turbopack/Next.js | If building full-stack framework instead of separate backend/frontend. Next.js provides integrated routing, SSR, and API routes. Not suitable for separate Express backend architecture. |
| Node.js 24 | Bun | If willing to adopt newer runtime for maximum performance. Bun is 4x faster for many operations but smaller ecosystem and less production-proven for backend services. Good for edge compute. |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| Create React App | Officially deprecated February 2025. No longer maintained. Slow build times, outdated tooling. | Vite with React template |
| Webpack (for new projects) | Slow compared to modern alternatives. Complex configuration. | Vite (uses Rollup under hood) |
| JavaScript without TypeScript | No compile-time type safety in 2026. Industry has moved to TypeScript-first for full-stack development. | TypeScript 5.9+ |
| ORMs without TypeScript support | Runtime errors from type mismatches. Migration/query bugs in production. | Drizzle or Prisma (both TypeScript-first) |
| Storing secrets in .env committed to git | Security vulnerability. Credentials exposed in repository history. | Environment variables via Coolify secrets management |
| Running Node.js on port 80/443 directly | Security risk. No process isolation, difficult load balancing. | Reverse proxy (nginx/Caddy), handled by Coolify |
| Express without Helmet in production | Vulnerable to well-known attacks (XSS, clickjacking, etc.) | Add Helmet middleware |
| Passport.js for new auth | More complex than Better Auth for modern TypeScript stacks. Requires manual session/OAuth setup. | Better Auth (built-in OAuth, sessions, DB adapter) |

## Stack Patterns by Variant

**If deploying to edge/serverless instead of Coolify:**
- Replace Express with Hono
- Replace PostgreSQL with Neon/Turso (serverless Postgres)
- Add @hono/node-server if keeping Node.js runtime
- Use Bun runtime for better edge performance

**If team prefers schema-first database approach:**
- Replace Drizzle with Prisma
- Use `@better-auth/prisma` adapter instead of `@better-auth/drizzle`
- Add `prisma` and `@prisma/client` packages
- Run `prisma generate` after schema changes

**If building admin dashboard:**
- Add TanStack Table for complex data tables
- Add Recharts or shadcn/ui Charts for data visualization
- Add date-fns for date formatting (lighter than moment.js)

**If adding real-time features:**
- Add Socket.io for WebSocket communication
- Consider Prisma Pulse for database change streams
- Add Redis for pub/sub and session storage

## Version Compatibility

| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| better-auth@1.4.15 | drizzle-orm@0.x | Official adapter supports all Drizzle versions. Must run `@better-auth/cli generate` to create schema. |
| @tanstack/react-router@1.151 | react@19.x | Fully compatible. Router v1 supports React 18 and 19. |
| @tanstack/react-query@5.90 | react@19.x | Fully compatible. Query v5 supports React 18 and 19. |
| tailwindcss@4.0 | vite@6.x | Official Vite plugin available. Requires CSS files to use `@import "tailwindcss"` instead of postcss.config.js. |
| shadcn/ui | tailwindcss@4.0 | Compatible but may require migration. Check shadcn docs for v4 updates. |
| drizzle-orm | postgresql@16.x | Native support for all PostgreSQL versions. Uses `pg` or `postgres.js` driver. |
| Node.js 24.x | pnpm@9.x | Fully compatible. Node 24 LTS actively maintained through April 2028. |
| TypeScript 5.9 | All recommended libraries | All libraries tested against TypeScript 5.5+. Ensure strict mode enabled in tsconfig.json. |

## Configuration Notes

### TypeScript Configuration
- Enable `strict: true` in tsconfig.json (required for Zod, Drizzle)
- Use `moduleResolution: "bundler"` for modern module resolution
- Set `target: "ES2022"` for Node.js 24 compatibility

### Better Auth with Drizzle
```typescript
// Must define relations in Drizzle schema or run:
// npx @better-auth/cli@latest generate
// This generates proper Drizzle relations for auth tables
```

### TanStack Router Configuration
```typescript
// Add to vite.config.ts:
import { TanStackRouterVite } from '@tanstack/router-plugin/vite'

export default defineConfig({
  plugins: [react(), TanStackRouterVite()]
})
```

### Environment Variables
```bash
# Backend (.env)
DATABASE_URL=postgresql://user:pass@host:5432/db
BETTER_AUTH_SECRET=random-secret-at-least-32-chars
BETTER_AUTH_URL=http://localhost:3000
DISCORD_CLIENT_ID=your-discord-client-id
DISCORD_CLIENT_SECRET=your-discord-client-secret
OPENROUTER_API_KEY=your-openrouter-key

# Store in Coolify secrets, not committed .env files
```

## Sources

### Official Documentation (HIGH Confidence)
- [Better Auth](https://github.com/better-auth/better-auth) — TypeScript authentication framework
- [Better Auth Docs](https://www.better-auth.com/) — Installation and integration guides
- [TanStack Router](https://tanstack.com/router/latest/docs/framework/react/overview) — Type-safe routing documentation
- [TanStack Query](https://tanstack.com/query/latest) — Server state management
- [shadcn/ui](https://ui.shadcn.com/) — Component library foundation
- [Drizzle ORM](https://orm.drizzle.team/docs/get-started/postgresql-new) — PostgreSQL setup
- [Vite](https://vite.dev/guide/) — Build tool documentation
- [Tailwind CSS v4](https://tailwindcss.com/blog/tailwindcss-v4) — v4.0 release notes
- [Node.js Releases](https://nodejs.org/en/about/previous-releases) — LTS version information
- [OpenRouter API](https://openrouter.ai/docs/quickstart) — Integration quickstart

### Community & Comparisons (MEDIUM Confidence)
- [Better Auth vs NextAuth](https://betterstack.com/community/guides/scaling-nodejs/better-auth-vs-nextauth-authjs-vs-autho/) — Authentication comparison
- [TanStack Router vs React Router](https://betterstack.com/community/comparisons/tanstack-router-vs-react-router/) — Router comparison
- [Drizzle vs Prisma](https://www.bytebase.com/blog/drizzle-vs-prisma/) — ORM comparison
- [Express alternatives](https://medium.com/@arifdewi/fastify-vs-express-vs-hono-choosing-the-right-node-js-framework-for-your-project-da629adebd4e) — Fastify vs Express vs Hono
- [Node.js Best Practices 2026](https://www.technology.org/2025/12/22/building-modern-web-applications-node-js-innovations-and-best-practices-for-2026/) — Production patterns
- [Coolify Deployment](https://coolify.io/docs/databases/postgresql) — PostgreSQL deployment guide
- [Turborepo + pnpm](https://nhost.io/blog/how-we-configured-pnpm-and-turborepo-for-our-monorepo) — Monorepo configuration

### Package Registries (HIGH Confidence)
- [better-auth npm](https://www.npmjs.com/package/better-auth) — v1.4.15
- [@tanstack/react-router npm](https://www.npmjs.com/package/@tanstack/react-router) — v1.151.6
- [@tanstack/react-query npm](https://www.npmjs.com/package/@tanstack/react-query) — v5.90.19
- [TypeScript releases](https://github.com/microsoft/typescript/releases) — v5.9.3 stable

---
*Stack research for: Bubbdub manga dubbing SaaS*
*Researched: 2026-01-24*
*Overall confidence: HIGH — All core technologies verified via official docs and package registries*
