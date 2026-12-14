# Product spec: MVP for test families

## Problem
Every Indian household asks "aaj kya banega?" several times a day, then finds ingredients missing. Where there's a cook, someone has to brief her daily. Families also want healthier food (protein, weight, kids, elders) but have no time to plan for it.

## Who it's for (MVP)
- **Primary:** a working parent in a metro (Noida, Gurgaon, Pune, Bangalore) who manages the kitchen.
- **Household:** 2 to 5 people, often a young child, sometimes elders.
- **Cook:** part-time cook who comes for one or two meals, or nobody (we cook ourselves).

## The core loop
1. Setup in about 2 minutes (taste swipe, then essentials).
2. A weekly plan is drafted silently in the background.
3. **9 PM daily:** one WhatsApp message to the family: tomorrow's dinner, roti count, anything to buy. Buttons: OK, Change. No reply by 10 PM = OK.
4. **Cook's message** goes out at her time (default 3 hours before arrival): Hindi text and voice note, roti count, per-person notes. She replies "haan" or "kuch khatam hai".
5. Groceries: when something's missing, the 9 PM message offers "Order", which opens a prefilled list to share or a quick-commerce deep link.
6. Feedback is learned from actions (OK, swaps, skips, cook's replies), not forms.

## Screens (match the canvas "Test version" page)
1. **Taste:** one dish card at a time with Never / Okay / Love it. 20 dishes, skippable. Progress bar.
2. **Essentials:** people (name, goal, roti count with steppers), who cooks (A cook / We do / A mix, with arrival time), no-egg days (7 toggles). Button: "Plan our week".
3. **Home (tomorrow):** photo, dish name as big headline, one-line reason ("You loved it last week. Paneer is already in the fridge."), three facts (roti, cook time, to buy), one line per person's plate. Buttons: Looks good / Change. "Change" opens a bottom sheet: moods (Lighter, Spicy, Comfort, Rainy day), 3 options, "You're eating out", "Guests coming".
4. **9 PM WhatsApp message:** dinner card with photo, facts, OK / Change. Change deep-links to Home with the sheet open.
5. **Cook's message (Hindi):** voice note, dish + roti count in large text, up to 3 bullet notes, reply buttons हाँ, ठीक है / कुछ ख़त्म है.

## Rules
- Only dinner is planned with the cook in MVP. Breakfast and lunch are optional quick ideas shown in the app, never messaged.
- Roti total = sum of each eating member's count, minus anyone eating out, plus guests (2 each by default).
- No-egg days: no dish containing egg on those weekdays.
- Toddler mode: no green chilli, soft texture; the cook note says to take the child's portion out before the tadka.
- Weight-loss goal: suggest fewer roti or rice plus extra salad or sabzi. Never shame or count calories in messages.
- Protein goal: suggest add-ons (curd, paneer, dal, egg where allowed).
- Weather: rain → warm, comfort and pakoda-style evening options; heat above 38°C → curd, chaas, light; cold below 12°C → soups, greens.
- Cook says something is out → add to the shopping list and mention it in the next 9 PM message.
- Change after the cook's message is sent → send her a short update message.

## Out of scope for MVP
Tiffin planner, fussy eater mode, family voting, snacks, weekly recap, kids' stars, family circle, payments, native apps, auto-ordering groceries. (Designs exist on the canvas "Exploration" page for later.)

## Success measures for the pilot
- % of days the plan goes ahead with no change or one swap
- % of days the cook replies or follows the menu
- Households still active in week 3
- Swaps per week (learning signal)
- Qualitative: "would you be upset if this went away?"
