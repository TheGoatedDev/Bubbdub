# Feature Research

**Domain:** SaaS with Authentication, Credits, and Content Library
**Researched:** 2026-01-24
**Confidence:** HIGH

## Feature Landscape

### Table Stakes (Users Expect These)

Features users assume exist. Missing these = product feels incomplete.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| **Authentication: Email/Password** | Standard auth method, 88% of users won't return after bad UX | MEDIUM | Better Auth provides this OOTB with password hashing (bcrypt/Argon2), validation |
| **Authentication: Password Reset via Email** | Users forget passwords constantly, blocking them = churn | MEDIUM | Better Auth provides token-based reset (1-hour expiry default) |
| **Authentication: Email Verification** | Prevents spam accounts, validates contact info | MEDIUM | Better Auth supports this with customizable sendVerificationEmail |
| **Authentication: OAuth (Social Login)** | Reduces friction, 75% abandon if signup too complex | MEDIUM | Better Auth supports Discord OAuth, easier than email/password |
| **Session Management** | Users expect to stay logged in, not re-auth constantly | LOW | Better Auth handles session tokens, HttpOnly cookies |
| **Account Settings Page** | Users need to update email, password, preferences | LOW | Standard form UI, Better Auth provides update endpoints |
| **Credit Balance Display** | Users need to know current credits at all times | LOW | Real-time display, query user table |
| **Credit Usage History** | Users want transparency on what consumed credits | MEDIUM | Track every transaction with timestamp, cost, action type |
| **Credit Purchase/Top-up** | Users need way to add credits (even if free in v1) | MEDIUM | UI exists in v1 but no Stripe integration, add later |
| **Content Library - Personal History** | Users want to see what they've dubbed before | MEDIUM | Query user's dubbing history with filtering by date, platform |
| **Content Library - Browse All** | Users want to see what's available/cached | MEDIUM | Display all dubbed content, reduces duplicate processing |
| **Content Library - Search/Filter** | Users need to find specific content quickly | MEDIUM | Filter by platform (Webtoon/Tapas/MangaDex), search by title |
| **Basic Security (HTTPS, rate limiting)** | Expected for any service handling auth in 2026 | MEDIUM | HTTPS via Coolify, rate limiting prevents abuse |
| **Logout** | Users need to end sessions securely | LOW | Better Auth provides sign-out endpoint |
| **Responsive UI (mobile-friendly)** | Users expect web apps to work on all devices | MEDIUM | TailwindCSS + shadcn/ui supports responsive by default |

### Differentiators (Competitive Advantage)

Features that set the product apart. Not required, but valuable.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **Shared Cache Across Users** | Users pay 2 credits instead of 4 for already-dubbed content - cost savings | MEDIUM | Core differentiator, requires content fingerprinting/matching |
| **Extension Integration** | Seamless dubbing without leaving the manga reader | HIGH | Existing extension, unique positioning vs web-only services |
| **Multi-Platform Support** | Works on Webtoon, Tapas, MangaDex - not siloed | MEDIUM | Existing content scripts, differentiation from single-platform tools |
| **Client-Side TTS** | No server bandwidth for audio, uses browser TTS | LOW | Existing, saves hosting costs and latency |
| **Transparent Credit Pricing** | 4 credits new, 2 credits cached - no hidden costs | LOW | Builds trust, prevents billing surprises |
| **Free Credit Allowance** | Users can try before paying, lowers barrier | LOW | Marketing advantage for v1, drive adoption |
| **Real-Time Balance Updates** | Users see credits update immediately after dubbing | MEDIUM | Event-driven architecture, prevents confusion |
| **Content Preview (Title/Metadata)** | See what's in cache before dubbing | MEDIUM | Reduces wasted credits on wrong content |
| **Platform Auto-Detection** | Extension knows which site you're on, no manual config | LOW | Existing, reduces cognitive load |
| **Auto-Scroll During Playback** | Panel auto-scrolls as dialog plays | MEDIUM | Existing, enhances reading experience |

### Anti-Features (Commonly Requested, Often Problematic)

