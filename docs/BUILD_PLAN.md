# Build plan

Ask Claude Code to do one milestone at a time ("Build milestone 1"). Each ends with a demo you can check on your phone.

## Before code (start now, runs in parallel)
- [ ] Apply for WhatsApp Business API through a provider (Interakt, WATI or Gupshup). Business verification takes time.
- [ ] Submit the templates in `docs/WHATSAPP_TEMPLATES.md`
- [ ] Create accounts: Supabase, Vercel, Anthropic API, OpenWeather, a Hindi text-to-speech service
- [ ] Run a manual pilot with 3 to 4 families: you send the 9 PM and cook messages by hand

## Milestone 1: skeleton (2 to 3 days)
- Next.js + TypeScript + PWA manifest, design tokens from CLAUDE.md
- Supabase project, `supabase/schema.sql` applied, phone OTP login
- Seed 60 common North Indian vegetarian dishes with tags (`scripts/seed-dishes.ts`)
- **Demo:** log in on your phone, see an empty home screen in the clay style

## Milestone 2: setup (2 to 3 days)
- Taste swipe (20 dishes) → `taste_scores`
- Essentials: members with roti steppers, who cooks with arrival time, no-egg days → `members`, `cooks`, `food_rules`
- **Demo:** set up your own family in under 2 minutes

## Milestone 3: planner (3 to 4 days)
- Filter + score in code with unit tests (egg days, repeats, roti totals, toddler notes)
- Claude call to choose and explain from the top 3, Zod-validated, with fallback
- Weather lookup by PIN code
- Home screen: tomorrow's dinner, reason, facts, plates; Change sheet (moods, 3 options, eating out, guests)
- **Demo:** tomorrow's dinner for your family is sensible and respects all rules

## Milestone 4: WhatsApp loop (4 to 5 days)
- Provider wrapper, webhook endpoint with signature check, `messages` table with idempotency keys
- 9 PM cron: family message; 10 PM cron: lock with silence = confirmed
- Cook cron: message at arrival − lead time, Hindi text + TTS voice note
- Inbound: OK / Change (deep link), cook "haan" / "kuch khatam hai" → pantry + shopping list
- **Demo:** a full day runs on its own for your household

## Milestone 5: learning and polish (3 to 4 days)
- `plan_events` → `learned_weight` updates nightly; reasons that mention learning
- Shopping list screen with share / quick-commerce deep link
- Empty and failure states (cook didn't reply, AI failed, no plan yet)
- Basic admin page for you: households, today's plans, message failures
- **Demo:** 3 test families onboarded

## Then
Run the pilot for 3 weeks, watch the success measures in `docs/PRODUCT_SPEC.md`, and only then build tiffin, snacks, voting and the rest.
