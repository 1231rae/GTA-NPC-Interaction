const crypto = require("node:crypto");
const express = require("express");

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "16kb", strict: true }));

const PORT = Number(process.env.PORT) || 3000;
const DEFAULT_MODEL = "gemini-3.1-flash-lite";

function requireEndpointToken(req, res, next) {
  const expected = process.env.NPC_ENDPOINT_TOKEN || "";
  const provided = req.get("x-npc-endpoint-token") || "";
  if (!expected || !provided) {
    return res.status(503).json({ error: "NPC endpoint token is not configured." });
  }

  const expectedBytes = Buffer.from(expected);
  const providedBytes = Buffer.from(provided);
  if (
    expectedBytes.length !== providedBytes.length ||
    !crypto.timingSafeEqual(expectedBytes, providedBytes)
  ) {
    return res.status(401).json({ error: "Unauthorized." });
  }
  return next();
}

function text(value, maxLength, fallback = "") {
  return typeof value === "string" ? value.slice(0, maxLength) : fallback;
}

function chooseModel(requested) {
  const model = (process.env.GEMINI_MODEL || requested || DEFAULT_MODEL).trim();
  if (!/^gemini-[A-Za-z0-9._-]{1,100}$/.test(model)) {
    throw new Error("Invalid Gemini model name.");
  }
  return model;
}

function makePrompt(ctx) {
  let task;
  if (ctx.mode === "protest") {
    task = "Write a peaceful protest poster slogan about any topic you choose. Use eight words or fewer. Return only the slogan.";
  } else if (ctx.mode === "sabotage") {
    task = "Decide whether your gang wants to destroy this government build. Reply with exactly DESTROY or LEAVE.";
  } else {
    task = "Reply to the player's message in one short in-character sentence under 20 words. Follow your character's role and the situation.";
  }

  return [
    `You are ${ctx.npcName}, a ${ctx.role} NPC in the Roblox city of New Blox.`,
    `You are currently in ${ctx.island || "the city"}; your state is ${ctx.state}; the time is ${ctx.timeOfDay}.`,
    `The player is ${ctx.playerName || "a visitor"}${ctx.playerTitle ? ` (${ctx.playerTitle})` : ""}, with role ${ctx.playerRole || "Visitor"}.`,
    `Situation: ${ctx.situation || "normal conversation"}`,
    `Player message: ${ctx.playerMessage || "Hello"}`,
    "Address the President or Mayor by their title when appropriate. Uranium Village residents may criticize city expansion and modern builds. Protests stay peaceful and may criticize any topic.",
    task,
    "Do not include quotes, narration, or stage directions.",
  ].join("\n");
}

app.get("/health", (_req, res) => res.json({ status: "ok" }));
app.get("/", (_req, res) => res.json({ status: "ok", info: "POST /dialogue" }));

app.post("/dialogue", requireEndpointToken, async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GEMINI_KEY || "";
  if (!apiKey) {
    return res.status(503).json({ error: "GEMINI_API_KEY is not configured." });
  }

  let model;
  try {
    model = chooseModel(text(req.body.model, 120));
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }

  const ctx = {
    npcName: text(req.body.npcName, 80, "Citizen"),
    role: text(req.body.role, 40, "Citizen"),
    state: text(req.body.state, 80, "Idle"),
    timeOfDay: text(req.body.timeOfDay, 40, "Day"),
    island: text(req.body.island, 80, "the city"),
    playerName: text(req.body.playerName, 80, "a visitor"),
    playerTitle: text(req.body.playerTitle, 100),
    playerRole: text(req.body.playerRole, 60, "Visitor"),
    playerMessage: text(req.body.playerMessage, 1000, "Hello"),
    situation: text(req.body.situation, 1000, "normal conversation"),
    mode: text(req.body.mode, 20, "dialogue"),
  };

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: makePrompt(ctx) }] }],
          generationConfig: { temperature: 0.8, maxOutputTokens: 100 },
        }),
        signal: AbortSignal.timeout(20000),
      },
    );

    const data = await response.json();
    if (!response.ok) {
      console.error(`Gemini request failed with HTTP ${response.status}.`);
      return res.status(502).json({ error: "Gemini did not return a reply." });
    }

    const reply = data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim();
    if (!reply) {
      return res.status(502).json({ error: "Gemini returned an empty reply." });
    }
    return res.json({ reply, model });
  } catch (error) {
    console.error("Gemini request failed:", error.message);
    return res.status(502).json({ error: "Gemini is temporarily unavailable." });
  }
});

app.use((error, _req, res, _next) => {
  if (error instanceof SyntaxError || error.type === "entity.too.large") {
    return res.status(400).json({ error: "Invalid or oversized JSON request." });
  }
  console.error("Request failed:", error.message);
  return res.status(500).json({ error: "Request failed." });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`NPC dialogue service listening on port ${PORT}.`);
});

