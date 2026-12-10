# CareConnect

CareConnect connects families who need care (**care seekers**) with **verified care providers**
nearby. Seekers search by distance, specialization, language and availability, send a care
request, and turn an accepted request into a booking. Providers manage requests, bookings and
their profile. **Admins** verify identities, moderate reviews and reports, and oversee users and
bookings, each limited to the permissions they were granted.

| Layer | Technology |
|---|---|
| Web app | React 19, Vite 7, Tailwind CSS 4, Redux Toolkit (RTK Query), React Hook Form |
| API | Node.js 22, Express 5, Zod 4, Knex 3, pino |
| Database | MySQL 8.4 (spatial index for search, generated columns for uniqueness rules) |
| Infrastructure | Redis (cache, rate limits, SSE pub/sub), S3, SES, optional Rekognition and Google Maps |
| Tests | Vitest, Supertest against a real MySQL test database, React Testing Library, Playwright |

## Quick start (local development)

**You need:** Node.js 22 (20 or newer works), npm 10, and Docker with Docker Compose.

```bash
git clone <repository-url> careconnect
cd careconnect
npm install                 # installs all three workspaces
npm run env:init            # creates backend/.env with fresh random secrets
docker compose up -d        # MySQL 8.4 on :3306 and Mailpit on :1025 / :8025
npm run db:migrate          # creates the schema (as the migration user)
npm run db:seed             # demo accounts, profiles and verified providers
npm run dev                 # API on :5000 and the web app on :5173
```

Open **http://localhost:5173**. The first `docker compose up` takes about 30 seconds while MySQL
creates the `careconnect` and `careconnect_test` databases and their two users. Wait until
`docker compose ps` shows `careconnect-mysql` as `healthy` before you run `db:migrate`.

**Ports in use?** The web app needs port 5173, the API 5000 and MySQL 3306. If another program
already holds 5173, either stop it or run the two halves yourself on another port, telling the API
which origin to accept:

```bash
CORS_ORIGINS=http://localhost:5180 APP_URL=http://localhost:5180 npm run dev -w @careconnect/backend
npm run dev -w @careconnect/frontend -- --port 5180      # in a second terminal
```

### Demo accounts

Every demo account uses the password **`CareConnect123`**.

| Email | Role | What it shows |
|---|---|---|
| `admin@demo.careconnect.test` | Admin with every permission | Dashboard, verifications, users, bookings, reports, reviews, audit log, admins |
| `seeker.meera@demo.careconnect.test` | Seeker in Bengaluru, verified | Search near MG Road, a completed booking with a review |
| `seeker.arjun@demo.careconnect.test` | Seeker in Mumbai, verified | Search in Mumbai |
| `provider.lakshmi@demo.careconnect.test` | Provider in Bengaluru, verified, rated 5 ★ | Booking history and reviews |
| `provider.priya@demo.careconnect.test` | Provider in Mumbai, verified | Incoming care requests |
| `provider.newbie@demo.careconnect.test` | Provider, not verified | Never appears in search |

Seven verified providers are seeded in total (four in Bengaluru, two in Mumbai, one in Delhi).
`npm run db:seed` runs only once: if the demo admin already exists it does nothing. It refuses to
run when `NODE_ENV=production`.

### Email and one-time codes

Sign-up, password reset and admin invitations send one-time codes. With the default
`MAIL_DRIVER=console` the code is printed in the API's terminal output. To see real emails, set
`MAIL_DRIVER=smtp` in `backend/.env` and open Mailpit at **http://localhost:8025**.

To create a real super admin instead of the demo one:
`npm run seed:admin -w @careconnect/backend -- --email you@example.com --name "Your Name"`, then
use "Forgot password" with the code it sends.

### Configuration

All API settings are environment variables, validated at startup (`backend/src/config/env.js`);
the API exits with a list of anything missing or invalid. `backend/.env.example` documents every
variable, and its defaults match `docker-compose.yml`. The web app needs no configuration
(`frontend/.env.example` lists the two optional `VITE_*` values). Optional services:

