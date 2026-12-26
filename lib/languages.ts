export type Lang = {
  id: string;
  label: string;
  native: string;
  script: string; // named in the prompt
  range: RegExp; // one letter of that script, used to catch romanised output
  dict: string; // Dictate code
  tts: string; // Bulbul and cloning code
  persona: string; // bulbul:v4-flash speaker
};

// The single source of truth. Odia is the trap: Dictate wants or-IN, Bulbul wants od-IN.
export const LANGS: Lang[] = [
  { id: "hi", label: "Hindi", native: "हिन्दी", script: "Devanagari", range: /\p{Script=Devanagari}/gu, dict: "hi-IN", tts: "hi-IN", persona: "simran_hi_narration" },
  { id: "bn", label: "Bengali", native: "বাংলা", script: "Bengali", range: /\p{Script=Bengali}/gu, dict: "bn-IN", tts: "bn-IN", persona: "arnab_bn_conversation" },
  { id: "ta", label: "Tamil", native: "தமிழ்", script: "Tamil", range: /\p{Script=Tamil}/gu, dict: "ta-IN", tts: "ta-IN", persona: "gokul_ta_narration" },
  { id: "te", label: "Telugu", native: "తెలుగు", script: "Telugu", range: /\p{Script=Telugu}/gu, dict: "te-IN", tts: "te-IN", persona: "kavitha_te_conversation" },
  { id: "kn", label: "Kannada", native: "ಕನ್ನಡ", script: "Kannada", range: /\p{Script=Kannada}/gu, dict: "kn-IN", tts: "kn-IN", persona: "chaitra_kn_conversation" },
  { id: "ml", label: "Malayalam", native: "മലയാളം", script: "Malayalam", range: /\p{Script=Malayalam}/gu, dict: "ml-IN", tts: "ml-IN", persona: "anagha_ml_companion" },
  { id: "mr", label: "Marathi", native: "मराठी", script: "Devanagari", range: /\p{Script=Devanagari}/gu, dict: "mr-IN", tts: "mr-IN", persona: "ishita_mr_conversational" },
  { id: "gu", label: "Gujarati", native: "ગુજરાતી", script: "Gujarati", range: /\p{Script=Gujarati}/gu, dict: "gu-IN", tts: "gu-IN", persona: "bhavik_gu_conversation" },
  { id: "pa", label: "Punjabi", native: "ਪੰਜਾਬੀ", script: "Gurmukhi", range: /\p{Script=Gurmukhi}/gu, dict: "pa-IN", tts: "pa-IN", persona: "anand_pa_conversation" },
  { id: "or", label: "Odia", native: "ଓଡ଼ିଆ", script: "Odia", range: /\p{Script=Oriya}/gu, dict: "or-IN", tts: "od-IN", persona: "soumya_or_stories" },
];

/** The eleventh output. Not claimed as an Indian language. */
export const ENGLISH: Lang = {
  id: "en", label: "English", native: "English", script: "Latin", range: /\p{Script=Latin}/gu,
  dict: "en-IN", tts: "en-IN", persona: "aparna_en_companion",
};

/** Languages Bulbul cannot speak. Text only, through Sarvam Translate, and not part of the ten-language claim. */
export type ExtraLang = { id: string; label: string; native: string; code: string };
export const EXTRA: ExtraLang[] = [
  { id: "as", label: "Assamese", native: "অসমীয়া", code: "as-IN" },
  { id: "brx", label: "Bodo", native: "बर'", code: "brx-IN" },
  { id: "doi", label: "Dogri", native: "डोगरी", code: "doi-IN" },
  { id: "ks", label: "Kashmiri", native: "کٲشُر", code: "ks-IN" },
  { id: "kok", label: "Konkani", native: "कोंकणी", code: "kok-IN" },
  { id: "mai", label: "Maithili", native: "मैथिली", code: "mai-IN" },
  { id: "mni", label: "Manipuri", native: "ꯃꯩꯇꯩꯂꯣꯟ", code: "mni-IN" },
  { id: "ne", label: "Nepali", native: "नेपाली", code: "ne-IN" },
  { id: "sa", label: "Sanskrit", native: "संस्कृतम्", code: "sa-IN" },
  { id: "sat", label: "Santali", native: "ᱥᱟᱱᱛᱟᱲᱤ", code: "sat-IN" },
  { id: "sd", label: "Sindhi", native: "सिन्धी", code: "sd-IN" },
  { id: "ur", label: "Urdu", native: "اردو", code: "ur-IN" },
];
export const extraById = (id: string) => EXTRA.find((l) => l.id === id);

export const DEFAULT_TARGET = "hi";
/** One of the ten. Check extraById first: an unknown id falls back to Hindi here. */
export const byId = (id: string) => LANGS.find((l) => l.id === id) ?? LANGS[0];
export const targetLabel = (id: string) => (extraById(id) ?? byId(id)).label;
/** Any language the app can speak, English included; undefined for the rest. */
export const spoken = (id: string) => (id === "en" ? ENGLISH : LANGS.find((l) => l.id === id));
export const byDictCode = (code: string | null) =>
  [...LANGS, ENGLISH].find((l) => l.dict === code || l.tts === code);
export const optionLabel = (l: { id: string; native: string; label: string }) => (l.id === "en" ? "English" : `${l.native} (${l.label})`);
