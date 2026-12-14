# Ghar Ka Menu (working name)

AI meal planning for Indian households. The family approves tomorrow's food in one tap, the cook gets the menu on WhatsApp in Hindi, and groceries follow. Brand name not final (shortlist: Gharoo, Saheli, Aangan, Gharbaar). Use `APP_NAME` from env, never hard-code the brand.

## Read first
- `docs/PRODUCT_SPEC.md`: what we're building and the rules that must not break
- `docs/DATA_MODEL.md` and `supabase/migrations/`: tables (`docs/SCHEMA_CHANGES.md` explains the signup fix)
- `docs/PLANNER.md`: how plans are made, changed and learned from
- `docs/WHATSAPP_TEMPLATES.md`: every outbound message
- `docs/BUILD_PLAN.md`: milestones. Work on one milestone at a time and stop for review at the end of each.

## Product rules (do not break)
1. **One family message a day, at 9 PM.** Nothing else is sent to the family unless they asked.
2. **Silence means yes.** If nobody replies by 10 PM, the plan goes ahead.
3. **The cook gets one message a day**, timed to her arrival (default 3 hours before). Hindi, short, with a voice note.
4. **Counts, not grams**, for the cook: roti count, katori.
5. **Never show health numbers as exact.** Prefix estimates with "about" or "~".
6. **Leftovers and food already at home come first** when suggesting.
7. Respect hard rules always: diet (veg, egg days), dislikes, fasting days, toddler mode (no chilli, soft).

## Stack
- Next.js (App Router, TypeScript), installable PWA, mobile-first
- Supabase: Postgres, phone OTP auth, row-level security per household
- WhatsApp Business Cloud API, called directly at Meta (chosen over a BSP for the pilot). Wrapped in `lib/whatsapp/` behind one interface so the provider can change; `WHATSAPP_PROVIDER` unset = dry run.
- Claude API (Anthropic SDK) for plan generation, swaps and Hindi message text. All prompts live in `lib/ai/prompts/`.
- Hindi text-to-speech for the cook's voice note, behind `lib/tts/`
- OpenWeather (by PIN code) in `lib/weather/`
- Vercel hosting. One idempotent tick (`/api/cron/tick`) runs every 10 minutes and does the 9 PM family job, the 10 PM lock and the cook job; it's triggered by Supabase pg_cron because Vercel Hobby cron only runs daily (`docs/SCHEDULING.md`)

## Design system
- Colours: clay `#B5502E` (primary, sparingly), ink `#1C1A17`, muted `#6B655C`, paper `#FAF7F2`, sand `#EFE9DF`, stone `#E3DCD0`, turmeric `#E9A23B` (highlights only), leaf `#2F7A4F` (done/on target)
- Fonts: system font stack (SF Pro / Roboto). Devanagari: Noto Sans Devanagari.
- Big editorial headline per screen, few boxes, thin dividers, bottom sheets for choices, primary actions at the bottom, 44px+ touch targets, real food photos.
- Avoid: gradients, glassmorphism, sparkle/AI icons, emoji as icons, pure black on pure white.
- Reference screens: the "Test version" page of the design canvas (Taste, Essentials, Home, Tonight, Cook).

## Conventions
- TypeScript strict. Zod for all external input (WhatsApp webhooks, AI output).
- AI output is always parsed against a schema; on failure, retry once, then fall back to the last good plan.
- Every scheduled job is idempotent (safe to run twice).
- Keep secrets in `.env.local`; `.env.example` lists every key.
- Tests: Vitest for planner rules (egg days, roti totals, toddler mode, silence-means-yes). Write the test before changing a rule.
- Hindi strings live in `messages/hi.json`, English in `messages/en.json`.

## Commands
- `npm run dev`, `npm test`, `npm run lint`, `npm run typecheck`
- `npx supabase start` runs Supabase locally (needs Docker); `npx supabase db reset` re-applies `supabase/migrations/` and `supabase/seed.sql`
- `npm run seed:dishes` upserts the dish catalogue into the project in `.env.local`; `npm run seed:sql` regenerates `supabase/seed.sql` after editing `lib/dishes/seed-data.ts`
- Schema changes go in a new file in `supabase/migrations/`; never edit an applied migration

## Next.js version notes
@AGENTS.md

