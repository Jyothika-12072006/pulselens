import type { Sentiment } from "./types";

/**
 * Pure-TypeScript lexicon sentiment engine — no external AI keys required.
 * Scores text with a curated lexicon, negation flipping and intensifiers.
 */

const POSITIVE_WORDS = new Set([
  "good", "great", "excellent", "amazing", "awesome", "love", "loved", "loves",
  "helpful", "easy", "fast", "smooth", "intuitive", "reliable", "fantastic",
  "perfect", "best", "nice", "happy", "satisfied", "recommend", "recommended",
  "impressive", "clean", "quick", "solid", "useful", "beautiful", "brilliant",
  "outstanding", "superb", "delightful", "efficient", "friendly", "responsive",
  "stable", "powerful", "worth", "glad", "pleasure", "wow", "thanks", "thank",
  "appreciate", "consistent", "seamless", "effortless", "polished", "modern",
  "affordable", "value", "snappy", "robust", "clear", "simple",
  "convenient", "enjoy", "enjoyed", "enjoyable", "pleasant", "favorite",
  "favourite", "gem", "stellar", "exceptional", "remarkable", "flawless",
  "flawlessly", "top", "win", "winning", "boost", "boosts", "boosted", "gain", "gains",
  "productive", "saves", "saved", "saving", "organized", "organised", "insightful",
  "accurate", "trustworthy", "dependable", "lightning", "buttery",
  "slick", "gorgeous", "refreshing", "satisfying", "grateful",
  "secure", "safe", "private", "transparent", "flexible", "customizable",
  "customisable", "streamlined", "optimized", "optimised", "handy", "neat",
  "super", "gud",
]);

const NEGATIVE_WORDS = new Set([
  "bad", "terrible", "awful", "horrible", "hate", "hated", "hates", "slow",
  "buggy", "crash", "crashes", "crashed", "crashing", "broken", "breaks",
  "bug", "bugs", "annoying", "frustrating", "frustrated", "frustration",
  "disappointing", "disappointed", "disappointment", "poor", "worst", "useless",
  "difficult", "hard", "confusing", "confused", "confusion", "ugly",
  "expensive", "overpriced", "waste", "wasted", "wasting", "lag", "laggy",
  "freeze", "freezes", "froze", "stuck", "error", "errors", "fail", "fails",
  "failed", "failure", "problem", "problems", "issue", "issues", "glitch",
  "glitches", "unresponsive", "rude", "unhelpful", "painful", "regret",
  "avoid", "refund", "cancel", "cancelled", "canceled", "garbage", "trash",
  "pathetic", "messy", "cluttered", "outdated", "limited", "missing", "lack",
  "lacks", "lacking", "drains", "drain", "draining", "overheat", "overheats",
  "battery", "permission", "permissions", "spam", "scam", "fake",
  "inconsistent", "unreliable", "clunky", "janky", "rough", "brittle",
  "inaccurate", "wrong", "noisy", "harsh", "dull", "boring", "tedious",
  "cumbersome", "awkward", "frustrates", "maddening", "infuriating",
  "ridiculous", "unacceptable", "unusable", "nightmare", "horrendous", "dreadful",
  "abysmal", "appalling", "atrocious", "deplorable", "lousy", "mediocre",
  "subpar", "underwhelming", "overrated", "flawed", "defective",
  "disappeared", "downgrade", "downgraded", "fraud", "late", "uninstalled",
  "uninstall", "stolen", "cheating",
]);

/** Multi-word negative triggers, matched on adjacent tokens. */
const NEGATIVE_PHRASES = new Set(["third class"]);

const INTENSIFIERS = new Set([
  "very", "extremely", "really", "super", "so", "totally", "absolutely",
  "quite", "highly", "incredibly", "remarkably", "especially", "truly",
  "utterly", "deeply", "seriously", "insanely", "exceptionally",
  "particularly", "unbelievably", "amazingly", "painfully",
]);

const NEGATIONS = new Set([
  "not", "no", "never", "isn't", "isnt", "don't", "dont", "doesn't",
  "doesnt", "didn't", "didnt", "won't", "wont", "can't", "cant", "cannot",
  "couldn't", "couldnt", "wouldn't", "wouldnt", "shouldn't", "shouldnt",
  "hardly", "barely", "without", "ain't", "aint", "lack", "lacks", "lacking",
]);

