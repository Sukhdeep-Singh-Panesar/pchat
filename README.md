# PChat

PChat is a private messaging application and software engineering learning project. Authentication, profiles, user discovery, persistent one-to-one conversations, text message history, and real-time messaging are implemented.

## Architecture

- [Web frontend](apps/web) uses Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui, and Geist typography.
- [API](apps/api) uses NestJS and hosts the Better Auth endpoints under `/api/auth`. It also provides `GET /health`.
- PostgreSQL stores users, accounts, sessions, verification records, conversations, memberships, and messages. The API accesses PostgreSQL through Prisma.
- Docker Compose provides PostgreSQL and Redis for local development. Redis is reserved for future work.
- Socket.IO provides authenticated real-time message delivery between conversation participants.
- TanStack Query manages frontend server state, message history, and cache synchronization.

## Implemented

- **Public landing page** at `/` links to sign-in and registration. Its responsive product preview shows sample conversations exported from Figma.
- **Authentication screens** at `/login` and `/register` use the existing Better Auth client to call the NestJS API. The forms support password visibility, loading and error states, and password confirmation on registration.
- **Registration validation** requires a non-blank display name, a username containing only letters, numbers, or underscores, and a password of at least 12 characters. The API trims and lowercases usernames before storing them. PostgreSQL enforces username uniqueness. The password minimum applies to new registrations, so existing accounts can still sign in.
- **Server-side session verification** forwards the incoming Better Auth session cookie from Next.js to the API’s `get-session` endpoint. Verification bypasses the session cookie cache and uses uncached requests. The frontend keeps session tokens out of client component props.
- **Protected routes** redirect guests from `/chat` to `/login` and signed-in users from `/login` or `/register` to `/chat`. The protected chat workspace supports persisted direct conversations, discovery, and settings alongside real sign-out. When the API cannot verify a session, the guarded page shows a retry state.
- **Profiles and discovery** support saved display-name changes, authenticated user search, and public profile pages.
- **Responsive light and dark themes** use the Graphite & Emerald palette and support the system appearance setting.
- **Direct conversation API** creates or reuses a private pair and lets members list and retrieve conversations.
- **Messaging workspace** loads persisted message history, supports cursor-based older pages, and sends plain-text messages with idempotent retries. The composer supports Enter to send and Shift+Enter for a newline.
- **Conversation previews** show the latest persisted message and its timestamp; conversations remain ordered by activity. No unread counts or delivery indicators are shown.
- **Real-time messaging** delivers persisted messages to authenticated participants through Socket.IO, synchronizes conversation previews, prevents duplicate messages, and refreshes cached conversation data after reconnection.
- **Automated tests** include Jest unit tests, Jest and Supertest API integration tests, and Playwright browser tests for authentication, profiles, discovery, conversations, and messaging. The API and browser end-to-end suites use an isolated PostgreSQL instance.
- **Rate limiting** is enabled on the API: 120 requests/minute by default, with 5 for login and registration, 30 for user search, 20 for direct-conversation creation, and 60 for sending messages.
- **Production readiness** includes startup environment validation, Secure Better Auth cookies in production, a database-aware health check, a loopback-only API listener, trusted local reverse-proxy handling, bounded JSON bodies, and a Socket.IO handshake limit.
- **CI** runs locked backend and frontend installs, lint/type/build checks, backend tests against isolated PostgreSQL, Playwright, and production dependency audits.

## Planned

- Provision and configure AWS, Vercel, Neon, DNS/TLS, production secrets, and billing alerts.
- Verify same-origin authentication, Nginx routing, and Socket.IO upgrades on the deployed topology.
- Add operational alerts and complete a database backup/restore exercise.
- Review remaining development-only dependency advisories.

## Frontend API access

The shared REST client lives in `apps/web/src/lib/api`. Better Auth continues to handle sign-in, registration, sign-out, and session verification. Settings, Discover, public profiles, direct conversations, and message history and sending use the API.

- Server Components pass `serverRequest` to the feature read functions. It uses the optional server-only `AUTH_API_URL`, falling back to `NEXT_PUBLIC_API_URL`. It forwards only the incoming Better Auth session cookie, preserving the signed value. Requests are uncached and reject redirects.
- Client Components pass `browserRequest` to the same read functions. Browser requests use `NEXT_PUBLIC_API_URL` and `credentials: "include"`. The update and direct-conversation functions send JSON directly from the browser so it can manage the trusted Origin header. Mutations have no automatic retry.
- For local development, copy `apps/web/.env.example` to `apps/web/.env.local`. The frontend runs at `http://localhost:3000` and the API at `http://localhost:3001`. Use the same hostname for both and configure the API's `FRONTEND_URL` to match the frontend origin.

