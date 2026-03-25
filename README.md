# AnyAuth

AnyAuth is an open-source universal connection layer prototype built with:

- `React + Vite + TypeScript` frontend
- `NestJS` backend API

It lets users connect existing apps to AI agents through visible user-controlled authentication, then gives agents scoped and revocable delegated access rather than raw credentials.

## Architecture

- `apps/web`: trust-focused SaaS UI (hosted connect, login, consent, dashboard, details, approval modal, audit log)
- `apps/api`: broker API for app catalog, connection lifecycle, risk approvals, and audit entries

## Implemented flow

- Hosted connect screen for a user-controlled connection request
- Product-specific login step with visible user authentication
- Backend provider resolution from either `appId` or a target URL/domain
- Permission and consent screen with grouped risk levels
- Connected apps dashboard with status, permissions, and revocation controls
- Connection details page with scopes and recent activity
- Approval modal for sensitive actions
- Human-readable audit log
- Connection-scoped proxy contract for brokered API access

## Security model represented in the UI

- The user always logs in directly through a visible interface.
- AnyAuth prefers official authentication or API flows.
- When that is not available, the fallback is a controlled browser-based session capture.
- The agent receives a scoped delegated access layer, not raw credentials.
- Access can be monitored, limited, reauthorized, or revoked instantly.

## Design direction

The interface follows a premium SaaS pattern influenced by Stripe- and Linear-style products:

- large whitespace and restrained density
- thin borders over heavy shadows
- neutral surfaces with blue and green as limited accent colors
- sharp typography hierarchy
- explicit trust and control messaging throughout the flow

See [`DESIGN_RESEARCH.md`](/Users/mines/frameworks/AnyAuth/DESIGN_RESEARCH.md) for the research summary that informed the design system.

## Run locally

Install dependencies:

```bash
npm --prefix apps/api install
npm --prefix apps/web install
```

Copy the example env and adjust it if needed:

```bash
cp .env.example .env
```

Or export the minimum variables directly:

```bash
export ANYAUTH_API_TOKEN=dev-local-token
export ANYAUTH_PUBLIC_URL=http://127.0.0.1:4001
export ANYAUTH_WEB_PUBLIC_URL=http://127.0.0.1:5173
export VITE_ANYAUTH_API_TOKEN=dev-local-token
```

Run API:

```bash
npm run dev:api
```

Run browser worker:

```bash
npm --prefix apps/api run worker:browser
```

For a real browser-backed worker instead of demo capture mode:

```bash
npx playwright install chromium
ANYAUTH_BROWSER_WORKER_MODE=playwright npm --prefix apps/api run worker:browser
```

Run web app:

```bash
npm run dev:web
```

Web app: [http://127.0.0.1:5173](http://127.0.0.1:5173)  
API: [http://127.0.0.1:4001/api/health](http://127.0.0.1:4001/api/health)

Build both:

```bash
npm run build
```

## Security and durability updates

- API endpoints now require `Authorization: Bearer <ANYAUTH_API_TOKEN>` (except `/api/health`).
- Backend request bodies are validated with Nest `ValidationPipe` + DTOs.
- Connection and audit state are persisted to `apps/api/data/broker-store.json` so revocation/audit survives restart.

## Broker-oriented API additions

- `POST /api/sessions` now accepts either `appId` or `targetUrl`, so AnyAuth can resolve provider strategy server-side before rendering the user flow.
- Session payloads now include a hosted AnyAuth link, a broker start URL, and a callback URL so callers can hand users a broker-issued login link directly.
- Browser-session providers finalize through `POST /api/sessions/:token/browser-capture`, which lets AnyAuth convert a completed hosted browser login into managed session auth before consent.
- Browser-session providers can also create and complete worker jobs through `POST /api/sessions/:token/browser-jobs` and `POST /api/sessions/:token/browser-jobs/:jobId/complete`.
- A local browser worker loop is available via `npm --prefix apps/api run worker:browser`; use `ANYAUTH_BROWSER_WORKER_MODE=playwright` to launch Chromium and capture real cookies after human login.
- `POST /api/connections/:id/proxy` accepts a full upstream URL plus method/body and only forwards requests to hosts allowed for that connection's provider.
- The web app no longer fabricates dynamic sessions in the browser for `?url=` flows; it asks the backend to create a real session token first.
- Browser-session providers now ship with provider-specific login URLs, capture modes, and broker step guidance for apps like Chowdeck, Glovo, eBay, DoorDash, and Uber Eats.