const POSITIVE_EMOJI = /[😀😁😂🤣😊😍🥰😘😎🤩🥳👍🙌✨🎉🔥💯⭐️🌟💪😻🤗😌😃😄😆🙂😏🤓🧠💡🚀]/gu;
const NEGATIVE_EMOJI = /[😡🤬😤😠😢😭😞😔😟😕🙁😣😖😫😩🥺😰😨😱🤯💔👎😒🙄😑😬🤢🤮]/gu;

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "if", "then", "else", "when", "while",
  "at", "by", "for", "with", "about", "against", "between", "into", "through",
  "during", "before", "after", "above", "below", "to", "from", "up", "down",
  "in", "out", "on", "off", "over", "under", "again", "further", "once", "here",
  "there", "all", "any", "both", "each", "few", "more", "most", "other", "some",
  "such", "no", "nor", "not", "only", "own", "same", "so", "than", "too", "very",
  "can", "will", "just", "should", "now", "is", "am", "are", "was", "were", "be",
  "been", "being", "have", "has", "had", "having", "do", "does", "did", "doing",
  "would", "could", "ought", "i", "me", "my", "myself", "we", "our", "ours",
  "you", "your", "yours", "he", "him", "his", "she", "her", "hers", "it", "its",
  "they", "them", "their", "theirs", "this", "that", "these", "those", "of",
  "also", "really", "quite", "much", "many", "get", "got", "getting", "go",
  "going", "went", "like", "likes", "liked", "one", "two", "app", "apps",
  "application", "software", "product", "company", "team", "thing", "things",
  "way", "lot", "bit", "kind", "sort", "pretty", "actually", "basically",
  "literally", "just", "even", "still", "though", "although", "however",
  "because", "since", "until", "unless", "whether", "via", "per", "using",
  "use", "used", "uses", "make", "makes", "made", "making", "take", "takes",
  "took", "come", "comes", "came", "want", "wanted", "need", "needed", "try",
  "tried", "trying", "know", "knew", "think", "thought", "feel", "felt", "seems",
  "seem", "look", "looks", "looked", "say", "said", "tell", "told", "give",
  "gives", "given", "new", "old", "good", "great", "nice", "bad", "best",
]);

export interface SentimentResult {
  sentiment: Sentiment;
  score: number;
  /** Matched positive trigger words, after negation (e.g. "no issues" counts as positive). */
  positiveHits: string[];
  /** Matched negative trigger words, after negation. */
  negativeHits: string[];
}

type Polarity = "pos" | "neg";

function lexiconPolarity(word: string): Polarity | null {
  if (POSITIVE_WORDS.has(word)) return "pos";
  if (NEGATIVE_WORDS.has(word)) return "neg";
  return null;
}

function negationBefore(tokens: string[], i: number): string | null {
  const p1 = tokens[i - 1];
  const p2 = tokens[i - 2];
  if (p1 && NEGATIONS.has(p1)) return p1;
  if (p2 && NEGATIONS.has(p2)) return p2;
  return null;
}

