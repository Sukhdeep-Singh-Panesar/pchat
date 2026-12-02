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

- User authentication and pr4++otected API access.
- One-to-one conversations and persistent message history.
- Real-time messaging over WebSockets.
- Responsive chat interface for desktop and mobile.