- **Redis**: `docker compose --profile scale up -d` starts it on host port 6380; then set
  `CACHE_DRIVER=redis`.
- **Google Maps**: `GEOCODING_DRIVER=google` with `GOOGLE_MAPS_SERVER_KEY` for address lookup, and
  `VITE_GOOGLE_MAPS_BROWSER_KEY` in `frontend/.env.local` for the map view.
- **S3, SES, Rekognition**: see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Scripts

Run these from the repository root.

| Command | What it does |
|---|---|
| `npm run dev` | API (`node --watch`) and web app (Vite) together |
| `npm run env:init` | Create `backend/.env` from the example with random secrets (never overwrites) |
| `npm run db:migrate` | Apply Knex migrations to the development database |
| `npm run db:rollback` | Roll back the last migration batch |
| `npm run db:seed` | Load the demo data |
| `npm run check` | ESLint, the circular-import check (madge) and every unit and integration test |
| `npm test` | Only the tests of all three workspaces |
| `npm run e2e` | Playwright end-to-end test of the whole platform flow |
| `npm run format` | Prettier |
| `npm run seed:admin -w @careconnect/backend -- …` | Create or re-invite a super admin |
| `npm run migrate:legacy -w @careconnect/backend -- …` | Import data from the old CareConnect database (below) |
| `npm run build -w @careconnect/frontend` | Production build of the web app |

## Tests

```bash
docker compose up -d     # the tests need MySQL (and Mailpit for one mail test)
npm run check            # lint + cycles + backend, shared and frontend tests
npm run e2e              # end-to-end flow in Chromium
```

- **Backend tests** run against the separate `careconnect_test` database. They migrate it
  themselves and empty it between test files, so they never touch your development data. Each
  endpoint has tests for its happy path and for authorization, and there are dedicated suites for
  IDOR checks on every `:id` route, upload fuzzing, string-built SQL and query plans.
- **Frontend tests** cover forms and route guards with React Testing Library.
- **End-to-end** (`e2e/flow.spec.js`): a provider and a seeker sign up with emailed codes, fill in
  their profiles and identity documents, and an admin approves both. The seeker searches, sends a
  care request, the provider is notified live and accepts, the seeker confirms, the provider starts
  and completes the booking, and the seeker's review shows on the provider's profile. It starts its own API on :5187 and web app
  on :5188 against the test database, and reads one-time codes from Mailpit. Run
  `npx playwright install chromium` once before the first run.
- **CI** (`.github/workflows/ci.yml`) runs `npm run check` and `npm run e2e` with MySQL and Mailpit
  services on every push to `main` and `revamp/**`, and on pull requests.

## Performance notes

See [perf/README.md](perf/README.md). In short: an automated test `EXPLAIN`s every list query and
fails on a full scan of a large table; provider search uses the MySQL spatial index (forced, with
`ST_Distance_Sphere` on a 0.01° grid so exact home locations are never revealed) and caches results
for 60 seconds (`meta.cached` in the response); a k6 smoke script (`perf/k6-search-smoke.js`, 20
virtual users, p95 under 300 ms) can be run against seeded data with the slow query log on.

## Architecture

```
frontend/  React app ──/api/v1 (same origin, cookies)──▶  backend/  Express API ──▶ MySQL 8.4
                                                                    │
shared/    Zod schemas, enums, permissions, booking rules ◀─────────┤  infra adapters: mail, storage,
           (used by both sides, so validation matches)              │  cache, pub/sub, face match, geocoding
                                                                    └─ jobs (GET_LOCK) · SSE notifications
```

- **npm workspaces**: `shared` (`@careconnect/shared`), `backend`, `frontend`.
- **Backend modules** (`backend/src/modules/*`): auth, users, admins, seeker and provider profiles,
  files, geo, verification, discovery, care requests, bookings, reviews, notifications, reports,
  audit, admin users and the admin dashboard. Each is a factory made of routes, a service, a
  repository and a serializer; services hold the rules, repositories hold the SQL. Modules are
  wired in `src/container.js`, and imports between modules follow a fixed direction, enforced by
  `import/no-cycle` and madge.
