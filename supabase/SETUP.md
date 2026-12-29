# Supabase Setup Guide (CampusCart)

No custom SMTP setup is required because students order as guests. Email and password sign-in is used only for `/admin` and `/shop`.

## 1. Run Migrations
In the Supabase Dashboard, open **SQL Editor** and run these files in order:

1. `supabase/migrations/001_schema.sql`
2. `supabase/migrations/002_rls_and_storage.sql`
3. `supabase/migrations/003_functions.sql`
4. `supabase/migrations/004_seed.sql`

## 2. Create the Admin Account
1. In Supabase Dashboard, go to **Authentication -> Users -> Add user -> Create new user**.
2. Enter your admin email and a strong password, and turn on **Auto Confirm User**.
3. Copy the new user's UUID from the Users list.
4. Run this in **SQL Editor** (replace the placeholders):

```sql
insert into public.staff_roles (user_id, email, role)
values ('PASTE-ADMIN-USER-UUID', 'admin@example.com', 'admin')
on conflict (user_id) do update set role = 'admin', email = excluded.email;
```

Never put the admin password or the `service_role` key in the codebase or `.env`.

## 3. Create a Shop Owner Account (Optional for now)
1. In **Authentication -> Users**, create a user for the shop owner with Auto Confirm enabled.
2. Open the app's **Admin panel -> Shops**.
3. Select that user as the owner of `Main Shop`. This assigns them the `shop` role and links the shop automatically.
4. They can now sign in at `/shop/login`.

## 4. Configure `.env`
Copy `.env.example` to `.env` and fill in:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Do not add `service_role` to `.env`.

## 5. Run the Security Check
Open **SQL Editor** and run `supabase/tests/verify_rls_and_rpc.sql`. It runs inside a rolled-back transaction and prints `PASS` messages if RLS, DB pricing, phone validation, and rate limiting are working properly.
