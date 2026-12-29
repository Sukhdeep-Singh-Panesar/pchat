# PChat

PChat is a private messaging application and software engineering learning project. Authentication, profiles, user discovery, and persistent one-to-one conversations are implemented. Message history and sending are planned.

## Architecture

- [Web frontend](apps/web) uses Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui, and Geist typography.
- [API](apps/api) uses NestJS and hosts the Better Auth endpoints under `/api/auth`. It also provides `GET /health`.
- PostgreSQL stores users, accounts, sessions, verification records, conversations, and memberships. The API accesses PostgreSQL through Prisma.
- Docker Compose provides PostgreSQL and Redis for local development. Redis is reserved for future work.

## Implemented

- **Public landing page** at `/` links to sign-in and registration. Its responsive product preview shows sample conversations exported from Figma.
- **Authentication screens** at `/login` and `/register` use the existing Better Auth client to call the NestJS API. The forms support password visibility, loading and error states, and password confirmation on registration.
- **Registration validation** requires a non-blank display name, a username containing only letters, numbers, or underscores, and a password of at least 12 characters. The API trims and lowercases usernames before storing them. PostgreSQL enforces username uniqueness. The password minimum applies to new registrations, so existing accounts can still sign in.
- **Server-side session verification** forwards the incoming Better Auth session cookie from Next.js to the API’s `get-session` endpoint. Verification bypasses the session cookie cache and uses uncached requests. The frontend keeps session tokens out of client component props.
- **Protected routes** redirect guests from `/chat` to `/login` and signed-in users from `/login` or `/register` to `/chat`. The protected chat workspace supports persisted direct conversations, discovery, and settings alongside real sign-out. When the API cannot verify a session, the guarded page shows a retry state.
- **Profiles and discovery** support saved display-name changes, authenticated user search, and public profile pages.
- **Responsive light and dark themes** use the Graphite & Emerald palette and support the system appearance setting.
- **Direct conversation API** creates or reuses a private pair and lets members list and retrieve conversations.
- **Automated tests** include Jest unit tests, Jest and Supertest API integration tests, and Playwright browser tests for authentication, profiles, discovery, and conversations. The API and browser end-to-end suites use an isolated PostgreSQL instance.

## Planned

- Add message persistence in PostgreSQL, paginated message history, and authenticated sending. The current history is empty and Send is disabled.
- Add authenticated Socket.IO connections and authorize access to conversation rooms. Deliver messages in real time after successful persistence.
- Implement the production HTTPS proxy described below, rate limiting for authenticated discovery and conversation endpoints, and monitoring that excludes credentials and private content.
- Review dependency advisories and verify compatible fixes before deployment.
- Set up CI to run lint, type checks, builds, and tests against isolated PostgreSQL. Configure deployment environments, secrets, and migration checks before release.

## Frontend API access

The shared REST client lives in `apps/web/src/lib/api`. Better Auth continues to handle sign-in, registration, sign-out, and session verification. Settings, Discover, public profiles, and direct conversations use the API. Conversations show an empty message history until message persistence is implemented.

- Server Components pass `serverRequest` to the feature read functions. It uses the optional server-only `AUTH_API_URL`, falling back to `NEXT_PUBLIC_API_URL`. It forwards only the incoming Better Auth session cookie, preserving the signed value. Requests are uncached and reject redirects.
- Client Components pass `browserRequest` to the same read functions. Browser requests use `NEXT_PUBLIC_API_URL` and `credentials: "include"`. The update and direct-conversation functions send JSON directly from the browser so it can manage the trusted Origin header. Mutations have no automatic retry.
- For local development, copy `apps/web/.env.example` to `apps/web/.env.local`. The frontend runs at `http://localhost:3000` and the API at `http://localhost:3001`. Use the same hostname for both and configure the API's `FRONTEND_URL` to match the frontend origin.
- Production needs a same-origin HTTPS reverse proxy to NestJS for `/api/auth/*`, `/users/*`, `/conversations`, and `/conversations/*`. Set `NEXT_PUBLIC_API_URL` to the frontend HTTPS origin at build time and configure Better Auth and NestJS to trust that origin. Secure, HttpOnly, host-only session cookies belong to that host. JavaScript cannot read an HttpOnly cookie, but the browser can send it when the cookie rules allow. `AUTH_API_URL` can point to the internal NestJS origin for server reads. No proxy is configured by this change.