Features that seem good but create problems.

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| **Subscription Tiers** | Users like predictable monthly pricing | Overcomplicates billing, users game limits, hard to predict usage | Credit-based with optional bulk discounts |
| **Real-Time Collaboration** | Users want to share dubbing sessions | Adds massive WebSocket infrastructure, unclear value for single-user reading | Simple share links to dubbed content |
| **Multiple Voice Actors per Character** | Sounds cool for immersion | AI can't reliably detect character boundaries, users won't configure per-character | Single user-selected voice, keeps it simple |
| **Server-Side TTS Generation** | Consistent quality across devices | Massive bandwidth costs, storage costs, latency vs browser TTS | Client-side browser TTS (existing approach) |
| **In-App Payment Processing** | Users want to buy credits in app | v1 doesn't need payments, adds Stripe complexity too early | Admin manually grants credits in v1 |
| **Complex Dashboard Metrics** | Users want detailed analytics | Cluttered dashboards (5-7 metrics max), users just want balance | Show balance + recent history, defer analytics |
| **Password Strength Meter** | Users feel guided | Often confusing, Better Auth already validates min/max length | Clear password requirements text |
| **Email Notifications for Every Action** | Users want to know what's happening | Spam inbox, users unsubscribe, email fatigue | In-app notifications only, email for critical only |
| **Dark Mode** | Users love dark mode | Deferred to v1.x, not launch-critical, doubles CSS testing effort | Launch with light mode, add dark mode post-MVP |
| **Advanced Filters (date ranges, sorting)** | Power users want control | Overengineering for v1, most users use simple search | Basic platform filter + search, add sorting later |
| **User Profiles/Social Features** | Users want to see others' libraries | Not a social platform, privacy concerns, scope creep | Keep libraries personal, no profiles |
| **Undo Dubbing/Refund Credits** | Users make mistakes | Refund abuse, complex credit reversal logic | Clear previews before dubbing, no refunds |

## Feature Dependencies

```
[Authentication: Email/Password]
    └──requires──> [Email Verification]
                       └──requires──> [Email Service (Resend/SMTP)]

[Authentication: Discord OAuth]
    └──requires──> [Better Auth OAuth Plugin]
    └──requires──> [Discord App Credentials]

[Credit Usage Tracking]
    └──requires──> [User Authentication]
    └──requires──> [Database (PostgreSQL)]

[Content Library - Personal History]
    └──requires──> [User Authentication]
    └──requires──> [Credit Usage History]

[Content Library - Browse All]
    └──requires──> [Shared Cache System]
    └──requires──> [Content Metadata Storage]

[Shared Cache Across Users]
    └──requires──> [Content Fingerprinting]
    └──requires──> [Database lookup for duplicate detection]

[Real-Time Balance Updates]
    └──enhances──> [Credit Balance Display]
    └──requires──> [Event-driven architecture or polling]

[Extension Authentication]
    └──requires──> [Better Auth Session Tokens]
    └──requires──> [CORS configuration for extension]

[Web App Settings Page]
    ├──replaces──> [Extension Popup Settings]
    └──requires──> [Extension redirect to web app]
```

### Dependency Notes

- **Email Verification requires Email Service:** Cannot verify emails without SMTP or service like Resend/SendGrid configured in Better Auth
- **All Credit Features require User Authentication:** Can't track credits without knowing who the user is
- **Shared Cache requires Content Fingerprinting:** Must uniquely identify manga chapters/pages to match duplicates
- **Extension Authentication requires CORS:** Extension runs in different origin, needs CORS headers from server
- **Web App Settings replaces Extension Popup:** Architectural decision to centralize settings, removes popup code

## MVP Definition

### Launch With (v1)

Minimum viable product - what's needed to validate the concept.

- [x] **Email/Password Authentication** - Can't have users without auth
- [x] **Discord OAuth** - Reduces signup friction, aligns with manga community
- [x] **Email Verification** - Prevents spam, validates contact
- [x] **Password Reset** - Users forget passwords, blocking = churn
- [x] **Session Management** - Users stay logged in across sessions
- [x] **Credit Balance Display** - Core to credit system, users need visibility
- [x] **Credit Usage Tracking** - Must track every dubbing action (4 new / 2 cached)
- [x] **Free Credit Grants (manual)** - Admin grants credits, no payments in v1
- [x] **Landing Page** - Marketing + signup entry point
- [x] **Account Settings Page** - Users update email, password, preferences
- [x] **Account/Credits Page** - View balance + recent usage history
- [x] **Content Library - Personal History** - Users see what they've dubbed
- [x] **Content Library - Browse All Cached** - Users see what's available to save credits
- [x] **Basic Search/Filter (platform)** - Filter by Webtoon/Tapas/MangaDex
- [x] **Extension Authentication** - Extension authenticates with server
- [x] **Shared Cache System** - Core differentiator, reduces costs
- [x] **HTTPS + Rate Limiting** - Basic security hygiene
- [x] **Responsive UI** - Mobile-friendly web app

