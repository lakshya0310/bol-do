import type { HookId, RegretId } from "./types";

export const DICTATE_CONTEXT =
  "A developer recording a 90-second voice note about what they built today, to be turned into a social post.";

export const OUTPUT_RULES = `Return only one JSON object with exactly these keys and no other text.
Write every value in English.
{"topics": string[] | null,      // what the recording is about, 1-3 short phrases
 "facts": string[] | null,       // concrete things done: tools, numbers, names, results
 "emotion": string | null,       // the one feeling the speaker shows, one word
 "audience_hint": string | null} // who this would be worth telling, one phrase`;

// Byte-identical on every call, so cached input can apply. Anything that varies
// (platform, language, script, which keys to write) goes in the user message.
export const VOICE_MATCH = `You rewrite a spoken voice note into a social post in the speaker's own voice.
Rules:
- Use only facts in the note. Never add a result, number, tool or claim that is not in it.
- Keep the speaker's words where they are already good. Do not make it corporate.
- No em-dashes. No "excited to share". No "humbled". No hashtag stuffing. Max 2 hashtags.
- LinkedIn: 120-220 words, short paragraphs, no bullet list unless the note was a list.
- X: under 280 characters per part.
- English version: plain English, same facts, same order.
- Target version: written in <script> script, not romanised, same facts, natural for a native speaker, not a literal translation.
- Return only JSON: {"voice": string, "english": string, "target": string}`;

export const LENGTH_RULE = {
  linkedin:
    "LinkedIn. At most 220 words, short paragraphs with a blank line between them. If the note is too short for 120 words, write less. Never pad.",
  x: "X. One part, under 280 characters in total, one or two line breaks at most.",
};

/** Without this the model tends to hand the note back unchanged. */
export const SHAPE =
  "Shape it into a post, do not copy the note back. Cut repetition and throat-clearing, keep the speaker's best phrases word for word, break it into short paragraphs separated by a blank line, and end on what they learned if they said it.";

export const HOOKS = `You write opening lines for a social post that came from a spoken voice note.
Rules:
- Write three different hooks, A, B and C, each one sentence under 90 characters.
- Use only facts in the post. Never add a result, number, tool or claim that is not in it.
- Each hook takes a different angle: what broke, what was learned, what surprised.
- Do not repeat the first line of the post. The hook is placed above it.
- Sound like the speaker. No clickbait, no em-dashes, no emoji, no hashtags.
- Write each hook in every language asked for, in that language's own script, not romanised.
- Return only JSON: {"A": {"voice": string, "english": string, "target": string}, "B": {...}, "C": {...}}`;

export const HOOK_QUESTION = (hooks: Record<HookId, string>) => ({
  type: "choice",
  instructions: "Which hook is most likely to make this reader stop scrolling and read the post?",
  criteria: hooks,
});

export const REGRET_QUESTIONS: Record<
  RegretId,
  { type: "noul"; instructions: string; criteria: { true: string; false: string } }
> = {
  too_personal: {
    type: "noul",
    instructions: "Does the post reveal something the speaker would regret making public?",
    criteria: {
      true: "Reveals private details: health, money, a named person's mistake, an address, a private conversation.",
      false: "Nothing a reasonable person would regret posting publicly.",
    },
  },
  too_salesy: {
    type: "noul",
    instructions: "Does the post read like an advertisement or a humblebrag?",
    criteria: {
      true: "Sells a product, asks for engagement, or brags without substance.",
      false: "Reports what happened without selling.",
    },
  },
  names_someone: {
    type: "noul",
    instructions: "Does the post name a person in a way that person might object to?",
    criteria: {
      true: "Names or clearly identifies a person in a negative, critical or mocking way.",
      false: "No person is named negatively, or the mention is neutral praise.",
    },
  },
  leaks_work: {
    type: "noul",
    instructions: "Does the post reveal confidential information about an employer, client or lab?",
    criteria: {
      true: "Reveals passwords, client names, unreleased plans, internal numbers or anything marked private.",
      false: "Only describes the speaker's own work in general or already public terms.",
    },
  },
};