The feature functions send only the supported fields and validate the returned JSON before exposing it as a typed value. `ApiError` gives callers a stable kind and an HTTP status when available, without returning internal response text. Requests use a five-second deadline and can be cancelled with an AbortSignal. TanStack Query manages search, conversation lists, and profile and conversation mutations within the signed-in workspace. Sign-out clears the workspace cache. React Hooks hold input drafts and selections.

`GET /users/:id` requires a verified session and returns only `id`, `name`, `username`, and `image`. It accepts the same Better Auth IDs, CUIDs, and UUIDs as the conversation API. Invalid IDs return 400 and missing users return 404. Public profile pages load this endpoint on the server. Discover and the new-conversation picker share a client query keyed by the submitted search term and scoped to the signed-in workspace. Users can create or reuse a direct conversation from Discover, a public profile, or the participant picker. A successful response invalidates the signed-in workspace’s conversation list. The list can also refresh on window focus and does not update in real time. If a creation response times out, retrying the same participant uses the existing pair rather than creating a duplicate.

## Integration tests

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

### Direct conversation API

All three routes require a valid Better Auth session. Anonymous, invalid and
revoked sessions receive 401. The caller always comes from `session.user.id`.

| Request | Success | Other errors |
| --- | --- | --- |
| `POST /conversations/direct` | 201 created or 200 reused | 400 invalid body or self, 403 missing or untrusted Origin, 415 wrong media type, 404 missing participant, 409 inconsistent conversation |
| `GET /conversations` | 200 array, including `[]` | Invalid rows are omitted |
| `GET /conversations/:id` | 200 for a member | 400 invalid CUID, 404 missing conversation, 403 nonmember, 409 inconsistent conversation for a member |

Send the POST with `Origin` matching `FRONTEND_URL` and `Content-Type: application/json`.
The body accepts only the other user's ID. Supported IDs are case-sensitive
32-character alphanumeric Better Auth IDs, Prisma CUIDs (a lowercase `c`
followed by 24 lowercase letters or digits), and hyphenated UUIDs.

```json
{ "userId": "Ab12Cd34Ef56Gh78Ij90Kl12Mn34Op56" }
```

POST and single GET return one object. The list returns an array of the same
objects. The participant is always the other user's public profile.

```json
{
  "id": "cm12345678901234567890123",
  "createdAt": "2026-12-23T15:30:00.000Z",
  "updatedAt": "2026-12-23T15:30:00.000Z",
  "participant": {
    "id": "Ab12Cd34Ef56Gh78Ij90Kl12Mn34Op56",
    "name": "Jamie Lee",
    "username": "jamie",
    "image": null
  }
}
```

The service sorts both IDs in case-sensitive JavaScript string order and joins
them with `:`, which cannot occur in a supported ID. The unique index on this
internal key resolves simultaneous attempts in either direction. A Prisma
nested write commits the conversation and both memberships together. If a
participant disappears, the foreign key failure rolls back the entire write.
After a pair-key P2002 the service reads the winner outside the failed
transaction. Other unique violations are propagated.

The service checks membership, exactly two distinct users, and the canonical
key before returning data. POST also verifies the requested pair. Incomplete
rows (for example after user deletion) are never repaired on read or reuse.
Returning 403 separately from 404 reveals whether a guessed ID exists to
authenticated callers. Revisit using a uniform 404 if that disclosure becomes
unacceptable.

The list loads the caller's 50 most recent candidates with related profiles,
ordered by `updatedAt` descending and then `id` ascending. Invalid candidates
can shorten the result. Add cursor pagination over both ordering fields for
older conversations. Responses exclude internal keys, email, authentication
data, messages and unread counts.

Before production, rate-limit creation and lookups per user and IP, monitor
repeated denials and invariant failures without logging cookies or private
content, and define a cleanup policy for orphaned conversations.
