# ScamSaathi – Your Voice-Based Digital Safety Companion

Mobile-first, voice-enabled digital safety companion built for Indian adults aged 50–65 in **Hindi (`hi-IN`)** and **English (`en-IN`)**.

## Features
- **Start talking**: Tap the microphone and choose between checking a suspicious message or call (one) and practising a call (two). No Send button is needed. Hindi is the default; say “English” to change. Say “repeat”, “slower”, “home” or “stop” (हिंदी: “दोहराओ”, “धीरे”, “वापस”, “बंद करो”). Lost-money recovery is not a voice-chat flow: open the second card on the home screen to use it.
- **Scam Check (`POST /api/analyze`)**: Speak (via OpenAI Whisper), paste SMS/WhatsApp text, or upload a screenshot to check if a message or call is a scam. Supports up to 2 follow-up questions and speaks results aloud via `SpeechSynthesis` with a slower-speech option.
- **Emergency Recovery (`POST /api/recovery`)**: Instant static emergency guidance (**Call 1930**, **cybercrime.gov.in**, official bank contact) with zero AI/network dependency, plus a 1-question-at-a-time bilingual complaint summary builder (Copy & WhatsApp share).
- **Scam Drill (`POST /api/drill`, `GET /api/drill/scenarios`)**: Mock-call practice for `fake_kyc`, `fake_courier`, and `digital_arrest` scenarios with safety filtering, response classification (`refused` / `wavered` / `complied`), and a bilingual debrief.

## Setup & Run Instructions

### 1. Backend (Python + FastAPI)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
# (Optional) Add OPENAI_API_KEY or GEMINI_API_KEY in backend/.env.
# If left empty, the app runs in demo fallback mode so everything remains testable.
uvicorn main:app --reload --port 8000
```

### 2. Frontend (React + Vite)
```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```
Open `http://localhost:5173` in your browser.

For voice on a phone, use **HTTPS** and allow microphone access. A plain HTTP LAN IP is not equivalent to `localhost` on the phone. The guide uses the browser's speech recognition when available, otherwise it records each answer until a pause and uses `/api/transcribe` (requires working transcription credentials; sample transcripts are never used by the guide). Spoken output needs browser speech synthesis and a voice for the selected language. Dialling and sharing can require a final system tap.

In the voice guide, a short pause is not the end of an answer: it waits for about **three seconds of quiet** and joins phrases even if the browser restarts dictation. You can interrupt a spoken question. Native dictation uses interim words to distinguish an interruption from the guide's own voice; the recording fallback uses sustained voice activity on an echo-cancelled microphone. If the device can't distinguish the speaker from your voice, tap **Speak now / अभी बोलें** to cut the prompt short without ending the conversation.

By default Vite forwards `/api` to `127.0.0.1:8000` on the dev computer. If your backend is on port 8080, set `$env:API_PROXY_TARGET='http://127.0.0.1:8080'` before `npm run dev`. In production, route `/api` to FastAPI on the same origin, or configure `VITE_API_BASE_URL` and backend `FRONTEND_ORIGIN` for separate HTTPS origins.

### 3. Tests & Evaluation
From `frontend`, run `npm test` for voice routing, turn sequencing, retry and audio lifecycle tests, and `npm run build` for a production build.

Run all backend tests (including Part A, Part B, and Scam Drill):
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```
Run Person 2's offline Scam Drill evaluation script from the repository root:
```powershell
.\backend\.venv\Scripts\python.exe eval/evaluate.py
```

## Project Layout
```text
frontend/                  React + Vite mobile-first UI (Home, Scam Check, Recovery, Drill)
backend/
  routes/                  transcribe.py, analyze.py, recovery.py, drill.py
  services/                whisper_service.py, llm.py, safety.py, drill_engine.py
  content/                 scenarios/, flags.json, actions.json
  tests/                   Part A/B/transcribe API tests
tests/                     Scam Drill pytest suite
eval/                      Offline Scam Drill evaluation script & dataset
content/                   Fictional Hindi/English test cases
API.md                     Full API contract
```