### Add After Validation (v1.x)

Features to add once core is working.

- [ ] **Credit Purchase (Stripe)** - Trigger: v1 users hitting free credit limits
- [ ] **Advanced Filters (date, sorting)** - Trigger: Users request better library navigation
- [ ] **Dark Mode** - Trigger: User feedback after launch
- [ ] **Email Notifications (critical only)** - Trigger: Users missing important events (low credits, etc.)
- [ ] **Content Preview Metadata** - Trigger: Users dubbing wrong content
- [ ] **Real-Time Balance Updates** - Trigger: Polling feels slow, users confused
- [ ] **Account Deletion** - Trigger: GDPR/privacy requests
- [ ] **Export Usage History (CSV)** - Trigger: Users want records for budgeting

### Future Consideration (v2+)

Features to defer until product-market fit is established.

- [ ] **Additional OAuth Providers (Google, GitHub, Apple)** - Why defer: Discord sufficient for manga community in v1
- [ ] **Subscription Tiers** - Why defer: Credit model simpler, validate first
- [ ] **Advanced Analytics Dashboard** - Why defer: Users don't need it yet, focus on core
- [ ] **Share Dubbed Content** - Why defer: Single-user focus for v1, validate social features later
- [ ] **Multi-Voice Support** - Why defer: AI limitations, user complexity
- [ ] **Server-Side TTS** - Why defer: Client-side works, high costs without clear value
- [ ] **Mobile App** - Why defer: Web-first validation, native app is expensive
- [ ] **Team/Organization Accounts** - Why defer: B2C focus, not B2B yet

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Email/Password Auth | HIGH | MEDIUM (Better Auth) | P1 |
| Discord OAuth | HIGH | MEDIUM (Better Auth) | P1 |
| Credit Balance Display | HIGH | LOW | P1 |
| Credit Usage Tracking | HIGH | MEDIUM | P1 |
| Shared Cache System | HIGH | MEDIUM | P1 |
| Personal History Library | HIGH | MEDIUM | P1 |
| Browse All Cached Content | HIGH | MEDIUM | P1 |
| Extension Authentication | HIGH | MEDIUM | P1 |
| Password Reset | HIGH | MEDIUM (Better Auth) | P1 |
| Email Verification | MEDIUM | MEDIUM (Better Auth) | P1 |
| Landing Page | HIGH | LOW | P1 |
| Account Settings | MEDIUM | LOW | P1 |
| Search/Filter (platform) | MEDIUM | MEDIUM | P1 |
| Rate Limiting | MEDIUM | LOW | P1 |
| Responsive UI | HIGH | MEDIUM | P1 |
| Credit Purchase (Stripe) | HIGH | HIGH | P2 |
| Real-Time Balance Updates | MEDIUM | MEDIUM | P2 |
| Dark Mode | LOW | MEDIUM | P2 |
| Advanced Filters | LOW | MEDIUM | P2 |
| Content Preview Metadata | MEDIUM | MEDIUM | P2 |
| Email Notifications | LOW | LOW | P2 |
| Account Deletion | MEDIUM | LOW | P2 |
| Export Usage History | LOW | LOW | P3 |
| Additional OAuth | LOW | MEDIUM | P3 |
| Subscription Tiers | MEDIUM | HIGH | P3 |
| Share Dubbed Content | LOW | HIGH | P3 |
| Analytics Dashboard | LOW | MEDIUM | P3 |

**Priority key:**
- P1: Must have for launch (v1.0)
- P2: Should have, add when possible (v1.x)
- P3: Nice to have, future consideration (v2+)

## Competitor Feature Analysis

