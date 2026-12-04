import re
from typing import Any, Dict

FORBIDDEN_ADVICE_PATTERNS = [
    r"\bshare\s+(your\s+)?(otp|pin|cvv|password)\b",
    r"\benter\s+(your\s+)?(otp|pin|cvv|password)\b",
    r"\binstall\s+(anydesk|teamviewer|quicksupport|rustdesk|\.apk)\b",
    r"\bscreen\s*shar(e|ing)\b",
    r"\btransfer\s+money\s+to\s+(a\s+)?safe\s+account\b",
    r"\b100%\s*safe\b",
    r"\bdefinitely\s+safe\b",
    r"\bguaranteed\s+safe\b",
    r"\bofficially\s+verified\b",
]

SAFE_FALLBACK_HI = {
    "verdict": "unsure",
    "speak": "अभी इसकी पूरी पुष्टि नहीं हो पा रही है। कृपया किसी भी लिंक पर क्लिक न करें और अपना OTP या PIN किसी को न बताएं। जानकारी के लिए अपने बैंक के आधिकारिक नंबर पर कॉल करें।",
    "card": {
        "title": "पुष्टि नहीं हो पाई (सावधान रहें)",
        "reason": "यह संदेश संदिग्ध हो सकता है या जानकारी अधूरी है।",
        "action": "किसी लिंक पर क्लिक न करें और OTP/PIN साझा न करें। अपने बैंक के आधिकारिक नंबर पर बात करें। यदि पैसे कट गए हैं तो 1930 पर कॉल करें।",
    },
    "followup": None,
    "offer_recovery": False,
}

SAFE_FALLBACK_EN = {
    "verdict": "unsure",
    "speak": "I cannot confirm if this is safe right now. Do not click any links or share your OTP or PIN. Please contact your bank on its official number.",
    "card": {
        "title": "Not Sure – Stay Cautious",
        "reason": "We could not verify this message safely with the available details.",
        "action": "Do not click unknown links or share OTP/PIN. Call your bank on its official number. If you lost money, call 1930 immediately.",
    },
    "followup": None,
    "offer_recovery": False,
}


def redact_sensitive_digits(text: str) -> str:
    """Mask OTPs, PINs, CVVs, card numbers, and long account digit sequences."""
    if not text:
        return ""
    # Mask long digit sequences (8 to 19 digits, e.g., card/account/phone numbers)
    redacted = re.sub(r"\b\d{8,19}\b", "[REDACTED_NUMBER]", text)
    # Mask spaced/dashed card numbers (e.g., 1234-5678-9012-3456)
    redacted = re.sub(r"\b(?:\d{4}[-\s]?){3,4}\d{2,4}\b", "[REDACTED_CARD]", redacted)
    # Mask explicit OTP / PIN / CVV digits
    redacted = re.sub(
        r"(?i)\b(otp|pin|cvv|mpin|upi\s*pin)\s*[:\-is]*\s*\d{3,8}\b",
        r"\1 [REDACTED]",
        redacted,
    )
    return redacted


def get_safe_fallback_analysis(lang: str = "hi") -> Dict[str, Any]:
    """Return a safe fallback response when AI/LLM is unavailable."""
    return dict(SAFE_FALLBACK_HI if lang == "hi" else SAFE_FALLBACK_EN)


def validate_analysis_output(payload: Dict[str, Any], lang: str = "hi") -> Dict[str, Any]:
    """Validate LLM/rule output against ScamSaathi safety rules."""
    verdict = str(payload.get("verdict", "unsure")).lower().strip()
    if verdict not in {"scam", "safe", "unsure"}:
        verdict = "unsure"

    speak = str(payload.get("speak", "")).strip()
    card = payload.get("card") or {}
    title = str(card.get("title", "")).strip()
    reason = str(card.get("reason", "")).strip()
    action = str(card.get("action", "")).strip()
    followup = payload.get("followup")
    if followup is not None:
        followup = str(followup).strip() or None
    offer_recovery = bool(payload.get("offer_recovery", False))

    combined = " ".join([speak, title, reason, action, followup or ""])
    for pattern in FORBIDDEN_ADVICE_PATTERNS:
        if re.search(pattern, combined, re.IGNORECASE):
            return get_safe_fallback_analysis(lang)

    if not speak or not title or not reason or not action:
        return get_safe_fallback_analysis(lang)

    # Never label a message safe with absolute certainty
    if verdict == "safe":
        if lang == "hi":
            if "गारंटी" not in action and "आधिकारिक" not in action:
                action = f"{action} फिर भी सावधानी रखें और केवल आधिकारिक माध्यम पर ही भरोसा करें।"
        else:
            if "official" not in action.lower():
                action = f"{action} Always stay cautious and verify through official channels."

    return {
        "verdict": verdict,
        "speak": speak,
        "card": {
            "title": title,
            "reason": reason,
            "action": action,
        },
        "followup": followup,
        "offer_recovery": offer_recovery,
    }
