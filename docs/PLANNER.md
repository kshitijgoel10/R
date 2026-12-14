# Planner: how plans are made, changed and learned

Rules decide what is allowed. Scoring decides what's best. The AI writes the words and handles fuzzy requests. Never let the AI break a hard rule: filter first, then ask it to choose.

## 1. Filter (hard rules, code only)
Remove dishes that:
- break diet (egg on a no-egg weekday, non-veg for veg households)
- contain a dislike
- fall on a fasting day without being fasting food
- were planned in the last 6 days (no repeats)
- need an ingredient marked "out" with no time to buy it (cook message already sent)
- are taste score -1 (Never)

## 2. Score (simple, explainable)
score = taste (love +3, okay +1)
      + learned_weight (from plan_events, see 4)
      + context fit (weather tag match +2, weekday pattern +1)
      + pantry (main ingredient at home +2, leftovers usable +2)
      + goals (each member goal served by the dish +1)
      + variety (different from yesterday's type +1)
      + exploration (10% of picks: a dish not yet tried but similar to a "love" dish)

Keep the top 3 with a short reason each. The reason must be true, for example "Paneer is already in the fridge."

## 3. Per-person plates and counts (code)
- roti_total = sum(default_roti of members eating) + 2 × guests, if the dish has roti
- lose_weight: one less roti or half the rice, add salad or extra sabzi
- more_protein: add curd, extra paneer or dal (egg only on allowed days)
- toddler: no chilli, soft; cook note "take her portion out before the tadka"
- low_salt: cook note "less salt in X's portion"

## 4. Learning (start simple)
Update `taste_scores.learned_weight` from events, with decay over ~8 weeks:
- confirmed by user: +0.5; confirmed by silence: +0.2
- swapped away: -1 for the dish; +1 for the dish chosen; store the mood
- swapped away on the same weekday 3 times: add a weekday penalty for that dish type
- cook "out of X" twice in a month: suggest X goes on the regular list
- roti left over (future: ask once a week): adjust a member's default by 1

Show learning back in reasons: "We kept Mondays light, like you usually do."
Later (hundreds of households): replace hand weights with a contextual bandit using the same events.

## 5. AI usage (Claude API)
- **Choose and explain:** given the top candidates, household context and weather, return JSON `{dish_id, reason, per_person_notes}`. Validate with Zod.
- **Fuzzy changes:** "kal rajma nahi, chole chahiye", "something light" → map to a mood or dish id from candidates.
- **Hindi cook message:** given dish, roti_total and notes, return short Hindi (Devanagari) text, max 3 bullets, warm and respectful ("ji"). Never invent ingredients.
- Prompts live in `lib/ai/prompts/`, each with an example input and output in tests.
