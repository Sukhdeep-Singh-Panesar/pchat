# P-Chat

P-Chat is a real-time messaging project in development.

## Project Architecture

- [`apps/web`](apps/web) is the Next.js frontend, with Tailwind CSS and a starter home page.
- [`apps/api`](apps/api) is the NestJS backend, with HTTP endpoints for health and user records.
- PostgreSQL stores user records. The API uses Prisma for database access, and the repository includes a `User` schema and an initial migration.
- Docker Compose defines PostgreSQL and Redis services for local development. Redis is configured in Compose and has no application integration in the current source.

## Current Development Status

### Implemented in source

- Next.js starter page and root layout.
- API health endpoint (`GET /health`) and user endpoints for creating (`POST /users`) and listing (`GET /users`) records through Prisma.

### Planned

- User authentication and protected API access.
- One-to-one conversations and persistent message history.
- Real-time messaging over WebSockets.
- Responsive chat interface for desktop and mobile.

## Authentication tests

From the repository root, start the dedicated PostgreSQL test container:

```sh
docker compose -p pchat-tests -f docker-compose.test.yml up -d --wait
npm --prefix apps/api run test:db:migrate
npm --prefix apps/api run test:e2e
npx --prefix apps/web playwright install chromium
npm --prefix apps/web run test:e2e
```

The test container listens only on localhost port 55432 and uses temporary storage and test-only credentials. The API test bootstrap sets its own database URL before loading NestJS or Prisma. Both suites create uniquely named accounts, and the browser suite starts its own API and production web servers on ports 3201 and 3200. Its web build goes to `.next/e2e`. No development database URL or volume is used. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to use a locally installed Chromium-compatible browser.

Stop the test container with `docker compose -p pchat-tests -f docker-compose.test.yml stop`. Stopping it discards the temporary database. Start it and apply the existing migrations again for the next test run.
