import json
import os
import re
from typing import Any, Dict, List, Optional
import httpx
from openai import OpenAI

from services.safety import get_safe_fallback_analysis, redact_sensitive_digits, validate_analysis_output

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
        ("गिरफ्तार", "arrest threat"),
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


def analyze_scam_input(
    text: str,
    lang: str = "hi",
    history: Optional[List[Dict[str, str]]] = None,
    image_base64: Optional[str] = None,
    followup_allowed: bool = True,
) -> Dict[str, Any]:
    """Analyze a suspicious message/call using LLM (OpenAI or Gemini) with safe fallback."""
    safe_text = redact_sensitive_digits(text or "")
    history = history or []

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

    if openai_key:
        try:
            client = OpenAI(api_key=openai_key, timeout=timeout_sec)
            model = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()
            messages: List[Dict[str, Any]] = [
                {"role": "system", "content": SYSTEM_PROMPT},
            ]
            if image_base64:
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
            parsed = json.loads(raw)
            if not followup_allowed:
                parsed["followup"] = None
            result = validate_analysis_output(parsed, lang)
            result["demo_mode"] = False
            return result
        except Exception:
            pass

    if gemini_key:
        try:
            model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()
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
                r.raise_for_status()
                data = r.json()
                raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(raw_text)
                if not followup_allowed:
                    parsed["followup"] = None
                result = validate_analysis_output(parsed, lang)
                result["demo_mode"] = False
                return result
        except Exception:
            pass

    # Fallback / demo mode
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
    return result
