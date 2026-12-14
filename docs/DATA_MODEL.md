# Data model

See `supabase/schema.sql` for the exact tables. Overview:

- **households**: one per family. City, PIN code, timezone (default Asia/Kolkata), family message time (21:00), lock time (22:00), language.
- **members**: people who eat. Name, role (adult/child/elder), age band, goal (lose_weight, more_protein, low_salt, toddler, none), default roti count, eats_dinner_at_home.
- **app_users**: people who log in (phone number), linked to a household. Usually 1 or 2 per household.
- **cooks**: the cook. Name, WhatsApp number, language, meals cooked, arrival time, message lead time (default 180 minutes), consent_given_at.
- **food_rules**: hard rules per household: diet, no-egg weekdays, dislikes, fasting days.
- **dishes**: shared catalogue. Name (English and Hindi), tags (light, spicy, comfort, rainy, kid_friendly, high_protein, has_egg, has_roti), main ingredients, typical minutes, approximate protein per adult serving.
- **taste_scores**: per household and dish: score (-1 never, 0 okay, 1 love) plus a learned weight.
- **plans**: one row per household per date and meal: dish, status (draft, confirmed, changed, skipped), roti_total, guests, people_out, reason text, confirmed_by (user, silence).
- **plan_events**: every action: approved, swapped (from, to, mood), skipped, eating_out, guests, cook_ok, cook_out_of (item). Feeds learning.
- **pantry_signals**: items known to be in or out, with source (cook_reply, order, plan) and time.
- **shopping_items**: open list per household.
- **messages**: every outbound and inbound WhatsApp message: template, payload, status, provider ids. Used to make jobs idempotent.
