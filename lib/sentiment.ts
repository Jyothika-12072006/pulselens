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
  "affordable", "value", "intuitive", "snappy", "robust", "clear", "simple",
  "convenient", "enjoy", "enjoyed", "enjoyable", "pleasant", "favorite",
  "favourite", "gem", "stellar", "exceptional", "remarkable", "flawless",
  "top", "win", "winning", "boost", "boosts", "boosted", "gain", "gains",
  "productive", "saves", "saved", "saving", "organized", "organised", "insightful",
  "accurate", "trustworthy", "dependable", "responsive", "lightning", "buttery",
  "slick", "gorgeous", "refreshing", "satisfying", "grateful", "reliable",
  "secure", "safe", "private", "transparent", "flexible", "customizable",
  "customisable", "streamlined", "optimized", "optimised", "handy", "neat",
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
  "battery", "permission", "permissions", "spam", "scam", "fake", "broken",
  "inconsistent", "unreliable", "clunky", "janky", "rough", "brittle",
  "inaccurate", "wrong", "noisy", "harsh", "dull", "boring", "tedious",
  "cumbersome", "awkward", "confusing", "frustrates", "maddening", "infuriating",
  "ridiculous", "unacceptable", "unusable", "nightmare", "horrendous", "dreadful",
  "abysmal", "appalling", "atrocious", "deplorable", "lousy", "mediocre",
  "subpar", "underwhelming", "overrated", "flawed", "defective", "buggy",
]);

const INTENSIFIERS = new Set([
  "very", "extremely", "really", "super", "so", "totally", "absolutely",
  "quite", "highly", "incredibly", "remarkably", "especially", "truly",
  "utterly", "deeply", "seriously", "insanely", "insanely", "exceptionally",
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
  positiveHits: string[];
  negativeHits: string[];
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

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const prev = tokens[i - 1];
    const prev2 = tokens[i - 2];
    const isPos = POSITIVE_WORDS.has(token);
    const isNeg = NEGATIVE_WORDS.has(token);
    if (!isPos && !isNeg) continue;

    let weight = 1;
    if (prev && INTENSIFIERS.has(prev)) weight *= 1.8;
    if (prev2 && INTENSIFIERS.has(prev2)) weight *= 1.4;

    const negated = (prev && NEGATIONS.has(prev)) || (prev2 && NEGATIONS.has(prev2));
    const signed = negated ? -weight : weight;

    if (isPos) {
      score += signed;
      positiveHits.push(token);
    } else {
      score -= signed;
      negativeHits.push(token);
    }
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

export function extractKeywords(text: string, limit = 8): string[] {
  const counts = new Map<string, number>();
  for (const token of tokenize(text)) {
    if (token.length < 3) continue;
    if (STOPWORDS.has(token)) continue;
    counts.set(token, (counts.get(token) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([word]) => word);
}

/** Extract top recurring multi-word phrases (bigrams + trigrams). */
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

  return [...counts.entries()]
    .filter(([, c]) => c >= minCount)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([phrase, count]) => ({ phrase, count }));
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
