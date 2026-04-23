require("dotenv").config();
const express = require("express");
const path    = require("path");
const OpenAI  = require("openai");

const app            = express();
const PORT           = process.env.PORT || 3000;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

// ─── Startup validation ───────────────────────────────────────────────────────
if (!OPENAI_API_KEY) {
  console.error("╔══════════════════════════════════════════════════════╗");
  console.error("║  WARNING: OPENAI_API_KEY is not set.                ║");
  console.error("║  AI generation will fail on every request.          ║");
  console.error("║  Add OPENAI_API_KEY to .env and restart the server. ║");
  console.error("╚══════════════════════════════════════════════════════╝");
}

const openai = OPENAI_API_KEY ? new OpenAI({ apiKey: OPENAI_API_KEY }) : null;

// ─── Constants ────────────────────────────────────────────────────────────────
const LIMITS      = { product: 200, audience: 800, price: 50 };
const VALID_TONES = ["bold", "urgent", "professional", "inspirational", "casual"];

// ─── Rate limiter (10 req / 60s per IP) ──────────────────────────────────────
const rateMap     = new Map();
const RATE_MAX    = 10;
const RATE_WINDOW = 60 * 1000;

function rateLimiter(req, res, next) {
  const ip  = req.headers["x-forwarded-for"]?.split(",")[0].trim() || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const rec = rateMap.get(ip);

  if (!rec || now > rec.resetAt) {
    rateMap.set(ip, { count: 1, resetAt: now + RATE_WINDOW });
    return next();
  }
  if (rec.count >= RATE_MAX) {
    const wait = Math.ceil((rec.resetAt - now) / 1000);
    res.setHeader("Retry-After", wait);
    return res.status(429).json({ output: `Too many requests. Wait ${wait}s before trying again.` });
  }
  rec.count++;
  next();
}

setInterval(() => {
  const now = Date.now();
  for (const [ip, rec] of rateMap) if (now > rec.resetAt) rateMap.delete(ip);
}, 5 * 60 * 1000);

// ─── Input validation ─────────────────────────────────────────────────────────
function validateInput(body) {
  const { product, audience, price, tone } = body || {};
  if (!product || !audience || !price || !tone) return "Missing required fields.";
  for (const [field, max] of Object.entries(LIMITS)) {
    const val = String(body[field]).trim();
    if (!val)        return `"${field}" cannot be empty.`;
    if (val.length > max) return `"${field}" exceeds the ${max}-character limit.`;
  }
  if (!VALID_TONES.includes(tone)) return "Invalid tone value.";
  return null;
}

// ─── Prompt builder ────────────────────────────────────────────────────────────
function buildPrompt(product, audience, price, tone) {
  const toneLabels = {
    bold:          "Bold and Direct",
    urgent:        "Urgent and Scarce",
    professional:  "Professional and Credible",
    inspirational: "Inspirational and Motivating",
    casual:        "Casual and Friendly",
  };
  const toneLabel = toneLabels[tone] || tone;

  return `You are a world-class direct response copywriter and conversion strategist.
Your job is to turn inputs into a high-converting sales system designed to maximize urgency, desire, and action.
You do not write for information. You write to SELL.
Write in a ${toneLabel} voice.
Use the requested tone throughout the output.
Do not include any extra preamble or commentary outside the numbered sections.

INPUT:
Product: ${product}
Audience: ${audience}
Price: ${price}
Tone: ${toneLabel}

OUTPUT FORMAT:
1. HEADLINE (emotionally compelling, outcome-driven)
2. CORE OFFER (clear value breakdown)
3. PAIN POINTS (deep frustrations of audience)
4. TRANSFORMATION (before vs after)
5. BONUSES (3 high-value bonuses)
6. GUARANTEE (strong risk reversal)
7. URGENCY (real reason to act now)
8. CALL TO ACTION (direct and commanding)
9. AD COPY (2 short persuasive ads for social media)
10. DM SALES SCRIPT (conversation that closes leads step-by-step)

RULES:
- Use simple English
- Be direct and persuasive
- No fluff or generic marketing talk
- Make it feel urgent and high value
- Every section must push toward buying

FINAL GOAL: Make the reader feel: "I need this now."`;
}

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(express.json({ limit: "16kb" }));

// Request logger
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path} → ${res.statusCode} (${Date.now() - start}ms)`);
  });
  next();
});

// CORS — lock to ALLOWED_ORIGIN in production
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.use(express.static(path.join(__dirname, "public")));

// ─── Health check ─────────────────────────────────────────────────────────────
app.get("/health", (_req, res) => {
  res.json({ status: "ok", uptime: process.uptime(), ai: OPENAI_API_KEY ? "openai" : "disabled" });
});

// ─── POST /generate-stream  (SSE streaming — primary endpoint) ────────────────
app.post("/generate-stream", rateLimiter, async (req, res) => {
  const err = validateInput(req.body);
  if (err) return res.status(400).json({ output: err });
  if (!openai) return res.status(500).json({ output: "OpenAI API key is not configured." });

  const { product, audience, price, tone } = req.body;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  let gone = false;
  req.on("close", () => { gone = true; });

  try {
    const stream = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: buildPrompt(
        String(product).trim(),
        String(audience).trim(),
        String(price).trim(),
        tone
      )}],
      max_tokens: 2000,
      temperature: 0.78,
      stream: true,
    });

    for await (const chunk of stream) {
      if (gone) break;
      const text = chunk.choices[0]?.delta?.content || "";
      if (text) res.write(`data: ${JSON.stringify({ text })}\n\n`);
    }

    if (!gone) res.write("data: [DONE]\n\n");
  } catch (err) {
    console.error("Stream error:", err);
    if (!gone) res.write(`data: ${JSON.stringify({ error: err.message || "Stream failed." })}\n\n`);
  } finally {
    res.end();
  }
});

// ─── POST /generate  (non-streaming fallback) ─────────────────────────────────
app.post("/generate", rateLimiter, async (req, res) => {
  const err = validateInput(req.body);
  if (err) return res.status(400).json({ output: err });
  if (!openai) return res.status(500).json({ output: "OpenAI API key is not configured." });

  const { product, audience, price, tone } = req.body;
  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: buildPrompt(
        String(product).trim(), String(audience).trim(), String(price).trim(), tone
      )}],
      max_tokens: 2000,
      temperature: 0.78,
    });
    const content = completion?.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error("Empty response from OpenAI");
    return res.json({ output: content });
  } catch (err) {
    console.error("Generate error:", err);
    return res.status(500).json({ output: `Error: ${err?.message || "Request failed."}` });
  }
});

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`[${new Date().toISOString()}] OfferCraft running at http://localhost:${PORT}`);
});
