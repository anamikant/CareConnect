# Deploying CareConnect

This guide takes CareConnect from the repository to a production setup on AWS. The pieces are
interchangeable: any container platform (ECS on Fargate, EKS, or plain EC2 with Docker Compose)
works the same way, because the API is a stateless container that reads all of its settings from
environment variables.

```
             HTTPS                     HTTP                    HTTP
 Browser ───────────▶ Load balancer ─────────▶ web (nginx) ─────────▶ api × N ──▶ RDS / Aurora MySQL 8.4
                     (TLS ends here)          static app + /api       (Express)  ├─▶ Redis (cache, rate limits, SSE pub/sub)
                                                                                 ├─▶ S3 (private bucket)
                                                                                 └─▶ SES (email)
```

## 1. Build the images

Both images build from the repository root:

```bash
docker build -f docker/api.Dockerfile -t <registry>/careconnect-api:<tag> .
docker build -f docker/web.Dockerfile -t <registry>/careconnect-web:<tag> \
  --build-arg VITE_GOOGLE_MAPS_BROWSER_KEY=<optional public browser key> .
```

| Image             | Contents                                                                             | Port | Health check        |
| ----------------- | ------------------------------------------------------------------------------------ | ---- | ------------------- |
| `careconnect-api` | Node 22 Alpine, production dependencies only, runs as `node`                         | 5000 | `GET /healthz`      |
| `careconnect-web` | nginx serving the Vite build; proxies `/api/` to `API_UPSTREAM` (default `api:5000`) | 80   | `GET /nginx-health` |

No secret is baked into either image. `VITE_*` values are compiled into the browser bundle, so
they must never be secrets; the Google Maps browser key is public by design and is protected by an
HTTP-referrer restriction in the Google Cloud console.

`docker-compose.prod.yml` is a working example of the whole stack (API, web, Redis and a one-off
`migrate` service) for a single host. Copy `.env.prod.example` to `.env.prod` (git-ignored), fill
it in, then:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod build
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm migrate
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --scale api=2
```

On ECS or Kubernetes, use the same two images and the same variables: one service for `web`, one
for `api` (N tasks), and a one-off task running `npm run db:migrate` before each release.

## 2. Database: Amazon RDS for MySQL 8.4 or Aurora MySQL 3

CareConnect needs MySQL 8 behaviour (SRID 4326 spatial indexes, `ST_Distance_Sphere`, generated
columns, `GET_LOCK`). Use **RDS for MySQL 8.4** or **Aurora MySQL 3** (MySQL 8.0 compatible).

**Instance settings**

- **Multi-AZ**: a Multi-AZ DB instance (or an Aurora cluster with a replica in a second AZ).
- **Backups**: automated backups with 7 to 35 days of retention. This also enables
  **point-in-time recovery**. Take a manual snapshot before every release that runs migrations.
- **Parameter group**: `require_secure_transport = ON`, `time_zone = UTC`,
  `character_set_server = utf8mb4`, `collation_server = utf8mb4_0900_ai_ci`. Turn on the slow
  query log (`slow_query_log = 1`, `long_query_time = 0.5`) and export it to CloudWatch Logs.
- **Network**: private subnets only, no public access. The security group allows port 3306 only
  from the API's security group.
- **Encryption at rest** with KMS, and deletion protection on.

**TLS.** Set `DB_SSL=true`. The API then verifies the server certificate, so Node needs the RDS
certificate authority bundle. Download
`https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem`, mount it into the API
container (the compose example mounts `CA_BUNDLE_DIR` at `/certs`), and set
`NODE_EXTRA_CA_CERTS=/certs/global-bundle.pem`. Without TLS the API refuses to fetch the server's
RSA key over the network, so a remote database without `DB_SSL=true` cannot log in at all.

**Two users, least privilege.** The API connects as a DML-only app user; migrations connect as a
separate migration user. Run once as the RDS master user:

```sql
CREATE DATABASE careconnect CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

CREATE USER 'careconnect_migrator'@'%' IDENTIFIED BY '<from secrets manager>' REQUIRE SSL;
GRANT ALL PRIVILEGES ON careconnect.* TO 'careconnect_migrator'@'%';

CREATE USER 'careconnect_app'@'%' IDENTIFIED BY '<from secrets manager>' REQUIRE SSL;
```

**Make `audit_logs` append-only.** MySQL cannot revoke a table privilege from a database-wide
grant, so give the app user its rights table by table, with only `SELECT, INSERT` on
`audit_logs`. Run this after the first migration, and again after any release that adds a table:

```sql
-- Generates the GRANT statements; run its output as the master user.
SELECT CONCAT('GRANT ',
              IF(table_name = 'audit_logs', 'SELECT, INSERT', 'SELECT, INSERT, UPDATE, DELETE'),
              ' ON careconnect.`', table_name, '` TO ''careconnect_app''@''%'';')
