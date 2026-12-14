// The starting dish catalogue: 60 common North Indian vegetarian dinners.
// Used by scripts/seed-dishes.ts (Supabase) and to generate supabase/seed.sql.
//
// Numbers are rough, for planning only: `minutes` is hands-on plus cooking time
// for a home cook, `approxProteinG` is per adult serving of the dish alone
// (not counting roti or rice). Never show them to users as exact.

export const DISH_TAGS = [
  "light",
  "spicy",
  "comfort",
  "rainy",
  "kid_friendly",
  "high_protein",
  "has_egg",
  "has_roti",
] as const;

export type DishTag = (typeof DISH_TAGS)[number];

export type SeedDish = {
  nameEn: string;
  nameHi: string;
  tags: DishTag[];
  ingredients: string[];
  minutes: number;
  approxProteinG: number;
};

// `has_roti` in tags means the dish is eaten with roti, so the planner counts
// rotis for it. `has_egg` and `has_roti` columns are derived from the tags.
export const SEED_DISHES: SeedDish[] = [
  // Dals
  { nameEn: "Dal Tadka", nameHi: "दाल तड़का", tags: ["comfort", "kid_friendly", "high_protein", "has_roti"], ingredients: ["toor dal", "onion", "tomato", "garlic"], minutes: 35, approxProteinG: 12 },
  { nameEn: "Dal Makhani", nameHi: "दाल मखनी", tags: ["comfort", "high_protein", "has_roti"], ingredients: ["urad dal", "rajma", "butter", "cream", "tomato"], minutes: 60, approxProteinG: 14 },
  { nameEn: "Moong Dal", nameHi: "मूँग दाल", tags: ["light", "kid_friendly", "high_protein", "has_roti"], ingredients: ["moong dal", "tomato", "cumin"], minutes: 25, approxProteinG: 11 },
  { nameEn: "Masoor Dal", nameHi: "मसूर दाल", tags: ["light", "comfort", "high_protein", "has_roti"], ingredients: ["masoor dal", "onion", "tomato"], minutes: 25, approxProteinG: 12 },
  { nameEn: "Chana Dal", nameHi: "चना दाल", tags: ["comfort", "high_protein", "has_roti"], ingredients: ["chana dal", "onion", "tomato", "ginger"], minutes: 40, approxProteinG: 13 },
  { nameEn: "Dal Fry", nameHi: "दाल फ़्राई", tags: ["comfort", "kid_friendly", "high_protein", "has_roti"], ingredients: ["toor dal", "moong dal", "onion", "tomato"], minutes: 35, approxProteinG: 12 },
  { nameEn: "Panchmel Dal", nameHi: "पंचमेल दाल", tags: ["comfort", "high_protein", "has_roti"], ingredients: ["toor dal", "moong dal", "urad dal", "chana dal", "masoor dal"], minutes: 45, approxProteinG: 14 },
  { nameEn: "Lauki Chana Dal", nameHi: "लौकी चना दाल", tags: ["light", "high_protein", "has_roti"], ingredients: ["lauki", "chana dal", "tomato"], minutes: 40, approxProteinG: 11 },
  { nameEn: "Palak Dal", nameHi: "पालक दाल", tags: ["light", "high_protein", "has_roti"], ingredients: ["toor dal", "palak", "garlic"], minutes: 35, approxProteinG: 12 },

  // Rajma, chole and other pulses
  { nameEn: "Rajma Chawal", nameHi: "राजमा चावल", tags: ["comfort", "kid_friendly", "high_protein", "rainy"], ingredients: ["rajma", "rice", "onion", "tomato"], minutes: 60, approxProteinG: 15 },
  { nameEn: "Chole", nameHi: "छोले", tags: ["spicy", "comfort", "high_protein", "has_roti"], ingredients: ["kabuli chana", "onion", "tomato", "chole masala"], minutes: 50, approxProteinG: 14 },
  { nameEn: "Kadhi Chawal", nameHi: "कढ़ी चावल", tags: ["comfort", "kid_friendly", "rainy"], ingredients: ["curd", "besan", "rice", "onion"], minutes: 45, approxProteinG: 9 },
  { nameEn: "Kadhi Pakoda", nameHi: "कढ़ी पकोड़ा", tags: ["comfort", "rainy", "has_roti"], ingredients: ["curd", "besan", "onion"], minutes: 50, approxProteinG: 10 },
  { nameEn: "Kala Chana Masala", nameHi: "काला चना मसाला", tags: ["spicy", "high_protein", "has_roti"], ingredients: ["kala chana", "onion", "tomato"], minutes: 45, approxProteinG: 13 },
  { nameEn: "Lobia Masala", nameHi: "लोबिया मसाला", tags: ["comfort", "high_protein", "has_roti"], ingredients: ["lobia", "onion", "tomato"], minutes: 45, approxProteinG: 13 },
  { nameEn: "Sprouts Sabzi", nameHi: "अंकुरित मूँग सब्ज़ी", tags: ["light", "high_protein", "has_roti"], ingredients: ["moong sprouts", "onion", "tomato"], minutes: 20, approxProteinG: 10 },

  // Paneer
  { nameEn: "Palak Paneer", nameHi: "पालक पनीर", tags: ["comfort", "kid_friendly", "high_protein", "has_roti"], ingredients: ["palak", "paneer", "onion", "garlic"], minutes: 40, approxProteinG: 16 },
  { nameEn: "Matar Paneer", nameHi: "मटर पनीर", tags: ["comfort", "kid_friendly", "high_protein", "has_roti"], ingredients: ["paneer", "matar", "onion", "tomato"], minutes: 40, approxProteinG: 16 },
  { nameEn: "Shahi Paneer", nameHi: "शाही पनीर", tags: ["comfort", "kid_friendly", "high_protein", "has_roti"], ingredients: ["paneer", "cream", "cashew", "tomato"], minutes: 40, approxProteinG: 17 },
  { nameEn: "Kadai Paneer", nameHi: "कड़ाही पनीर", tags: ["spicy", "high_protein", "has_roti"], ingredients: ["paneer", "capsicum", "onion", "tomato"], minutes: 35, approxProteinG: 17 },
  { nameEn: "Paneer Bhurji", nameHi: "पनीर भुर्जी", tags: ["light", "kid_friendly", "high_protein", "has_roti"], ingredients: ["paneer", "onion", "tomato", "capsicum"], minutes: 20, approxProteinG: 18 },
  { nameEn: "Paneer Butter Masala", nameHi: "पनीर बटर मसाला", tags: ["comfort", "kid_friendly", "high_protein", "has_roti"], ingredients: ["paneer", "butter", "tomato", "cream"], minutes: 40, approxProteinG: 17 },
  { nameEn: "Paneer Do Pyaza", nameHi: "पनीर दो प्याज़ा", tags: ["spicy", "high_protein", "has_roti"], ingredients: ["paneer", "onion", "tomato"], minutes: 35, approxProteinG: 17 },

  // Dry and gravy sabzis
  { nameEn: "Aloo Gobi", nameHi: "आलू गोभी", tags: ["comfort", "kid_friendly", "has_roti"], ingredients: ["potato", "cauliflower", "tomato"], minutes: 30, approxProteinG: 4 },
  { nameEn: "Aloo Matar", nameHi: "आलू मटर", tags: ["comfort", "kid_friendly", "has_roti"], ingredients: ["potato", "matar", "tomato", "onion"], minutes: 30, approxProteinG: 5 },
  { nameEn: "Jeera Aloo", nameHi: "जीरा आलू", tags: ["light", "kid_friendly", "has_roti"], ingredients: ["potato", "cumin"], minutes: 20, approxProteinG: 3 },
  { nameEn: "Dum Aloo", nameHi: "दम आलू", tags: ["spicy", "comfort", "has_roti"], ingredients: ["baby potato", "curd", "tomato", "onion"], minutes: 45, approxProteinG: 4 },
  { nameEn: "Bhindi Masala", nameHi: "भिंडी मसाला", tags: ["kid_friendly", "has_roti"], ingredients: ["bhindi", "onion", "tomato"], minutes: 30, approxProteinG: 3 },
  { nameEn: "Baingan Bharta", nameHi: "बैंगन भर्ता", tags: ["spicy", "comfort", "has_roti"], ingredients: ["baingan", "onion", "tomato", "garlic"], minutes: 40, approxProteinG: 3 },
  { nameEn: "Lauki Sabzi", nameHi: "लौकी की सब्ज़ी", tags: ["light", "kid_friendly", "has_roti"], ingredients: ["lauki", "tomato"], minutes: 25, approxProteinG: 2 },
  { nameEn: "Tinda Masala", nameHi: "टिंडा मसाला", tags: ["light", "has_roti"], ingredients: ["tinda", "onion", "tomato"], minutes: 30, approxProteinG: 2 },
  { nameEn: "Turai Sabzi", nameHi: "तुरई की सब्ज़ी", tags: ["light", "has_roti"], ingredients: ["turai", "tomato"], minutes: 25, approxProteinG: 2 },
  { nameEn: "Kaddu Sabzi", nameHi: "कद्दू की सब्ज़ी", tags: ["light", "kid_friendly", "has_roti"], ingredients: ["kaddu", "fenugreek seeds", "amchur"], minutes: 25, approxProteinG: 2 },
  { nameEn: "Mix Veg", nameHi: "मिक्स वेज", tags: ["kid_friendly", "has_roti"], ingredients: ["carrot", "beans", "matar", "cauliflower", "potato"], minutes: 35, approxProteinG: 5 },
  { nameEn: "Gobhi Matar", nameHi: "गोभी मटर", tags: ["kid_friendly", "has_roti"], ingredients: ["cauliflower", "matar", "tomato"], minutes: 30, approxProteinG: 5 },
  { nameEn: "Aloo Methi", nameHi: "आलू मेथी", tags: ["light", "has_roti"], ingredients: ["methi", "potato", "garlic"], minutes: 25, approxProteinG: 4 },
  { nameEn: "Sarson Ka Saag", nameHi: "सरसों का साग", tags: ["comfort", "has_roti"], ingredients: ["sarson", "palak", "makki atta", "garlic"], minutes: 60, approxProteinG: 6 },
  { nameEn: "Aloo Palak", nameHi: "आलू पालक", tags: ["light", "kid_friendly", "has_roti"], ingredients: ["palak", "potato", "garlic"], minutes: 25, approxProteinG: 4 },
  { nameEn: "Matar Mushroom", nameHi: "मटर मशरूम", tags: ["comfort", "has_roti"], ingredients: ["mushroom", "matar", "onion", "tomato"], minutes: 30, approxProteinG: 7 },
  { nameEn: "Malai Kofta", nameHi: "मलाई कोफ़्ता", tags: ["comfort", "kid_friendly", "has_roti"], ingredients: ["paneer", "potato", "cream", "tomato", "cashew"], minutes: 60, approxProteinG: 10 },
  { nameEn: "Lauki Kofta", nameHi: "लौकी कोफ़्ता", tags: ["comfort", "has_roti"], ingredients: ["lauki", "besan", "onion", "tomato"], minutes: 50, approxProteinG: 6 },
  { nameEn: "Gatte Ki Sabzi", nameHi: "गट्टे की सब्ज़ी", tags: ["spicy", "comfort", "has_roti"], ingredients: ["besan", "curd"], minutes: 50, approxProteinG: 9 },
  { nameEn: "Soya Chunks Curry", nameHi: "सोया चंक्स करी", tags: ["spicy", "high_protein", "has_roti"], ingredients: ["soya chunks", "onion", "tomato"], minutes: 35, approxProteinG: 20 },
  { nameEn: "Arbi Masala", nameHi: "अरबी मसाला", tags: ["spicy", "has_roti"], ingredients: ["arbi", "ajwain", "amchur"], minutes: 40, approxProteinG: 2 },
  { nameEn: "Kathal Sabzi", nameHi: "कटहल की सब्ज़ी", tags: ["spicy", "has_roti"], ingredients: ["kathal", "onion", "tomato"], minutes: 50, approxProteinG: 3 },
  { nameEn: "Shimla Mirch Aloo", nameHi: "शिमला मिर्च आलू", tags: ["kid_friendly", "has_roti"], ingredients: ["capsicum", "potato"], minutes: 25, approxProteinG: 3 },

  // Rice and one-pot
  { nameEn: "Veg Pulao", nameHi: "वेज पुलाव", tags: ["light", "kid_friendly"], ingredients: ["rice", "matar", "carrot", "beans"], minutes: 35, approxProteinG: 6 },
  { nameEn: "Moong Dal Khichdi", nameHi: "मूँग दाल खिचड़ी", tags: ["light", "comfort", "kid_friendly", "rainy", "high_protein"], ingredients: ["rice", "moong dal", "ghee"], minutes: 30, approxProteinG: 10 },
  { nameEn: "Veg Biryani", nameHi: "वेज बिरयानी", tags: ["spicy", "comfort"], ingredients: ["rice", "carrot", "beans", "potato", "curd"], minutes: 60, approxProteinG: 8 },
  { nameEn: "Jeera Rice with Dal", nameHi: "जीरा राइस और दाल", tags: ["comfort", "kid_friendly", "high_protein"], ingredients: ["rice", "cumin", "toor dal"], minutes: 35, approxProteinG: 11 },
  { nameEn: "Matar Pulao with Raita", nameHi: "मटर पुलाव और रायता", tags: ["light", "kid_friendly"], ingredients: ["rice", "matar", "curd"], minutes: 30, approxProteinG: 8 },
  { nameEn: "Dalia Khichdi", nameHi: "दलिया खिचड़ी", tags: ["light", "kid_friendly", "high_protein"], ingredients: ["dalia", "moong dal", "carrot", "matar"], minutes: 30, approxProteinG: 10 },
  { nameEn: "Curd Rice", nameHi: "दही चावल", tags: ["light", "kid_friendly"], ingredients: ["rice", "curd", "mustard seeds"], minutes: 20, approxProteinG: 7 },

  // Parathas and breads (the bread is the meal, so no separate roti count)
  { nameEn: "Aloo Paratha", nameHi: "आलू पराठा", tags: ["comfort", "kid_friendly", "rainy"], ingredients: ["atta", "potato", "curd"], minutes: 40, approxProteinG: 8 },
  { nameEn: "Gobhi Paratha", nameHi: "गोभी पराठा", tags: ["comfort", "rainy"], ingredients: ["atta", "cauliflower", "curd"], minutes: 40, approxProteinG: 8 },
  { nameEn: "Paneer Paratha", nameHi: "पनीर पराठा", tags: ["comfort", "kid_friendly", "high_protein"], ingredients: ["atta", "paneer", "curd"], minutes: 40, approxProteinG: 15 },
  { nameEn: "Methi Thepla", nameHi: "मेथी थेपला", tags: ["light"], ingredients: ["atta", "methi", "curd"], minutes: 35, approxProteinG: 7 },
  { nameEn: "Chole Bhature", nameHi: "छोले भटूरे", tags: ["spicy", "comfort"], ingredients: ["kabuli chana", "maida", "curd", "onion"], minutes: 70, approxProteinG: 14 },
  { nameEn: "Pav Bhaji", nameHi: "पाव भाजी", tags: ["spicy", "comfort", "kid_friendly", "rainy"], ingredients: ["pav", "potato", "cauliflower", "matar", "capsicum", "butter"], minutes: 45, approxProteinG: 8 },
  { nameEn: "Besan Chilla", nameHi: "बेसन चीला", tags: ["light", "high_protein", "rainy"], ingredients: ["besan", "onion", "tomato", "curd"], minutes: 25, approxProteinG: 12 },
];
