/**
 * Instant Offline Local Q&A Scoring Engine
 * Zero network calls — scores structured Winter Emergency Knowledge Base entries
 * with tokenization, synonym expansion (EN + common TR terms), and phrase matching.
 */

import { KB_ARTICLES } from "@/lib/knowledgeBase";
import type { KBCategory, QAResult } from "@/types/cryoecho";

const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "to", "of", "in", "on", "at", "for", "and", "or",
  "with", "what", "how", "do", "i", "my", "we", "me", "should", "can", "if", "when", "get", "got",
  "someone", "person", "very", "it", "this", "that", "from", "have", "has", "out", "into",
  "ne", "nasıl", "ve", "bir", "bu", "da", "de", "için", "var", "mi", "mı", "yapmalıyım", "olursa",
]);

const SYNONYMS: Record<string, string[]> = {
  car: ["vehicle", "auto", "truck", "stuck", "stranded", "whiteout"],
  vehicle: ["car", "stuck", "stranded", "road"],
  stuck: ["stranded", "snow", "car", "vehicle", "blizzard"],
  cold: ["hypothermia", "freezing", "shivering", "frostbite"],
  freeze: ["frostbite", "frostnip", "freezing", "hypothermia", "numb"],
  freezing: ["hypothermia", "frostbite", "cold", "shivering"],
  numb: ["frostbite", "fingers", "toes", "waxy"],
  hand: ["fingers", "frostbite", "gloves"],
  hands: ["fingers", "frostbite", "gloves"],
  finger: ["fingers", "frostbite", "numb"],
  foot: ["toes", "frostbite", "feet"],
  feet: ["toes", "frostbite", "boots"],
  headache: ["co", "carbon", "monoxide", "dizzy", "nausea", "exhaust", "fume"],
  dizzy: ["co", "carbon", "monoxide", "headache", "nausea"],
  nausea: ["co", "carbon", "monoxide", "dizzy", "headache"],
  exhaust: ["tailpipe", "co", "carbon", "monoxide", "idling", "fume"],
  fume: ["co", "carbon", "monoxide", "exhaust", "gas"],
  gas: ["co", "carbon", "monoxide", "generator", "heater"],
  heater: ["heating", "outage", "co", "furnace", "stove"],
  power: ["outage", "blackout", "electricity", "heating", "generator"],
  blackout: ["outage", "power", "heating"],
  christmas: ["holiday", "tree", "lights", "candle", "cabin", "fire"],
  xmas: ["holiday", "christmas", "tree", "lights", "candle"],
  candle: ["candles", "fire", "holiday", "tree"],
  chimney: ["flue", "cabin", "stove", "fireplace", "ash"],
  confused: ["hypothermia", "slurred", "shivering", "drowsy"],
  shiver: ["shivering", "hypothermia", "cold"],
  shivering: ["hypothermia", "cold", "confused"],
  donma: ["frostbite", "hypothermia"],
  hipotermi: ["hypothermia", "shivering"],
  araba: ["car", "vehicle", "stranded"],
  araç: ["car", "vehicle", "stranded"],
  elektrik: ["power", "outage", "blackout"],
  soba: ["stove", "cabin", "chimney", "co"],
};

function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(query: string): string[] {
  const raw = normalize(query).split(" ").filter(Boolean);
  return raw.filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

function expandTokens(tokens: string[]): Map<string, number> {
  const weights = new Map<string, number>();
  for (const t of tokens) {
    weights.set(t, Math.max(weights.get(t) ?? 0, 1.0));
    const syns = SYNONYMS[t];
    if (syns) {
      for (const s of syns) {
        weights.set(s, Math.max(weights.get(s) ?? 0, 0.65));
      }
    }
  }
  return weights;
}

export function answerOfflineQuestion(query: string, categoryFilter?: KBCategory | "all"): QAResult[] {
  const clean = normalize(query);
  const pool =
    categoryFilter && categoryFilter !== "all"
      ? KB_ARTICLES.filter((a) => a.category === categoryFilter)
      : KB_ARTICLES;

  if (!clean) {
    return pool.map((article) => ({ article, score: 0, matchedTerms: [] }));
  }

  const tokens = tokenize(clean);
  if (!tokens.length) {
    return pool.map((article) => ({ article, score: 0, matchedTerms: [] }));
  }

  const weighted = expandTokens(tokens);

  const scored: QAResult[] = pool
    .map((article) => {
      const titleNorm = normalize(article.title);
      const summaryNorm = normalize(article.summary);
      const keywordsNorm = article.keywords.map(normalize);
      const bodyNorm = normalize(
        [...article.symptoms, ...article.steps, ...article.avoid, article.callEmergencyWhen].join(" "),
      );

      let score = 0;
      const matched = new Set<string>();

      for (const [term, w] of weighted.entries()) {
        if (titleNorm.includes(term)) {
          score += 5 * w;
          matched.add(term);
        }
        if (keywordsNorm.some((k) => k === term || k.includes(term) || term.includes(k))) {
          score += 4 * w;
          matched.add(term);
        }
        if (summaryNorm.includes(term)) {
          score += 2.2 * w;
          matched.add(term);
        }
        if (bodyNorm.includes(term)) {
          score += 1.1 * w;
          matched.add(term);
        }
      }

      // Bonus for exact multi-word phrase match in title or summary
      if (clean.length > 4 && (titleNorm.includes(clean) || summaryNorm.includes(clean))) {
        score += 6;
      }

      return { article, score: Math.round(score * 10) / 10, matchedTerms: [...matched].slice(0, 5) };
    })
    .filter((r) => r.score > 0.5)
    .sort((a, b) => b.score - a.score);

  return scored;
}
