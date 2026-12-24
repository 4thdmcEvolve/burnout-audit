import React, { useEffect, useState } from 'react'
import { track } from './track.js'

const GOLD = "#C9A84C";
const DARK = "#0d1b2a";
const field = {
  width: "100%", boxSizing: "border-box", padding: "14px 16px", borderRadius: 10, fontSize: 16,
  border: "1px solid rgba(255,255,255,0.3)", background: "rgba(255,255,255,0.06)", color: "#fff",
};
const label = { display: "block", textAlign: "left", fontSize: 13, color: "rgba(255,255,255,0.8)", marginBottom: 6 };

export default function EmailSignup() {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState("idle"); // idle, sending, done
  const [error, setError] = useState("");

  // Stays hidden until the Brevo settings are in place.
  useEffect(() => {
    fetch("/api/subscribe").then(r => r.json()).then(j => setReady(j.ready === true)).catch(() => {});
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (state === "sending") return;
    const form = new FormData(e.currentTarget);
    setState("sending");
    setError("");
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(form)),
      });
      const json = await res.json();
      if (!res.ok) { setError(json.error || "That didn't go through. Please try again."); setState("idle"); return; }
      setState("done");
      track("audit_email_signup");
    } catch {
      setError("That didn't go through. Please try again.");
      setState("idle");
    }
  };

  if (!ready) return null;

  return (
    <div style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.15)", borderRadius: 16, padding: "28px 24px", marginBottom: 16, textAlign: "center" }}>
      {state === "done" ? (
        <div role="status" style={{ color: "#fff", fontSize: 16, lineHeight: 1.6 }}>You're on the list. Thank you for taking a few minutes for yourself today.</div>
      ) : (
        <form onSubmit={submit}>
          <div style={{ fontWeight: 800, fontSize: 19, color: "#fff", marginBottom: 8 }}>Want to stay in touch?</div>
          <div style={{ color: "rgba(255,255,255,0.7)", fontSize: 14, lineHeight: 1.6, marginBottom: 20 }}>
            I'll send you a few short emails on getting your time back, plus new tools as they come out. Your results are yours either way.
          </div>
          <div style={{ display: "grid", gap: 14, marginBottom: 14 }}>
            <div>
              <label htmlFor="su-name" style={label}>First name (optional)</label>
              <input id="su-name" name="firstName" autoComplete="given-name" maxLength={50} style={field} />
            </div>
            <div>
              <label htmlFor="su-email" style={label}>Personal email</label>
              <input id="su-email" name="email" type="email" autoComplete="email" required maxLength={254} style={field} />
            </div>
          </div>
          <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: 1, height: 1 }} />
          {error && <div role="alert" style={{ color: "#ffb0b0", fontSize: 14, marginBottom: 14 }}>{error}</div>}
          <button type="submit" disabled={state === "sending"} style={{ width: "100%", padding: 15, background: GOLD, color: DARK, border: "none", borderRadius: 10, fontWeight: 900, fontSize: 14, cursor: "pointer" }}>
            {state === "sending" ? "Sending..." : "Keep me posted"}
          </button>
          <div style={{ color: "rgba(255,255,255,0.6)", fontSize: 12, lineHeight: 1.6, marginTop: 14 }}>
            Your answers and score are not saved with your email. Unsubscribe anytime. <a href="https://brrteaching.com/privacy-policy/" target="_blank" rel="noopener noreferrer" style={{ color: GOLD }}>Privacy policy</a>
          </div>
        </form>
      )}
    </div>
  );
}
