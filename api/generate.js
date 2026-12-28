// Burnout Audit API proxy — rate-limited, no password (free open tool)
// © 2026 4THDMC | EVOLVE LLC. All Rights Reserved.
//
// SETUP IN VERCEL (Settings → Environment Variables):
//   ANTHROPIC_API_KEY = your rotated Anthropic API key

import { readAudit, buildPrompt } from "./_prompt.js";

const rateLimitStore = new Map();
const MAX_REQUESTS = 15;
const WINDOW_MS = 60 * 60 * 1000; // 1 hour

function getClientIP(req) {
  return (
    req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
    req.headers["x-real-ip"] ||
    req.socket?.remoteAddress ||
    "unknown"
  );
}

function checkRateLimit(ip) {
  const now = Date.now();
  const record = rateLimitStore.get(ip);
  if (!record || now > record.resetAt) {
    rateLimitStore.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true };
  }
  if (record.count >= MAX_REQUESTS) {
    return { allowed: false, resetAt: record.resetAt };
  }
  record.count += 1;
  return { allowed: true };
}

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

  const ip = getClientIP(req);
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    const minutes = Math.ceil((limit.resetAt - Date.now()) / 60000);
    return res.status(429).json({ error: `You've completed the audit several times this hour. Try again in about ${minutes} minute(s).` });
  }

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
