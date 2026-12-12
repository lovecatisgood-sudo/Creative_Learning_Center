# Deployment — SCCC Management System

Target: **Hostinger Node.js Web App** or **Hostinger VPS** (Ubuntu 22.04+,
Node 22). This is one bundled Next.js app for the public website, signup flow,
and admin dashboard.

Owner checklist before you start (PRD §9): Neon `DATABASE_URL`, PromptPay ID,
bank name/account, Terms & Privacy URLs, admin email + password, a domain or
subdomain pointing at the VPS IP.

Route map for `https://creative.siamesecat.cafe`:

| URL | Purpose |
|---|---|
| `/` | New static main website from `public/main-site/index.html` |
| `/inside`, `/little-explorer-program`, `/membership`, `/dinner`, `/faq`, `/first-visit` | Static website detail pages |
| `/creative` | Previous Creative Club landing page |
| `/blog`, `/blog/[slug]` | Thai blog index and published articles |
| `/EN/blog`, `/EN/blog/[slug]` | English blog index and published articles |
| `/signup` | Siamese Cat Member signup / registration app |
| `/member` | Customer package, usage, receipt, and profile portal |
| `/admin` | Staff admin dashboard |
| `/terms`, `/privacy` | App legal pages |

---

## 1. Neon Postgres

1. Create a project at <https://neon.tech> → copy the **pooled** connection
   string (host contains `-pooler`), e.g.
   `postgresql://user:pass@ep-xxx-pooler.ap-southeast-1.aws.neon.tech/sccc?sslmode=require`.
2. Keep it for `DATABASE_URL` below. (Singapore `ap-southeast-1` is closest to
   Bangkok.)

## 2. Server prerequisites

```bash
# as a sudo user on the VPS
sudo apt update && sudo apt install -y curl git nginx
# Node 22 (NodeSource; required by the Capacitor 8 toolchain)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
# pnpm + pm2
sudo corepack enable && corepack prepare pnpm@latest --activate
sudo npm install -g pm2
```

## 3. Get the code & install

```bash
sudo mkdir -p /var/www && sudo chown $USER:$USER /var/www
cd /var/www
git clone <your-repo-url> sccc && cd sccc   # or rsync the project up
pnpm install --frozen-lockfile
```

## 4. Environment

```bash
cp .env.example .env
nano .env
```

Fill in every value. Generate separate admin and member session secrets:

```bash
# ADMIN_PASSWORD_HASH — bcrypt hash of the admin password
pnpm create-admin admin@yourshop.com 'your-strong-password'   # prints the hash + upserts the admin row
# SESSION_SECRET — admin session secret
openssl rand -base64 48
# MEMBER_SESSION_SECRET — distinct member session secret; never reuse SESSION_SECRET
openssl rand -base64 48
```

Generate a separate key for automated blog publishing and add it as
`BLOG_PUBLISH_API_KEY` in Hostinger's environment variables:

```bash
openssl rand -hex 32
```

Set `APP_ORIGIN=https://creative.siamesecat.cafe` exactly to the public HTTPS
origin. Configure SMTP before enabling email binding/sign-in, and set explicit
`TERMS_VERSION` and `PRIVACY_VERSION` values matching the published policies.

Do not reuse the admin password or either session secret. The blog API guide is in
`docs/blog-publishing-api.md`.

Set `UPLOAD_DIR=/var/sccc/uploads` and create it:

```bash
sudo mkdir -p /var/sccc/uploads && sudo chown $USER:$USER /var/sccc/uploads
```

## 5. Initialize a new, empty database

```bash
pnpm db:migrate   # creates tables and initializes an empty product catalogue
```

On existing installations, compare the migration history with the schema
and rehearse pending steps on an isolated database before release. The startup
fallback and migration 0007 can both initialize the member types. They
require the same labels in the same order. If a definition differs, stop
and investigate before retrying. Never remove an existing type or mark a
migration as applied by hand. Run `node scripts/check-member-migration.mjs`
with `MEMBER_TEST_DATABASE=1` and `DATABASE_URL` set to an empty local
PostgreSQL database named with the suffix `_test`. The test rolls back
its fixtures. The existing journal entries and their original hashes stay
intact when an installation has already passed step 0007.

