import React, { useState } from 'react'
import ReactDOM from 'react-dom/client'
import { QUESTIONS, FOLLOW_UPS } from './questions.js'
import { track } from './track.js'
import EmailSignup from './EmailSignup.jsx'

const NAVY = "#1B3A6B";
const GOLD = "#C9A84C";
const DARK = "#0d1b2a";

const getScoreCategory = (score) => {
  if (score >= 35) return { label: "Thriving", emoji: "🔥", color: "#2a9d5c" };
  if (score >= 27) return { label: "Stable But Watching", emoji: "⚡", color: GOLD };
  if (score >= 18) return { label: "Warning Signs Present", emoji: "⚠️", color: "#e07b54" };
  return { label: "At a Breaking Point", emoji: "🆘", color: "#e05454" };
};

function App() {
  const [answers, setAnswers] = useState({});
  const [followUps, setFollowUps] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [current, setCurrent] = useState(0);
  const [loading, setLoading] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [error, setError] = useState("");

  const answer = (qId, value) => {
    if (answered === 0) track("audit_start");
    setAnswers(prev => ({ ...prev, [qId]: value }));
    // Follow-ups only apply to low answers, so drop an old one if the answer goes up.
    if (value > 2) setFollowUps(prev => { const next = { ...prev }; delete next[qId]; return next; });
  };

  const answerFollowUp = (qId, value) => {
    setFollowUps(prev => ({ ...prev, [qId]: value }));
  };

  const score = Object.values(answers).reduce((a, b) => a + b, 0);
  const answered = Object.keys(answers).length;
  const category = getScoreCategory(score);
  const progress = (answered / QUESTIONS.length) * 100;
  const q = QUESTIONS[current];
  const currentFollowUp = FOLLOW_UPS[q.id];
  const needsFollowUp = answers[q.id] <= 2 && currentFollowUp;
  const followUpAnswered = followUps[q.id];
  const canProceed = answers[q.id] && (!needsFollowUp || followUpAnswered);

  // The numbered dots let people skip ahead. A skipped question would score zero,
  // so results wait until every question (and its follow-up) is answered.
  const firstMissing = QUESTIONS.findIndex(qu => !answers[qu.id] || (answers[qu.id] <= 2 && !followUps[qu.id]));

  const handleNext = () => setCurrent(c => c + 1);
  const handleBack = () => setCurrent(c => c - 1);

  const handleSubmit = async () => {
    setLoading(true);
    setError("");
    setSubmitted(true);
    track("audit_complete"); // no score or answers, ever
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers, followUps })
      });
      const json = await res.json();
      if (json.error) { setError("Error generating results: " + json.error); return; }
      setAiResult(json.text);
    } catch (e) {
      setError("Request failed: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  const parseResult = (text) => {
    if (!text) return {};
    const sections = {};
    const patterns = [
      { key: "headline", regex: /HEADLINE:\s*\n?([\s\S]*?)(?=\n\s*THE PATTERN|$)/i },
      { key: "pattern", regex: /THE PATTERN I SEE:\s*\n?([\s\S]*?)(?=\n\s*WHAT'S ACTUALLY|$)/i },
      { key: "happening", regex: /WHAT'S ACTUALLY HAPPENING:\s*\n?([\s\S]*?)(?=\n\s*THE ONE THING|$)/i },
      { key: "oneThing", regex: /THE ONE THING:\s*\n?([\s\S]*?)(?=\n\s*THE REAL TALK|$)/i },
      { key: "realTalk", regex: /THE REAL TALK:\s*\n?([\s\S]*?)$/i },
    ];
    patterns.forEach(({ key, regex }) => {
      const match = text.match(regex);
      if (match) sections[key] = match[1].trim();
    });
    return sections;
  };

  const result = parseResult(aiResult);

  return (
    <div style={{ minHeight: "100vh", background: `linear-gradient(160deg, ${DARK} 0%, ${NAVY} 100%)`, fontFamily: "'Segoe UI', system-ui, sans-serif", padding: "0 0 80px" }}>

      {/* NAV */}
      <div style={{ borderBottom: "1px solid rgba(255,255,255,0.08)", padding: "10px 24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ fontWeight: 900, fontSize: 16, color: "#fff", letterSpacing: 1 }}>
          4THDMC <span style={{ color: GOLD }}>|</span> EVOLVE LLC
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ color: "rgba(255,255,255,0.3)", fontSize: 11, letterSpacing: 2, textTransform: "uppercase" }}>Teacher Toolkit</div>
          <a
            href="https://teachertoolkit.4thdmc.space/#plans"
            onClick={() => track("toolkit_click", { placement: "top_bar" })}
            target="_blank"
            rel="noopener noreferrer"
            style={{ background: GOLD, color: DARK, fontWeight: 900, fontSize: 11, letterSpacing: 2, textTransform: "uppercase", padding: "8px 16px", borderRadius: 4, textDecoration: "none", whiteSpace: "nowrap" }}
          >
            Subscribe
          </a>
        </div>
      </div>

      <div style={{ maxWidth: 600, margin: "0 auto", padding: "32px 18px" }}>
        {!submitted ? (
          <>
            {/* HEADER */}
            <div style={{ marginBottom: 32, textAlign: "center" }}>
              <div style={{ display: "inline-block", border: `1px solid ${GOLD}`, color: GOLD, fontSize: 10, letterSpacing: 4, padding: "4px 16px", marginBottom: 16, fontWeight: 700, borderRadius: 2, textTransform: "uppercase" }}>
                Always Included · Available to Every Teacher
              </div>
              <div style={{ fontSize: "clamp(30px, 7vw, 48px)", fontWeight: 900, color: "#fff", lineHeight: 1.05, marginBottom: 10 }}>
                TEACHER BURNOUT<br /><span style={{ color: GOLD }}>AUDIT</span>
              </div>
              <div style={{ width: 48, height: 3, background: GOLD, margin: "0 auto 16px" }} />
              <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 14, fontStyle: "italic", lineHeight: 1.7, maxWidth: 440, margin: "0 auto" }}>
                10 honest questions. No fluff.<br />A real picture of where you are — and what to do about it.
              </div>
            </div>

            {/* PROGRESS */}
            <div style={{ marginBottom: 24 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", letterSpacing: 2, textTransform: "uppercase", fontWeight: 700 }}>
                  Question {Math.min(current + 1, QUESTIONS.length)} of {QUESTIONS.length}
                </div>
                <div style={{ fontSize: 11, color: GOLD, fontWeight: 700 }}>{answered} answered</div>
              </div>
              <div style={{ height: 5, background: "rgba(255,255,255,0.08)", borderRadius: 3, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${progress}%`, background: `linear-gradient(90deg, ${GOLD}, #e8c86a)`, borderRadius: 3, transition: "width 0.4s ease" }} />
              </div>
            </div>

            {/* MAIN QUESTION */}
            <div style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 18, padding: "28px 22px", marginBottom: 16, boxShadow: "0 8px 32px rgba(0,0,0,0.2)" }}>
              <div style={{ display: "inline-block", background: `rgba(201,168,76,0.15)`, border: `1px solid rgba(201,168,76,0.3)`, color: GOLD, fontWeight: 700, fontSize: 10, letterSpacing: 3, textTransform: "uppercase", padding: "3px 10px", borderRadius: 20, marginBottom: 16 }}>
                {q.category}
              </div>
              <div style={{ fontSize: "clamp(15px, 4vw, 18px)", fontWeight: 600, color: "#fff", lineHeight: 1.6, marginBottom: 24 }}>{q.question}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {q.options.map((opt, i) => {
                  const selected = answers[q.id] === opt.value;
                  return (
                    <button key={i} onClick={() => answer(q.id, opt.value)} style={{
                      padding: "15px 18px", borderRadius: 12, cursor: "pointer", textAlign: "left",
                      border: `1px solid ${selected ? GOLD : "rgba(255,255,255,0.12)"}`,
                      background: selected ? "rgba(201,168,76,0.15)" : "rgba(255,255,255,0.02)",
                      color: selected ? GOLD : "rgba(255,255,255,0.75)",
                      fontSize: 14, fontWeight: selected ? 700 : 400,
                      lineHeight: 1.5, transition: "all 0.15s",
                      boxShadow: selected ? `0 0 0 1px ${GOLD}40` : "none"
                    }}>
                      {selected && <span style={{ marginRight: 8 }}>✓</span>}{opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* FOLLOW-UP */}
            {needsFollowUp && (
              <div style={{ background: "rgba(201,168,76,0.06)", border: "1px solid rgba(201,168,76,0.2)", borderRadius: 16, padding: "24px 22px", marginBottom: 16 }}>
                <div style={{ color: GOLD, fontWeight: 700, fontSize: 10, letterSpacing: 3, textTransform: "uppercase", marginBottom: 6 }}>↳ Tell me more</div>
                <div style={{ fontSize: 15, fontWeight: 600, color: "#fff", lineHeight: 1.5, marginBottom: 18 }}>{currentFollowUp.question}</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {currentFollowUp.options.map((opt, i) => {
                    const selected = followUps[q.id] === opt;
                    return (
                      <button key={i} onClick={() => answerFollowUp(q.id, opt)} style={{
                        padding: "12px 16px", borderRadius: 10, cursor: "pointer", textAlign: "left",
                        border: `1px solid ${selected ? GOLD : "rgba(255,255,255,0.12)"}`,
                        background: selected ? "rgba(201,168,76,0.18)" : "rgba(255,255,255,0.02)",
                        color: selected ? GOLD : "rgba(255,255,255,0.65)",
                        fontSize: 13, fontWeight: selected ? 700 : 400,
                        lineHeight: 1.5, transition: "all 0.15s"
                      }}>
                        {selected && <span style={{ marginRight: 8 }}>✓</span>}{opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* NAV BUTTONS */}
            <div style={{ display: "flex", gap: 10, marginBottom: 24 }}>
              {current > 0 && (
                <button onClick={handleBack} style={{ flex: 1, padding: 15, background: "transparent", color: "rgba(255,255,255,0.4)", border: "1px solid rgba(255,255,255,0.15)", borderRadius: 10, fontWeight: 700, fontSize: 13, cursor: "pointer", textTransform: "uppercase", letterSpacing: 1 }}>
                  ← Back
                </button>
              )}
              {current < QUESTIONS.length - 1
                ? <button onClick={handleNext} disabled={!canProceed} style={{ flex: 2, padding: 15, background: canProceed ? GOLD : "rgba(201,168,76,0.15)", color: canProceed ? DARK : "rgba(255,255,255,0.2)", border: "none", borderRadius: 10, fontWeight: 900, fontSize: 14, cursor: canProceed ? "pointer" : "not-allowed", textTransform: "uppercase", letterSpacing: 2, transition: "all 0.2s" }}>
                    Next →
                  </button>
                : <button onClick={firstMissing >= 0 ? () => setCurrent(firstMissing) : handleSubmit} disabled={!canProceed} style={{ flex: 2, padding: 15, background: canProceed ? GOLD : "rgba(201,168,76,0.15)", color: canProceed ? DARK : "rgba(255,255,255,0.2)", border: "none", borderRadius: 10, fontWeight: 900, fontSize: 14, cursor: canProceed ? "pointer" : "not-allowed", textTransform: "uppercase", letterSpacing: 2, transition: "all 0.2s" }}>
                    {!canProceed ? "Answer to Continue" : firstMissing >= 0 ? `Go to Question ${firstMissing + 1}` : "See My Results →"}
                  </button>
              }
            </div>

            {/* QUESTION DOTS */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center" }}>
              {QUESTIONS.map((qu, i) => (
                <button key={i} onClick={() => setCurrent(i)} style={{
                  width: 30, height: 30, borderRadius: "50%", border: "none", cursor: "pointer",
                  background: answers[qu.id] ? GOLD : current === i ? "rgba(201,168,76,0.3)" : "rgba(255,255,255,0.1)",
                  color: answers[qu.id] ? DARK : "rgba(255,255,255,0.5)",
                  fontSize: 11, fontWeight: 700, transition: "all 0.15s"
                }}>{i + 1}</button>
              ))}
            </div>
          </>
        ) : (
          <div>
            {/* RESULT HEADER */}
            <div style={{ marginBottom: 24, textAlign: "center" }}>
              <div style={{ fontSize: 52, marginBottom: 12 }}>{category.emoji}</div>
              <div style={{ display: "inline-block", border: `1px solid ${category.color}`, color: category.color, fontSize: 10, letterSpacing: 4, padding: "4px 16px", marginBottom: 12, fontWeight: 700, borderRadius: 2, textTransform: "uppercase" }}>Your Result</div>
              <div style={{ fontSize: "clamp(28px, 7vw, 42px)", fontWeight: 900, color: "#fff", lineHeight: 1.1, marginBottom: 6 }}>{category.label}</div>
              <div style={{ width: 40, height: 3, background: category.color, margin: "10px auto 0" }} />
            </div>

            {/* SCORE BAR */}
            <div style={{ background: "rgba(255,255,255,0.04)", border: `1px solid ${category.color}30`, borderRadius: 14, padding: "20px 24px", marginBottom: 20, display: "flex", alignItems: "center", gap: 20 }}>
              <div style={{ textAlign: "center", flexShrink: 0 }}>
                <div style={{ fontFamily: "serif", fontSize: 52, fontWeight: 900, color: category.color, lineHeight: 1 }}>{score}</div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", letterSpacing: 2, textTransform: "uppercase" }}>out of 40</div>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ height: 8, background: "rgba(255,255,255,0.08)", borderRadius: 4, overflow: "hidden", marginBottom: 8 }}>
                  <div style={{ height: "100%", width: `${(score / 40) * 100}%`, background: category.color, borderRadius: 4, transition: "width 0.8s ease" }} />
                </div>
                <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", lineHeight: 1.5 }}>
                  {score <= 17 ? "Critical attention needed — something has to change." : score <= 26 ? "Warning signs present — don't wait." : score <= 34 ? "Stable — but worth staying watchful." : "Operating at full strength."}
                </div>
              </div>
            </div>

            {/* SUPPORT LINE: lowest band only. Fixed text, not written by the AI. */}
            {score <= 17 && (
              <div style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 14, padding: "18px 22px", marginBottom: 20, color: "#fff", fontSize: 15, lineHeight: 1.6 }}>
                If it's heavier than work right now, or you're thinking about hurting yourself, call or text <a href="tel:988" style={{ color: GOLD, fontWeight: 700 }}>988</a>. It's free, and someone is there 24/7.
              </div>
            )}

            {/* LOADING */}
            {loading && (
              <div style={{ background: "#fff", borderRadius: 16, padding: "48px 24px", marginBottom: 16, textAlign: "center", boxShadow: "0 16px 50px rgba(0,0,0,0.4)" }}>
                <div style={{ fontSize: 28, marginBottom: 16 }}>🔍</div>
                <div style={{ color: NAVY, fontWeight: 800, fontSize: 17, marginBottom: 8 }}>Reading between your lines...</div>
                <div style={{ color: "#999", fontSize: 13 }}>Generating your personalized insight</div>
              </div>
            )}

            {error && (
              <div style={{ background: "rgba(255,80,80,0.12)", border: "1px solid rgba(255,80,80,0.3)", color: "#ff9090", padding: "16px 20px", borderRadius: 12, fontSize: 14, marginBottom: 16 }}>{error}</div>
            )}

            {/* AI RESULT */}
            {aiResult && !loading && (
              <div style={{ background: "#fff", borderRadius: 16, padding: "32px 28px", marginBottom: 20, boxShadow: "0 20px 60px rgba(0,0,0,0.5)" }}>
                {result.headline && (
                  <div style={{ borderLeft: `4px solid ${category.color}`, paddingLeft: 18, marginBottom: 28 }}>
                    <div style={{ fontWeight: 900, fontSize: 21, color: NAVY, lineHeight: 1.3 }}>{result.headline}</div>
                  </div>
                )}
                {result.pattern && (
                  <div style={{ marginBottom: 22 }}>
                    <div style={{ fontFamily: "monospace", fontSize: 10, letterSpacing: 3, color: category.color, textTransform: "uppercase", marginBottom: 8, fontWeight: 700 }}>The Pattern I See</div>
                    <p style={{ fontSize: 15, color: "#444", lineHeight: 1.85, margin: 0 }}>{result.pattern}</p>
                  </div>
                )}
                {result.happening && (
                  <div style={{ marginBottom: 22 }}>
                    <div style={{ fontFamily: "monospace", fontSize: 10, letterSpacing: 3, color: category.color, textTransform: "uppercase", marginBottom: 8, fontWeight: 700 }}>What's Actually Happening</div>
                    <p style={{ fontSize: 15, color: "#444", lineHeight: 1.85, margin: 0 }}>{result.happening}</p>
                  </div>
                )}
                {result.oneThing && (
                  <div style={{ background: `linear-gradient(135deg, rgba(201,168,76,0.08), rgba(201,168,76,0.04))`, border: "1px solid rgba(201,168,76,0.25)", borderRadius: 12, padding: "20px 22px", marginBottom: 22 }}>
                    <div style={{ fontFamily: "monospace", fontSize: 10, letterSpacing: 3, color: NAVY, textTransform: "uppercase", marginBottom: 8, fontWeight: 700 }}>The One Thing This Week</div>
                    <p style={{ fontSize: 15, color: "#333", lineHeight: 1.75, margin: 0, fontWeight: 600 }}>{result.oneThing}</p>
                  </div>
                )}
                {result.realTalk && (
                  <div style={{ borderTop: "2px solid #f0ece0", paddingTop: 22 }}>
                    <div style={{ fontFamily: "monospace", fontSize: 10, letterSpacing: 3, color: "#bbb", textTransform: "uppercase", marginBottom: 8, fontWeight: 700 }}>Real Talk</div>
                    <p style={{ fontSize: 15, color: "#555", lineHeight: 1.85, margin: 0, fontStyle: "italic" }}>{result.realTalk}</p>
                  </div>
                )}
              </div>
            )}

            {/* CTA BLOCK */}
            {aiResult && !loading && (
              <div style={{ background: `linear-gradient(135deg, rgba(27,58,107,0.6), rgba(13,27,42,0.8))`, border: `1px solid rgba(201,168,76,0.3)`, borderRadius: 16, padding: "32px 24px", marginBottom: 16, textAlign: "center" }}>
                <div style={{ fontWeight: 900, fontSize: 18, color: "#fff", letterSpacing: 2, marginBottom: 16 }}>
                  4THDMC <span style={{ color: GOLD }}>|</span> EVOLVE LLC
                </div>
                <div style={{ color: GOLD, fontWeight: 800, fontSize: 13, letterSpacing: 3, textTransform: "uppercase", marginBottom: 10 }}>
                  This is just the beginning
                </div>
                <div style={{ color: "rgba(255,255,255,0.7)", fontSize: 15, lineHeight: 1.7, marginBottom: 24, maxWidth: 420, margin: "0 auto 24px" }}>
                  The Teacher Toolkit gives you AI-powered tools that save hours every week — lesson plans, sub plans, assignment grading, differentiation, and more. Built by a teacher, for teachers.
                </div>
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center" }}>
                  <a
                    href="https://teachertoolkit.4thdmc.space/#plans"
                    onClick={() => track("toolkit_click", { placement: "results" })}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ background: GOLD, color: DARK, fontWeight: 900, fontSize: 13, letterSpacing: 2, textTransform: "uppercase", padding: "16px 28px", borderRadius: 6, textDecoration: "none", display: "inline-block", boxShadow: "0 4px 20px rgba(201,168,76,0.35)" }}
                  >
                    Subscribe to the Toolkit →
                  </a>
                  <a
                    href="https://brrteaching.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ background: "transparent", color: "rgba(255,255,255,0.7)", fontWeight: 700, fontSize: 13, letterSpacing: 2, textTransform: "uppercase", padding: "16px 28px", borderRadius: 6, textDecoration: "none", display: "inline-block", border: "1px solid rgba(255,255,255,0.2)" }}
                  >
                    Work with Brandon
                  </a>
                </div>
              </div>
            )}

            {aiResult && !loading && <EmailSignup />}

            <button onClick={() => { setAnswers({}); setFollowUps({}); setSubmitted(false); setCurrent(0); setAiResult(null); setError(""); }} style={{ width: "100%", padding: 14, background: "transparent", color: "rgba(255,255,255,0.3)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, fontWeight: 700, fontSize: 12, cursor: "pointer", textTransform: "uppercase", letterSpacing: 1 }}>
              ← Retake the Audit
            </button>
          </div>
        )}
      </div>

      {/* FOOTER */}
      <div style={{ textAlign: "center", color: "rgba(255,255,255,0.18)", fontSize: 10, letterSpacing: 3, textTransform: "uppercase", marginTop: 20, padding: "0 18px" }}>
        © 2026 4THDMC | EVOLVE LLC · All Rights Reserved<br />
        <span style={{ color: "rgba(201,168,76,0.25)" }}>Brandon Russell · The Multiplier · Chattanooga, TN</span><br />
        <a href="https://brrteaching.com/privacy-policy/" target="_blank" rel="noopener noreferrer" style={{ color: "rgba(255,255,255,0.6)" }}>Privacy policy</a>
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode><App /></React.StrictMode>
)
