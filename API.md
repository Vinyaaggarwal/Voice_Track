# ScamSaathi API Documentation

Base URL: `http://localhost:8000`

## Health Check
### `GET /health`
Response:
```json
{
  "status": "ok",
  "service": "scamsaathi-backend"
}
```

## 1. Voice Transcription
### `POST /api/transcribe`
Content-Type: `multipart/form-data`
- `file`: Audio blob recorded from browser (`MediaRecorder`)
- `lang`: `"hi"` or `"en"`

Response:
```json
{
  "text": "Transcribed message text",
  "language": "hi",
  "demo_mode": false,
  "note": null
}
```

## 2. Scam Check Analysis (Part A)
### `POST /api/analyze`
Request:
```json
{
  "lang": "hi",
  "text": "Your bank account will be blocked. Share your OTP immediately.",
  "image": null,
  "history": []
}
```
Response:
```json
{
  "verdict": "scam",
  "speak": "यह धोखाधड़ी हो सकती है। अपना OTP किसी को न बताएं।",
  "card": {
    "title": "Possible Scam",
    "reason": "The message uses urgency and requests an OTP.",
    "action": "Do not share your OTP. Contact your bank using its official number."
  },
  "followup": null,
  "offer_recovery": false
}
```
Allowed `verdict` values: `"scam"`, `"safe"`, `"unsure"`.
Follow-up questions are capped at **2** in the backend.

## 3. Emergency Recovery (Part B)
### `POST /api/recovery`
Request:
```json
{
  "lang": "hi",
  "facts": {},
  "utterance": "I paid for a fake courier delivery."
}
```
Response (while collecting):
```json
{
  "facts": {
    "incident": "I paid for a fake courier delivery."
  },
  "next_question": "When did this happen?",
  "done": false,
  "summary": null
}
```
Response (completed):
```json
{
  "facts": {
    "incident": "...",
    "when": "...",
    "amount": "...",
    "payment_method": "..."
  },
  "next_question": null,
  "done": true,
  "summary": {
    "local": "...",
    "english": "..."
  }
}
```

## 4. Scam Drill (Part C)

`lang` is `en` or `hi`. Any other value is rejected with `422`.

### `GET /api/drill/scenarios`
Lists the practice calls (`fake_kyc`, `fake_courier`, `digital_arrest`) with localized `title`, `description`, `max_turns` (3), and `practice_notice`.

### `POST /api/drill`
One step of a practice call. Send `history` back on each turn.

Request:
```json
{
  "lang": "en",
  "scenario": "fake_kyc",
  "beat": 1,
  "utterance": "I will contact my bank directly.",
  "history": []
}
```

- **Opening request** (`beat: 1`, `utterance: ""`): returns the authored opening `caller_line`, `done: false`, `fallback_reason: "authored_opening"`.
- **Middle of the call**: returns `caller_line`, `outcome` (`refused` | `wavered` | `complied`), `session_outcome`, `beat`, `done: false`.
- **Final response** (3rd learner reply):
```json
{
  "caller_line": null,
  "outcome": "refused",
  "session_outcome": "complied",
  "beat": 3,
  "done": true,
  "debrief": {
    "praise": "...",
    "missed_flag": "...",
    "tip": "...",
    "why_it_matters": "...",
    "closing": "..."
  },
  "demo_mode": true,
  "fallback_reason": "missing_key"
}
```
- **Errors**: `400` (unknown scenario, empty reply after opening, >2000 chars, >12 turns), `422` (invalid `lang`/types), `429` (rate limit `DRILL_RATE_LIMIT_PER_MINUTE`, default 60).
