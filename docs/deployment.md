# PChat production deployment

Public application: **[pchat-live.duckdns.org](https://pchat-live.duckdns.org)**

PChat runs on Vercel Hobby, a Google Cloud Compute Engine e2-micro VM with Ubuntu 24.04 LTS in Iowa (`us-central1`), and Neon PostgreSQL. Nginx is the public entry point, systemd manages NestJS, and Let's Encrypt issues the certificate managed by Certbot. DuckDNS points the public hostname to the VM. GitHub Actions runs verification independently of the deployment.

The commands below are for a new installation or an approved maintenance window. Use your own project, VM and upstream values on the host. Keep cloud identifiers, database connection strings, tokens, and environment file contents out of Git and shared logs.

## Single-origin request flow

Nginx terminates TLS for the DuckDNS hostname and splits requests by path:

| Traffic                                                                | Upstream                                                     |
| ---------------------------------------------------------------------- | ------------------------------------------------------------ |
| Pages and static assets                                                | Vercel over verified HTTPS                                   |
| `/api/auth`, `/users`, `/conversations`, their subpaths, and `/health` | NestJS on `127.0.0.1:3001`                                   |
| `/socket.io/`                                                          | The same NestJS service, using an HTTP/1.1 WebSocket upgrade |

The browser uses the same hostname for each request, so Better Auth's Secure, HttpOnly, host-only session cookie can accompany page loads, REST calls, and the WebSocket handshake. When Next.js renders a protected page on Vercel, it forwards only the signed session cookie to the API through `AUTH_API_URL`. The backend checks the exact frontend origin for protected mutations and socket handshakes.

Nginx passes the WebSocket upgrade directly to the NestJS process that owns Socket.IO connections and private user rooms. Vercel serves the web application and is outside the WebSocket path. Nginx replaces forwarded IP headers with the immediate peer's address. Browser traffic reaches Nginx directly, while server-side reads from Vercel can share a rate-limit bucket when they use the same egress address. Review this trust boundary before adding an intermediary. See the [Nginx WebSocket proxy documentation](https://nginx.org/en/docs/http/websocket.html).

## 1. Configure Compute Engine, IAP, and DNS

1. In Google Cloud, create an **e2-micro** Linux VM with **Ubuntu 24.04 LTS** in an Iowa (`us-central1`) zone. Use a target network tag such as `pchat-web` so the firewall rules apply to this VM.
2. Reserve a **regional static external IPv4 address** in the VM's region and attach it to the VM. Set the DuckDNS record to that address in the DuckDNS dashboard. Confirm the public hostname resolves to the assigned address before requesting a certificate. With a static address there is no need for a periodic DNS update job.
3. Enable IAP TCP forwarding and OS Login. Grant trusted administrators the [IAP tunnel and OS Login permissions](https://docs.cloud.google.com/iap/docs/using-tcp-forwarding) they need. Scope the IAP grant to the VM where possible.

| Ingress     | Source            | Purpose                                       |
| ----------- | ----------------- | --------------------------------------------- |
| TCP 22      | `35.235.240.0/20` | IAP TCP forwarding for SSH                    |
| TCP 80, 443 | `0.0.0.0/0`       | HTTP redirect, ACME challenges, HTTPS and WSS |

Apply both rules to the VM's network tag. Review the effective firewall policy for broader SSH allowances such as `default-allow-ssh`. Test IAP access before removing any direct SSH rule that applies to this VM. Keep ports 3001 and 5432 closed to ingress.

```sh
gcloud compute ssh VM_NAME --project=PROJECT_ID --zone=VM_ZONE --tunnel-through-iap
```

See [Google Cloud's static IP guide](https://docs.cloud.google.com/compute/docs/ip-addresses/configure-static-external-ip-address) and the [DuckDNS dashboard](https://www.duckdns.org/).

## 2. Install the runtime and create the service user

Install Git, Nginx, Certbot, and the system CA certificates on the VM:

```sh
sudo apt update
sudo apt install git nginx certbot ca-certificates
```

Install **Node.js 24 LTS** system-wide so both the deployment commands and systemd can use it. For example, download the Linux x64 binary archive and its checksum manifest from the [official Node.js downloads](https://nodejs.org/en/download). Verify the archive against the release checksum before extracting it. If using the archive, replace `NODE_ARCHIVE.tar.xz` with its filename:

```sh
sudo install -d -m 0755 /opt/node24
sudo tar -xJf NODE_ARCHIVE.tar.xz -C /opt/node24 --strip-components=1 --no-same-owner
sudo ln -s /opt/node24/bin/node /usr/local/bin/node
sudo ln -s /opt/node24/bin/npm /usr/local/bin/npm
sudo ln -s /opt/node24/bin/npx /usr/local/bin/npx
node --version
npm --version
```

On a new VM, create a dedicated non-login Linux user and check out the reviewed release. Use GitHub access appropriate for the repository and avoid putting a token in a clone URL.

```sh
sudo useradd --system --user-group --create-home --shell /usr/sbin/nologin pchat
sudo install -d -o pchat -g pchat /opt/pchat
sudo -u pchat git clone https://github.com/Sukhdeep-Singh-Panesar/pchat.git /opt/pchat
sudo -u pchat git -C /opt/pchat switch --detach RELEASE_COMMIT
```

## 3. Configure Neon and the API environment

Create a production database in Neon. Use a TLS connection setting (`sslmode=require` or stronger) and keep the connection string in the VM's protected environment file. A direct Neon endpoint can serve both runtime and migrations for this small deployment. If runtime later uses the pooled endpoint, run migrations using the direct endpoint with its own protected environment configuration. See [Neon's Prisma guide](https://neon.com/docs/guides/prisma).

For a new installation, create the environment file as root. For updates, edit the existing file without recreating it.

```sh
sudo install -o root -g pchat -m 0640 /dev/null /etc/pchat-api.env
sudoedit /etc/pchat-api.env
```

| API variable         | Value or purpose                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------- |
| `NODE_ENV`           | `production`                                                                                      |
| `API_HOST`           | `127.0.0.1`                                                                                       |
| `PORT`               | `3001`                                                                                            |
| `DATABASE_URL`       | TLS-enabled Neon connection string, stored privately on the VM                                    |
| `BETTER_AUTH_SECRET` | Stable random secret of at least 32 characters. Generate it privately with `openssl rand -hex 32` |
| `BETTER_AUTH_URL`    | `https://pchat-live.duckdns.org`                                                                  |
| `FRONTEND_URL`       | `https://pchat-live.duckdns.org`                                                                  |

Use the exact public HTTPS origin without a path or trailing slash. Keep the production database URL and auth secret on the API host. Never put them in Vercel's public environment variables.

## 4. Build and install the API service

Install from the lockfile with development dependencies available for the build. Generate Prisma Client explicitly and apply committed migrations with `prisma migrate deploy`. The helper below loads the protected environment through systemd so values do not appear in command arguments.

```sh
api_task() {
  sudo systemd-run --wait --pipe --collect \
    --property=User=pchat --property=WorkingDirectory=/opt/pchat/apps/api \
    --property=EnvironmentFile=/etc/pchat-api.env "$@"
}

api_task /usr/local/bin/npm ci --include=dev
api_task /usr/local/bin/npm exec -- prisma generate
api_task /usr/local/bin/npm run build
api_task /usr/local/bin/npm run db:migrate:deploy
```

Use the actual npm path from your Node installation. Apply migrations before starting the new API version. Do not use `prisma migrate reset` or `prisma db push` against production.

Install the [systemd template](../deploy/systemd/pchat-api.service.example), then edit `ExecStart` if Node is installed outside `/usr/bin/node` (the archive example uses `/usr/local/bin/node`). The unit runs as `pchat`, loads `/etc/pchat-api.env`, and restarts the service after a failure.

```sh
sudo install -m 0644 /opt/pchat/deploy/systemd/pchat-api.service.example /etc/systemd/system/pchat-api.service
sudoedit /etc/systemd/system/pchat-api.service
sudo systemctl daemon-reload
sudo systemctl enable --now pchat-api
curl --fail --show-error http://127.0.0.1:3001/health
```

## 5. Deploy the frontend on Vercel Hobby

Import the repository, select the Next.js framework preset, set the project root to `apps/web`, select Node.js 24, and use `npm ci` for installation. Set these variables for the production build:

| Vercel variable       | Value                            |
| --------------------- | -------------------------------- |
| `NEXT_PUBLIC_API_URL` | `https://pchat-live.duckdns.org` |
| `AUTH_API_URL`        | `https://pchat-live.duckdns.org` |

`NEXT_PUBLIC_API_URL` is embedded at build time and used by both the browser REST client and Socket.IO. `AUTH_API_URL` is read on the Next.js server. Rebuild after changing the public URL. Use the stable Vercel production hostname as the Nginx upstream. It must be reachable from Nginx without an interactive deployment protection prompt. Keep previews separate from production settings.

## 6. Install HTTPS and configure Nginx

On a new host, check that DuckDNS points to the VM and public TCP 80 is reachable. Obtain the first certificate with Certbot's standalone HTTP challenge while Nginx is stopped. On an existing deployment, keep Nginx running and use the renewal flow below.

```sh
sudo systemctl stop nginx
sudo certbot certonly --standalone -d pchat-live.duckdns.org
sudo certbot certificates
```

Install the [Nginx template](../deploy/nginx/pchat-api.conf.example). Replace `pchat.example.com` with the DuckDNS hostname in the virtual host, redirect and host check. Set the actual certificate paths reported by Certbot. Replace both instances of `your-project.vercel.app` with the Vercel production hostname. Keep the upstream TLS verification, forwarded header replacement, and the `Upgrade` and `Connection` settings for Socket.IO.

```sh
sudo install -d -m 0755 /var/www/pchat-acme
sudo install -m 0644 /opt/pchat/deploy/nginx/pchat-api.conf.example /etc/nginx/sites-available/pchat-api
sudoedit /etc/nginx/sites-available/pchat-api
sudo ln -s /etc/nginx/sites-available/pchat-api /etc/nginx/sites-enabled/pchat-api
sudo nginx -t
sudo systemctl enable --now nginx
```

The template already serves `/.well-known/acme-challenge/` on TCP 80. For future renewals, use Certbot 2.3 or later to switch the certificate to the webroot authenticator if it still uses standalone. Substitute the certificate name from `certbot certificates` if it differs. Verify that the renewal timer is active and test the reload hook using Certbot's staging service.

```sh
sudo certbot reconfigure --cert-name pchat-live.duckdns.org --webroot --webroot-path /var/www/pchat-acme
printf '#!/bin/sh\nsystemctl reload nginx\n' | sudo tee /etc/letsencrypt/renewal-hooks/deploy/pchat-nginx >/dev/null
sudo chmod 0755 /etc/letsencrypt/renewal-hooks/deploy/pchat-nginx
systemctl list-timers --all certbot.timer
sudo certbot renew --dry-run --run-deploy-hooks
```

These are verification commands. A successful production renewal has yet to be verified. See the [Certbot renewal documentation](https://eff-certbot.readthedocs.io/en/stable/using.html#renewing-certificates).

## 7. Verify and operate

```sh
curl --fail --show-error https://pchat-live.duckdns.org/health
sudo systemctl status pchat-api nginx
sudo journalctl -u pchat-api -n 100 --no-pager
sudo tail -n 50 /var/log/nginx/error.log
```

`/health` returns HTTP 200 when PostgreSQL responds and 503 when the database cannot answer. Use two disposable accounts for a browser smoke test. Check registration, sign-in, protected pages after refresh, discovery, message history, live delivery across browsers, and sign-out. In DevTools, confirm the WebSocket receives `101 Switching Protocols` and the session cookie has Secure and HttpOnly flags. Keep cookie values, private messages and sensitive log entries out of screenshots and issue reports.

Previous verification passed **75 backend unit**, **96 backend integration**, and **30 Playwright browser** tests (**201 total**), GitHub Actions CI, production migrations, and manual browser smoke tests.

## 8. Updates, rollback, and backups

- **Update.** Review CI results, record the current Git commit and Vercel deployment privately, and confirm the Neon recovery window before any schema change. Fetch and check out the reviewed release, repeat the lockfile install, generation, build, and migration steps, then run `sudo systemctl restart pchat-api`. Deploy the corresponding frontend revision in Vercel. Schedule API changes that can interrupt existing requests or socket connections during a maintenance window. If Nginx config changes, run `sudo nginx -t` before reloading it. Repeat the health and browser smoke checks.
- **Roll back.** Restore the previous compatible Vercel deployment in the dashboard. On the VM, check out the recorded known-good commit, reinstall and rebuild, then restart the API. Verify compatibility with the current database schema first. Keep applied migrations in place. Use a forward repair or a separately approved recovery plan for incompatible schema changes.
- **Back up.** Check Neon's backup and point-in-time recovery options for the active plan. Before risky changes, take an appropriate backup and record the restore point. Test restoration in an isolated database or branch and validate it before considering a production cutover. Keep host backups and any environment exports encrypted and access restricted.

Certificate renewal, database backup restoration, and production rollback remain unverified.

## Billing and capacity

Set billing alerts and review usage in all three providers. The e2-micro can qualify for Google Cloud Free Tier within its limits. Static external IPv4, disk, snapshots, and egress may still incur charges. Since Nginx forwards frontend traffic, account for both VM egress and Vercel usage. Monitor Neon compute, storage, and recovery retention. Vercel Hobby is for personal or non-commercial use. Limits and pricing can change. See [Compute Engine pricing](https://cloud.google.com/products/compute), [Google Cloud network pricing](https://cloud.google.com/vpc/network-pricing), and [Vercel Hobby limits](https://vercel.com/docs/plans/hobby).
