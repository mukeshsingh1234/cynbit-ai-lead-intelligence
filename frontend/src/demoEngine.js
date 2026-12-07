// In-browser version of the Python AI engine (ai-engine/app/main.py).
// Used on the live demo (GitHub Pages), where the FastAPI server is not running.
// Same training data and the same budget / timeline / priority rules;
// the classifier is TF-IDF (unigrams + bigrams) with nearest-centroid cosine
// similarity instead of scikit-learn's logistic regression.

const trainingTexts = [
  "I need an ecommerce online shopping website",
  "Build an online store with payment gateway",
  "I want a shopping website for my products",
  "Need a mobile application for Android and iOS",
  "Develop an app for my business",
  "I need a mobile app with user login",
  "I want an AI chatbot for customer support",
  "Build an artificial intelligence chatbot",
  "Need machine learning automation for my company",
  "I need SEO and digital marketing services",
  "Help me with social media marketing",
  "I want online advertising and marketing",
  "Need a business website with contact form",
  "Create a portfolio website for my company",
  "I need a web application with dashboard",
];

const trainingLabels = [
  "E-commerce Development", "E-commerce Development", "E-commerce Development",
  "Mobile App Development", "Mobile App Development", "Mobile App Development",
  "AI/ML Solutions", "AI/ML Solutions", "AI/ML Solutions",
  "Digital Marketing", "Digital Marketing", "Digital Marketing",
  "Web Development", "Web Development", "Web Development",
];

// same tokenizer as scikit-learn's default: words of 2+ letters/digits
function terms(text) {
  const words = text.toLowerCase().match(/\b\w\w+\b/g) || [];
  const out = [...words];
  for (let i = 0; i < words.length - 1; i++) out.push(words[i] + " " + words[i + 1]);
  return out;
}

const docs = trainingTexts.map(terms);
const df = new Map();
docs.forEach(d => new Set(d).forEach(t => df.set(t, (df.get(t) || 0) + 1)));
const N = docs.length;
const idf = t => Math.log((1 + N) / (1 + (df.get(t) || 0))) + 1;

function vectorize(tokens) {
  const v = new Map();
  tokens.forEach(t => { if (df.has(t)) v.set(t, (v.get(t) || 0) + 1); });
  let norm = 0;
  v.forEach((tf, t) => { const w = tf * idf(t); v.set(t, w); norm += w * w; });
  norm = Math.sqrt(norm) || 1;
  v.forEach((w, t) => v.set(t, w / norm));
  return v;
}

const labels = [...new Set(trainingLabels)];
const centroids = labels.map(label => {
  const c = new Map();
  docs.forEach((d, i) => {
    if (trainingLabels[i] !== label) return;
    vectorize(d).forEach((w, t) => c.set(t, (c.get(t) || 0) + w));
  });
  let norm = 0;
  c.forEach(w => { norm += w * w; });
  norm = Math.sqrt(norm) || 1;
  c.forEach((w, t) => c.set(t, w / norm));
  return c;
});

function classify(message) {
  const v = vectorize(terms(message));
  const sims = centroids.map(c => {
    let s = 0;
    v.forEach((w, t) => { s += w * (c.get(t) || 0); });
    return s;
  });
  // softmax over similarities -> probability-like confidence
  const exps = sims.map(s => Math.exp(s * 6));
  const total = exps.reduce((a, b) => a + b, 0);
  let best = 0;
  exps.forEach((e, i) => { if (e > exps[best]) best = i; });
  return { service: labels[best], confidence: Math.round((exps[best] / total) * 10000) / 100 };
}

function extractBudget(message) {
  const text = message.toLowerCase();
  const patterns = [/(?:₹|rs\.?|inr)\s*([\d,]+)/, /([\d,]+)\s*(?:rupees|rs\.?)/];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return "₹" + m[1];
  }
  if (text.includes("1 lakh") || text.includes("one lakh")) return "₹100000";
  return "Not specified";
}

function extractTimeline(message) {
  const text = message.toLowerCase();
  const m = text.match(/(\d+)\s*(day|days|week|weeks|month|months)/);
  if (m) return m[1] + " " + m[2];
  if (text.includes("urgent") || text.includes("as soon as possible")) return "Urgent";
  return "Not specified";
}

function calculatePriority(message, budget, timeline) {
  const text = message.toLowerCase();
  let score = 30;
  if (budget !== "Not specified") score += 25;
  if (timeline !== "Not specified") score += 20;
  if (["urgent", "immediately", "asap"].some(w => text.includes(w))) score += 15;
  if (["ready to start", "hire", "purchase"].some(w => text.includes(w))) score += 10;
  score = Math.min(score, 100);
  if (score >= 70) return [score, "High", "Schedule a discovery call immediately"];
  if (score >= 45) return [score, "Medium", "Contact the lead and understand requirements"];
  return [score, "Low", "Send an introductory email and follow up"];
}

export function analyzeLocally(rawMessage) {
  const message = rawMessage.trim();
  if (!message) return { success: false, message: "Please enter a customer inquiry" };
  const { service, confidence } = classify(message);
  const budget = extractBudget(message);
  const timeline = extractTimeline(message);
  const [score, priority, action] = calculatePriority(message, budget, timeline);
  return {
    success: true,
    analysis: {
      service,
      confidence,
      budget,
      timeline,
      lead_score: score,
      priority,
      recommended_action: action,
      suggested_reply:
        `Hello! Thank you for contacting Cynbit. We would be happy to help you with ${service}. ` +
        `We have noted your budget as ${budget} and timeline as ${timeline}. ` +
        `Our team will review your requirements and get in touch with you shortly.`,
    },
  };
}