- **Security**: httpOnly cookie sessions (15-minute access JWT, rotating refresh tokens with reuse
  detection), email OTP sign-up, bcrypt, origin checks against CSRF, per-IP and per-user rate
  limits, role and permission checks on every route, Zod validation on every input, a
  string-built-SQL lint rule, upload type sniffing, private files behind short-lived signed URLs,
  an append-only audit log of admin actions, and log redaction of personal data.
- **Data rules in MySQL**: one pending request per seeker and provider pair, one pending
  verification per user and one open change proposal per booking are enforced by unique generated
  columns; bookings move through a state machine with version-checked updates; expiry is handled
  by scheduled jobs that take a MySQL `GET_LOCK`, so only one API instance runs each job.
- **Live notifications** are saved first, then pushed over Server-Sent Events; with Redis they reach
  users connected to any API instance.
- **Frontend** (`frontend/src`): `features/*` (auth, profile, verification, discovery, requests,
  bookings, reviews, notifications, admin, dashboard), each with RTK Query endpoints, pages and
  components; `components/ui` is the shared UI kit.
- **Schema** changes only through Knex migrations in `backend/migrations`.

## Deployment

Multi-stage Dockerfiles live in `docker/` (`api.Dockerfile`, and `web.Dockerfile`, which serves the
build with nginx and proxies `/api` to the API). `docker-compose.prod.yml` is a production-style
example that reads everything from the environment (template: `.env.prod.example`).
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) covers Amazon RDS or Aurora MySQL, S3, SES, Redis, HTTPS
and `TRUST_PROXY`, secrets, scaling to several API instances, health checks (`/healthz`,
`/readyz`), logs and monitoring.

## Importing legacy data (optional)

`backend/scripts/migrate-legacy.js` copies users, care providers, bookings and reviews from a
database of the previous CareConnect version into the new schema. Existing bcrypt password hashes
carry over, so old passwords keep working. Imported providers must finish their profile and verify
again before they appear in search, and old bookings become `completed` or `cancelled` history.

1. Restore the old dump into its **own** database. The demo database of the old version is kept
   in git history: `git show 245bf57:legacy/dump.sql > old-dump.sql`. The old dump contains `CREATE DATABASE` and
   `USE careconnect` lines and drops tables by name, so remove those lines first, or it would
   overwrite tables in the new `careconnect` database. MySQL 8 also needs the MariaDB collation
   replaced:

   ```bash
   sed -e 's/utf8mb4_uca1400_ai_ci/utf8mb4_0900_ai_ci/g' -e '/^CREATE DATABASE/d' -e '/^USE /d' \
     old-dump.sql > legacy.sql
   docker exec careconnect-mysql mysql -uroot -proot_dev_password \
     -e "CREATE DATABASE careconnect_legacy; GRANT SELECT ON careconnect_legacy.* TO 'careconnect_migrator'@'%';"
   docker exec -i careconnect-mysql mysql -uroot -proot_dev_password --database=careconnect_legacy < legacy.sql
   ```

2. Try it, then run it for real (it runs in one transaction and can be run again safely):

   ```bash
   npm run migrate:legacy -w @careconnect/backend -- --source-db careconnect_legacy --dry-run
   npm run migrate:legacy -w @careconnect/backend -- --source-db careconnect_legacy
   ```

## Project layout

```
backend/    Express API: src/ (config, core, db, infra, jobs, modules, routes), migrations/, seeds/,
            scripts/ (seed-admin, migrate-legacy), test/ (unit, integration)
frontend/   React app: src/ (app, api, features, components, routes, lib, assets)
shared/     Zod schemas, enums, permissions, events and booking rules shared by both
docker/     Dockerfiles, nginx template, local MySQL init script
docs/       DEPLOYMENT.md
e2e/        Playwright end-to-end test
perf/       Query plan notes and the k6 search smoke test
scripts/    Repository helpers (env:init)
```