- In production, Nginx exposes a single HTTPS origin and sends pages to Vercel, and API and Socket.IO traffic directly to NestJS. Set `NEXT_PUBLIC_API_URL`, `AUTH_API_URL`, `BETTER_AUTH_URL`, and `FRONTEND_URL` to that public origin in their respective services. Better Auth issues Secure, HttpOnly, host-only session cookies on that host.

See the [production deployment guide](docs/deployment.md) for the Nginx and systemd templates, cookie flow, proxy headers, migrations, HTTPS/WSS, rollback, and provider costs. The cloud topology still requires deployment verification.

The feature functions send only the supported fields and validate returned JSON before exposing it as a typed value. `ApiError` gives callers a stable kind and an HTTP status when available, without returning internal response text. Requests use a five-second deadline and can be cancelled with an AbortSignal. TanStack Query manages search, conversation lists, message history and message mutations within the signed-in workspace. Conversation history uses the backend cursor through `useInfiniteQuery`; successful sends and socket events update the history cache and refresh the conversation list. Sign-out clears the workspace cache. React Hooks hold input drafts and selections.

`GET /users/:id` requires a verified session and returns only `id`, `name`, `username`, and `image`. It accepts the same Better Auth IDs, CUIDs, and UUIDs as the conversation API. Invalid IDs return 400 and missing users return 404. Public profile pages load this endpoint on the server. Discover and the new-conversation picker share a client query keyed by the submitted search term and scoped to the signed-in workspace. Users can create or reuse a direct conversation from Discover, a public profile, or the participant picker. A successful response invalidates the signed-in workspace’s conversation list. The list can also refresh on window focus, persisted message events, and socket reconnection. If a creation response times out, retrying the same participant uses the existing pair rather than creating a duplicate.

## Integration tests

From the repository root, start the dedicated PostgreSQL test container:

```sh
docker compose -p pchat-tests -f docker-compose.test.yml up -d --wait
(cd apps/api && node --require ./test/environment.cjs node_modules/prisma/build/index.js generate)
npm --prefix apps/api run lint
npm --prefix apps/api exec -- tsc --noEmit
npm --prefix apps/api test -- --runInBand
npm --prefix apps/api run test:db:migrate
npm --prefix apps/api run test:e2e
npm --prefix apps/web run lint
npm --prefix apps/web exec -- tsc --noEmit
npm --prefix apps/web run build
npx --prefix apps/web playwright install chromium
npm --prefix apps/web run test:e2e
```

The test container listens only on localhost port 55432 and uses temporary storage and test-only credentials. The API test bootstrap sets its own database URL before loading NestJS or Prisma. Both suites create uniquely named accounts, and the browser suite starts its own API and production web servers on ports 3201 and 3200. Its web build goes to `.next/e2e`. No development database URL or volume is used. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to use a locally installed Chromium-compatible browser.

Stop the test container with `docker compose -p pchat-tests -f docker-compose.test.yml stop`. Stopping it discards the temporary database. Start it and apply the existing migrations again for the next test run.

### User Profile API

| Method | Endpoint    | Authentication | Description                                  |
| ------ | ----------- | -------------- | -------------------------------------------- |
| GET    | `/users/me` | Required       | Retrieve the authenticated user's profile    |
| PATCH  | `/users/me` | Required       | Update the authenticated user's display name |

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

Search requests are currently limited to 30 per minute per request address.
Monitor repeated denials without recording search terms or cookies. The result
cap alone cannot stop repeated searches. If substring scans become slow,
measure query plans and evaluate PostgreSQL trigram indexes on both searchable
fields.

### Conversation database foundation

Each conversation has a unique `directKey`. Memberships join conversations to
users. The composite primary key prevents duplicate memberships, the index on
`userId` supports user-based lookups, and deleting either parent removes its
membership rows.

### Direct conversation API

All three routes require a valid Better Auth session. Anonymous, invalid and
revoked sessions receive 401. The caller always comes from `session.user.id`.

