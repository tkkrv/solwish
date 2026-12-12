# End-to-end tests (local, no real Supabase)

A tiny Supabase stand-in (`mock-supabase.js`: a PostgREST subset + Auth) on top of a local Postgres.
In the mock, any email signs in with the code `123456`.

```bash
# 1. Postgres with the schema
service postgresql start
su postgres -c "psql -c \"alter user postgres password 'pg'\""
su postgres -c "psql" <<'SQL'
drop database if exists solwish; create database solwish;
\c solwish
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create table auth.users (id uuid primary key default gen_random_uuid(), email text);
SQL
for f in supabase/migrations/*.sql; do su postgres -c "psql -q -v ON_ERROR_STOP=1 -d solwish" < $f; done

# 2. Mock Supabase on :54321 (needs `pg`: npm i --no-save pg)
node tests/e2e/mock-supabase.js &

# 3. Site on :3100 pointed at the mock (NEXT_PUBLIC_* are baked in at build time)
export NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=anon-key SUPABASE_SERVICE_ROLE_KEY=service-key
npx next build && npx next start -p 3100 &

# 4. Tests
node tests/e2e/api.mjs      # API: auth, ownership, contributions, reservations, cards, pages
node tests/e2e/api2.mjs     # limits, auto-close, joint gifts, senders count (uses psql)
node tests/e2e/ui.cjs       # Playwright: create (email at the end, draft) → reserve → give → confirm → card → my → demo
node tests/e2e/ui2.cjs      # Playwright: joint gift, transfer comment, CSV, printable report
```

The in-memory rate limiter counts per IP: restart `next start` between repeated runs of `api.mjs`.
