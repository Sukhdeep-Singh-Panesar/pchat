# PChat web frontend

Next.js App Router frontend for PChat. The landing page, authentication forms,
protected workspace, profile settings, discovery, conversations, persistent
messages, and real-time message updates are implemented.

## Local setup

Copy `.env.example` to `.env.local`. By default the browser connects to the API
at `http://localhost:3001`; keep the API's `FRONTEND_URL` set to the frontend's
exact origin. The optional `AUTH_API_URL` is server-only.

```sh
npm ci
npm run dev
```

## Checks

```sh
npm run lint
npx tsc --noEmit
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright starts its own production web and API servers on ports 3200 and 3201
and uses the isolated PostgreSQL test database described in the root README.
The test API process has an explicitly test-only rate-limit isolation mode;
dedicated backend rate-limit tests run with the configured limits enabled.

Production Nginx routing, same-origin Better Auth cookies, WSS, and deployment
steps are documented in [`docs/deployment.md`](../../docs/deployment.md).
