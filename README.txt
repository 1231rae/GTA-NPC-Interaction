HOW TO DEPLOY (GitHub + Render.com)
=================================

1. Create a new GitHub repository.
2. Add these files to it: package.json, server.js, render.yaml, .env.example (do NOT add a real key).
3. Go to render.com -> New -> Web Service -> connect your GitHub repo.
4. Render auto-detects Node.js. Add Environment Variables:
     GEMINI_KEY   = your Gemini API key (from Google AI Studio)
     GEMINI_MODEL = optional, one of: gemini-2.0-flash, gemini-2.0-flash-lite, gemini-1.5-flash, gemini-1.5-pro
5. Deploy. Copy your service URL, e.g. https://gta-npc-ai-dialogue.onrender.com

CONNECT TO ROBLOX
=================
In Studio:
  ReplicatedStorage -> GTA -> Values -> AIDialogueEndpoint
      Set Value to: https://your-app.onrender.com/dialogue
  ReplicatedStorage -> GTA -> Values -> AIDialogueModel
      Optional: set to gemini-2.0-flash / gemini-2.0-flash-lite / gemini-1.5-flash / gemini-1.5-pro
      Leave empty to let the server decide (uses GEMINI_MODEL env var or gemini-2.0-flash).

MODEL PRIORITY (who chooses the model)
======================================
1. GEMINI_MODEL environment variable on Render (strongest)
2. AIDialogueModel value sent from Roblox
3. DEFAULT_GEMINI_MODEL inside server.js (gemini-2.0-flash)

NOTES
=====
- If no GEMINI_KEY is set, the server still works using built-in personality templates (free).
- Render free tier sleeps after 15 min idle; first request may take ~30s to wake it.
- The game automatically falls back to local dialogue lines if the endpoint is down.
- Check available models any time: open https://your-app.onrender.com/models in a browser.