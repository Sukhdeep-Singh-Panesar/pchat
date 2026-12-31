# PChat deployment guide

This guide prepares a single EC2 NestJS API, a Vercel Next.js frontend, and a
Neon PostgreSQL database. No resources are created by this repository. Confirm
current plan limits and billing in each provider before enabling anything.

## Services and domains

You need GitHub access, AWS, Vercel, Neon, and control of a public DNS name
such as `pchat.example.com`. Point that name to the EC2 Elastic IP. This name
is the link to share. Nginx serves as the public HTTPS entry point for the
Vercel frontend, NestJS API and Socket.IO. The generated Vercel hostname serves
as Nginx's upstream and does not need a separate paid domain.

Potential charges include EC2 compute and storage, Elastic IP use, network
egress, Neon compute/storage/egress, Vercel build/function/transfer usage, and
domain registration. Free tiers and prices change; check provider pricing and
usage alerts before creating resources.

## 1. Create the Neon database

Create a production database and save its PostgreSQL URL in a password manager.
Use a URL supplied by Neon with TLS, for example `sslmode=require`. Do not put
this URL in Git. The API startup check rejects production database URLs without
TLS.

For a first low-traffic deployment, the same TLS URL can be used for runtime and
migrations. If you later use Neon's pooled endpoint at runtime, use its direct
endpoint for `prisma migrate deploy`.

## 2. Prepare the EC2 host

Launch a small Ubuntu LTS instance in a region near the Neon database. Create a
restricted administrative SSH rule and allow inbound TCP 80 and 443. Do not
open port 3001 or PostgreSQL port 5432. The NestJS process binds to
`127.0.0.1:3001`; Nginx is the only public API listener. Allocate an Elastic IP
and create the API DNS record before requesting the TLS certificate.

Install a supported Node.js 24 release, Git, Nginx, and Certbot using their
official installation instructions. Create a restricted service account and
check out the reviewed branch:

```sh
sudo useradd --system --create-home --shell /usr/sbin/nologin pchat
sudo install -d -o pchat -g pchat /opt/pchat
sudo -u pchat git clone --branch feat/production-readiness https://github.com/YOUR_ACCOUNT/pchat.git /opt/pchat
cd /opt/pchat/apps/api
sudo -u pchat npm ci
```

Create the root-owned environment file. Replace the example values locally;
never put real values in a command history or commit them:

```sh
sudo install -o root -g pchat -m 0640 /dev/null /etc/pchat-api.env
sudoedit /etc/pchat-api.env
```

Set these API-only values in `/etc/pchat-api.env`:

```dotenv
NODE_ENV=production
API_HOST=127.0.0.1
PORT=3001
DATABASE_URL=postgresql://...Neon-provided-TLS-URL...
BETTER_AUTH_SECRET=REPLACE_WITH_GENERATED_SECRET
BETTER_AUTH_URL=https://pchat.example.com
FRONTEND_URL=https://pchat.example.com
```

Generate a secret with `openssl rand -hex 32`; do not paste its output into a
terminal command or repository file. Use the exact final frontend origin in
`FRONTEND_URL`, without a path or trailing slash. Production startup rejects
non-HTTPS origins, a non-loopback API bind address, invalid ports, short auth
secrets, and non-TLS PostgreSQL URLs.

## 3. Apply migrations and install the service

Generate the ignored Prisma client explicitly, build the API, and apply
migrations before starting the new application version. Prisma uses
`migrate deploy`, which applies pending committed migrations and does not reset
the database:

```sh
cd /opt/pchat/apps/api
sudo -u pchat bash -c 'set -a; . /etc/pchat-api.env; set +a; npm exec -- prisma generate'
sudo -u pchat npm run build
sudo -u pchat bash -c 'set -a; . /etc/pchat-api.env; set +a; npm run db:migrate:deploy'
```

Quote values containing shell-special characters in the protected environment
file. Do not print the file or put its values in shell command arguments. Do
not use `prisma db push`, `migrate reset`, or a production rollback migration.

Copy and enable the service template, adjusting the Node executable path if
`command -v node` is not `/usr/bin/node`:

```sh
sudo install -o root -g root -m 0644 /opt/pchat/deploy/systemd/pchat-api.service.example /etc/systemd/system/pchat-api.service
sudo systemctl daemon-reload
sudo systemctl enable --now pchat-api
sudo systemctl status pchat-api
```

## 4. Build the Vercel frontend

Import the Git repository into Vercel and set the project root to `apps/web`.
Use Node.js 24 and configure `npm ci` as the install command. Set these
Production variables and build the frontend before starting Nginx:

