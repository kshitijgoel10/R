// What the cook types ("दही", "tamatar", "tomatoes") mapped to the dish
// catalogue's ingredient names ("curd", "tomato"), so the planner knows what
// has run out. Unknown items are kept as typed (lower-case).

const ALIASES: Record<string, string[]> = {
  ajwain: ["अजवाइन", "ajwain"],
  amchur: ["अमचूर", "amchoor", "aamchur"],
  arbi: ["अरबी", "colocasia"],
  atta: ["आटा", "aata", "wheat flour", "flour"],
  "baby potato": ["छोटे आलू", "baby potatoes"],
  baingan: ["बैंगन", "baigan", "brinjal", "eggplant"],
  beans: ["बीन्स", "फली", "french beans"],
  besan: ["बेसन", "gram flour"],
  bhindi: ["भिंडी", "okra", "lady finger", "ladyfinger"],
  butter: ["मक्खन", "makkhan"],
  capsicum: ["शिमला मिर्च", "shimla mirch", "bell pepper"],
  carrot: ["गाजर", "gajar", "carrots"],
  cashew: ["काजू", "kaju", "cashews"],
  cauliflower: ["फूलगोभी", "गोभी", "gobhi", "gobi", "phool gobhi"],
  "chana dal": ["चना दाल", "chane ki dal"],
  "chole masala": ["छोले मसाला"],
  cream: ["मलाई", "malai", "fresh cream"],
  cumin: ["जीरा", "jeera", "zeera"],
  curd: ["दही", "dahi", "yogurt", "yoghurt"],
  dalia: ["दलिया", "daliya", "broken wheat"],
  "fenugreek seeds": ["मेथी दाना", "methi dana"],
  garlic: ["लहसुन", "lahsun", "lehsun"],
  ghee: ["घी"],
  ginger: ["अदरक", "adrak"],
  "kabuli chana": ["काबुली चना", "छोले", "chole", "chickpeas"],
  kaddu: ["कद्दू", "pumpkin"],
  "kala chana": ["काला चना"],
  kathal: ["कटहल", "jackfruit"],
  lauki: ["लौकी", "ghiya", "घिया", "bottle gourd"],
  lobia: ["लोबिया", "black eyed peas"],
  maida: ["मैदा"],
  "makki atta": ["मक्की का आटा", "makki ka atta", "corn flour", "maize flour"],
  "masoor dal": ["मसूर दाल", "masoor"],
  matar: ["मटर", "peas", "green peas"],
  methi: ["मेथी", "fenugreek"],
  "moong dal": ["मूँग दाल", "मूंग दाल", "moong"],
  "moong sprouts": ["अंकुरित मूँग", "sprouts", "ankurit moong"],
  mushroom: ["मशरूम", "mushrooms"],
  "mustard seeds": ["राई", "सरसों के दाने", "rai"],
  onion: ["प्याज़", "प्याज", "pyaz", "pyaaz", "kanda", "onions"],
  palak: ["पालक", "spinach"],
  paneer: ["पनीर", "cottage cheese"],
  pav: ["पाव", "pav bread", "bread"],
  potato: ["आलू", "aloo", "alu", "potatoes"],
  rajma: ["राजमा", "kidney beans"],
  rice: ["चावल", "chawal", "chaawal"],
  sarson: ["सरसों", "सरसों का साग", "mustard greens"],
  "soya chunks": ["सोया", "soya", "soya badi", "nutrela"],
  tinda: ["टिंडा"],
  tomato: ["टमाटर", "tamatar", "tomatoes", "tamatar"],
  "toor dal": ["तूर दाल", "अरहर दाल", "arhar dal", "arhar", "toor", "tuvar dal"],
  turai: ["तोरई", "तुरई", "tori", "ridge gourd"],
  "urad dal": ["उड़द दाल", "उड़द", "urad"],
};

const LOOKUP = new Map<string, string>();
for (const [name, aliases] of Object.entries(ALIASES)) {
  LOOKUP.set(name, name);
  for (const a of aliases) LOOKUP.set(a.toLowerCase(), name);
}

export function normalizeIngredient(text: string): string {
  const t = text.trim().toLowerCase().replace(/\s+/g, " ");
  return LOOKUP.get(t) ?? LOOKUP.get(t.replace(/(es|s)$/, "")) ?? t;
}

export const KNOWN_INGREDIENTS = Object.keys(ALIASES);
