# Scheduling: the tick

Everything that happens at a time of day runs from one endpoint,
`GET /api/cron/tick`, called every 10 minutes with
`Authorization: Bearer <CRON_SECRET>`. Each call, for every set-up household,
in that household's time zone (`lib/jobs/`):

1. **Lock (silence means yes).** Today's plan, and after `lock_time` (10 PM)
   tomorrow's, goes from draft to confirmed with `confirmed_by = 'silence'`.
2. **Family message.** Between `family_message_time` (9 PM) and the lock,
   tomorrow's plan is sent once to every family member who switched the 9 PM
   message on (`app_users.whatsapp_opt_in_at`). Only for a draft plan: a skipped
   night, or one already confirmed or changed in the app, is not asked about.
3. **Cook message.** From arrival minus lead time (default 3 hours) until she
   arrives, today's plan is sent once to a cook who said yes, unless it's her
   day off. `plans.cook_message_sent_at` is set.

Running it twice, or every minute, is safe: each message is claimed in the
`messages` table by an idempotency key (`family:<household>:<date>:<user>`,
`cook:<household>:<date>`) before it is sent. A failed send is retried on the
next ticks, at most 3 times.

## Who calls it

Vercel Cron on the Hobby plan runs at most once a day, which is not enough, so
the hosted Supabase project calls the tick with pg_cron and pg_net:
run `supabase/cron/schedule-tick.sql` once in the SQL editor, with the app's
URL and the same `CRON_SECRET` as in Vercel. On a Vercel Pro plan a
`vercel.json` cron of `*/10 * * * *` would do the same.

## Trying it locally

With `npm run dev`, the tick takes `?now=` to act as if it were another time
(development only):

```sh
curl -H "Authorization: Bearer $CRON_SECRET" \
  "http://localhost:3000/api/cron/tick?now=2026-12-15T21:05:00%2B05:30"
```

With `WHATSAPP_PROVIDER` unset, messages are only printed in the server log
and written to `messages`. Replies can be faked by POSTing Meta-format webhook
bodies signed with `WHATSAPP_WEBHOOK_SECRET` (HMAC-SHA256 of the raw body in
`X-Hub-Signature-256`).
