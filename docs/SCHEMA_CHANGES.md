# Schema fix: household signup under RLS

`schema.sql` here replaces `supabase/schema.sql` from the starter kit. Nothing was run against a live database.

## The problem

Every policy keys off `my_household()`, which reads the caller's `app_users` row. A brand-new user has no row, so `my_household()` is null and every insert fails, including the first `households` insert. The app could never create a household with the anon key. Reproduced on Postgres 16: `new row violates row-level security policy for table "households"`.

## What changed

**Signup**
- New `create_household(p_name, p_city, p_pin_code, p_display_name)` function (security definer). In one transaction it creates the household, the caller's `app_users` row (phone taken from `auth.users`) and a default `food_rules` row, then returns the household id. It refuses anonymous callers, users who already have a household, and users with no phone. Call it at the very start of setup, before the taste swipe, since `taste_scores` needs a household:
  `supabase.rpc('create_household', { p_name, p_city, p_pin_code, p_display_name })`
- New `join_household(p_invite_code, p_display_name)` so a second login (spouse, parent) can join. `households` gains `invite_code` (8 characters, unique, auto-generated) and `created_by`. The spec doesn't describe this flow yet, so drop it if you'd rather add second users another way.

**Missing member fields (from DATA_MODEL.md)**
- `members.role` text, `adult | child | elder`, default `adult`.
- `members.eats_dinner_at_home` boolean, default `true`. Planner should leave these members out of roti totals unless a plan includes them.

**RLS tightening**
- `households`: select and update only. No direct insert (use the function) or delete.
- `app_users`: you can see your household's logins, edit only your own row, and can't move it to another household. No direct insert, so nobody can attach someone else's login to their household.
- All other household tables get an explicit `with check` and are limited to the `authenticated` role.
- `my_household()` now pins `search_path` (standard hardening for security definer functions) and is not executable by `anon`.
- `dishes` read policy uses `to authenticated using (true)` instead of the deprecated `auth.role()`.
- Policies wrap the function as `(select my_household())` so Postgres evaluates it once per query, not per row.
- Added `household_id` indexes on the busy tables.

**Unchanged**: all other tables and columns, and `messages` stays read-only for users (server jobs write with the service role).

## Tested

On a local Postgres 16 with a stub of Supabase's `auth` schema (`test-auth-stub.sql`), `rls-test.sql` checks 14 cases: signup works; a second signup fails; members with the new fields and taste scores insert; direct household insert is blocked; a second family sees nothing of the first and can't write into it, attach users to it, or move into it; invite join works (bad code rejected, code is case and space tolerant); users can't edit another login's row; no-phone users are refused; users can't write `messages`. All passed.

## Notes for the build
- `role` and `age_band` overlap (`elder` is in both). Kept both because DATA_MODEL.md lists both; worth deciding if setup asks for one or derives the other.
- The 8-character invite code is fine for a pilot. Add rate limiting or expiry before a public launch.
