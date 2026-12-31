# PChat API

NestJS modular monolith for PChat authentication, users, direct conversations,
messages, and Socket.IO delivery. PostgreSQL access uses Prisma and the
Better Auth integration protects routes by default.

## Local setup

Copy `.env.example` to `.env`, set a PostgreSQL `DATABASE_URL`, and generate an
auth secret with `openssl rand -hex 32`. The default listener is
`127.0.0.1:3001`; local browser access through `localhost` works without
exposing the API on other network interfaces.

```sh
npm ci
npx prisma generate
npx prisma migrate deploy
npm run start:dev
```

## Checks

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

`GET /health` is a readiness check and returns 503 if PostgreSQL cannot answer.
Production startup validates required origins, secret length, PostgreSQL TLS,
port, and a loopback-only listener. For production environment values,
reverse-proxy configuration, safe migration, and rollback steps, see
[`docs/deployment.md`](../../docs/deployment.md).
