# Publish a Render preview

The root `render.yaml` defines a Docker web service and PostgreSQL database. The root Dockerfile builds the React app and serves it alongside the FastAPI API. Database migrations run at startup.

## Create the preview

1. Create an account at https://render.com/.
2. In the Render dashboard choose **New**, then **Blueprint**.
3. Connect GitHub and grant Render access to `dev30410-byte/Ledgerlane-Billing-System`.
4. Select the repository and the `main` branch. Leave the Blueprint path as `render.yaml`.
5. Review the resources and pricing, then select **Deploy Blueprint**.
6. When the web service says **Live**, open its `onrender.com` address. Register a business to start using it.

## Important limitations

The included Blueprint uses free resources for evaluation. Free web services sleep when idle. **Free PostgreSQL expires after 30 days and is deleted after the grace period. Do not store real business records in this preview.** See https://render.com/docs/free for current limits.

For a business deployment, choose paid web and PostgreSQL plans before provisioning. The Render Blueprint specification lists plan IDs such as `0.5c-512mb` for a web service and `0.1c-256mb` for PostgreSQL. Review the current pricing, storage and usage charges at https://render.com/pricing. Configure backups and test restoration before using real records. Keep the web and database services in the same region. Update the Blueprint plan fields to match the plans you choose.

Account recovery requires SMTP settings. Add `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USER` and `SMTP_PASSWORD` in the Render service environment when you have a mail provider. Set `PUBLIC_URL` to the public HTTPS address if using a custom domain. Render's default service URL is used otherwise.

This file prepares deployment only. Creating a Render account, authorizing access to the private GitHub repository and approving resources are separate steps.
