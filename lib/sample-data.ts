import type { RawRecord } from "./types";

/* Deterministic PRNG so sample datasets are identical on every load. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rnd: () => number, arr: T[]): T {
  return arr[Math.floor(rnd() * arr.length)];
}

const POS_REVIEWS = [
  "Absolutely love the new dashboard, reporting is super intuitive and fast.",
  "Onboarding took under ten minutes and the team was productive the same day.",
  "The automation builder is a game changer, it saves us hours every single week.",
  "Best analytics tool we have used, the insights are clear and genuinely helpful.",
  "Mobile app is snappy and reliable, I check our numbers everywhere I go.",
  "Customer support resolved my question in minutes, friendly and knowledgeable.",
  "The integrations with our CRM and billing tools work flawlessly every time.",
  "Clean design, effortless navigation and the export options are excellent.",
  "Real-time sync is buttery smooth, no lag even with our largest datasets.",
  "The weekly digest email is brilliant, exactly the metrics I care about.",
  "We migrated from a legacy spreadsheet and the difference is night and day.",
  "Custom dashboards let each teammate see what matters to them, love it.",
  "Reliable, fast and beautifully designed, worth every rupee we spend.",
  "The AI summary of customer feedback is surprisingly accurate and saves time.",
  "Filtering and cross-filtering in the explorer feels effortless and quick.",
  "Permissions and sharing controls are exactly what our leadership needed.",
  "Setup was simple and the sample data helped us understand value instantly.",
  "The new chart tooltips are gorgeous and make presentations so much easier.",
  "Consistent performance, zero crashes, and every update keeps getting better.",
  "Our whole team recommends it, genuinely a delight to use every day.",
];

const NEG_REVIEWS = [
  "The app crashes every time I try to export a large report, extremely frustrating.",
  "Battery drain is horrible, my phone gets hot after just fifteen minutes.",
  "Sync is painfully slow and often fails without any helpful error message.",
  "The new pricing is overpriced for what you get, feels like a cash grab.",
  "Customer support was rude and unhelpful, still waiting for a real answer.",
  "Too many confusing menus, it took me an hour to find a basic setting.",
  "Notifications are unreliable, half the time they never arrive at all.",
  "The mobile experience is clunky and buggy, buttons are hard to tap.",
  "Data disappeared after the last update, no warning and no way to restore it.",
  "The reporting UI is outdated and cluttered, honestly a nightmare to read.",
  "Login is broken half the time, constant session timeouts and errors.",
  "Performance is laggy even on a brand new phone, very disappointing.",
  "The free plan is too limited now, they removed features we relied on.",
  "Permissions are confusing and our admin accidentally shared private data.",
  "Search is useless, it never finds the reviews I know are there.",
  "The recent redesign is a downgrade, everything feels harder to use.",
  "Frequent glitches in the dashboard make me lose trust in the numbers.",
  "Refund process was painful, it took weeks and multiple follow ups.",
  "Loading times are terrible, every screen takes forever to appear.",
  "The onboarding tutorial is broken and skips half the important steps.",
];

const NEU_REVIEWS = [
  "The app works fine for basic tracking, nothing special but it gets the job done.",
  "It is an average tool, some features are useful while others feel limited.",
  "Dashboard loads quickly, though the layout could be more organised.",
  "Support responded after a day, the answer was okay but not detailed.",
  "The product is decent, I use it a few times a week without complaints.",
  "Exports are available in CSV and PDF, formatting is a bit basic.",
  "Pricing is reasonable for small teams, larger teams may find it expensive.",
  "The mobile app mirrors the web version, which is convenient enough.",
  "Setup was straightforward, documentation could be more detailed though.",
  "Some integrations work well, others are still missing key fields.",
  "Notifications arrive on time, though they can feel a little repetitive.",
  "Overall a solid mid tier option, neither amazing nor terrible.",
];

const PLATFORMS = ["Play Store", "App Store", "G2", "Trustpilot"];

function reviewRating(rnd: () => number, sentiment: string): number {
  if (sentiment === "positive") return rnd() > 0.35 ? 5 : 4;
  if (sentiment === "negative") return rnd() > 0.4 ? 1 : 2;
  return 3;
}

export function generateSampleReviews(): RawRecord[] {
  const rnd = mulberry32(20261231);
  const rows: RawRecord[] = [];
  const start = new Date("2026-07-01T00:00:00Z").getTime();
  const end = new Date("2026-12-30T00:00:00Z").getTime();

  const templates = [
    ...POS_REVIEWS.map((t) => ({ t, s: "positive" })),
    ...NEG_REVIEWS.map((t) => ({ t, s: "negative" })),
    ...NEU_REVIEWS.map((t) => ({ t, s: "neutral" })),
  ];

  for (let i = 0; i < 114; i++) {
    const chosen = pick(rnd, templates);
    const when = new Date(start + rnd() * (end - start));
    rows.push({
      date: when.toISOString().slice(0, 10),
      value: reviewRating(rnd, chosen.s),
      platform: pick(rnd, PLATFORMS),
      category: pick(rnd, ["Onboarding", "Dashboard", "Reporting", "Mobile", "Support", "Pricing", "Integrations", "Performance"]),
      text: chosen.t,
    });
  }

  // --- Intentional messy rows (auto-cleaned by PulseLens) ---
  const dup1 = { ...rows[10] };
  const dup2 = { ...rows[41] };
  const dup3 = { ...rows[83] };
  rows.push(dup1, dup2, dup3);

  rows.push({
    date: "2026-08-14",
    value: null,
    platform: "G2",
    category: "Pricing",
    text: "Not sure about the new plans yet, need more time to evaluate the value.",
  });
  rows.push({
    date: "2026-11-02",
    value: null,
    platform: "Trustpilot",
    category: "Support",
    text: "Waiting on a reply from the team about our invoice question.",
  });
  rows.push({
    date: "2026-09-19",
    value: 5,
    platform: "Play Store",
    category: "General",
    text: "   ",
  });

  // Shuffle deterministically so messy rows are interleaved.
  for (let i = rows.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [rows[i], rows[j]] = [rows[j], rows[i]];
  }
  return rows;
}

const EXPENSE_CATEGORIES: Array<{ name: string; min: number; max: number }> = [
  { name: "Groceries", min: 120, max: 1400 },
  { name: "Transport", min: 40, max: 600 },
  { name: "Dining", min: 150, max: 1200 },
  { name: "Utilities", min: 300, max: 2800 },
  { name: "Entertainment", min: 99, max: 999 },
  { name: "Health", min: 100, max: 1500 },
  { name: "Shopping", min: 250, max: 4500 },
];

const PAYMENT_METHODS = ["UPI", "Card", "Cash", "Net Banking"];

const EXPENSE_NOTES: Record<string, string[]> = {
  Groceries: ["Weekly vegetable run", "Monthly staples restock", "Fruit and dairy pickup"],
  Transport: ["Fuel for the bike", "Metro card top up", "Cab to office", "Toll and parking"],
  Dining: ["Team lunch", "Coffee with a friend", "Weekend family dinner", "Ordered in"],
  Utilities: ["Electricity bill", "Broadband recharge", "Water and gas", "Mobile prepaid"],
  Entertainment: ["Movie night", "Streaming subscription", "Concert ticket", "Game purchase"],
  Health: ["Pharmacy pickup", "Gym membership", "Dental checkup", "Vitamins"],
  Shopping: ["New running shoes", "Festive clothes", "Phone accessory", "Home essentials"],
};

export function generateSampleExpenses(): RawRecord[] {
  const rnd = mulberry32(20260101);
  const rows: RawRecord[] = [];
  const start = new Date("2026-11-01T00:00:00Z").getTime();
  const end = new Date("2026-12-29T00:00:00Z").getTime();

  for (let i = 0; i < 60; i++) {
    const cat = pick(rnd, EXPENSE_CATEGORIES);
    const amount = Math.round((cat.min + rnd() * (cat.max - cat.min)) * 100) / 100;
    const when = new Date(start + rnd() * (end - start));
    rows.push({
      date: when.toISOString().slice(0, 10),
      value: amount,
      platform: pick(rnd, PAYMENT_METHODS),
      category: cat.name,
      text: pick(rnd, EXPENSE_NOTES[cat.name]),
    });
  }

  rows.sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  return rows;
}

export const SAMPLE_DATASETS = {
  reviews: {
    title: "Sample SaaS Company Brief",
    company_name: "Acme SaaS",
    dataset_type: "reviews" as const,
    analyst_note:
      "Strong product love and best in class onboarding, but sync reliability and pricing sentiment need immediate attention.",
  },
  expenses: {
    title: "Personal Daily Expense Log",
    company_name: "",
    dataset_type: "personal" as const,
    analyst_note:
      "Dining and shopping drive the largest discretionary spend; a monthly cap would improve savings consistency.",
  },
};
