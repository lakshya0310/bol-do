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

export const DEFAULT_TARGET = "hi";
export const byId = (id: string) => LANGS.find((l) => l.id === id) ?? LANGS[0];
/** Any language the app can speak, English included; undefined for the rest. */
export const spoken = (id: string) => (id === "en" ? ENGLISH : LANGS.find((l) => l.id === id));
export const byDictCode = (code: string | null) =>
  [...LANGS, ENGLISH].find((l) => l.dict === code || l.tts === code);
export const optionLabel = (l: Lang) => (l.id === "en" ? "English" : `${l.native} (${l.label})`);