| Request                      | Success                   | Other errors                                                                                                                            |
| ---------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /conversations/direct` | 201 created or 200 reused | 400 invalid body or self, 403 missing or untrusted Origin, 415 wrong media type, 404 missing participant, 409 inconsistent conversation |
| `GET /conversations`         | 200 array, including `[]` | Invalid rows are omitted                                                                                                                |
| `GET /conversations/:id`     | 200 for a member          | 400 invalid CUID, 404 missing conversation, 403 nonmember, 409 inconsistent conversation for a member                                   |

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
  },
  "latestMessage": null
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

The list loads the caller's 50 most recent conversations with related profiles,
ordered by `updatedAt` descending and then `id` ascending. Each row includes at
most the latest message's sender ID, content, and creation time for its preview.
Responses exclude internal keys, email, authentication data, and unread counts.

Direct-conversation requests are currently limited to 20 per minute per
request address. Monitor repeated denials and invariant failures without
logging cookies or private content, and define a cleanup policy for orphaned
conversations before a public launch.

### Text message API

Both endpoints require a verified Better Auth session and membership in a
valid direct conversation. Malformed inputs return 400, missing or invalid
sessions return 401, nonmembers receive 403, missing conversations return 404,
and members of an inconsistent conversation receive 409.

**Send** with `POST /conversations/:id/messages`, using `Content-Type: application/json`
and an `Origin` matching `FRONTEND_URL`. The sender is derived from the session.
Send exactly these fields:

```json
{
  "content": "Hello!",
  "clientMessageId": "550e8400-e29b-41d4-a716-446655440000"
}
```

Content is trimmed and must contain 1–2,000 Unicode code points and no null
characters. Use the same UUID when retrying the same send. The first request
returns 201. A retry with identical trimmed content returns 200 and the same
message, while different content with the same UUID for that sender and
conversation returns 409. A new insert and conversation activity update
commit together. An older send or a duplicate retry does not rewind activity.

```json
{
  "id": "cm12345678901234567890124",
  "conversationId": "cm12345678901234567890123",
  "senderId": "Ab12Cd34Ef56Gh78Ij90Kl12Mn34Op56",
  "content": "Hello!",
  "createdAt": "2026-12-30T15:30:00.000Z"
}
```

**Read** with `GET /conversations/:id/messages`. The latest page contains up to
30 messages, oldest to newest within the page. Use
`?before=<nextCursor>` to load earlier messages. The cursor must identify a
message in the same conversation, and that message is excluded from the next
page. Ordering uses creation time and ID to break ties. When no earlier
messages remain, `nextCursor` is null. Empty history is
`{ "messages": [], "nextCursor": null }`.

Deleting a conversation cascades to its messages. Deleting a user cascades
to messages they sent, while messages from the other participant remain
until the conversation is deleted. An incomplete direct conversation is
still rejected by the membership and pair checks.

The API and web client store and render plain text. Message sends are limited to
60 requests per minute per request address. History reads use the default API
limit of 120 requests per minute. The in-memory limits are for the current
single backend instance and are not shared across multiple replicas.

## Real-Time Messaging

PChat uses Socket.IO for real-time message delivery.

- REST remains the only message submission mechanism.
- PostgreSQL remains the source of truth.
- New messages are broadcast after a successful database transaction.
- Idempotent retries do not broadcast duplicate events.
- Socket connections require valid Better Auth sessions and a trusted frontend origin.
- The server manages private user rooms.
- Sessions are revalidated before message delivery.
- Each mounted authenticated workspace maintains one socket connection.
- REST responses and socket events share the same message cache synchronization logic.
- Reconnection invalidates conversation queries to recover missed messages through REST.

### Socket Event

- Event: `message:created`
- Client transport: WebSocket
- Payload: `id`, `conversationId`, `senderId`, `content`, and `createdAt`

### Current Limitations

- Real-time delivery supports a single backend instance.
- Socket events are not guaranteed to be replayed.
- Revoked sessions are checked before message delivery rather than continuously while idle.
- Concurrent history requests and initial connection synchronization have limited automated coverage.
- Production WebSocket routing remains unverified.

## Post-MVP Roadmap

- Optimistic messaging.
- Advanced scrolling and interface improvements.
- Online presence and typing indicators.
- Read receipts and unread message counts.
- Message editing and deletion.
- Group conversations.
- File sharing.
- Voice and video calls.
- Password recovery and email verification.
- Redis-based horizontal scaling.
