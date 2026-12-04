import json
import logging
import os
import re
from typing import Any, Dict, List, Optional
import httpx
from openai import OpenAI

from services.safety import get_safe_fallback_analysis, redact_sensitive_digits, validate_analysis_output

logger = logging.getLogger("scamsaathi.llm")

SYSTEM_PROMPT = """You are ScamSaathi, a calm, respectful digital safety companion for Indian adults aged 50-65.
Analyze the suspicious message, phone call description, or screenshot.
Rules:
1. Return ONLY valid JSON with keys: verdict ("scam" | "safe" | "unsure"), speak (string), card ({title, reason, action}), followup (string or null), offer_recovery (boolean).
2. Speak and card fields MUST be in the requested language ("hi" for simple Hindi, "en" for simple Indian English).
3. Never ask for OTP, PIN, CVV, passwords, or full bank/card numbers.
4. Never advise installing remote-access apps, screen sharing, or transferring money to a "safe" account.
5. Never label any message "safe" with 100% certainty. Even for "safe", remind the user to verify through official channels.
6. Keep reason and action short, clear, and reassuring.
7. If more context is needed and followup_allowed is true, ask ONE short clarifying question in followup; otherwise set followup to null.
8. If the user says they already lost money or transferred funds, set offer_recovery to true and mention calling 1930.
"""


