/**
 * Keyword rules that assign a review to a topic when the CSV has no Category
 * column. Each topic is scored by how many of its keywords appear; the highest
 * score wins, with ties going to the topic listed first. No match → "General".
 */

export const REVIEW_TOPICS = [
  "Account & Login",
  "Pricing & Refunds",
  "Delivery & Speed",
  "Performance & Bugs",
  "Customer Support",
  "App & UI",
] as const;

export const GENERAL_TOPIC = "General";

const TOPIC_RULES: Record<(typeof REVIEW_TOPICS)[number], RegExp> = {
  "Account & Login":
    /\b(log ?in|logged in|login|sign ?in|sign ?up|signup|password|passcode|otp|verify|verified|verification|account|username|locked out|2fa|kyc|profile|authenticat\w*)\b/g,
  "Pricing & Refunds":
    /(\b(price|prices|pricing|expensive|cheap|costly|cost|charged|charges?|overcharg\w*|refunds?|refunded|money|fees?|subscription|subscribed|paid|payments?|deducted|deduction|wallet|coupon|discounts?|offers?|plans?|billing|bill|invoice|rupees?)\b|₹)/g,
  "Delivery & Speed":
    /\b(delivery|delivered|deliver|delivers|shipping|shipped|courier|dispatch\w*|arrived|arrival|tracking|late|delay|delays|delayed|order|orders)\b/g,
  "Performance & Bugs":
    /\b(crash\w*|bugs?|buggy|glitch\w*|errors?|lag|lags|laggy|lagging|slow|slower|freez\w*|hang|hangs|hanging|stuck|not working|doesn'?t work|won'?t work|stopped working|loading|battery|heat\w*|overheat\w*|fails?|failed|failing|broken|breaks?|performance|sync\w*|timeout|unresponsive|drain\w*)\b/g,
  "Customer Support":
    /\b(support|customer care|care|service|agents?|representative|helpline|helpdesk|help desk|calls?|called|complaints?|complain\w*|respond\w*|repl(y|ied|ies)|tickets?|chat|staff|quer(y|ies)|rude|contact|assist\w*|help)\b/g,
  "App & UI":
    /\b(ui|ux|design|interface|layout|menus?|buttons?|screens?|dark mode|themes?|fonts?|navigat\w*|icons?|looks?|looking|notifications?|features?|search|widgets?|display|colou?rs?|onboarding|dashboard|settings|updates?|upgrade)\b/g,
};

/** Returns the best-matching topic for a review, or "General" when nothing matches. */
export function categorizeReview(text: string): string {
  const lower = (text || "").toLowerCase().replace(/’/g, "'");
  let best: string = GENERAL_TOPIC;
  let bestScore = 0;
  for (const topic of REVIEW_TOPICS) {
    const hits = lower.match(TOPIC_RULES[topic]);
    const score = hits ? hits.length : 0;
    if (score > bestScore) {
      best = topic;
      bestScore = score;
    }
  }
  return best;
}
