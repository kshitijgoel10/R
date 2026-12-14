# Ghar Ka Menu (working name)

AI dinner planning for Indian households: the family approves tomorrow's dinner
in one tap at 9 PM, the cook gets the menu on WhatsApp in Hindi, and groceries
follow. The brief is in `CLAUDE.md` and `docs/`; milestones are in
`docs/BUILD_PLAN.md`.

**Status:** milestone 4 (WhatsApp loop): one tick every 10 minutes
(`/api/cron/tick`, see `docs/SCHEDULING.md`) sends the 9 PM family message,
confirms plans at 10 PM when nobody replied, and sends the cook her Hindi menu
before she arrives. Replies come in at `/api/whatsapp/webhook`: OK / Change from
the family; yes, "something's out" and "play voice note" from the cook. The
WhatsApp page in the app switches your 9 PM message on and shows the cook a QR
code to connect. Without `WHATSAPP_PROVIDER=meta` everything is a dry run.

Milestone 3 (planner): Home shows tomorrow's dinner, made the first
time someone opens it: hard rules and scoring in `lib/planner/`, Claude picks one
of the top 3 and writes the reason (`lib/ai/`), weather by PIN code
(`lib/weather/`), and a Change sheet (moods, 3 options, eating out, guests).
Without `ANTHROPIC_API_KEY` or `OPENWEATHER_API_KEY` the planner still works,
using its own top pick and no weather.

Milestone 2 (setup): after login, "Set up your family" runs the
Taste swipe (20 dishes → `taste_scores`) and Essentials (people with roti
steppers, who cooks, egg days, PIN code → `members`, `cooks`, `food_rules`,
`households`). Home then shows a summary. Milestone 1 gave the Next.js PWA,
Supabase schema, phone OTP login and the 60-dish catalogue.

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
npm test          # Vitest: phone parsing, dish catalogue, Hindi/English strings, setup rules, planner rules, AI fallback, weather
npm run lint
npm run typecheck
npm run build
```

`supabase/tests/README.md` explains the row-level security walk-through.