export function tokenize(text: string): string[] {
  return (text || "")
    .toLowerCase()
    .replace(/['’]/g, "'")
    .split(/[^a-z0-9']+/)
    .filter((t) => t.length > 1);
}

export function analyzeSentiment(text: string): SentimentResult {
  const tokens = tokenize(text);
  const positiveHits: string[] = [];
  const negativeHits: string[] = [];
  let score = 0;

  // Records one matched trigger. A negation flips its polarity, and the trigger
  // is stored with that negation word so it reads as "no issues" or "not good".
  const record = (lex: Polarity, label: string, weight: number, negation: string | null) => {
    const effectivePositive = (lex === "pos") !== Boolean(negation);
    score += effectivePositive ? weight : -weight;
    const trigger = negation ? `${negation} ${label}` : label;
    (effectivePositive ? positiveHits : negativeHits).push(trigger);
  };

  const weightAt = (i: number) => {
    let weight = 1;
    if (i >= 1 && INTENSIFIERS.has(tokens[i - 1])) weight *= 1.8;
    if (i >= 2 && INTENSIFIERS.has(tokens[i - 2])) weight *= 1.4;
    return weight;
  };

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const next = tokens[i + 1];

    if (next && NEGATIVE_PHRASES.has(`${token} ${next}`)) {
      record("neg", `${token} ${next}`, weightAt(i), negationBefore(tokens, i));
      i++;
      continue;
    }

    const lex = lexiconPolarity(token);
    if (!lex) continue;
    // "super fast": "super" is an intensifier here, not a standalone positive.
    if (INTENSIFIERS.has(token) && next && lexiconPolarity(next)) continue;

    record(lex, token, weightAt(i), negationBefore(tokens, i));
  }

  const posEmoji = (text.match(POSITIVE_EMOJI) || []).length;
  const negEmoji = (text.match(NEGATIVE_EMOJI) || []).length;
  score += posEmoji * 1.5;
  score -= negEmoji * 1.5;
  if (posEmoji) positiveHits.push("🙂");
  if (negEmoji) negativeHits.push("😞");

  let sentiment: Sentiment = "neutral";
  if (score >= 0.75) sentiment = "positive";
  else if (score <= -0.75) sentiment = "negative";

  return { sentiment, score: Math.round(score * 100) / 100, positiveHits, negativeHits };
}

/** Star rating → sentiment. Used when a review's text gives no signal. */
export function sentimentFromRating(rating: number): Sentiment {
  if (rating >= 4) return "positive";
  if (rating <= 2) return "negative";
  return "neutral";
}

/**
 * Final sentiment for a `reviews` row, with the star rating as a guard:
 * - no lexicon signal (score 0) → sentiment from the rating
 * - 4★ / 5★ is never negative: positive, or neutral when the text is strongly negative
 * - 1★ / 2★ is never positive: negative
 * - 3★ follows the text
 */
export function reviewSentiment(text: string, rating: number | null): Sentiment {
  const base = analyzeSentiment(text);
  if (rating === null) return base.sentiment;
  if (base.score === 0) return sentimentFromRating(rating);
  if (rating >= 4 && base.sentiment === "negative") return base.score <= -2 ? "neutral" : "positive";
  if (rating <= 2 && base.sentiment === "positive") return "negative";
  return base.sentiment;
}

/**
 * Sentiment polarity of a stored trigger term ("good", "no issues", "third class").
 * Returns null for anything that is not a lexicon trigger, such as "time" or "every".
 */
export function triggerPolarity(term: string): Exclude<Sentiment, "neutral"> | null {
  const words = tokenize(term);
  if (words.length === 0) return null;
  if (NEGATIVE_PHRASES.has(words.join(" "))) return "negative";
  const lex = lexiconPolarity(words[words.length - 1]);
  if (!lex) return null;
  const negated = words.length > 1 && NEGATIONS.has(words[0]);
  const positive = (lex === "pos") !== negated;
  return positive ? "positive" : "negative";
}

/**
 * Matched sentiment trigger words in a review, in order of appearance and
 * de-duplicated. Only lexicon matches are kept, never generic words.
 */
export function extractKeywords(text: string, limit = 8): string[] {
  const { positiveHits, negativeHits } = analyzeSentiment(text);
  const words = [...new Set([...positiveHits, ...negativeHits])].filter((w) => /[a-z]/.test(w));
  return words.slice(0, limit);
}

/** True when `shorter` appears as a contiguous run of words inside `longer`. */
function containsRun(longer: string[], shorter: string[]): boolean {
  for (let i = 0; i + shorter.length <= longer.length; i++) {
    if (shorter.every((w, j) => longer[i + j] === w)) return true;
  }
  return false;
}

/** True when the end of `a` and the start of `b` share at least one word. */
function sharesBoundary(a: string[], b: string[]): boolean {
  const max = Math.min(a.length, b.length);
  for (let k = 1; k <= max; k++) {
    if (a.slice(a.length - k).every((w, j) => w === b[j])) return true;
  }
  return false;
}

/** Two phrases overlap when one contains the other or they share a boundary word. */
function phrasesOverlap(a: string, b: string): boolean {
  const A = a.split(" ");
  const B = b.split(" ");
  return containsRun(A, B) || containsRun(B, A) || sharesBoundary(A, B) || sharesBoundary(B, A);
}

/**
 * Extract top recurring multi-word phrases (bigrams + trigrams). Overlapping
 * phrases are dropped, so "cluttered honestly", "cluttered honestly nightmare"
 * and "honestly nightmare" never appear together. The higher-count phrase wins.
 */
export function extractPhrases(
  texts: string[],
  limit = 10,
  minCount = 2
): { phrase: string; count: number }[] {
  const counts = new Map<string, number>();

  for (const raw of texts) {
    const tokens = tokenize(raw).filter((t) => t.length > 2 && !STOPWORDS.has(t));
    const seen = new Set<string>();
    for (let n = 3; n >= 2; n--) {
      for (let i = 0; i + n <= tokens.length; i++) {
        const gram = tokens.slice(i, i + n).join(" ");
        if (!seen.has(gram)) {
          counts.set(gram, (counts.get(gram) || 0) + 1);
          seen.add(gram);
        }
      }
    }
  }

  const ranked = [...counts.entries()]
    .filter(([, c]) => c >= minCount)
    .sort(
      (a, b) =>
        b[1] - a[1] ||
        b[0].split(" ").length - a[0].split(" ").length ||
        a[0].localeCompare(b[0])
    );

  const picked: { phrase: string; count: number }[] = [];
  for (const [phrase, count] of ranked) {
    if (picked.length >= limit) break;
    if (picked.some((p) => phrasesOverlap(p.phrase, phrase))) continue;
    picked.push({ phrase, count });
  }
  return picked;
}

/** Top phrases restricted to a sentiment, used for strengths / pain points. */
export function topPhrasesBySentiment(
  rows: { body_text: string; sentiment: Sentiment }[],
  sentiment: Sentiment,
  limit = 3
): { phrase: string; count: number }[] {
  const texts = rows.filter((r) => r.sentiment === sentiment).map((r) => r.body_text);
  return extractPhrases(texts, limit, 1);
}
