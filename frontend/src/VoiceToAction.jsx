import { useState, useRef, useEffect } from "react";

// ── Inline keyframes injected once ──────────────────────────────────────────
const STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,600;1,400&family=Lora:ital,wght@0,400;0,500;1,400&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    background: #f4f1ea;
    font-family: 'Lora', Georgia, serif;
    color: #3e2723;
    min-height: 100vh;
  }

  @keyframes pulseRing {
    0%   { transform: scale(1);   opacity: 0.6; }
    70%  { transform: scale(1.55); opacity: 0; }
    100% { transform: scale(1.55); opacity: 0; }
  }
  @keyframes breathe {
    0%, 100% { transform: scale(1); }
    50%       { transform: scale(1.04); }
  }
  @keyframes waveBar {
    0%, 100% { transform: scaleY(0.3); }
    50%       { transform: scaleY(1); }
  }
  @keyframes fadeSlideUp {
    from { opacity: 0; transform: translateY(18px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes spin {
    to { transform: rotate(360deg); }
  }
  @keyframes inkDrop {
    from { opacity: 0; transform: translateY(-6px); }
    to   { opacity: 1; transform: translateY(0); }
  }

  .record-btn {
    position: relative;
    width: 128px; height: 128px;
    border-radius: 50%;
    border: none;
    background: #3e2723;
    color: #f4f1ea;
    cursor: pointer;
    transition: background 0.3s ease, box-shadow 0.3s ease;
    box-shadow: 0 6px 28px rgba(62,39,35,0.28), 0 2px 6px rgba(62,39,35,0.12);
    outline: none;
    display: flex; align-items: center; justify-content: center;
    flex-direction: column; gap: 6px;
    animation: breathe 3.5s ease-in-out infinite;
  }
  .record-btn.recording {
    background: #b71c1c;
    box-shadow: 0 6px 36px rgba(183,28,28,0.38), 0 2px 8px rgba(183,28,28,0.18);
    animation: breathe 1.4s ease-in-out infinite;
  }
  .record-btn:hover:not(.recording):not(:disabled) {
    background: #4e342e;
    box-shadow: 0 10px 36px rgba(62,39,35,0.36);
  }
  .record-btn:disabled {
    opacity: 0.55; cursor: not-allowed; animation: none;
  }
  .pulse-ring {
    position: absolute; inset: -4px;
    border-radius: 50%;
    border: 2px solid #b71c1c;
    animation: pulseRing 1.5s ease-out infinite;
    pointer-events: none;
  }
  .wave-bars {
    display: flex; align-items: center; gap: 3px; height: 22px;
  }
  .wave-bar {
    width: 3px; border-radius: 2px; background: #f4f1ea;
    animation: waveBar 0.8s ease-in-out infinite;
  }
  .spinner {
    width: 22px; height: 22px;
    border: 2.5px solid rgba(62,39,35,0.18);
    border-top-color: #3e2723;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }
  .result-card {
    animation: fadeSlideUp 0.5s ease forwards;
  }
  .action-item {
    animation: inkDrop 0.35s ease forwards;
    opacity: 0;
  }
  .intent-badge {
    display: inline-block;
    padding: 3px 11px;
    border-radius: 20px;
    font-size: 11px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    font-family: 'Lora', serif;
    font-weight: 500;
  }
  .divider {
    border: none;
    border-top: 1px solid rgba(62,39,35,0.15);
    margin: 20px 0;
  }
`;

// ── Intent color mapping ────────────────────────────────────────────────────
const INTENT_STYLES = {
  task:    { bg: "#efebe9", border: "#a1887f", text: "#4e342e", label: "Task" },
  event:   { bg: "#fce4ec", border: "#e91e63", text: "#880e4f", label: "Event" },
  summary: { bg: "#e8f5e9", border: "#66bb6a", text: "#2e7d32", label: "Summary" },
};

// ── Wave bars for recording state ───────────────────────────────────────────
function WaveBars() {
  return (
    <div className="wave-bars">
      {[0, 0.15, 0.3, 0.15, 0].map((delay, i) => (
        <div
          key={i}
          className="wave-bar"
          style={{ animationDelay: `${delay}s`, height: `${14 + i * 3}px` }}
        />
      ))}
    </div>
  );
}

// ── Mic SVG ─────────────────────────────────────────────────────────────────
function MicIcon({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="2" width="6" height="11" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <line x1="12" y1="19" x2="12" y2="22" />
      <line x1="9" y1="22" x2="15" y2="22" />
    </svg>
  );
}

// ── Calendar SVG ─────────────────────────────────────────────────────────────
function CalendarIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 5 }}>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

// ── Main component ───────────────────────────────────────────────────────────
export default function VoiceToAction() {
  const [phase, setPhase] = useState("idle"); // idle | recording | processing | done | error
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [elapsed, setElapsed] = useState(0);

  // ── NEW STATE ──────────────────────────────────────────────────────────────
  const [history, setHistory] = useState([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarSuccess, setCalendarSuccess] = useState(false);
  const [calendarError, setCalendarError] = useState("");
  // ── END NEW STATE ──────────────────────────────────────────────────────────

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  // Inject global styles once
  useEffect(() => {
    const tag = document.createElement("style");
    tag.textContent = STYLES;
    document.head.appendChild(tag);
    return () => document.head.removeChild(tag);
  }, []);

  // Elapsed recording timer
  useEffect(() => {
    if (phase === "recording") {
      timerRef.current = setInterval(() => setElapsed(s => s + 1), 1000);
    } else {
      clearInterval(timerRef.current);
      setElapsed(0);
    }
    return () => clearInterval(timerRef.current);
  }, [phase]);

  // ── FETCH HISTORY ─────────────────────────────────────────────────────────
  const fetchHistory = async () => {
    try {
      const res = await fetch("http://localhost:8000/api/history");
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      const data = await res.json();
      setHistory(data.slice(0, 10));
    } catch (err) {
      // History fetch failures are non-blocking; silently ignore
      console.warn("Failed to fetch history:", err.message);
    }
  };

  // Fetch history on mount
  useEffect(() => {
    fetchHistory();
  }, []);
  // ── END FETCH HISTORY ──────────────────────────────────────────────────────

  const formatTime = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  // ── Start recording ──────────────────────────────────────────────────────
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream, { mimeType: "audio/webm" });
      chunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.start(100);
      mediaRecorderRef.current = mr;
      setPhase("recording");
      setResult(null);
      setErrorMsg("");
      // Reset calendar state when starting a new recording
      setCalendarLoading(false);
      setCalendarSuccess(false);
      setCalendarError("");
    } catch {
      setErrorMsg("Microphone access denied. Please allow microphone permissions.");
      setPhase("error");
    }
  };

  // ── Stop recording & send ────────────────────────────────────────────────
  const stopRecording = () => {
    const mr = mediaRecorderRef.current;
    if (!mr || mr.state === "inactive") return;
    setPhase("processing");

    mr.onstop = async () => {
      mr.stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(chunksRef.current, { type: "audio/webm" });
      const form = new FormData();
      form.append("audio", blob, "recording.webm");

      try {
        const res = await fetch("http://localhost:8000/api/process-audio", {
          method: "POST",
          body: form,
        });
        if (!res.ok) throw new Error(`Server error ${res.status}`);
        const data = await res.json();
        // ── UPDATED: setResult, setPhase, then refresh history ──────────────
        setResult(data);
        setPhase("done");
        fetchHistory();
        // ── END UPDATED ──────────────────────────────────────────────────────
      } catch (err) {
        setErrorMsg(err.message || "Something went wrong. Is the backend running?");
        setPhase("error");
      }
    };
    mr.stop();
  };

  const handleButton = () => {
    if (phase === "idle" || phase === "done" || phase === "error") startRecording();
    else if (phase === "recording") stopRecording();
  };

  const reset = () => {
    setPhase("idle");
    setResult(null);
    setErrorMsg("");
    setCalendarLoading(false);
    setCalendarSuccess(false);
    setCalendarError("");
  };

  // ── MAKE SUMMARY EDITABLE ─────────────────────────────────────────────────
  const handleSummaryChange = (e) => {
    setResult(prev => ({ ...prev, summary: e.target.value }));
  };
  // ── END MAKE SUMMARY EDITABLE ─────────────────────────────────────────────

  // ── CONFIRM & ADD TO CALENDAR ─────────────────────────────────────────────
  const handleConfirmCalendar = async () => {
    setCalendarLoading(true);
    setCalendarError("");
    try {
      const res = await fetch("http://localhost:8000/api/create-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result),
      });
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      setCalendarSuccess(true);
    } catch (err) {
      setCalendarError(err.message || "Failed to create calendar event.");
    } finally {
      setCalendarLoading(false);
    }
  };
  // ── END CONFIRM & ADD TO CALENDAR ─────────────────────────────────────────

  const intentStyle = result ? (INTENT_STYLES[result.intent] || INTENT_STYLES.summary) : null;

  // ── Button label ─────────────────────────────────────────────────────────
  const buttonLabel = {
    idle:       "Tap to Record",
    recording:  "Tap to Stop",
    processing: "Processing…",
    done:       "Record Again",
    error:      "Try Again",
  }[phase];

  return (
    <div style={{
      minHeight: "100vh",
      background: "#f4f1ea",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "flex-start",
      padding: "60px 20px 80px",
      fontFamily: "'Lora', Georgia, serif",
      color: "#3e2723",
    }}>

      {/* ── Header ── */}
      <div style={{ textAlign: "center", marginBottom: 56 }}>
        <p style={{
          fontFamily: "'Lora', serif",
          fontStyle: "italic",
          fontSize: 12,
          letterSpacing: "0.2em",
          color: "#8d6e63",
          textTransform: "uppercase",
          marginBottom: 10,
        }}>
          Voice · to · Action
        </p>
        <h1 style={{
          fontFamily: "'Playfair Display', Georgia, serif",
          fontSize: "clamp(28px, 5vw, 42px)",
          fontWeight: 600,
          lineHeight: 1.2,
          letterSpacing: "-0.01em",
          color: "#3e2723",
        }}>
          Speak Your Intent
        </h1>
        <p style={{
          marginTop: 10,
          fontSize: 14,
          color: "#8d6e63",
          fontStyle: "italic",
          maxWidth: 320,
          lineHeight: 1.6,
        }}>
          Record a thought, task, or event — and let the AI make sense of it.
        </p>
      </div>

      {/* ── Record Button ── */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
        <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {phase === "recording" && <div className="pulse-ring" />}
          {phase === "recording" && <div className="pulse-ring" style={{ animationDelay: "0.5s" }} />}

          <button
            className={`record-btn${phase === "recording" ? " recording" : ""}`}
            onClick={handleButton}
            disabled={phase === "processing"}
            aria-label={buttonLabel}
          >
            {phase === "processing" ? (
              <div className="spinner" />
            ) : phase === "recording" ? (
              <>
                <WaveBars />
                {/* Stop square */}
                <div style={{ width: 12, height: 12, background: "#f4f1ea", borderRadius: 2, marginTop: 2 }} />
              </>
            ) : (
              <MicIcon size={34} />
            )}
          </button>
        </div>

        <div style={{ textAlign: "center" }}>
          <p style={{
            fontSize: 13,
            letterSpacing: "0.08em",
            color: phase === "recording" ? "#b71c1c" : "#8d6e63",
            fontWeight: phase === "recording" ? 500 : 400,
            transition: "color 0.3s",
          }}>
            {phase === "recording" ? `● REC  ${formatTime(elapsed)}` : buttonLabel}
          </p>
        </div>
      </div>

      {/* ── Error ── */}
      {phase === "error" && (
        <div style={{
          marginTop: 36,
          background: "#fce4ec",
          border: "1px solid #f48fb1",
          borderRadius: 12,
          padding: "16px 22px",
          maxWidth: 420,
          width: "100%",
          animation: "fadeSlideUp 0.4s ease",
        }}>
          <p style={{ fontSize: 13.5, color: "#880e4f", lineHeight: 1.6 }}>⚠ {errorMsg}</p>
        </div>
      )}

      {/* ── Result Card ── */}
      {phase === "done" && result && (
        <div className="result-card" style={{
          marginTop: 44,
          width: "100%",
          maxWidth: 520,
          background: "#ffffff",
          borderRadius: 18,
          border: "1px solid rgba(62,39,35,0.1)",
          boxShadow: "0 8px 40px rgba(62,39,35,0.09), 0 2px 8px rgba(62,39,35,0.06)",
          overflow: "hidden",
        }}>

          {/* Card Header */}
          <div style={{
            background: intentStyle.bg,
            borderBottom: `1px solid ${intentStyle.border}40`,
            padding: "18px 24px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}>
            <span className="intent-badge" style={{
              background: intentStyle.border + "22",
              border: `1px solid ${intentStyle.border}55`,
              color: intentStyle.text,
            }}>
              {intentStyle.label}
            </span>
            <button onClick={reset} style={{
              background: "transparent",
              border: "none",
              cursor: "pointer",
              color: "#8d6e63",
              fontSize: 20,
              lineHeight: 1,
              padding: "0 4px",
            }} aria-label="Close">×</button>
          </div>

          {/* Card Body */}
          <div style={{ padding: "22px 26px" }}>

            {/* ── NEW: Transcript Display ────────────────────────────────────── */}
            {result.transcript && (
              <>
                <p style={{
                  fontSize: 11,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: "#8d6e63",
                  marginBottom: 8,
                  fontWeight: 500,
                }}>
                  Transcript
                </p>
                <p style={{
                  fontSize: 13.5,
                  lineHeight: 1.65,
                  color: "#6d4c41",
                  fontStyle: "italic",
                  marginBottom: 20,
                  paddingBottom: 20,
                  borderBottom: "1px solid rgba(62,39,35,0.1)",
                }}>
                  {result.transcript}
                </p>
              </>
            )}
            {/* ── END NEW: Transcript Display ────────────────────────────────── */}

            {/* ── UPDATED: Editable Summary ─────────────────────────────────── */}
            <p style={{
              fontSize: 11,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "#8d6e63",
              marginBottom: 8,
              fontWeight: 500,
            }}>
              Summary
            </p>
            <textarea
              value={result.summary}
              onChange={handleSummaryChange}
              rows={3}
              style={{
                width: "100%",
                fontFamily: "'Playfair Display', serif",
                fontSize: 17,
                lineHeight: 1.55,
                color: "#3e2723",
                fontStyle: "italic",
                background: "transparent",
                border: "1px solid rgba(62,39,35,0.18)",
                borderRadius: 8,
                padding: "10px 12px",
                resize: "vertical",
                outline: "none",
                transition: "border-color 0.2s",
              }}
              onFocus={e => e.target.style.borderColor = "rgba(62,39,35,0.45)"}
              onBlur={e => e.target.style.borderColor = "rgba(62,39,35,0.18)"}
            />
            {/* ── END UPDATED: Editable Summary ─────────────────────────────── */}

            {/* Action Items */}
            {result.action_items?.length > 0 && (
              <>
                <hr className="divider" />
                <p style={{
                  fontSize: 11,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: "#8d6e63",
                  marginBottom: 12,
                  fontWeight: 500,
                }}>
                  Action Items
                </p>
                <ul style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: 9 }}>
                  {result.action_items.map((item, i) => (
                    <li
                      key={i}
                      className="action-item"
                      style={{
                        animationDelay: `${i * 0.08}s`,
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 10,
                        fontSize: 14,
                        lineHeight: 1.5,
                        color: "#4e342e",
                      }}
                    >
                      <span style={{
                        width: 6, height: 6,
                        borderRadius: "50%",
                        background: intentStyle.border,
                        marginTop: 7,
                        flexShrink: 0,
                      }} />
                      {item}
                    </li>
                  ))}
                </ul>
              </>
            )}

            {/* Event Times */}
            {result.intent === "event" && result.start_time && (
              <>
                <hr className="divider" />
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <p style={{ fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: "#8d6e63", marginBottom: 4, fontWeight: 500 }}>
                    Schedule
                  </p>
                  {[
                    { label: "Starts", value: result.start_time },
                    result.end_time && { label: "Ends", value: result.end_time },
                  ].filter(Boolean).map(({ label, value }) => (
                    <div key={label} style={{ display: "flex", alignItems: "center", fontSize: 13.5, color: "#4e342e" }}>
                      <CalendarIcon />
                      <span style={{ color: "#8d6e63", marginRight: 6 }}>{label}:</span>
                      {new Date(value).toLocaleString(undefined, {
                        weekday: "short", month: "short", day: "numeric",
                        hour: "2-digit", minute: "2-digit",
                      })}
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* ── NEW: Confirm & Add to Calendar Button (event intent only) ── */}
            {result.intent === "event" && (
              <>
                <hr className="divider" />
                {!calendarSuccess ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <button
                      onClick={handleConfirmCalendar}
                      disabled={calendarLoading}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 8,
                        width: "100%",
                        background: calendarLoading ? "#e0d7d4" : "#880e4f",
                        color: calendarLoading ? "#8d6e63" : "#fff",
                        border: "none",
                        borderRadius: 8,
                        padding: "10px 20px",
                        fontSize: 13.5,
                        cursor: calendarLoading ? "not-allowed" : "pointer",
                        fontFamily: "'Lora', serif",
                        letterSpacing: "0.04em",
                        transition: "background 0.2s",
                      }}
                      onMouseEnter={e => { if (!calendarLoading) e.currentTarget.style.background = "#6a0f3d"; }}
                      onMouseLeave={e => { if (!calendarLoading) e.currentTarget.style.background = "#880e4f"; }}
                    >
                      {calendarLoading ? (
                        <>
                          <div className="spinner" style={{ width: 14, height: 14, borderTopColor: "#8d6e63" }} />
                          Adding to Calendar…
                        </>
                      ) : (
                        <>
                          <CalendarIcon />
                          Confirm &amp; Add to Calendar
                        </>
                      )}
                    </button>
                    {calendarError && (
                      <p style={{ fontSize: 12.5, color: "#880e4f", lineHeight: 1.5 }}>
                        ⚠ {calendarError}
                      </p>
                    )}
                  </div>
                ) : (
                  <div style={{
                    padding: "10px 14px",
                    background: "#e8f5e9",
                    border: "1px solid #a5d6a7",
                    borderRadius: 8,
                    fontSize: 13,
                    color: "#2e7d32",
                    display: "flex", alignItems: "center", gap: 8,
                  }}>
                    <span>✓</span> Added to Google Calendar
                  </div>
                )}
              </>
            )}
            {/* ── END NEW: Confirm & Add to Calendar ─────────────────────────── */}

          </div>

          {/* Card Footer */}
          <div style={{
            borderTop: "1px solid rgba(62,39,35,0.08)",
            padding: "14px 26px",
            display: "flex",
            justifyContent: "flex-end",
          }}>
            <button onClick={reset} style={{
              background: "#3e2723",
              color: "#f4f1ea",
              border: "none",
              borderRadius: 8,
              padding: "8px 20px",
              fontSize: 13,
              cursor: "pointer",
              fontFamily: "'Lora', serif",
              letterSpacing: "0.04em",
              transition: "background 0.2s",
            }}
              onMouseEnter={e => e.target.style.background = "#4e342e"}
              onMouseLeave={e => e.target.style.background = "#3e2723"}
            >
              Record another
            </button>
          </div>
        </div>
      )}

      {/* ── NEW: History Section ────────────────────────────────────────────── */}
      {history.length > 0 && (
        <div style={{
          marginTop: 60,
          width: "100%",
          maxWidth: 520,
          animation: "fadeSlideUp 0.5s ease forwards",
        }}>
          {/* History Header */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
            <p style={{
              fontFamily: "'Lora', serif",
              fontStyle: "italic",
              fontSize: 11,
              letterSpacing: "0.2em",
              color: "#8d6e63",
              textTransform: "uppercase",
            }}>
              Recent · Recordings
            </p>
            <hr style={{
              flex: 1,
              border: "none",
              borderTop: "1px solid rgba(62,39,35,0.15)",
            }} />
          </div>

          {/* History Items */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {history.map((item, idx) => {
              const hStyle = INTENT_STYLES[item.intent] || INTENT_STYLES.summary;
              return (
                <div
                  key={item.id || idx}
                  className="action-item"
                  style={{
                    animationDelay: `${idx * 0.06}s`,
                    background: "#ffffff",
                    border: "1px solid rgba(62,39,35,0.08)",
                    borderLeft: `3px solid ${hStyle.border}`,
                    borderRadius: 12,
                    padding: "16px 20px",
                    boxShadow: "0 2px 12px rgba(62,39,35,0.05)",
                  }}
                >
                  {/* History item header row */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                    <span className="intent-badge" style={{
                      background: hStyle.border + "22",
                      border: `1px solid ${hStyle.border}55`,
                      color: hStyle.text,
                      fontSize: 10,
                    }}>
                      {hStyle.label}
                    </span>
                    {item.created_at && (
                      <span style={{
                        fontSize: 11,
                        color: "#bcaaa4",
                        fontStyle: "italic",
                        letterSpacing: "0.03em",
                      }}>
                        {new Date(item.created_at).toLocaleString(undefined, {
                          month: "short", day: "numeric",
                          hour: "2-digit", minute: "2-digit",
                        })}
                      </span>
                    )}
                  </div>

                  {/* Summary */}
                  {item.summary && (
                    <p style={{
                      fontFamily: "'Playfair Display', serif",
                      fontSize: 14.5,
                      lineHeight: 1.5,
                      color: "#3e2723",
                      fontStyle: "italic",
                      marginBottom: item.transcript ? 8 : 0,
                    }}>
                      "{item.summary}"
                    </p>
                  )}

                  {/* Transcript */}
                  {item.transcript && (
                    <p style={{
                      fontSize: 12.5,
                      lineHeight: 1.6,
                      color: "#8d6e63",
                      borderTop: "1px solid rgba(62,39,35,0.08)",
                      paddingTop: 8,
                      marginTop: 4,
                    }}>
                      {item.transcript}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      {/* ── END NEW: History Section ────────────────────────────────────────── */}

      {/* ── Footer ── */}
      <p style={{
        position: "fixed",
        bottom: 22,
        fontSize: 11,
        color: "#bcaaa4",
        letterSpacing: "0.08em",
        fontStyle: "italic",
      }}>
        Powered by Whisper · Grok · Google Calendar
      </p>
    </div>
  );
}
