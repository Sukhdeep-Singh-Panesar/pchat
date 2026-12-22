# PChat

PChat is a private messaging application and software engineering learning project. The landing page and authentication flow are implemented. One-to-one messaging is planned.

## Architecture

- [Web frontend](apps/web) uses Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui, and Geist typography.
- [API](apps/api) uses NestJS and hosts the Better Auth endpoints under `/api/auth`. It also provides `GET /health`.
- PostgreSQL stores users, accounts, sessions, and verification records. The API accesses PostgreSQL through Prisma.
- Docker Compose provides PostgreSQL and Redis for local development. Redis is reserved for future work.

## Implemented

- **Public landing page** at `/` links to sign-in and registration. Its responsive product preview shows sample conversations exported from Figma.
- **Authentication screens** at `/login` and `/register` use the existing Better Auth client to call the NestJS API. The forms support password visibility, loading and error states, and password confirmation on registration.
- **Registration validation** requires a non-blank display name, a username containing only letters, numbers, or underscores, and a password of at least 12 characters. The API trims and lowercases usernames before storing them. PostgreSQL enforces username uniqueness. The password minimum applies to new registrations, so existing accounts can still sign in.
- **Server-side session verification** forwards the incoming Better Auth session cookie from Next.js to the API’s `get-session` endpoint. Verification bypasses the session cookie cache and uses uncached requests. The frontend keeps session tokens out of client component props.
- **Protected routes** redirect guests from `/chat` to `/login` and signed-in users from `/login` or `/register` to `/chat`. The current chat placeholder displays the verified user’s name and supports sign-out. When the API cannot verify a session, the guarded page shows a retry state.
- **Responsive light and dark themes** use the Graphite & Emerald palette and support the system appearance setting.
- **Automated tests** include Jest unit tests, Jest and Supertest API integration tests, and Playwright browser tests for authentication and protected routes. The API and browser end-to-end suites use an isolated PostgreSQL instance.

## Planned

- Frontend profile and user discovery screens.
- Direct conversations and persistent message history.
- Real-time text delivery through Socket.IO after successful message persistence.
- A responsive chat workspace for reading and sending messages.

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

### User Profile API

| Method | Endpoint | Authentication | Description |
| --- | --- | --- | --- |
| GET | `/users/me` | Required | Retrieve the authenticated user's profile |
| PATCH | `/users/me` | Required | Update the authenticated user's display name |

Both endpoints return the user's ID, display name, username,
and profile image.

Profile updates accept only the name property, which must
contain 1–80 Unicode code points after trimming.

The PATCH endpoint requires application/json and a trusted
Origin matching the configured FRONTEND_URL.

User identity is derived exclusively from the verified
authentication session.

Private credentials and email addresses are not exposed.
Unauthenticated requests return HTTP 401.

### User discovery API

`GET /users/search?q=jam` requires a verified Better Auth session (401 otherwise).
Supply exactly one `q` with 2–80 Unicode code points after trimming. Invalid
queries return 400. URL-encode the value, including literal percent signs as `%25`.

Search matches literal, case-insensitive substrings of usernames and display
names. It excludes the caller and returns up to 20 profiles in ascending
username order. Each contains only `id`, `name`, `username` and `image`.
No matches return `[]`.

Before production, rate-limit searches per authenticated user and per IP,
return 429 for excess requests, and monitor for sustained account enumeration
without recording search terms or cookies. The result cap alone cannot stop
repeated searches. If substring scans become slow, measure query plans and
evaluate PostgreSQL trigram indexes on both searchable fields.

### Conversation database foundation

Each conversation has a unique `directKey`. Memberships join conversations to
users. The composite primary key prevents duplicate memberships, the index on
`userId` supports user-based lookups, and deleting either parent removes its
membership rows.

The future conversation service must require exactly two distinct participants,
construct a canonical `directKey` from their IDs, authorize access by membership,
and create the conversation and both memberships atomically in a transaction.
The database constraints enforce key uniqueness and valid references.
