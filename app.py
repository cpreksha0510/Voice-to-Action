import os
import json
import tempfile
import logging
from datetime import datetime

from flask import Flask, request, jsonify
from flask_cors import CORS

import whisper
import sqlite3

# ── App setup ────────────────────────────────────────────────────────────────
app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})
logging.basicConfig(level=logging.INFO, format="%(levelname)s  %(message)s")
log = logging.getLogger(__name__)

# ── Load Whisper model ONCE (important) ──────────────────────────────────────
log.info("Loading Whisper model...")
model = whisper.load_model("base")
log.info("Whisper model loaded.")

# ── Database setup (SQLite) ─────────────────────────────────────────────────
conn = sqlite3.connect("data.db", check_same_thread=False)
cursor = conn.cursor()

cursor.execute("""
CREATE TABLE IF NOT EXISTS records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    transcript TEXT,
    intent TEXT,
    summary TEXT,
    start_time TEXT,
    end_time TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)
""")
conn.commit()

# ── Google Calendar helper ──────────────────────────────────────────────────
def create_google_calendar_event(summary: str, start_time: str, end_time: str) -> dict:
    try:
        from google.oauth2.credentials import Credentials
        from google_auth_oauthlib.flow import InstalledAppFlow
        from google.auth.transport.requests import Request
        from googleapiclient.discovery import build

        SCOPES = ["https://www.googleapis.com/auth/calendar"]
        creds = None

        if os.path.exists("token.json"):
            creds = Credentials.from_authorized_user_file("token.json", SCOPES)

        if not creds or not creds.valid:
            if creds and creds.expired and creds.refresh_token:
                creds.refresh(Request())
            else:
                flow = InstalledAppFlow.from_client_secrets_file("credentials.json", SCOPES)
                creds = flow.run_local_server(port=0)
            with open("token.json", "w") as token_file:
                token_file.write(creds.to_json())

        service = build("calendar", "v3", credentials=creds)

        event_body = {
            "summary": summary,
            "start": {"dateTime": start_time, "timeZone": "UTC"},
            "end":   {"dateTime": end_time,   "timeZone": "UTC"},
        }

        event = service.events().insert(calendarId="primary", body=event_body).execute()
        return {"id": event["id"], "htmlLink": event.get("htmlLink")}

    except Exception as exc:
        log.error("Calendar error: %s", exc)
        return {"error": str(exc)}

# ── Simple intent extraction (MVP version) ──────────────────────────────────
def extract_intent(transcript: str) -> dict:
    text = transcript.lower()

    if "meeting" in text or "call" in text:
        return {
            "intent": "event",
            "summary": transcript,
            "action_items": [],
            "start_time": None,
            "end_time": None
        }
    elif "buy" in text or "do" in text or "task" in text:
        return {
            "intent": "task",
            "summary": transcript,
            "action_items": [transcript],
            "start_time": None,
            "end_time": None
        }
    else:
        return {
            "intent": "summary",
            "summary": transcript,
            "action_items": [],
            "start_time": None,
            "end_time": None
        }

# ── Main endpoint: process audio ────────────────────────────────────────────
@app.route("/api/process-audio", methods=["POST"])
def process_audio():
    if "audio" not in request.files:
        return jsonify({"error": "No audio file provided"}), 400

    audio_file = request.files["audio"]

    suffix = os.path.splitext(audio_file.filename or "recording.webm")[1] or ".webm"

    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        audio_file.save(tmp.name)
        tmp_path = tmp.name

    try:
        log.info("Transcribing: %s", tmp_path)

        # ── Whisper transcription ─────────────────────────
        result = model.transcribe(tmp_path)
        transcript = result["text"].strip()

        if not transcript:
            return jsonify({"error": "Could not transcribe audio"}), 422

        log.info("Transcript: %s", transcript)

        # ── Intent extraction ─────────────────────────────
        parsed = extract_intent(transcript)
        parsed["transcript"] = transcript
        parsed["calendar_event_created"] = False

        # ── Save to DB ────────────────────────────────────
        cursor.execute("""
        INSERT INTO records (transcript, intent, summary, start_time, end_time)
        VALUES (?, ?, ?, ?, ?)
        """, (
            transcript,
            parsed["intent"],
            parsed["summary"],
            parsed.get("start_time"),
            parsed.get("end_time")
        ))
        conn.commit()

        return jsonify(parsed), 200

    except Exception as e:
        log.error("Error: %s", e)
        return jsonify({"error": str(e)}), 500

    finally:
        try:
            os.unlink(tmp_path)
        except:
            pass

# ── Create calendar event (separate step) ───────────────────────────────────
@app.route("/api/create-event", methods=["POST"])
def create_event():
    data = request.json

    if not data.get("start_time"):
        return jsonify({"error": "Missing start_time"}), 400

    end_time = data.get("end_time") or data["start_time"]

    result = create_google_calendar_event(
        summary=data.get("summary", "Voice Event"),
        start_time=data["start_time"],
        end_time=end_time
    )

    return jsonify(result)

# ── History endpoint ────────────────────────────────────────────────────────
@app.route("/api/history", methods=["GET"])
def history():
    cursor.execute("SELECT * FROM records ORDER BY created_at DESC LIMIT 10")
    rows = cursor.fetchall()

    formatted = []
    for row in rows:
        formatted.append({
            "id": row[0],
            "transcript": row[1],
            "intent": row[2],
            "summary": row[3],
            "start_time": row[4],
            "end_time": row[5],
            "created_at": row[6],
        })

    return jsonify(formatted)

# ── Health check ────────────────────────────────────────────────────────────
@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "timestamp": datetime.utcnow().isoformat()})

# ── Run app ─────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000, debug=True)