| Variable              | Value                       |
| --------------------- | --------------------------- |
| `NEXT_PUBLIC_API_URL` | `https://pchat.example.com` |
| `AUTH_API_URL`        | `https://pchat.example.com` |

Record the stable Vercel production hostname (for example, `your-project.vercel.app`).
Nginx must be able to reach that hostname without an interactive deployment
protection prompt. Keep preview deployments separate from production settings.

## 5. Configure Nginx TLS and WebSocket proxying

For the first certificate, stop Nginx and let Certbot answer the HTTP challenge:

```sh
sudo systemctl stop nginx
sudo certbot certonly --standalone -d pchat.example.com
```

Install the example configuration, then edit the installed copy to set both
hostnames and the certificate paths:

```sh
sudo install -d -m 0755 /var/www/pchat-acme
sudo install -o root -g root -m 0644 /opt/pchat/deploy/nginx/pchat-api.conf.example /etc/nginx/sites-available/pchat-api
sudoedit /etc/nginx/sites-available/pchat-api
sudo ln -s /etc/nginx/sites-available/pchat-api /etc/nginx/sites-enabled/pchat-api
sudo nginx -t
sudo systemctl enable --now nginx
sudo certbot reconfigure --cert-name pchat.example.com --webroot --webroot-path /var/www/pchat-acme
sudo certbot renew --dry-run
```

Use Certbot 2.3 or later for `reconfigure`. Install a deploy hook to reload
Nginx after renewals:

```sh
printf '#!/bin/sh\nsystemctl reload nginx\n' | sudo tee /etc/letsencrypt/renewal-hooks/deploy/pchat-nginx >/dev/null
sudo chmod 0755 /etc/letsencrypt/renewal-hooks/deploy/pchat-nginx
```

Nginx routes `/api/auth`, `/users`, `/conversations`, `/socket.io` and their
subpaths, plus `/health`, to the loopback NestJS listener. Socket.IO upgrades
go through Nginx directly to NestJS. Pages and static assets go to Vercel over
verified HTTPS. The browser sees one origin throughout. See the
[Nginx WebSocket proxy documentation](https://nginx.org/en/docs/http/websocket.html).

Better Auth issues Secure, HttpOnly, host-only cookies on the public
hostname. The browser sends them with API calls, protected page requests, and
WebSocket handshakes. Next.js renders protected pages on Vercel and forwards
only the signed session cookie back to NestJS using `AUTH_API_URL`. HTTP
mutation checks and the WebSocket handshake check enforce the exact public
frontend Origin.

Nginx replaces forwarded IP headers with its peer address. Browser API
requests and socket handshakes reach Nginx directly, so their limits use the
client's network address. Vercel's server-side API reads may share a limit
bucket when they use the same egress address. Keep EC2 port 3001 private and
review the forwarding rules before adding a CDN or load balancer.

## 6. Verify the deployment

Check the API readiness endpoint. It includes a database probe and returns
503 when PostgreSQL is unavailable:

```sh
curl --fail --show-error https://pchat.example.com/health
```

Then open the public PChat URL and verify registration, sign-in, refresh, sign-out,
profile update, discovery, conversation creation, message history, sending,
and real-time delivery between two disposable accounts. Confirm the browser
uses HTTPS, receives a `101 Switching Protocols` response on the WSS connection,
and receives a Secure, HttpOnly session cookie. Check `sudo journalctl -u pchat-api -n 100` and
Nginx logs without copying request cookies or private message content into
tickets or chat.

## 7. Roll back safely

For an application-only failure, deploy the last known-good commit, then
reinstall and build it before restarting the service:

```sh
cd /opt/pchat
sudo -u pchat git checkout --detach KNOWN_GOOD_COMMIT
cd apps/api
sudo -u pchat npm ci
sudo -u pchat bash -c 'set -a; . /etc/pchat-api.env; set +a; npm exec -- prisma generate'
sudo -u pchat npm run build
sudo systemctl restart pchat-api
```

Restore the frontend to its previous Vercel deployment from the Vercel
dashboard. Do not reverse schema migrations automatically. Before any future
destructive or incompatible schema change, take a Neon backup/branch and plan
an application-compatible forward repair. The current migrations are additive,
but production data and recovery have not yet been exercised.

## Remaining operational work

- Configure real provider accounts, environment values, DNS, certificates, and
  billing alerts.
- Verify WebSocket upgrades, cookie behavior, Neon TLS, rate-limit behavior,
  and rollback on the deployed topology.
- Add monitoring/alerting and a documented backup restore exercise.
- Review development-only npm audit findings separately from production
  dependencies.
- CI checks code but does not deploy automatically.
