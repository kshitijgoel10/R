-- Runs the app's tick every 10 minutes from the database (pg_cron + pg_net).
-- Not a migration: the URL and secret differ per environment. Run it once in the
-- Supabase SQL editor of the hosted project, after replacing the two values.
-- See docs/SCHEDULING.md.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Replace both values. The secret must equal CRON_SECRET in Vercel.
select vault.create_secret('https://YOUR-APP-DOMAIN/api/cron/tick', 'tick_url');
select vault.create_secret('YOUR-CRON-SECRET', 'tick_cron_secret');

select cron.schedule(
  'app-tick',
  '*/10 * * * *',
  $$
  select net.http_get(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'tick_url'),
    headers := jsonb_build_object(
      'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'tick_cron_secret')
    ),
    timeout_milliseconds := 55000
  );
  $$
);

-- To check:  select * from cron.job_run_details order by start_time desc limit 5;
--            select * from net._http_response order by created desc limit 5;
-- To stop:   select cron.unschedule('app-tick');
