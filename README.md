# ScamSaathi – Your Personal Digital Safety Assistant

A simple digital safety assistant for ordinary people, including older adults, in **Hindi (`hi-IN`)** and **English (`en-IN`)**.

The home screen has four large choices and a clear **Call 1930** button. On a desktop screen they fit without scrolling. On a phone they stack into one column: a wide button for each choice, large type, and the language switch on the top row.
SCREENSHOTS- <img width="1917" height="857" alt="image" src="https://github.com/user-attachments/assets/9ff70252-f112-458c-814a-bd68bc81d281" />
<img width="1912" height="836" alt="image" src="https://github.com/user-attachments/assets/38c63179-17a0-4119-bcac-6149cd8b274e" />
<img width="1896" height="846" alt="image" src="https://github.com/user-attachments/assets/e84ae8a9-4266-4636-9e6a-82600b3eb42c" />
<img width="1917" height="850" alt="image" src="https://github.com/user-attachments/assets/95daa046-8cbe-4bf8-b8f2-5c5e1249e7bc" />
<img width="1917" height="852" alt="image" src="https://github.com/user-attachments/assets/b6ac765f-067a-4315-a36c-aa64aaa3019e" />
<img width="1906" height="800" alt="image" src="https://github.com/user-attachments/assets/34fc8679-85df-407b-b8bd-c7e6f604793f" />
<img width="1917" height="732" alt="image" src="https://github.com/user-attachments/assets/f2453382-6f2b-4bd8-bab4-3465dbd9bc30" />



## Home screen


1. **Start Talking.** Speak with the assistant. Say one to check a suspicious message or call, or two to practise a call. Hindi is the default; say “English” to switch. Say “repeat”, “slower”, “home”, or “stop” (हिंदी: “दोहराओ”, “धीरे”, “वापस”, “बंद करो”). Lost-money help is not part of this spoken menu.
2. **Check a Suspicious Message.** Paste a message, describe a call, speak, or add a screenshot. Uses `POST /api/analyze`. Results can be read aloud, with a slower-speech option. Up to two follow-up questions.
3. **I've Lost Money.** Immediate steps: call **1930**, open [cybercrime.gov.in](https://cybercrime.gov.in/), and contact the bank on its official number. Then a one-question-at-a-time complaint summary you can copy or share on WhatsApp. Uses `POST /api/recovery`. The emergency steps on this screen do not depend on the AI being available.
4. **Practise Spotting Scams.** A practice call for `fake_courier`, `fake_kyc`, or `digital_arrest`. Uses `GET /api/drill/scenarios` and `POST /api/drill`. Replies are classed as `refused`, `wavered`, or `complied`, then the screen shows a short debrief.

The header has **हिंदी / English**. Text is set in Inter and Noto Sans Devanagari, with large tap targets and a light background.

## Setup & Run Instructions

### 1. Backend (Python + FastAPI)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
# Optional: add OPENAI_API_KEY or GEMINI_API_KEY in backend/.env.
# If both are empty, the app stays usable in demo fallback mode.
uvicorn main:app --reload --port 8000
```

Use **Python 3.12** for this backend. `.python-version` is set to `3.12` so Render does too. Python 3.14 has no ready-made package for the pinned Pydantic release, and the deploy then fails while trying to compile it. If the Render service has a `PYTHON_VERSION` environment variable, remove it or set it to a 3.12 release such as `3.12.11`. That variable overrides `.python-version`.

On Render, set the service like this. The app object is `app` inside `backend/main.py`, not `app.main`. Render’s port is `$PORT`, not `8080`.

| Setting | Value |
| --- | --- |
| Root Directory | `backend` |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `uvicorn main:app --host 0.0.0.0 --port $PORT` |

`render.yaml` records the same start command. The service in the logs is still launching `uvicorn app.main:app --port $8080`. `app/main.py` accepts that command and, on Render, listens on `$PORT`. Push this change and redeploy. When you can, replace the dashboard start command with the one in the table so the port does not depend on that fallback.

### 2. Frontend (React + Vite)

```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

Open `http://localhost:5173`.

For voice on a phone, use **HTTPS** and allow the microphone. A plain HTTP address on the local network is not treated like `localhost`. The guide uses the browser’s speech recognition when it is available. Otherwise it records until a pause and sends the audio to `/api/transcribe`, which needs working transcription credentials. The guide never uses a sample transcript. Spoken replies need browser speech synthesis and a voice for the selected language. Placing a call or sharing can still need one tap in the phone’s own dialler or share sheet.

A short pause does not end an answer. The guide waits for about **three seconds of quiet** and joins phrases even if the browser restarts dictation. You can interrupt a spoken question. If the phone cannot tell your voice from the speaker, tap **Speak now / अभी बोलें**. That cuts the prompt short and keeps the conversation going.

Vite forwards `/api` to `127.0.0.1:8000`. If the backend is on another port, set the target before starting the frontend:

```powershell
$env:API_PROXY_TARGET='http://127.0.0.1:8080'
npm run dev
```

In production, serve `/api` from the same origin as the site, or set `VITE_API_BASE_URL` and backend `FRONTEND_ORIGIN` when the API is on another HTTPS origin.

### 3. Tests

From `frontend`:

```powershell
npm test
npm run build
```

From `backend`:

```powershell
.\.venv\Scripts\python.exe -m pytest -v
```

Offline Scam Drill evaluation, from the repository root:

```powershell
.\backend\.venv\Scripts\python.exe eval/evaluate.py
```

## Project Layout

```text
frontend/                  React + Vite UI (home, scam check, recovery, drill)
backend/
  routes/                  transcribe.py, analyze.py, recovery.py, drill.py
  services/                whisper_service.py, llm.py, safety.py, drill_engine.py
  content/                 scenarios/, flags.json, actions.json
  tests/                   Part A/B and transcribe API tests
tests/                     Scam Drill pytest suite
eval/                      Offline Scam Drill evaluation script and dataset
content/                   Fictional Hindi and English test cases
API.md                     API contract
```
