# WhatsApp message templates

> **Superseded for submission.** The versions to submit to Meta are in the approval pack (https://claude.ai/artifact/LppFvAuLTTh47BEvdY8jLW) and, as code, in `lib/whatsapp/templates.ts`. They fix bodies that start or end with a variable, add an "आवाज़ में सुनें" button (audio can only be sent after she replies), and make `cook_intro` a fallback: the cook messages first from the family's QR code. The text below is the original brief.

Messages that start a conversation (outside the 24-hour window) must be pre-approved templates. Submit these early: approval can take time. Use the "Utility" category. Variables are `{{1}}`, `{{2}}`, and so on. Exact rules and pricing come from Meta and your provider; check their current docs.

## family_tomorrow_dinner (en, with header image)
Body:
Tomorrow's dinner: *{{1}}*
{{2}} roti · {{3}} gets it at {{4}} · {{5}}
{{6}}
No reply by 10 PM means OK.
Buttons (quick reply): OK · Change

Example: {{1}} Palak paneer & roti, {{2}} 5, {{3}} Sunita, {{4}} 4 PM, {{5}} paneer is at home, {{6}} Rain tomorrow, so we kept it warm.

## family_tomorrow_dinner (hi)
कल का खाना: *{{1}}*
{{2}} रोटी · {{3}} को {{4}} बजे भेजेंगे · {{5}}
{{6}}
रात 10 बजे तक जवाब नहीं आया तो यही बनेगा।
Buttons: ठीक है · बदलना है

## cook_daily_menu (hi, sent with a voice note right after)
नमस्ते {{1}} जी,
आज: *{{2}} + {{3}} रोटी*
{{4}}
Buttons (quick reply): हाँ, ठीक है · कुछ ख़त्म है

Example: {{1}} सुनीता, {{2}} पालक पनीर, {{3}} 5, {{4}} • छोटी के लिए मिर्च नहीं • भैया के लिए सलाद • पनीर फ्रिज में है

## cook_menu_update (hi)
{{1}} जी, आज खाने में बदलाव: *{{2}} + {{3}} रोटी*. {{4}}
Buttons: हाँ, ठीक है

## cook_intro (hi, first message, needs her consent)
नमस्ते {{1}} जी, मैं {{2}} परिवार की तरफ़ से "{{3}}" हूँ। रोज़ शाम {{4}} बजे आपको आज का खाना यहाँ बताऊँगी, आवाज़ में भी। ठीक है?
Buttons: हाँ · नहीं

## Inbound replies to handle
- Family: "OK", "Change", free text or voice ("kal rajma nahi") → AI maps to a change
- Cook: "हाँ", "कुछ ख़त्म है" → ask "क्या ख़त्म है?" → free text or voice ("tamatar") → pantry signal + shopping item + note in the next family message
