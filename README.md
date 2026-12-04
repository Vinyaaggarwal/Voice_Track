# ScamSaathi – Your Voice-Based Digital Safety Companion

Mobile-first, voice-enabled digital safety companion built for Indian adults aged 50–65 in **Hindi (`hi-IN`)** and **English (`en-IN`)**.

## Features
- **Scam Check (`POST /api/analyze`)**: Speak (via OpenAI Whisper), paste SMS/WhatsApp text, or upload a screenshot to check if a message or call is a scam. Supports up to 2 follow-up questions and speaks results aloud via `SpeechSynthesis` with a slower-speech option.
- **Emergency Recovery (`POST /api/recovery`)**: Instant static emergency guidance (**Call 1930**, **cybercrime.gov.in**, official bank contact) with zero AI/network dependency, plus a 1-question-at-a-time bilingual complaint summary builder (Copy & WhatsApp share).
- **Scam Drill (`POST /api/drill`)**: Modular mock-call practice screen for fake courier, fake KYC, and digital arrest scenarios.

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

### 3. Run Backend Tests
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```