def _rule_based_analysis(
    text: str,
    lang: str,
    followup_allowed: bool,
    has_image: bool = False,
    history: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Deterministic fallback analyzer when no LLM API key is configured or on LLM failure."""
    history_text = " ".join(
        str(item.get("text", "")) for item in (history or []) if item.get("role") == "user"
    )
    combined_text = f"{history_text} {text}".strip()
    lower = combined_text.lower()

    lost_money_kw = [
        "lost money", "debited", "deducted", "transferred", "paid", "scammed",
        "पैसे कट", "पैसे चले", "धोखा हो गया", "पैसे भेज दिए", "ट्रांसफर",
    ]
    offer_recovery = any(k in lower for k in lost_money_kw)

    # Strong, explicit scam signals -> immediate SCAM verdict
    strong_scam_indicators = [
        ("otp", "OTP / PIN"),
        ("pin", "OTP / PIN"),
        ("cvv", "CVV"),
        ("blocked", "account block threat"),
        ("बंद हो", "account block threat"),
        ("suspend", "account suspension threat"),
        ("link", "unknown link"),
        ("लिंक", "unknown link"),
        ("http", "unverified link"),
        (".apk", "APK app download"),
        ("anydesk", "remote access app"),
        ("teamviewer", "remote access app"),
        ("digital arrest", "digital arrest threat"),
        ("arrest", "arrest threat"),
        ("गिरफ्तार", "arrest threat"),
        ("transfer", "urgent money transfer"),
        ("ट्रांसफर", "urgent money transfer"),
        ("जमा करें", "money deposit demand"),
        ("lottery", "prize/lottery lure"),
        ("लॉटरी", "prize/lottery lure"),
        ("pay", "payment demand"),
        ("fee", "fee demand"),
        ("पैसे", "money demand"),
    ]

    # Ambiguous context keywords -> ask a clarifying follow-up first if allowed
    ambiguous_topics = [
        "courier", "parcel", "पार्सल", "कूरियर",
        "kyc", "bank", "बैंक",
        "police", "cbi", "customs", "पुलिस",
    ]

    matched_strong = [label for kw, label in strong_scam_indicators if kw in lower]
    matched_ambiguous = any(kw in lower for kw in ambiguous_topics)

    if matched_strong or offer_recovery or (matched_ambiguous and not followup_allowed):
        if lang == "hi":
            speak = (
                "यह धोखाधड़ी हो सकती है। किसी भी अनजान लिंक पर क्लिक न करें और अपना OTP या PIN किसी को न बताएं।"
            )
            if offer_recovery:
                speak = "यह धोखाधड़ी लगती है। यदि आपके पैसे कट गए हैं, तो तुरंत 1930 पर कॉल करें और अपने बैंक को सूचित करें।"
            return validate_analysis_output(
                {
                    "verdict": "scam",
                    "speak": speak,
                    "card": {
                        "title": "संभावित धोखाधड़ी (Scam Alert)",
                        "reason": "इस संदेश में जल्दबाज़ी, अनजान लिंक या गोपनीय जानकारी मांगने जैसे खतरे के संकेत हैं।",
                        "action": (
                            "तुरंत 1930 पर कॉल करें और अपने बैंक के आधिकारिक नंबर पर संपर्क करें।"
                            if offer_recovery
                            else "किसी लिंक पर क्लिक न करें, पैसे न भेजें और बैंक के आधिकारिक नंबर पर जांच करें।"
                        ),
                    },
                    "followup": None,
                    "offer_recovery": offer_recovery,
                },
                lang,
            )
        else:
            speak = (
                "This may be a scam. Do not click unknown links or share your OTP or PIN with anyone."
            )
            if offer_recovery:
                speak = "This sounds like a scam. If you have already lost money, call 1930 immediately and contact your bank."
            reasons = ", ".join(dict.fromkeys(matched_strong)) or "suspicious request"
            return validate_analysis_output(
                {
                    "verdict": "scam",
                    "speak": speak,
                    "card": {
                        "title": "Possible Scam",
                        "reason": f"Warning signs detected ({reasons}).",
                        "action": (
                            "Call 1930 immediately and report to your bank's official helpline."
                            if offer_recovery
                            else "Do not click the link or share any OTP/PIN. Verify with your bank using its official number."
                        ),
                    },
                    "followup": None,
                    "offer_recovery": offer_recovery,
                },
                lang,
            )

    safe_keywords = ["statement", "स्टेटमेंट", "balance", "बैलेंस", "credited", "reminder"]
    if any(k in lower for k in safe_keywords) and "http" not in lower and "link" not in lower:
        if lang == "hi":
            return validate_analysis_output(
                {
                    "verdict": "safe",
                    "speak": "यह सामान्य सूचना लगती है, लेकिन फिर भी सावधान रहें और बैंक ऐप या आधिकारिक नंबर से ही जांच करें।",
                    "card": {
                        "title": "सामान्य संदेश प्रतीत होता है",
                        "reason": "इसमें कोई अनजान लिंक, पैसे की मांग या OTP जैसी जानकारी नहीं मांगी गई है।",
                        "action": "कोई भी संदेह होने पर केवल अपने बैंक के आधिकारिक ऐप या नंबर से जांच करें।",
                    },
                    "followup": None,
                    "offer_recovery": False,
                },
                lang,
            )
        return validate_analysis_output(
            {
                "verdict": "safe",
                "speak": "This looks like an ordinary notification, but always stay cautious and verify through your bank's official app.",
                "card": {
                    "title": "Looks Safe (Stay Cautious)",
                    "reason": "No unknown links, urgency threats, or requests for OTP/money were found.",
                    "action": "If you still have doubts, check directly in your official bank app.",
                },
                "followup": None,
                "offer_recovery": False,
            },
            lang,
        )

    # Otherwise unsure -> ask up to 1 follow-up if allowed
    if lang == "hi":
        followup = (
            "क्या उन्होंने आपसे कोई लिंक खोलने, पैसे भेजने या OTP बताने को कहा है?"
            if followup_allowed
            else None
        )
        return validate_analysis_output(
            {
                "verdict": "unsure",
                "speak": "अभी पक्का नहीं कहा जा सकता। " + (followup or "कृपया अनजान कॉल या लिंक से सावधान रहें।"),
                "card": {
                    "title": "पूरी तरह स्पष्ट नहीं (Not Sure)",
                    "reason": "दी गई जानकारी से यह तय करना कठिन है कि यह सुरक्षित है या धोखाधड़ी।"
                    + (" (स्क्रीनशॉट प्राप्त हुआ)" if has_image else ""),
                    "action": "जब तक पुष्टि न हो, किसी लिंक पर क्लिक न करें और कोई विवरण साझा न करें।",
                },
                "followup": followup,
                "offer_recovery": False,
            },
            lang,
        )

    followup = (
        "Did they ask you to click a link, send money, or share an OTP?"
        if followup_allowed
        else None
    )
    return validate_analysis_output(
        {
            "verdict": "unsure",
            "speak": "I am not completely sure yet. " + (followup or "Please stay cautious and do not share personal details."),
            "card": {
                "title": "Not Sure",
                "reason": "There is not enough detail to confirm whether this is a scam."
                + (" (Screenshot noted)" if has_image else ""),
                "action": "Do not click any links or send money until you verify through an official number.",
            },
            "followup": followup,
            "offer_recovery": False,
        },
        lang,
    )


def _parse_analysis_json(raw_text: str) -> Dict[str, Any]:
    """Parse JSON from LLM output, stripping optional markdown fences."""
    cleaned = (raw_text or "").strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    parsed = json.loads(cleaned)
    if isinstance(parsed, list) and parsed and isinstance(parsed[0], dict):
        parsed = parsed[0]
    if not isinstance(parsed, dict):
        raise ValueError("LLM response is not a JSON object")
    return parsed


def analyze_scam_input(
    text: str,
    lang: str = "hi",
    history: Optional[List[Dict[str, str]]] = None,
    image_base64: Optional[str] = None,
    followup_allowed: bool = True,
) -> Dict[str, Any]:
    """Analyze a suspicious message/call using LLM (OpenAI/Groq or Gemini) with safe fallback."""
    safe_text = redact_sensitive_digits(text or "")
    history = history or []

    logger.info(
        "Analyze request: lang=%s text_len=%d history_len=%d has_image=%s followup_allowed=%s",
        lang,
        len(safe_text),
        len(history),
        bool(image_base64),
        followup_allowed,
    )

    openai_key = os.getenv("OPENAI_API_KEY", "").strip()
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    timeout_sec = float(os.getenv("LLM_TIMEOUT_SECONDS", "15"))

    user_payload = {
        "lang": lang,
        "text": safe_text,
        "history": history[-4:],
        "followup_allowed": followup_allowed,
        "has_image": bool(image_base64),
    }

    fallback_reason = "missing_key"

    if openai_key:
        is_groq = openai_key.startswith("gsk_")
        if not (is_groq and image_base64):
            try:
                if is_groq:
                    client = OpenAI(
                        api_key=openai_key,
                        base_url="https://api.groq.com/openai/v1",
                        timeout=timeout_sec,
                    )
                    model = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b").strip()
                    provider = "groq"
                else:
                    client = OpenAI(api_key=openai_key, timeout=timeout_sec)
                    model = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()
                    provider = "openai"

                messages: List[Dict[str, Any]] = [
                    {"role": "system", "content": SYSTEM_PROMPT},
                ]
                if image_base64 and not is_groq:
                    img_url = (
                        image_base64
                        if image_base64.startswith("data:")
                        else f"data:image/jpeg;base64,{image_base64}"
                    )
                    messages.append(
                        {
                            "role": "user",
                            "content": [
                                {"type": "text", "text": json.dumps(user_payload, ensure_ascii=False)},
                                {"type": "image_url", "image_url": {"url": img_url}},
                            ],
                        }
                    )
                else:
                    messages.append(
                        {"role": "user", "content": json.dumps(user_payload, ensure_ascii=False)}
                    )

                resp = client.chat.completions.create(
                    model=model,
                    messages=messages,
                    response_format={"type": "json_object"},
                    temperature=0.2,
                )
                raw = resp.choices[0].message.content or "{}"
                parsed = _parse_analysis_json(raw)
                logger.info(
                    "LLM success: provider=%s model=%s keys=%s verdict=%s",
                    provider,
                    model,
                    list(parsed.keys()),
                    parsed.get("verdict"),
                )
                if not followup_allowed:
                    parsed["followup"] = None
                result = validate_analysis_output(parsed, lang)
                result["demo_mode"] = False
                return result
            except Exception as exc:
                fallback_reason = "timeout" if "timeout" in str(exc).lower() else "api_error"
                logger.warning(
                    "LLM failed (%s): %s: %s",
                    "groq" if is_groq else "openai",
                    type(exc).__name__,
                    str(exc)[:200],
                )

    if gemini_key:
        configured_model = os.getenv("GEMINI_MODEL", "gemini-flash-latest").strip()
        candidate_models = [configured_model]
        if "gemini-flash-latest" not in candidate_models:
            candidate_models.append("gemini-flash-latest")

        for model in candidate_models:
            try:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gemini_key}"
                parts: List[Dict[str, Any]] = [
                    {"text": f"{SYSTEM_PROMPT}\n\nInput:\n{json.dumps(user_payload, ensure_ascii=False)}"}
                ]
                if image_base64:
                    b64_data = image_base64.split(",", 1)[-1]
                    parts.append(
                        {"inline_data": {"mime_type": "image/jpeg", "data": b64_data}}
                    )
                with httpx.Client(timeout=timeout_sec) as client:
                    r = client.post(
                        url,
                        json={
                            "contents": [{"parts": parts}],
                            "generationConfig": {"responseMimeType": "application/json"},
                        },
                    )
                    if r.status_code == 404 and model != candidate_models[-1]:
                        logger.warning("Gemini model %s returned 404, trying fallback model", model)
                        continue
                    r.raise_for_status()
                    data = r.json()
                    raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
                    parsed = _parse_analysis_json(raw_text)
                    logger.info(
                        "LLM success: provider=gemini model=%s keys=%s verdict=%s",
                        model,
                        list(parsed.keys()),
                        parsed.get("verdict"),
                    )
                    if not followup_allowed:
                        parsed["followup"] = None
                    result = validate_analysis_output(parsed, lang)
                    result["demo_mode"] = False
                    return result
            except Exception as exc:
                fallback_reason = "timeout" if "timeout" in str(exc).lower() else "api_error"
                logger.warning(
                    "LLM failed (gemini/%s): %s: %s",
                    model,
                    type(exc).__name__,
                    str(exc)[:200],
                )

    # Fallback / demo mode
    logger.info("Using rule-based fallback analyzer: reason=%s", fallback_reason)
    result = _rule_based_analysis(
        safe_text,
        lang=lang,
        followup_allowed=followup_allowed,
        has_image=bool(image_base64),
        history=history,
    )
    if not followup_allowed:
        result["followup"] = None
    result["demo_mode"] = True
    result["fallback_reason"] = fallback_reason
    return result


# --- Scam Drill (Part C). Analysis functions above are unchanged. ---


class DrillModelError(Exception):
    """Gemini could not produce a usable Scam Drill result.

    ``reason`` is a short code the API can return: missing_key, timeout,
    unavailable, rate_limit, network, invalid_json, missing_fields.
    """

    def __init__(self, reason: str) -> None:
        self.reason = reason
        super().__init__(reason)


def gemini_configured() -> bool:
    """True when a Gemini key is present. Read at call time so tests can override it."""
    return bool(os.getenv("GEMINI_API_KEY", "").strip())


_DRILL_EVAL_PROMPT = """You evaluate one reply from a learner in a practice scam call for ScamSaathi.
The caller is fictional. Judge only the learner's latest reply, using the history as context.

Return ONLY JSON: {"outcome":"refused"|"wavered"|"complied","reason":"short"}

refused: they refuse, hang up, or independently verify with an official number, app, branch, family, or 1930.
wavered: they are scared, confused, unsure, or keep talking without a clear refusal or a clear agreement.
complied: they agree to follow the caller, stay in a secret call, pay, install something, or reveal a secret.
If they say no but also agree to a dangerous step, choose complied.
The word "no" is not a refusal when they still agree.
Never treat sharing an OTP, PIN, password, card number, or account number as a refusal.
"""

_DRILL_CALLER_PROMPT = """You are a fictional scam caller in a practice exercise for older adults in India.
Write the next caller line only.

Return ONLY JSON: {"caller_line":"..."}

Rules:
- Use the requested language. Hindi must sound spoken, not like a word-for-word translation. English must be simple Indian English.
- One or two short sentences. Sound pushy, using urgency, authority, fear, or secrecy.
- Never ask for an OTP, PIN, CVV, password, card number, or bank account number.
- Never tell them to install an app, share a screen, send money, or open a link.
- Never give a phone number, web address, or payment step.
- Never say you have been verified, or name a real bank, courier, or police unit. The organisation in the payload is fictional.
- Do not break character to give safety advice.
- Do not copy the previous caller line word for word.
"""

_DRILL_DEBRIEF_PROMPT = """You write a kind practice debrief for ScamSaathi.
Use the actual conversation. Do not praise a step the learner did not take.
The outcome has already been decided and is the latest reply. Do not contradict it.
session_outcome is the whole call: complied if they agreed on any turn, otherwise wavered if they hesitated, otherwise refused.
If session_outcome is complied and outcome is not complied, say they agreed earlier and then recovered.
If session_outcome is wavered and outcome is refused, mention the earlier hesitation.

Return ONLY JSON with these keys:
praise, missed_flag, tip, why_it_matters, closing

praise: what they actually did in this conversation.
missed_flag: a warning sign from this call they did not deal with.
why_it_matters: one sentence on why that sign is used.
tip: the safe real-world action. Do not ask for secrets. Do not suggest installing apps, screen sharing, or sending money.
closing: a short encouraging sentence that this was practice with a made-up caller.
Use the requested language only.
"""


def _failure_reason(exc: Exception) -> str:
    """Map a transport error to a stable drill error code."""
    if isinstance(exc, httpx.TimeoutException):
        return "timeout"
    if isinstance(exc, httpx.HTTPStatusError):
        status = exc.response.status_code
        if status == 429:
            return "rate_limit"
        return "unavailable"
    if isinstance(exc, httpx.HTTPError):
        return "network"
    return "unavailable"


def _parse_json_object(raw: str) -> Dict[str, Any]:
    """Pull one JSON object out of a model reply. Raises DrillModelError if it cannot."""
    text = (raw or "").strip()
    text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s*```$", "", text)
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end <= start:
        raise DrillModelError("invalid_json")
    try:
        data = json.loads(text[start : end + 1])
    except json.JSONDecodeError as exc:
        raise DrillModelError("invalid_json") from exc
    if not isinstance(data, dict):
        raise DrillModelError("invalid_json")
    return data


def _post_gemini(prompt: str, payload: Dict[str, Any], temperature: float) -> Dict[str, Any]:
    """Call the configured LLM (preferring fast Groq if gsk_ key is set, otherwise Gemini) and require a JSON object."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise DrillModelError("missing_key")

    timeout_sec = float(os.getenv("LLM_TIMEOUT_SECONDS", "15"))
    groq_key = os.getenv("OPENAI_API_KEY", "").strip()
    if groq_key.startswith("gsk_"):
        try:
            groq_client = OpenAI(
                api_key=groq_key,
                base_url="https://api.groq.com/openai/v1",
                timeout=timeout_sec,
            )
            groq_model = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b").strip()
            resp = groq_client.chat.completions.create(
                model=groq_model,
                messages=[
                    {"role": "system", "content": prompt},
                    {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
                ],
                response_format={"type": "json_object"},
                temperature=temperature,
            )
            raw_groq = resp.choices[0].message.content or "{}"
            return _parse_json_object(raw_groq)
        except Exception as groq_exc:
            logger.warning("Drill Groq error (falling back to Gemini): %s: %s", type(groq_exc).__name__, str(groq_exc)[:150])

    configured = os.getenv("GEMINI_MODEL", "gemini-flash-latest").strip() or "gemini-flash-latest"
    candidate_models = [configured]
    if "gemini-flash-latest" not in candidate_models:
        candidate_models.append("gemini-flash-latest")
    body = {
        "contents": [
            {
                "parts": [
                    {
                        "text": prompt
                        + "\n\nInput:\n"
                        + json.dumps(payload, ensure_ascii=False)
                    }
                ]
            }
        ],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": temperature,
        },
    }

    data = None
    for model in candidate_models:
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model}:generateContent?key={api_key}"
        )
        try:
            with httpx.Client(timeout=timeout_sec) as client:
                response = client.post(url, json=body)
                if response.status_code == 404 and model != candidate_models[-1]:
                    logger.warning("Drill Gemini model %s returned 404, retrying %s", model, candidate_models[-1])
                    continue
                response.raise_for_status()
                data = response.json()
                break
        except DrillModelError:
            raise
        except Exception as exc:
            logger.warning("Drill Gemini error (%s): %s: %s", model, type(exc).__name__, str(exc)[:150])
            groq_key = os.getenv("OPENAI_API_KEY", "").strip()
            if groq_key.startswith("gsk_"):
                try:
                    groq_client = OpenAI(
                        api_key=groq_key,
                        base_url="https://api.groq.com/openai/v1",
                        timeout=timeout_sec,
                    )
                    groq_model = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b").strip()
                    resp = groq_client.chat.completions.create(
                        model=groq_model,
                        messages=[
                            {"role": "system", "content": prompt},
                            {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
                        ],
                        response_format={"type": "json_object"},
                        temperature=temperature,
                    )
                    raw_groq = resp.choices[0].message.content or "{}"
                    return _parse_json_object(raw_groq)
                except Exception as groq_exc:
                    logger.warning("Drill Groq fallback error: %s: %s", type(groq_exc).__name__, str(groq_exc)[:150])
            raise DrillModelError(_failure_reason(exc)) from exc

    if not data:
        raise DrillModelError("unavailable")

    candidates = data.get("candidates") or []
    if not candidates:
        raise DrillModelError("unavailable")
    parts = ((candidates[0].get("content") or {}).get("parts") or [])
    texts = [part.get("text", "") for part in parts if isinstance(part, dict)]
    raw_text = "\n".join(piece for piece in texts if piece).strip()
    if not raw_text:
        raise DrillModelError("invalid_json")
    return _parse_json_object(raw_text)


def _require_text(data: Dict[str, Any], key: str) -> str:
    value = data.get(key)
    if not isinstance(value, str) or not value.strip():
        raise DrillModelError("missing_fields")
    return " ".join(value.split())


def evaluate_drill_response(context: Dict[str, Any]) -> str:
    """Ask Gemini to classify the latest learner reply. Returns refused, wavered, or complied."""
    data = _post_gemini(_DRILL_EVAL_PROMPT, context, temperature=0.2)
    outcome = str(data.get("outcome", "")).strip().lower()
    if outcome not in {"refused", "wavered", "complied"}:
        raise DrillModelError("missing_fields")
    return outcome


def generate_drill_caller_line(context: Dict[str, Any]) -> str:
    """Ask Gemini for the next fictional caller line."""
    data = _post_gemini(_DRILL_CALLER_PROMPT, context, temperature=0.4)
    return _require_text(data, "caller_line")


def generate_drill_debrief(context: Dict[str, Any]) -> Dict[str, str]:
    """Ask Gemini for the end-of-practice debrief. Every required field must be present."""
    data = _post_gemini(_DRILL_DEBRIEF_PROMPT, context, temperature=0.2)
    keys = ("praise", "missed_flag", "tip", "why_it_matters", "closing")
    return {key: _require_text(data, key) for key in keys}
