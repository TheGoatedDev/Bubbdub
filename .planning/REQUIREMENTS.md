# Requirements: Bubbdub

**Defined:** 2026-01-24
**Core Value:** Users can read manga and hear dialog spoken aloud without manual effort

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Authentication

- [ ] **AUTH-01**: User can create account with email and password
- [ ] **AUTH-02**: User receives email verification after signup
- [ ] **AUTH-03**: User can reset password via email link
- [ ] **AUTH-04**: User can sign in with Discord OAuth
- [ ] **AUTH-05**: User session persists across browser refresh

### Credits

- [ ] **CRED-01**: User can view current credit balance in account page
- [ ] **CRED-02**: User sees credit cost before extraction (4 new / 2 cached)
- [ ] **CRED-03**: User can view transaction history showing all credit deductions
- [ ] **CRED-04**: New user receives free starter credits on signup

### Server

- [x] **SERV-01**: Server receives images from extension and returns extracted dialog
- [x] **SERV-02**: Server caches extraction results keyed by content identifier (platform + chapter)
- [x] **SERV-03**: Server rate limits requests per user and per IP
- [x] **SERV-04**: Server rejects images larger than 5MB

### Extension

- [ ] **EXT-01**: Extension authenticates with server using stored credentials
- [ ] **EXT-02**: Extension sends images to server instead of client-side LLM
- [ ] **EXT-03**: Clicking extension icon redirects to web app (no popup)
- [ ] **EXT-04**: Extension shows message when user has insufficient credits

### Web App

- [ ] **WEB-01**: Landing page displays product info, pricing, and signup/login
- [ ] **WEB-02**: Settings page allows user to configure voice and playback preferences
- [ ] **WEB-03**: Account page shows profile, credit balance, and transaction history

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Library

- **LIB-01**: User can view personal history of dubbed content
- **LIB-02**: User can browse all cached dubbed content
- **LIB-03**: User can filter library by platform (Webtoon, Tapas, MangaDex)

### Payments

- **PAY-01**: User can purchase credits via Stripe
- **PAY-02**: User receives credits instantly after successful payment

### Additional Auth

- **AUTH-06**: User can sign in with Google OAuth
- **AUTH-07**: User can sign in with GitHub OAuth

### UI/UX

- **UI-01**: Web app supports dark mode toggle

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Server-side TTS | Browser TTS sufficient for v1, high server costs |
| Mobile app | Web-first validation, defer until product-market fit |
| Subscription tiers | Credit model simpler to validate |
| Real-time collaboration | Single-user experience sufficient |
| Additional OAuth (Google, GitHub, Apple) | Discord sufficient for manga community |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| AUTH-01 | Phase 1 | Complete |
| AUTH-02 | Phase 1 | Complete |
| AUTH-03 | Phase 1 | Complete |
| AUTH-04 | Phase 1 | Complete |
| AUTH-05 | Phase 1 | Complete |
| CRED-01 | Phase 2 | Complete |
| CRED-02 | Phase 2 | Complete |
| CRED-03 | Phase 2 | Complete |
| CRED-04 | Phase 2 | Complete |
| SERV-01 | Phase 3 | Complete |
| SERV-02 | Phase 3 | Complete |
| SERV-03 | Phase 4 | Complete |
| SERV-04 | Phase 4 | Complete |
| EXT-01 | Phase 5 | Pending |
| EXT-02 | Phase 6 | Pending |
| EXT-03 | Phase 5 | Pending |
| EXT-04 | Phase 6 | Pending |
| WEB-01 | Phase 7 | Pending |
| WEB-02 | Phase 7 | Pending |
| WEB-03 | Phase 8 | Pending |

**Coverage:**
- v1 requirements: 20 total
- Mapped to phases: 20/20 ✓
- Unmapped: 0

---
*Requirements defined: 2026-01-24*
*Last updated: 2026-01-24 after roadmap creation with 100% coverage*
