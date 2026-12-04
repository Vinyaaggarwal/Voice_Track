# ScamSaathi

Voice-first practice and safety app for the EnfoldAI hackathon. People can check a suspicious message (Part A), get urgent steps after losing money (Part B), or practise a scam call (Part C, Scam Drill).

The phone handles speech recognition and speech synthesis. The FastAPI backend accepts text and returns text.

Person 1 owns Part A, Part B, the React shell, and voice on the phone. Person 2 owns Scam Drill, the drill safety checks, and the drill evaluation set. The Gemini helper in `backend/services/llm.py` is shared: Part A behaviour is unchanged, and Scam Drill adds its own functions underneath.

The feature screens in the React app are still placeholders. Scam Drill is implemented on the API.

## Run the backend

Requires Python 3.11+.

```bash
cd backend
python -m venv .venv
```

Windows:

```bash
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn main:app --reload --port 8000
```

macOS or Linux: use `source .venv/bin/activate` and `cp .env.example .env`.

Open `http://localhost:8000/docs` to try the API.

### Environment variables

Copy `backend/.env.example`.

| Variable | Used by Scam Drill |
|---|---|
| `GEMINI_API_KEY` | Live caller lines, reply scoring, and the final debrief. If this is empty, drill still runs in backup mode. |
| `GEMINI_MODEL` | Defaults to `gemini-2.5-flash`, the same default as the rest of the app. |
| `LLM_TIMEOUT_SECONDS` | Timeout for a Gemini call. Default 15. |
| `DRILL_RATE_LIMIT_PER_MINUTE` | Requests per address. Default 60. |

`OPENAI_API_KEY` is for Part A and transcription. Scam Drill does not read it.

Never put a real key in git. The frontend must not receive the key.

### Backup mode

If Gemini is missing or the call fails, `POST /api/drill` still returns a caller line and, on the last turn, a debrief. The JSON then has `demo_mode: true` and `fallback_reason` set (often `missing_key`). The outcome in that mode comes from a clause checker in `backend/services/drill_engine.py`, not from a model. The opening line is always the authored scenario line, even when a key is set (`fallback_reason: "authored_opening"`).

`outcome` is the latest reply. `session_outcome` is the whole call: `complied` if any reply went along with the caller, otherwise `wavered` if any reply hesitated, otherwise `refused`. Caller lines that ask for a screen share, a link, a fee, or UPI are replaced with the scripted line.

## Scam Drill

Three practice calls, in Hindi and English:

- `fake_kyc` — Bharosa Bank KYC threat
- `fake_courier` — SpeedyKart parcel threat
- `digital_arrest` — fictional Cyber Verification Cell

Scenario text lives in `backend/content/scenarios/`. Shared warning signs are in `backend/content/flags.json`. Safe next steps are in `backend/content/actions.json`.

A call has three learner replies. The caller can pressure the learner but must not ask for an OTP, PIN, password, card, or account number, and must not give steps for sending money, installing an app, or sharing a screen.

Request and response examples are in [API.md](API.md).

## Tests

From the repository root, with the backend dependencies installed:

```bash
pytest
python eval/evaluate.py
```

`pytest` mocks Gemini, so it does not need a key.

`eval/evaluate.py` scores only the offline backup against `eval/test_messages.json`. It does not call Gemini, and its accuracy is not a model score.

## Layout added for Scam Drill

```
backend/content/scenarios/   authored practice calls
backend/content/flags.json   warning signs
backend/content/actions.json safe actions
backend/routes/drill.py      POST /api/drill and GET /api/drill/scenarios
backend/services/drill_engine.py
eval/                        offline evaluation set
tests/                       pytest for Scam Drill
API.md                       drill contract for Person 1
```

Shared files touched only for drill: `backend/services/llm.py`, `backend/services/safety.py`, and `backend/.env.example`. Part A functions in those files were not replaced.
