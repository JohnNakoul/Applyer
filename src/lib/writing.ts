/**
 * Writing rules for everything the AI writes on the user's behalf (resume bullets, cover letters,
 * form answers). Condensed from the no-ai-slop skill (.claude/skills/no-ai-slop, MIT, Peter Yang).
 */
export const BANNED_WORDS = [
  "delve", "foster", "leverage", "leveraged", "leveraging", "utilize", "utilized", "utilizing", "facilitate", "facilitated", "empower", "streamline", "streamlined",
  "robust", "cutting-edge", "paradigm", "game changer", "tapestry", "realm", "beacon", "multifaceted", "meticulous", "meticulously",
  "intricate", "paramount", "transformative", "elevate", "elevated", "embark", "supercharge", "harness", "harnessed", "ever-evolving",
  "spearheaded", "synergy", "synergies", "seamless", "seamlessly", "passionate", "dynamic", "results-driven", "go-getter",
];

export const WEAK_OPENERS = ["responsible for", "worked on", "helped", "assisted with", "involved in", "participated in", "tasked with", "duties included"];

export const WRITING_RULES = `Writing rules (no AI slop):
- Plain, specific, human. Concrete facts, names, numbers and mechanisms beat abstractions.
- Never use these words: ${BANNED_WORDS.slice(0, 26).join(", ")}, spearheaded, synergy, seamless, passionate.
- No filler phrases ("it's worth noting", "in today's world", "at the end of the day", "in order to").
- No "not X but Y" contrasts, rhetorical questions, colon reveals, dramatic fragments, or closing one-liners.
- Active voice with a strong past-tense verb for resume bullets (Built, Cut, Shipped, Designed, Migrated).
- Don't invent facts, metrics, tools or outcomes that the source material doesn't support.
- No em dashes in short text. No emoji.`;

/** Words from BANNED_WORDS found in a piece of text (case-insensitive, whole words). */
export function findBanned(text: string): string[] {
  const t = text.toLowerCase();
  return BANNED_WORDS.filter((w) => new RegExp(`(^|[^a-z])${w.replace(/[-]/g, "[- ]")}($|[^a-z])`).test(t));
}