Step 0008 keeps the original journal timestamp. The revised SQL runs only
where that step is pending. It leaves articles and populated catalogues intact.
Already migrated databases retain their original migration hashes and data.
Never reset journal entries or replay SQL from an older checkout to apply it.
Review editorial corrections and product changes separately.

`pnpm db:seed` only initializes an empty catalogue. Keep it out
of automatic deployments. Test a release with `pnpm check:playroom-menu`
and run `pnpm check:catalog-system` on a freshly migrated, disposable test
database with `CATALOG_TEST_DATABASE=1`.

(`pnpm create-admin ...` in §4 already inserted the admin row. If you skipped it,
run it now with `DATABASE_URL` set.)

## 6. Build & start

For Hostinger Node.js Web App hosting, use:

```bash
# Install command
corepack enable && pnpm install --frozen-lockfile

# Build command used by the Creative Club deployment
pnpm run build

# Start command / entry file
node server.js
```

The server checks pending migrations at startup and verifies the member
schema. The separate `pnpm hostinger:build` script runs migrations before
building and lacks that fallback. After release, check `/api/public/health`
for core database and member readiness and confirm the migration journal.

For a VPS with PM2:

`public/main-site/*` and `public/landing/*` are committed to this app, so a
normal deploy needs no separate static-site upload and no image-generation step.
Only if you change source images under `assets/` do you need to run
`pnpm images:landing` before building.

```bash
pnpm build
pm2 start ecosystem.config.js
pm2 save
pm2 startup    # run the printed command once so PM2 resurrects on reboot
```

The app now listens on `127.0.0.1:3000`.

## 7. Nginx reverse proxy

`/etc/nginx/sites-available/sccc`:

```nginx
server {
    listen 80;
    server_name your-domain.com;

    # Proof photos are uploaded here — allow room above the ~500KB client target.
    client_max_body_size 12M;

    location / {
        proxy_pass         http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header   Upgrade $http_upgrade;
        proxy_set_header   Connection 'upgrade';
        proxy_set_header   Host $host;
        proxy_set_header   X-Real-IP $remote_addr;
        proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/sccc /etc/nginx/sites-enabled/sccc
sudo nginx -t && sudo systemctl reload nginx
```

## 8. HTTPS (certbot)

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com    # auto-edits the server block + auto-renews
```

## 9. Signup QR code

Generate the QR parents scan at the door:

```bash
pnpm signup-qr https://your-domain.com     # writes signup-qr.png → https://your-domain.com/signup
```

Print `signup-qr.png` and place it at the entrance.

---

## Updating a running deployment

```bash
cd /var/www/sccc
git pull
pnpm install --frozen-lockfile
pnpm security:check
pnpm check:member-release
pnpm check:playroom-menu
pnpm build
pm2 reload sccc
```

If deploying by upload instead of `git pull`, upload only tracked project files
from a clean checkout. Do not upload local prototype or preview artifacts such
as `sandbox/`, `dist-landing/`, `landing-preview.html`, `creative-club-landing.zip`,
or `sccc-app-prototype-v1.html`; those files are not needed by production and
can trigger hosting malware heuristics because they contain large inline assets
and prototype-only scripting.

## Backups & notes

- **Database**: Neon keeps automatic point-in-time backups; no cron needed here.
- **Proof photos** live on disk at `UPLOAD_DIR` — include `/var/sccc/uploads` in
  your VPS backup/snapshot routine (they are *not* in Neon).
- **Logs**: `pm2 logs sccc`. **Restart**: `pm2 restart sccc`.
- **Member access-token retention**: schedule
  `MEMBER_TOKEN_PRUNE=1 MEMBER_TOKEN_RETENTION_DAYS=30 pnpm member:prune-tokens`
  daily. Only hashed tokens are stored; audit events remain after token cleanup.
- Storage is abstracted behind `src/lib/storage.ts`; swap it for S3 later without
  touching callers (the Vercel path would need this since its disk is ephemeral).
