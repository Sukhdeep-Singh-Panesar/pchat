# PChat web frontend

Next.js App Router frontend for PChat. The responsive workspace includes
authentication, profile settings, discovery, direct conversations, message
history, and real-time updates. See the [live demo](https://pchat-live.duckdns.org).

## Local setup

Start the API using the [root setup guide](../../README.md#local-development).
From `apps/web`, copy `.env.example` to `.env.local`. The browser uses
`NEXT_PUBLIC_API_URL`, which points to `http://localhost:3001` in the example.
Set the API's `FRONTEND_URL` to the exact frontend origin
(`http://localhost:3000` by default). The optional server-only `AUTH_API_URL`
overrides the origin used for server-side API reads.

```sh
npm ci
npm run dev
```

## Checks

Generate Next.js route types before running TypeScript. For browser tests,
start the [isolated PostgreSQL container](../../README.md#testing-and-verification)
and install dependencies in both apps first. Follow the [API checks](../api/README.md#checks)
to generate Prisma Client before the browser suite builds the API.

```sh
npm run lint
npx next typegen
npx tsc --noEmit
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright starts its own production web and API servers on ports 3200 and 3201.
The API process uses test-only rate-limit isolation. The dedicated backend
rate-limit suite runs with the configured limits enabled.

## API and production

The REST client in `src/lib/api` validates response bodies and exposes typed
errors. Browser requests include credentials and let the browser set the
origin for mutations. Server-side reads forward only the signed Better Auth
session cookie and use uncached requests. TanStack Query synchronizes message
history and conversation previews across REST responses, Socket.IO events, and
reconnection. Sign-out clears the workspace cache.

Vercel Hobby hosts Next.js. The browser uses the public DuckDNS hostname for
pages, API calls, and Socket.IO. Nginx on the Compute Engine VM proxies pages
to Vercel and sends WebSocket upgrades directly to NestJS. See the
[deployment guide](../../docs/deployment.md#single-origin-request-flow).