| Feature | Generic AI SaaS (Jasper, etc.) | Content Tools (Notion, etc.) | Our Approach |
|---------|--------------|--------------|--------------|
| Authentication | Email/password + Google/GitHub OAuth | Email/password + multiple OAuth | Email/password + Discord OAuth (manga community focus) |
| Billing | Monthly subscriptions with tiers | Freemium + paid tiers | Credit-based (4 new / 2 cached), free credits in v1 |
| Content Library | Template library, shared templates | Personal workspace + shared spaces | Personal history + browse all cached (cost-sharing focus) |
| Primary Interface | Web app only | Web + desktop + mobile apps | Browser extension + web app (in-context dubbing) |
| Onboarding | Multi-step wizard, feature tours | Interactive walkthroughs | Minimal signup → direct to extension usage |
| Search/Filter | Advanced filters, tags, categories | Hierarchical navigation, search | Platform filter + simple search (manga-specific) |
| Usage Tracking | Token-based, hidden complexity | Seat-based or page limits | Transparent credit usage (4 or 2, clear pricing) |
| Social Features | Sharing, collaboration, comments | Real-time collaboration, permissions | None (anti-feature, privacy-first) |

## Sources

### Authentication & Security
- [SaaS Authentication Best Practices (WorkOS)](https://workos.com/blog/saas-authentication)
- [SaaS Authentication Guide (Descope)](https://www.descope.com/blog/post/saas-auth)
- [Password Reset Best Practices (Authgear)](https://www.authgear.com/post/authentication-security-password-reset-best-practices-and-more)
- [Login & Signup UX Guide (Authgear)](https://www.authgear.com/post/login-signup-ux-guide)
- [Better Auth Email & Password Docs](https://www.better-auth.com/docs/authentication/email-password)
- [Better Auth Email Verification](https://www.better-auth.com/docs/concepts/email)

### Credit-Based Billing
- [SaaS Credits System Guide 2026 (ColorWhistle)](https://colorwhistle.com/saas-credits-system-guide/)
- [Credit-Based Pricing (FlexPrice)](https://flexprice.io/blog/what-is-credit-based-pricing)
- [Credit-Based Subscription Model (SubscriptionFlow)](https://www.subscriptionflow.com/2025/07/credit-based-subscription-model/)
- [Usage-Based Billing Implementation (Zenskar)](https://www.zenskar.com/usage-based-billing)

### Account Management & Dashboards
- [SaaS User Management Guide (Zluri)](https://www.zluri.com/blog/saas-user-management)
- [User Management Complete Guide (Frontegg)](https://frontegg.com/guides/user-management)
- [SaaS Dashboard Best Practices (ProductLed)](https://productled.com/blog/how-to-create-a-value-based-saas-dashboard-design)
- [SaaS Dashboard Examples (UserPilot)](https://userpilot.com/blog/saas-dashboard-examples/)
- [SaaS KPI Dashboard (UserPilot)](https://userpilot.com/blog/saas-kpi-dashboard/)

### Content Library & Filtering
- [Filter UX for SaaS (Eleken)](https://www.eleken.co/blog-posts/filter-ux-and-ui-for-saas)
- [Personal Web Library Research (Purdue)](https://docs.lib.purdue.edu/dissertations/AAI10258714/)
- [Personal Web Library Organizing (Emerald)](https://www.emerald.com/insight/content/doi/10.1108/IJWIS-09-2017-0065/full/html)

### Onboarding & UX
- [SaaS Onboarding Guide 2026 (Sales Hacking)](https://www.sales-hacking.com/en/post/best-practices-onboarding-saas)
- [SaaS Onboarding Examples (Appcues)](https://www.appcues.com/blog/saas-user-onboarding)
- [SaaS UX Design Guide (Userflow)](https://www.userflow.com/blog/saas-ux-design-the-ultimate-guide-to-creating-exceptional-user-experiences)
- [SaaS Onboarding Ultimate Checklist (UserGuiding)](https://userguiding.com/blog/saas-onboarding)

### Common Mistakes & Anti-Patterns
- [SaaS Mistakes to Avoid (UserGuiding)](https://userguiding.com/blog/saas-mistakes)
- [SaaS Dashboard Common Mistakes (ProductLed)](https://productled.com/blog/how-to-create-a-value-based-saas-dashboard-design)
- [Overengineering Costs (Medium)](https://medium.com/@Tech_girlll/the-hidden-cost-of-overengineering-fd27c3264e05)
- [UX Debt (Nielsen Norman Group)](https://www.nngroup.com/articles/ux-debt/)

---
*Feature research for: Bubbdub SaaS (Auth + Credits + Content Library)*
*Researched: 2026-01-24*
