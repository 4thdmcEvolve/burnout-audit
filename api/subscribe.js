// Optional email signup on the audit results page. Adds the contact to one Brevo list.
// © 2026 4THDMC | EVOLVE LLC. All Rights Reserved.
//
// SETUP IN VERCEL (Settings → Environment Variables):
//   BREVO_API_KEY       = your Brevo API key
//   BREVO_AUDIT_LIST_ID = the number of the Brevo list for audit signups
// Until both are set, the form stays hidden on the results page.
//   AUDIT_ALERT_EMAIL   = where signup alerts go (optional, brandon@4thdmc.com if not set)
//
// Only an email and an optional first name are accepted. Audit answers and scores
// are never sent here, stored or logged.

const attempts = new Map();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 60 * 60 * 1000; // 1 hour

// Hamilton County Schools addresses are off limits for marketing email.
const BLOCKED_DOMAINS = ["hcde.org"];

const listId = () => Number(process.env.BREVO_AUDIT_LIST_ID);
const isReady = () => Boolean(process.env.BREVO_API_KEY) && Number.isInteger(listId()) && listId() > 0;

// Tells Brandon who signed up. A failed alert never affects the teacher's signup.
async function sendAlert(email, firstName) {
  try {
    const sent = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-key": process.env.BREVO_API_KEY },
      signal: AbortSignal.timeout(4000),
      body: JSON.stringify({
        sender: { name: "4thDMC Evolve LLC", email: "brandon@4thdmc.com" },
        to: [{ email: process.env.AUDIT_ALERT_EMAIL || "brandon@4thdmc.com" }],
        subject: `New Burnout Audit signup: ${email}`,
        textContent: [
          "A teacher finished the Teacher Burnout Audit and asked for emails.",
          "",
          `Email: ${email}`,
          `First name: ${firstName || "not given"}`,
          "",
          "They are on the Teacher Burnout Audit Users list in Brevo. Their answers and score are not saved.",
        ].join("\n"),
      }),
    });
    if (!sent.ok) console.error("Signup alert failed with status", sent.status); // status only, never the email
  } catch {
    console.error("Signup alert could not be sent");
  }
}

function tooMany(req) {
  const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.headers["x-real-ip"] || "unknown";
  const now = Date.now();
  const record = attempts.get(ip);
  if (!record || now > record.resetAt) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  record.count += 1;
  return record.count > MAX_ATTEMPTS;
}

export default async function handler(req, res) {
  if (req.method === "GET") {
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ ready: isReady() });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!isReady()) return res.status(503).json({ error: "Signup isn't available right now." });

  const body = req.body && typeof req.body === "object" ? req.body : {};
  // Hidden field that people never see. Bots fill it in, so pretend it worked.
  if (body.website) return res.status(200).json({ ok: true });

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const firstName = typeof body.firstName === "string" ? body.firstName.trim().slice(0, 50) : "";
  if (email.length > 254 || !/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(email)) {
    return res.status(400).json({ error: "That email doesn't look right. Check it and try again." });
  }
  const domain = email.split("@")[1];
  if (BLOCKED_DOMAINS.some(d => domain === d || domain.endsWith("." + d))) {
    return res.status(400).json({ error: "Please use a personal email instead of your school one." });
  }
  if (tooMany(req)) return res.status(429).json({ error: "Too many tries. Please wait an hour and try again." });

  try {
    const brevo = await fetch("https://api.brevo.com/v3/contacts", {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-key": process.env.BREVO_API_KEY },
      body: JSON.stringify({
        email,
        ...(firstName ? { attributes: { FIRSTNAME: firstName } } : {}),
        listIds: [listId()],
        updateEnabled: true, // someone already in Brevo is added to the list, not rejected
      }),
    });
    if (!brevo.ok) {
      console.error("Brevo signup failed with status", brevo.status); // status only, never the email
      return res.status(502).json({ error: "That didn't go through. Please try again in a minute." });
    }
    await sendAlert(email, firstName);
    return res.status(200).json({ ok: true });
  } catch {
    console.error("Brevo signup request could not be sent");
    return res.status(502).json({ error: "That didn't go through. Please try again in a minute." });
  }
}
