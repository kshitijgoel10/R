# Schema checks

`rls-test.sql` walks through 14 signup and row-level security cases on a plain
Postgres 16 (no Supabase needed). `test-auth-stub.sql` fakes the bits of
Supabase's `auth` schema the migration uses.

```sh
createdb gkm_test
psql -d gkm_test -v ON_ERROR_STOP=1 -f supabase/tests/test-auth-stub.sql \
  -f supabase/migrations/20261214000000_initial_schema.sql
psql -d gkm_test -f supabase/tests/rls-test.sql
```

The script prints each case. Where a case title says "-> error" or "cannot",
an error or zero rows is the expected result: that is the policy doing its job. See
`docs/SCHEMA_CHANGES.md` for what each case checks.

Use a throwaway database: the script creates users and households.
