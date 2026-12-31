# PChat API

NestJS modular monolith for PChat authentication, users, direct conversations,
messages, and Socket.IO delivery. PostgreSQL access uses Prisma and the
Better Auth integration protects routes by default.

## Local setup

Run the commands below from `apps/api`. Follow the [root setup guide](../../README.md#local-development)
to start PostgreSQL, copy `.env.example` to `.env`, and set a local
`DATABASE_URL`. Generate an auth secret with `openssl rand -hex 32`.
The default listener is `127.0.0.1:3001`, accessible locally via `localhost`.

```sh
npm ci
npx prisma generate
npx prisma migrate deploy
npm run start:dev
```

## Checks

On a fresh checkout, run `npm ci`, then generate Prisma Client with the isolated test environment:

```sh
node --require ./test/environment.cjs node_modules/prisma/build/index.js generate
```

```sh
npm run lint
npx tsc --noEmit
npm run build
npm test -- --runInBand
docker compose -p pchat-tests -f ../../docker-compose.test.yml up -d --wait
npm run test:db:migrate
npm run test:e2e
```

The test environment uses only the isolated `pchat_test` database at
`127.0.0.1:55432`; it does not reset the development database.

## Production

NestJS runs as a non-root systemd service on Google Cloud Compute Engine
(e2-micro, Ubuntu 24.04 LTS, Iowa). Nginx serves the public
[application origin](https://pchat-live.duckdns.org) and sends REST and
Socket.IO traffic to the API on loopback. The database is Neon PostgreSQL
over TLS. See the [deployment guide](../../docs/deployment.md) for environment
settings, migrations, firewall rules, and operations.

`GET /health` returns HTTP 200 with service and database status when the API
is ready, or HTTP 503 when PostgreSQL cannot answer. Startup validates the
HTTPS origins, secret length, database TLS settings, port, and loopback
listener.

## API reference

Better Auth serves session and authentication routes under `/api/auth`.
Protected endpoints derive identity from the verified session.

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

`GET /users/:id` returns the same four public fields for the requested
profile and also requires authentication. The route accepts the same
Better Auth IDs, CUIDs, and UUIDs as the direct conversation API. Invalid IDs
return 400 and missing users return 404.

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
conversations as part of ongoing maintenance.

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

### Real-time messaging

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

#### Socket event

- Event: `message:created`
- Client transport: WebSocket
- Payload: `id`, `conversationId`, `senderId`, `content`, and `createdAt`
