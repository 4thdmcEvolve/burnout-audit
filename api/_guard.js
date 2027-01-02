// Limits and password lockout for the Teacher Toolkit.
// © 2026 4THDMC | EVOLVE LLC. All Rights Reserved.
//
// Same file in every toolkit tool that has an api folder. Change one, change all.
// The underscore in the name keeps Vercel from exposing it as a public endpoint.
//
// SETUP IN VERCEL: connect the educator tools' Upstash database to the project.
// That adds KV_REST_API_URL and KV_REST_API_TOKEN. Redeploy after connecting.
// Without the database, or if it is down, the same rules run in this server's own
// memory: weaker, because memory clears on restart, but nobody is locked out.
//
// Keys all start with "guard:", so they never touch "subscriber:" or "usage:" keys.
// They hold counters only. Addresses are scrambled first, and nothing a teacher
// types (student names, pasted work, prompts, passwords) is ever stored or logged.

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const WRONG_TRIES = 5;
const LOCK_SECONDS = 15 * 60;
const TRUSTED_SECONDS = 30 * 24 * 60 * 60;

const dbUrl = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const dbToken = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function database(commands) {
  const res = await fetch(dbUrl().replace(/\/+$/, "") + "/pipeline", {
    method: "POST",
    headers: { Authorization: `Bearer ${dbToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(2000),
  });
  if (!res.ok) throw new Error("status " + res.status);
  const out = await res.json();
  if (!Array.isArray(out) || out.length !== commands.length || out.some((r) => r.error)) throw new Error("bad reply");
  return out.map((r) => r.result);
}

// The few database commands used here, run in memory.
const memory = new Map();
function inMemory(commands) {
  const now = Date.now();
  if (memory.size > 5000) for (const [k, v] of memory) if (v.until <= now) memory.delete(k);
  return commands.map(([name, key, ...rest]) => {
    let item = memory.get(key);
    if (item && item.until <= now) { memory.delete(key); item = undefined; }
    if (name === "GET") return item ? item.value : null;
    if (name === "TTL") return item ? Math.ceil((item.until - now) / 1000) : -2;
    if (name === "DEL") return memory.delete(key) ? 1 : 0;
    if (name === "EXPIRE") { if (item) item.until = now + rest[0] * 1000; return item ? 1 : 0; }
    if (name === "SET") { // always called as: value, "EX", seconds, and sometimes "NX"
      if (rest[3] === "NX" && item) return null;
      memory.set(key, { value: rest[0], until: now + rest[2] * 1000 });
      return "OK";
    }
    if (name === "INCR" || name === "DECR") {
      if (!item) { item = { value: 0, until: now + LOCK_SECONDS * 1000 }; memory.set(key, item); }
      item.value = Number(item.value) + (name === "INCR" ? 1 : -1);
      return item.value;
    }
    throw new Error("Unknown command " + name);
  });
}

async function run(commands) {
  if (!dbUrl() || !dbToken()) return inMemory(commands);
  try {
    return await database(commands);
  } catch (err) {
    console.error("Limit database unavailable, using memory:", err.message);
    return inMemory(commands);
  }
}

// Adds one and returns [count, seconds left]. The count always has an end time.
async function addOne(key, seconds) {
  const [, count, left] = await run([["SET", key, "0", "EX", seconds, "NX"], ["INCR", key], ["TTL", key]]);
  return [Number(count), Number(left) > 0 ? Number(left) : seconds];
}

const scramble = (value) => createHmac("sha256", dbToken() || process.env.ANTHROPIC_API_KEY || "local").update(value).digest("hex").slice(0, 32);

// Vercel sets these headers itself, so a visitor can't fake them.
function addressOf(req) {
  const h = req.headers || {};
  return scramble(h["x-real-ip"] || h["x-forwarded-for"]?.split(",")[0].trim() || req.socket?.remoteAddress || "unknown");
}

// A random ID the page makes for each browser. It tells teachers at one school apart.
function browserOf(req) {
  const id = req.body?.device;
  return typeof id === "string" && /^[0-9a-f-]{36}$/.test(id) ? scramble(id) : "";
}

const wait = (seconds) => {
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 90) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  return `${Math.ceil(minutes / 60)} hours`;
};

export function passwordMatches(given, expected) {
  const hash = (v) => createHash("sha256").update(String(v)).digest();
  return timingSafeEqual(hash(given), hash(expected));
}

const locked = (seconds) => ({
  status: 429,
  code: "LOCKED",
  message: `Too many wrong tries. Sign-in is paused for about ${wait(seconds)}. Need help? Email brandon@4thdmc.com.`,
});

// Call once per sign-in or request, after working out whether the password or code was right.
// Returns null to go ahead, or { status, code, message }.
// Five wrong tries from one address pauses that address for 15 minutes, even for a right
// guess, so a bot can't tell when it hits. Browsers that signed in before are let through,
// so one person's typos can't stop colleagues who share the school's address.
export async function checkTry(req, group, correct, wrongMessage) {
  const browser = browserOf(req);
  const trustedKey = browser && `guard:trusted:${group}:${browser}`;
  const trust = () => trustedKey && run([["SET", trustedKey, "1", "EX", TRUSTED_SECONDS]]);

  if (trustedKey) {
    const [trusted] = await run([["GET", trustedKey]]);
    if (trusted && correct) { await trust(); return null; }
    if (trusted) {
      // Most likely an old saved password. Not counted, but the browser loses its pass.
      await run([["DEL", trustedKey]]);
      return { status: 401, code: "AUTH_REQUIRED", message: wrongMessage };
    }
  }

  // Count first, then undo if it was right, so many guesses sent at once can't slip through.
  const key = `guard:tries:${group}:${addressOf(req)}`;
  const [tries, left] = await addOne(key, LOCK_SECONDS);
  if (tries > WRONG_TRIES) return locked(left);
  if (correct) {
    await run([["DECR", key]]);
    await trust();
    return null;
  }
  if (tries === WRONG_TRIES) {
    await run([["EXPIRE", key, LOCK_SECONDS]]); // the 15 minutes start at the fifth wrong try
    return locked(LOCK_SECONDS);
  }
  const more = WRONG_TRIES - tries;
  return {
    status: 401,
    code: "AUTH_REQUIRED",
    message: more <= 2 ? `${wrongMessage} ${more} ${more === 1 ? "try" : "tries"} left before a 15 minute pause.` : wrongMessage,
  };
}

const HOUR = 3600, DAY = 86400;

// rules: [who, limit, seconds], who is "browser", "address" or "everyone".
// Returns null to go ahead, or { status, code, message }.
export async function checkLimits(req, group, rules) {
  for (const [who, limit, seconds] of rules) {
    const id = who === "everyone" ? "all" : who === "address" ? addressOf(req) : browserOf(req) || addressOf(req);
    const [count, left] = await addOne(`guard:count:${group}:${who}:${seconds}:${id}`, seconds);
    if (count > limit) {
      if (who === "everyone") console.error(`Daily limit of ${limit} reached for ${group}`);
      const message = who === "everyone"
        ? `This tool has reached its limit for today. Try again in about ${wait(left)}, or email brandon@4thdmc.com.`
        : `You've reached the limit of ${limit} ${seconds === HOUR ? "an hour" : "a day"}. Try again in about ${wait(left)}.`;
      return { status: 429, code: "RATE_LIMITED", message };
    }
  }
  return null;
}

export const LIMITS = { HOUR, DAY };
