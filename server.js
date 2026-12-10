// ============================================================
// GTA NPC AI Dialogue Server - GEMINI EDITION
// Deploy to GitHub, then create a Web Service on Render.com.
// Set these Environment Variables in the Render dashboard:
//   GEMINI_KEY   = your Gemini API key
//   GEMINI_MODEL = (optional) override model choice
// ============================================================

const express = require("express");
const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;

// ======================= MODEL SELECTION =======================
// The main AI script chooses which Gemini model to use.
// Priority: 1) GEMINI_MODEL env var  2) model sent from Roblox  3) default below

const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash-lite";

const GEMINI_MODELS = [
  "gemini-2.0-flash",      // fast + cheap (recommended)
  "gemini-2.0-flash-lite", // fastest + cheapest
  "gemini-1.5-flash",      // older stable flash model
  "gemini-1.5-pro",       // highest quality, slower
  "gemini-2.5-flash-lite"  // idk about this one
];

function pickModel(requested) {
  const env = process.env.GEMINI_MODEL;
  if (env && GEMINI_MODELS.includes(env)) return env;
  if (requested && GEMINI_MODELS.includes(requested)) return requested;
  return DEFAULT_GEMINI_MODEL;
}

const GEMINI_KEY = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY || "";

// ======================= GEMINI CALL =======================
async function askGemini(ctx, model) {
  if (!GEMINI_KEY) return null;

  const prompt =
    "You are " + ctx.npcName + ", an NPC in a GTA-style Roblox game called New Blox. " +
    "Role: " + ctx.role + ". Island: " + (ctx.island || "the city") + ". " +
    "Current state: " + ctx.state + ". Time of day: " + ctx.timeOfDay + ". " +
    "A player named " + ctx.playerName + " just walked up and talked to you. " +
    "Reply with ONE short in-character sentence (under 20 words). No quotes, no narration.";

  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" +
        model + ":generateContent?key=" + GEMINI_KEY,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.9, maxOutputTokens: 100 },
        }),
      }
    );

    const data = await res.json();
    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return reply || null;
  } catch (err) {
    console.error("Gemini error:", err.message);
    return null;
  }
}

// ============ Built-in template generator (free fallback, no key needed) ============
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const TEMPLATES = {
  Gang: {
    Day: [
      "You lost, {player}? This is our turf.",
      "Heh. Nice wallet you got there, {player}.",
      "Keep walking, {player}, unless you want trouble.",
      "We run these streets, {player}. Remember that.",
    ],
    Night: [
      "Real brave coming here at night, {player}.",
      "Wrong neighborhood after dark, {player}.",
      "You got 5 seconds to leave, {player}.",
    ],
  },
  Cop: [
    "Everything alright, {player}? Keep it clean out there.",
    "Report any gang activity, {player}. We're watching.",
    "No loitering near the bank, {player}.",
    "Stay safe out there, {player}. Streets get rough at night.",
  ],
  Citizen: {
    Day: [
      "Hey {player}! Lovely day in {island}, huh?",
      "Morning {player}! Off to my shift soon.",
      "You new here, {player}? Welcome to {island}.",
      "Try the diner downtown, {player}. Best coffee around.",
    ],
    Work: [
      "Sorry {player}, I'm on the clock right now.",
      "Can't chat, {player} - boss is watching.",
      "You need something, {player}? We're open all day.",
    ],
    Night: [
      "It's late, {player}... I should head home.",
      "Careful out there at night, {player}.",
      "Long day, {player}. I'm beat.",
    ],
  },
};

function templateReply(ctx) {
  const { role, state, timeOfDay, playerName, island } = ctx;
  let lines;

  if (role === "Gang") {
    lines = TEMPLATES.Gang[timeOfDay] || TEMPLATES.Gang.Day;
  } else if (role === "Cop") {
    lines = TEMPLATES.Cop;
  } else {
    if (state === "Work") lines = TEMPLATES.Citizen.Work;
    else lines = TEMPLATES.Citizen[timeOfDay] || TEMPLATES.Citizen.Day;
  }

  return pick(lines)
    .replaceAll("{player}", playerName || "friend")
    .replaceAll("{island}", island || "this city");
}

// ============ Endpoints ============

// Main endpoint the Roblox game calls
app.post("/dialogue", async (req, res) => {
  const ctx = {
    npcName: req.body.npcName || "Citizen",
    role: req.body.role || "Citizen",
    state: req.body.state || "Idle",
    timeOfDay: req.body.timeOfDay || "Day",
    island: req.body.island || "",
    playerName: req.body.playerName || "friend",
  };

  const model = pickModel(req.body.model);
  const aiReply = await askGemini(ctx, model);
  const reply = aiReply || templateReply(ctx);

  res.json({
    reply: reply,
    model: aiReply ? model : "builtin-templates",
  });
});

// Lists available Gemini models and which one is currently selected
app.get("/models", async (req, res) => {
  const current = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  if (!GEMINI_KEY) {
    return res.json({ current: current, models: GEMINI_MODELS, note: "GEMINI_KEY not set" });
  }
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?key=" + GEMINI_KEY);
    const d = await r.json();
    const names = (d.models || [])
      .map((m) => m.name.replace("models/", ""))
      .filter((n) => n.startsWith("gemini"));
    return res.json({ current: current, models: names });
  } catch (e) {
    return res.json({ current: current, models: GEMINI_MODELS, error: e.message });
  }
});

// Health check for Render
app.get("/health", (req, res) => res.json({ status: "ok" }));
app.get("/", (req, res) => res.json({ status: "ok", info: "POST /dialogue, GET /models" }));

app.listen(PORT, () => console.log("NPC Gemini AI dialogue server running on port " + PORT));
