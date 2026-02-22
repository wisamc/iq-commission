# Migrations

Run `npm run db:migrate` (requires PostgreSQL running) to create and apply migrations.

For Docker: migrations are applied automatically via `npx prisma migrate deploy` in the Dockerfile.

To reset with fresh seed data: `npm run db:reset`
