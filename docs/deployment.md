# Cloud deployment

The included production Compose configuration runs PostgreSQL, the API, the web application, Caddy for HTTPS and a daily database backup service. Use a Linux host with Docker Compose and a domain pointing to the host. Allow inbound ports 80 and 443 for the web service.

## Configure and launch

1. Copy `.env.example` to `.env` on the host.
2. Set `DOMAIN` to the public hostname, such as `billing.example.com`.
3. Set `APP_SECRET` to a unique random value of at least 32 characters. Set `DB_PASSWORD` to a unique URL-safe database password. The connection URL in Compose uses this value directly.
4. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USER` and `SMTP_PASSWORD` for account recovery. The mail server must support STARTTLS. Leave SMTP unset only if recovery will be handled by an administrator through your operational process.
5. Start the services.

```sh
docker compose -f compose.yml -f compose.prod.yml up --build -d
docker compose -f compose.yml -f compose.prod.yml ps
```

Open the HTTPS domain. Caddy obtains and renews certificates for the configured domain. The API runs Alembic migrations before starting. For multiple API replicas, run migrations once as a separate deployment job before starting replicas.

Keep `.env` outside version control. The production API refuses to start with the local example secret. Do not run the demonstration seed in production.

## Database and backups

The PostgreSQL data volume persists across container restarts. The backup service writes a compressed PostgreSQL dump to its `backups` volume once per day. Check its logs and monitor free disk space. Copy backups to a separate managed storage location with a retention policy and test restoration regularly. A volume on the same host does not protect against host loss.

To restore, provision a separate PostgreSQL database and use `pg_restore` with the desired dump. For example, after making the dump available to the PostgreSQL client,

```sh
pg_restore --no-owner --dbname=postgresql://USER@HOST/RESTORE_DATABASE billing-backup.dump
```

Verify the restored application and data before changing the production connection. For managed PostgreSQL, set `DATABASE_URL` on the API service to the provider's SQLAlchemy connection URL and adapt the Compose services to use that database. Enable the provider's managed backups as well.

## Updates and operations

Before a release, take a backup, run the automated tests against a disposable PostgreSQL database, and review the migration. Deploy the new images with the same Compose command. Inspect API and backup logs, and verify `/api/health` over HTTPS.

For horizontally scaled deployments, share the same APP_SECRET and PostgreSQL database across API replicas. Use a managed database and an external HTTPS ingress where appropriate. Keep backups and application logs in your hosting provider's operational systems.

## Recovery

The recovery form sends a time-limited reset link through the configured SMTP service. Confirm the public domain and SMTP settings by testing a reset with a test account after deployment.
