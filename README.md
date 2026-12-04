# ScamSaathi – Your Voice-Based Digital Safety Companion

Mobile-first, voice-enabled digital safety companion built for Indian adults aged 50–65 in **Hindi (`hi-IN`)** and **English (`en-IN`)**.

## Features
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

### 3. Tests & Evaluation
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
