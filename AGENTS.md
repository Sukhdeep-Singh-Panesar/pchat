PChat is a professional, responsive, real-time private messaging application and a software engineering learning project.

## Implemented Technology Stack

- Frontend: Next.js App Router, React, TypeScript.
- Styling: Tailwind CSS, shadcn/ui, Lucide React.
- State management: React Hooks for local state and TanStack Query for server state.
- Backend: NestJS using a Modular Monolith architecture.
- Database: PostgreSQL with Prisma ORM.
- Authentication: Better Auth.
- Communication: REST API and Socket.IO.
- Local infrastructure: Docker Compose for PostgreSQL. Redis is available in Compose and is reserved for future scaling.
- Backend testing: Jest and Supertest.
- End-to-end testing: Playwright.
- CI: GitHub Actions.
- Production: Vercel Hobby, Google Cloud Compute Engine (e2-micro, Ubuntu 24.04 LTS, Iowa), and Neon. The VM uses Nginx and systemd. DuckDNS provides DNS and Let's Encrypt certificates are managed by Certbot.

Use the [deployment guide](docs/deployment.md) for the public origin, routing, and operating procedures.

## Architecture

- Maintain the existing monorepo structure with apps/web and apps/api.
- Organize code by feature and responsibility.
- Keep controllers focused on HTTP request handling and services focused on business logic.
- Use DTOs for request validation.
- Use Prisma for database access.
- Use REST for message submission and Socket.IO for real-time delivery after successful database persistence.
- Use PostgreSQL as the persistent source of truth.
- Keep the production frontend, REST API, and Socket.IO on the same public origin. Nginx forwards pages to Vercel and sends API traffic and WebSocket upgrades directly to NestJS.
- Avoid unnecessary abstraction and overengineering.

## Database Design

The implemented Prisma models are User, Session, Account, Verification, Conversation, ConversationMember, and Message.

Prevent duplicate direct conversations using a deterministic unique participant-pair key. Prevent duplicate memberships with a composite primary key.

Verify Better Auth's actual schema requirements before applying migrations.

## Frontend Design

Follow the approved PChat Figma design:

[https://www.figma.com/design/DhV0oelg98l4kvOhwf7fCB/PChat?node-id=0-1](https://www.figma.com/design/DhV0oelg98l4kvOhwf7fCB/PChat?node-id=0-1)

Use Graphite & Emerald branding, light and dark themes, responsive layouts, Geist typography, semantic design tokens, and reusable shadcn/ui components.

Use React Hooks for local state, TanStack Query for server state, and Better Auth for authentication sessions.

Avoid duplicating server data across state management systems.

## Security

- Never expose passwords, credentials, session tokens, or secrets.
- Never commit environment files containing secrets.
- Authenticate protected endpoints.
- Verify conversation membership before reading or sending messages.
- Derive sender identity from the authenticated session.
- Validate and sanitize user input appropriately.
- Authenticate Socket.IO connections and authorize room access.
- Never expose private user emails through public profile endpoints.
- Never log private message content or authentication credentials.
- Do not perform destructive database operations without explicit approval.

## Coding Standards

- Write clean, readable, maintainable TypeScript.
- Avoid unnecessary use of any.
- Use descriptive variable and function names.
- Prefer small, reusable components and functions.
- Follow existing repository conventions.
- Avoid unrelated refactoring.
- Do not install unnecessary dependencies.
- Verify dependency compatibility before installation.
- Do not add features outside the requested scope.

## Implemented Features and Future Work

The deployed MVP includes authentication, user profiles and discovery, private one-to-one conversations, real-time text delivery, paginated message history, responsive layouts, and light, dark, and system themes.

Future work includes group conversations, file sharing, voice and video calls, typing indicators, online presence, read receipts, message editing and deletion, and Redis-based scaling. Consider Zustand, Vitest, and React Testing Library only if a future change requires them. They are not part of the current implementation.

## Learning and AI-Assisted Development

The developer is learning professional software engineering and must understand the implementation.

For implementation tasks:

1. Inspect relevant existing files.
2. Explain what needs to change and why.
3. Provide a concise implementation plan.
4. Work on one focused task at a time.
5. Explain important code and architectural decisions.
6. Allow the developer to implement important business logic independently when requested.
7. Run relevant lint, type-check, build, and automated tests. For frontend type checks, run `npx next typegen` before `npx tsc --noEmit`.
8. Report modified files, test results, limitations, and remaining issues.

Do not blindly generate an entire application.

## Git Workflow

- Review existing changes before modifying files.
- Preserve the developer's unrelated work.
- Never commit, push, reset, or force-push without explicit authorisation.
- Do not claim that tests passed unless they were actually executed successfully.
