// Burnout Audit API proxy — rate-limited, no password (free open tool)
// © 2026 4THDMC | EVOLVE LLC. All Rights Reserved.
//
// SETUP IN VERCEL (Settings → Environment Variables):
//   ANTHROPIC_API_KEY = your rotated Anthropic API key
//   KV_REST_API_URL and KV_REST_API_TOKEN = added by connecting Upstash
//   AUDIT_DAILY_MAX   = optional, audits a day for everyone together (400 if not set)

import { readAudit, buildPrompt } from "./_prompt.js";
import { checkLimits, LIMITS } from "./_guard.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: "Server configuration error: ANTHROPIC_API_KEY not set" });
  }

  const audit = readAudit(req.body);
  if (!audit) {
    return res.status(400).json({ error: "Some answers are missing. Refresh the page and take the audit again." });
  }

  // 40 an hour per address leaves room for a whole staff taking it together at school.
  const dailyMax = Number(process.env.AUDIT_DAILY_MAX) > 0 ? Number(process.env.AUDIT_DAILY_MAX) : 400;
  const limited = await checkLimits(req, "audit", [
    ["address", 40, LIMITS.HOUR],
    ["everyone", dailyMax, LIMITS.DAY],
  ]);
  if (limited) return res.status(limited.status).json({ error: limited.message });

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-haiku-5-5",
        max_tokens: 8000, // includes the model's own thinking, so keep this high
        thinking: { type: "adaptive" },
        output_config: { effort: "medium" },
        messages: [{ role: "user", content: buildPrompt(audit) }],
      }),
    });
    const data = await response.json();
    if (data.error) {
      return res.status(500).json({ error: data.error.message });
    }
    // The reply can start with a thinking block, so pick out the text blocks.
    const text = (data.content || []).filter(b => b.type === "text").map(b => b.text).join("");
    // A declined or cut-off reply has no write-up, or only part of one. Say so instead of
    // showing the score with a blank or half-finished write-up.
    const finished = data.stop_reason === "end_turn" || data.stop_reason === "stop_sequence";
    if (!finished || !text.trim()) {
      console.error("Write-up not finished, stop reason:", data.stop_reason); // never the answers
      return res.status(502).json({ error: "Your write-up didn't finish this time. Please try again in a minute." });
    }
    return res.status(200).json({ text });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