FROM information_schema.tables
WHERE table_schema = 'careconnect' AND table_type = 'BASE TABLE';
```

If the app user ever held a database-wide grant (for example, copied from the local
`docker/mysql/init` script), remove it first and check the result:

```sql
REVOKE SELECT, INSERT, UPDATE, DELETE ON careconnect.* FROM 'careconnect_app'@'%';
-- …run the generated per-table GRANTs…
SHOW GRANTS FOR 'careconnect_app'@'%';   -- audit_logs must show SELECT, INSERT only
```

The effect is `REVOKE UPDATE, DELETE ON audit_logs` for the app user: nothing the API does can
rewrite or remove an audit record. The API only ever inserts and reads them.

**Migrations.** Run `npm run db:migrate` (the `migrate` service, or a one-off task with the API
image) before the new API version starts. Migrations are additive and reversible; never edit a
migration that has already run in production. Never run `npm run db:seed` in production: the demo
seed refuses to run when `NODE_ENV=production`.

## 3. Files: Amazon S3

Set `STORAGE_DRIVER=s3` and `S3_BUCKET=<bucket>`. Profile photos and identity documents are
personal data, so the bucket is private:

- Block Public Access on (all four settings), Object Ownership "Bucket owner enforced" (ACLs off).
- Default encryption SSE-S3 or SSE-KMS; versioning on; a bucket policy that denies requests
  without TLS (`aws:SecureTransport = false`).
- No CORS configuration is needed: the browser only follows short-lived presigned GET URLs that
  the API creates for an authorised viewer.
- Optionally, a lifecycle rule that removes noncurrent versions after 30 days. The API's
  `verificationRetention` job deletes verification files after `VERIFICATION_FILE_RETENTION_DAYS`.

**IAM (least privilege).** Give the API task role access to the objects of that one bucket, and
nothing else:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "CareConnectFiles",
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::<bucket>/*"
    },
    {
      "Sid": "CareConnectMail",
      "Effect": "Allow",
      "Action": ["ses:SendEmail"],
      "Resource": "arn:aws:ses:<region>:<account>:identity/<your domain>"
    }
  ]
}
```

Add `rekognition:CompareFaces` (resource `*`) only if `FACE_MATCH_DRIVER=rekognition`; the API
sends image bytes directly, so Rekognition needs no S3 access. Use the task or instance role: do
not set `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` unless no role is available.

## 4. Email: Amazon SES

Set `MAIL_DRIVER=ses`, `AWS_REGION` and `MAIL_FROM` (an address on your verified domain).

1. Verify the sending domain in SES and publish the DKIM CNAME records; add an SPF include and a
   DMARC record for the domain.
2. **Leave the sandbox**: in the SES console, request production access for the region. In the
   sandbox SES only delivers to verified addresses, so new users would never receive their
   one-time codes.
3. Set up a configuration set that sends bounces and complaints to SNS or CloudWatch, and watch the
   bounce rate (SES pauses accounts above about 5 %).

## 5. Redis

Set `CACHE_DRIVER=redis` and `REDIS_URL`. With more than one API instance Redis is **required**:
it holds the shared search cache, the rate-limit counters (otherwise each instance counts alone)
and the pub/sub channel that delivers live notifications to whichever instance holds a user's SSE
connection. Use ElastiCache for Redis (or Valkey) with encryption in transit (`rediss://…`) and an
AUTH token, in private subnets reachable only from the API. A small node is enough; set
`maxmemory-policy volatile-lru` so only expiring keys are evicted.

## 6. HTTPS, reverse proxy and `trust proxy`

TLS ends at the load balancer (an ALB with an ACM certificate). Redirect HTTP to HTTPS there, and
forward to the `web` containers. nginx in the `web` image serves the app and proxies `/api/` to the
API, keeping the browser on one origin, so cookies stay first-party and no CORS is needed.

- `APP_URL` and `CORS_ORIGINS` are the public origin, for example `https://careconnect.example`.
- In production the session cookies are `Secure`, `HttpOnly` and `SameSite=Lax`, so the site
  must be served over HTTPS. Leave `COOKIE_DOMAIN` empty unless the API sits on a sibling domain.
- **`TRUST_PROXY`** tells Express how many proxies sit in front of it, so `req.ip` is the real
  client (used for per-IP rate limits and the audit trail). Count the hops:
  load balancer → nginx → API is `TRUST_PROXY=2`; nginx alone in front is `1`; you can also list
  trusted subnets (`TRUST_PROXY=10.0.0.0/16`). `true` is refused, because it would let any client
  choose its own IP. Leave it `false` only when nothing sits in front of the API.
- The ALB idle timeout must exceed the SSE heartbeat; the default 60 s works because the API sends
  a heartbeat every 25 s. nginx already disables buffering for `/api/v1/notifications/stream`.
- Add HSTS (`Strict-Transport-Security: max-age=31536000; includeSubDomains`) at the load balancer
  or CDN once HTTPS works everywhere.

## 7. Secrets

Keep every secret in AWS Secrets Manager (or SSM Parameter Store SecureString) and inject them as
environment variables at task start (ECS `secrets`, the Kubernetes External Secrets operator, or a
deploy script that renders `.env.prod`). Never commit them, bake them into an image, or pass them as
build arguments.

