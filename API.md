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

## 2. Scam Check Analysis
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

## 3. Emergency Recovery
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

## 4. Scam Drill (Modular)
### `POST /api/drill`
Request:
```json
{
  "lang": "hi",
  "scenario": "fake_courier",
  "beat": 1,
  "utterance": "I will not share my details.",
  "history": []
}
```
Response:
```json
{
  "caller_line": null,
  "outcome": "refused",
  "beat": 2,
  "done": true,
  "debrief": {
    "praise": "...",
    "missed_flag": "...",
    "tip": "..."
  }
}
```
