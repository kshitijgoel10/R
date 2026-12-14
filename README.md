# Ghar Ka Menu (working name)

AI dinner planning for Indian households: the family approves tomorrow's dinner
in one tap at 9 PM, the cook gets the menu on WhatsApp in Hindi, and groceries
follow. The brief is in `CLAUDE.md` and `docs/`; milestones are in
`docs/BUILD_PLAN.md`.

**Status:** milestone 1 (skeleton): Next.js PWA, Supabase schema, phone OTP
login, 60-dish catalogue.

## Run it on your computer

Needs Node 20.9+ and Docker (for local Supabase).

```sh
npm install
npx supabase start            # prints API URL, anon key and service role key
cp .env.example .env.local    # paste NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev
```

Open http://localhost:3000 and log in with **99999 00001**, code **123456**.
That test number is set in `supabase/config.jsonc` and sends no SMS.
`supabase start` applies the schema and the 60 dishes on its own.

To try it on your phone on the same Wi-Fi, open `http://<your computer's IP>:3000`.

## Hosted Supabase

1. Create a project (Mumbai region keeps latency low for Indian users).
2. Apply the schema: `npx supabase link --project-ref <ref>` then `npx supabase db push`,
   or paste `supabase/migrations/20261214000000_initial_schema.sql` into the SQL editor.
3. Seed the dishes: put the URL and service role key in `.env.local`, then `npm run seed:dishes`.
4. Turn on phone login: Authentication → Sign In / Providers → Phone, and pick an
   SMS provider (Twilio, MessageBird, Vonage or Textlocal). Indian SMS needs a
   DLT-registered sender and template. Until that's ready, add your own number
   under "Test phone numbers and OTPs" so you can log in without an SMS.

## Checks

```sh
npm test          # Vitest: phone parsing, dish catalogue, Hindi/English strings
npm run lint
npm run typecheck
npm run build
```

`supabase/tests/README.md` explains the row-level security walk-through.