| Secret                                 | Notes                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------ |
| `DB_PASSWORD`, `DB_MIGRATION_PASSWORD` | Rotate with Secrets Manager rotation; restart the API afterwards         |
| `JWT_ACCESS_SECRET`                    | Rotating it signs everyone out within 15 minutes (access token lifetime) |
| `REGISTRATION_TOKEN_SECRET`            | Rotating it cancels sign-ups that are halfway through                    |
| `OTP_PEPPER`                           | Rotating it invalidates one-time codes already sent                      |
| `FILE_URL_SECRET`                      | Used only by the local storage driver's signed URLs                      |
| `GOOGLE_MAPS_SERVER_KEY`               | Optional; restrict it to the Geocoding API and the NAT gateway IPs       |

Generate each secret as 48 random bytes:
`node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.
The API checks every variable at startup and exits with a list of what is missing or invalid.

## 8. Scaling to N API instances

The API is stateless, so add instances behind the load balancer as load grows (CPU above about
60 % is a good trigger). **Sticky sessions are not needed.**

- **Sessions** are signed JWT cookies with refresh tokens stored in MySQL, so any instance can
  serve any request.
- **Live notifications (SSE)**: each instance subscribes to Redis pub/sub and forwards events to
  the streams it holds. A notification saved by instance A reaches a user connected to instance B.
  Each user may hold 3 streams per instance.
- **Scheduled jobs** (`expireCareRequests`, `purgeExpired`, `verificationRetention`) run on every
  instance, but each run first takes MySQL `GET_LOCK('cc:job:<database>:<job>', 0)` on its own
  connection. Only one instance does the work; the others skip that round.
- **Cache and rate limits** live in Redis, so they hold across instances.
- **Connections**: every instance opens up to `DB_POOL_MAX` (default 10) connections, plus one per
  running job. Keep `N × (DB_POOL_MAX + 3)` well under the database's `max_connections`, or put
  RDS Proxy in front of the database.
- **Uploads** go to S3, never the container disk. The API image runs with a read-only root
  filesystem in the compose example; `STORAGE_DRIVER=local` is for development only.
- **Graceful shutdown**: on `SIGTERM` an instance stops the scheduler, ends SSE streams, finishes
  in-flight requests and closes its pools within 10 seconds. Set the load balancer's deregistration
  delay to about 15 seconds and the container stop timeout to 30 seconds.

**Optional read replica (search and admin).** Search (`GET /providers/search`) and the admin
dashboard are the heaviest reads. Today the API uses one connection pool for everything. To use a
replica (an RDS read replica or Aurora reader endpoint), add a second Knex pool pointed at the
reader and pass it only to the discovery and admin dashboard repositories. Everything else must
keep reading from the writer, because those paths read their own writes. Replica lag of a few
seconds is acceptable for search, since the results are cached for a short time anyway.

## 9. Health checks, logs and monitoring

**Health checks**

| Endpoint                  | Meaning                                          | Use it for                                   |
| ------------------------- | ------------------------------------------------ | -------------------------------------------- |
| `GET /healthz`            | The process is up. Never touches dependencies.   | Liveness (container restarts)                |
| `GET /readyz`             | MySQL answers `SELECT 1`; returns 503 otherwise. | Readiness and the load balancer target group |
| `GET /nginx-health` (web) | nginx is serving.                                | The web container's health check             |

The API answers `/healthz` and `/readyz` at the root (not under `/api`), so the ALB target group for
API tasks checks them directly. When the ALB targets only the `web` containers, use
`/nginx-health` there and keep `/readyz` as the API container's health check.

**Logs.** The API writes one JSON line per request and event to stdout (pino), with a request id
(`X-Request-Id`, passed through from nginx) on every line. Logs never contain passwords, tokens,
one-time codes or document contents, and personal fields are redacted. Ship stdout to CloudWatch
Logs (the `awslogs` driver or FireLens), keep 30 to 90 days, and search by request id. nginx access
logs from the `web` container go to stdout as well. `LOG_LEVEL=info` is right for production.

**Monitoring and alarms** (CloudWatch):

- Load balancer: 5xx rate above 1 %, p95 target response time above 1 s, unhealthy host count.
- API: CPU and memory per task, task restarts, and log metric filters on `"level":50` (errors)
  and on `scheduler` failures.
- RDS: CPU, free storage, `DatabaseConnections` near the limit, replica lag, and slow query log
  volume.
- Redis: memory use, evictions, and connected clients.
- SES: bounce and complaint rates.
- An external uptime check on `https://<domain>/` from outside AWS (Route 53 health checks or any
  uptime service).

## 10. Release checklist

1. CI is green on the commit (`npm run check` and `npm run e2e`).
2. Build and push both images with an immutable tag (the commit SHA).
3. Take a manual RDS snapshot.
4. Run the migrations with the new API image, then re-run the per-table GRANT script if a table was
   added.
5. Roll out the API, then the web image. Watch the 5xx rate and `/readyz`.
6. Roll back by redeploying the previous image tags. A migration is rolled back only if the new
   schema is incompatible with the old code (`npm run db:rollback`, migration user, after a
   snapshot).
