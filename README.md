# PChat

[![GitHub Actions CI](https://github.com/Sukhdeep-Singh-Panesar/pchat/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Sukhdeep-Singh-Panesar/pchat/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Live Demo](https://img.shields.io/badge/Live-Demo-10b981)](https://pchat-live.duckdns.org)

PChat is a deployed full-stack messaging app for private, one-to-one conversations. It combines a responsive chat workspace with persistent message history, authenticated real-time delivery, and a production deployment across Vercel, Google Cloud, and Neon.

**[Open the live demo](https://pchat-live.duckdns.org)** · [API reference](apps/api/README.md#api-reference) · [Deployment guide](docs/deployment.md)

## Features

- Better Auth registration, sign-in, sign-out, and server-verified sessions for protected pages.
- Profile settings and authenticated discovery by username or display name.
- Private direct conversations with persisted text messages, conversation previews, and paginated history.
- Socket.IO delivery after persistence, safe retries for message sends, and REST refresh on reconnect.
- Responsive desktop and mobile layouts with light, dark, and system themes.

## Screenshots

### Landing Page

![PChat Landing Page](docs/screenshots/landing.webp)

### Real-Time Messaging

![PChat Dark Mode](docs/screenshots/chat-dark.webp)

### Light Mode

![PChat Light Mode](docs/screenshots/chat-light.webp)

### Authentication

![PChat Sign In](docs/screenshots/sign-in.webp)

## Architecture

```mermaid
flowchart LR
    Browser["Browser"]
    Proxy["Nginx · Google Compute Engine"]
    Web["Next.js · Vercel Hobby"]
    API["NestJS + Better Auth + Socket.IO · systemd"]
    DB[("Neon PostgreSQL")]

    Browser -->|"HTTPS / WSS · pchat-live.duckdns.org"| Proxy
    Proxy -->|"Pages and assets · HTTPS"| Web
    Proxy -->|"REST and WebSocket upgrades · loopback"| API
    Web -->|"Server-side reads via public HTTPS origin"| Proxy
    API -->|"Prisma · TLS"| DB
```

Nginx gives the browser one public origin for pages, API calls, and WebSockets. The same host-only session cookie works for all three. Nginx forwards WebSocket upgrades directly to NestJS, where Socket.IO validates the session and manages the connection. Page requests go to Vercel. See the [deployment guide](docs/deployment.md#single-origin-request-flow) for the full request flow.

| Layer                          | Technology                                                                                                                |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| [Frontend](apps/web/README.md) | Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query                                            |
| [Backend](apps/api/README.md)  | NestJS modular monolith, Better Auth, REST, Socket.IO                                                                     |
| Data                           | Neon PostgreSQL and Prisma                                                                                                |
| Production                     | Vercel Hobby, Google Compute Engine e2-micro (Ubuntu 24.04 LTS, Iowa), Nginx, systemd, DuckDNS, Let's Encrypt and Certbot |
| Development and CI             | Docker Compose, Jest, Supertest, Playwright, GitHub Actions                                                               |

## Local development

Use Node.js 24, npm, and Docker with Compose. From the repository root:

```sh
docker compose up -d postgres
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

In the API environment file, set `DATABASE_URL` for the local PostgreSQL service in [Docker Compose](docker-compose.yml) and generate `BETTER_AUTH_SECRET` with `openssl rand -hex 32`. Keep `BETTER_AUTH_URL` at `http://localhost:3001` and `FRONTEND_URL` at `http://localhost:3000`. The frontend example already targets the local API.

Run these in separate terminals from the repository root:

```sh
# API
cd apps/api
npm ci
npx prisma generate
npx prisma migrate deploy
npm run start:dev
```

```sh
# Web
cd apps/web
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The local API is at [localhost:3001](http://localhost:3001).

## Testing and verification

The previous successful verification recorded **201 automated tests**: **75** backend unit, **96** backend integration, and **30** Playwright browser tests. GitHub Actions CI passed. Production migrations and manual browser smoke tests also passed.

From the repository root, start isolated PostgreSQL and check the backend:

```sh
docker compose -p pchat-tests -f docker-compose.test.yml up -d --wait
(
  cd apps/api
  node --require ./test/environment.cjs node_modules/prisma/build/index.js generate
  npm run lint
  npx tsc --noEmit
  npm run build
  npm test -- --runInBand
  npm run test:db:migrate
  npm run test:e2e
)
```

Then check the frontend, generating Next.js route types before TypeScript:

```sh
(
  cd apps/web
  npm run lint
  npx next typegen
  npx tsc --noEmit
  npm run build
  npx playwright install chromium
  npm run test:e2e
)
docker compose -p pchat-tests -f docker-compose.test.yml stop
```

Install dependencies in both apps first. Browser tests start their own frontend and API on ports 3200 and 3201. Both end-to-end suites use the temporary PostgreSQL instance on port 55432. Stopping the test container discards its temporary data.

## Security and limitations

- Protected API routes and socket connections verify Better Auth sessions. Membership checks restrict access to private conversations and messages.
- Production uses HTTPS/WSS, Secure and HttpOnly cookies, trusted-origin checks for mutations and socket handshakes, and non-cacheable API responses. Nginx replaces forwarded IP headers, and NestJS listens on loopback.
- Rate limits and payload limits protect the API and socket handshakes. The in-memory rate limits and socket rooms are scoped to one backend instance.
- PostgreSQL stores the durable message history. Socket events have no replay guarantee, so the client refreshes from REST on reconnect.
- The current scope is one-to-one text. Group chat, attachments, presence, read receipts, and end-to-end encryption are outside the current scope. Initial certificate provisioning is complete, though automated renewal, backup restoration, and production rollback procedures remain unverified.


## Author

**Sukhdeep Singh Panesar**

Applied Computer Science student at the University of Winnipeg,
interested in full-stack development, backend engineering,
cloud infrastructure, and artificial intelligence.

- [Portfolio](https://sukhdeep-portfolio-lyart.vercel.app/)
- [GitHub](https://github.com/Sukhdeep-Singh-Panesar)
- [LinkedIn](https://www.linkedin.com/in/sukhdeep-singh-panesar)
- [Email](mailto:sukhdeep.singh.panesar@outlook.com)

## License

This project is licensed under the MIT License.
See the [LICENSE](LICENSE) file for details.

---

Developed and maintained by
[Sukhdeep Singh Panesar](https://github.com/Sukhdeep-Singh-Panesar).
