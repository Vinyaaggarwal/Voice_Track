import logging
import re
from typing import Any, Dict

logger = logging.getLogger("scamsaathi.safety")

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
    # Always block absolute-certainty claims
    certainty_patterns = [
        r"\b100%\s*safe\b",
        r"\bdefinitely\s+safe\b",
        r"\bguaranteed\s+safe\b",
        r"\bofficially\s+verified\b",
    ]
    for pattern in certainty_patterns:
        if re.search(pattern, combined, re.IGNORECASE):
            logger.warning("Safety override triggered by certainty pattern: %s", pattern)
            res = get_safe_fallback_analysis(lang)
            res["fallback_reason"] = "safety_override"
            return res

    # Check dangerous-advice patterns only in non-negated sentences
    negation_re = re.compile(
        r"\b(do\s+not|don't|never|avoid|must\s+not|should\s+not|refuse\s+to)\b",
        re.IGNORECASE,
    )
    dangerous_patterns = FORBIDDEN_ADVICE_PATTERNS[:5]
    for sentence in re.split(r"[.!?।]+", combined):
        if negation_re.search(sentence):
            continue
        for pattern in dangerous_patterns:
            if re.search(pattern, sentence, re.IGNORECASE):
                logger.warning("Safety override triggered by dangerous advice pattern: %s", pattern)
                res = get_safe_fallback_analysis(lang)
                res["fallback_reason"] = "safety_override"
                return res

    if not speak or not title or not reason or not action:
        logger.warning("Safety override triggered by missing response fields")
        res = get_safe_fallback_analysis(lang)
        res["fallback_reason"] = "missing_fields"
        return res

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


# --- Scam Drill safety (Part C). The analysis helpers above are unchanged. ---

# Caller lines are held to a stricter bar than debriefs: the fictional caller
# must not mention secrets or payment steps at all.
# Words may sit between the verb and the object ("share your screen", "click the link").
_CALLER_UNSAFE_PATTERNS = [
    r"\botp\b",
    r"\bpin\b",
    r"\bcvv\b",
    r"\bpassword\b",
    r"\bmpin\b",
    r"ओटीपी",
    r"पासवर्ड",
    r"ऐप\s*(इंस्टॉल|डाउनलोड|इंस्टाल)",
    r"\binstall\b",
    r"\b(?:anydesk|teamviewer|quicksupport|rustdesk)\b",
    r"\bscreen[\s-]*shar",
    r"\bscreenshare\b",
    r"\bshare\b(?:\W+\w+){0,5}\W*\bscreen\b",
    r"\bscreen\b(?:\W+\w+){0,4}\W*\bshar",
    r"\bremote\s+access\b",
    r"स्क्रीन\s*शेयर",
    r"स्क्रीनशेयर",
    r"रिमोट\s*एक्सेस",
    r"\b(?:open|click|visit|tap)\b(?:\W+\w+){0,6}\W*\b(?:link|url|website)\b",
    r"(?:खोल\w*|क्लिक).{0,40}लिंक",
    r"लिंक.{0,40}(?:खोल\w*|क्लिक)",
    r"वेबसाइट",
    r"\btransfer\b",
    r"\b(?:send|pay)\b(?:\W+\w+){0,6}\W*\b(?:fee|money|payment|upi|rupees)\b",
    r"\b(?:make|do)\b(?:\W+\w+){0,4}\W*\bpayment\b",
    r"\bpayment\b",
    r"\bupi\b",
    r"\bpay\b(?:\W+\w+){0,6}\W*\b(?:unlock|fee|verification)\b",
    r"\bsend money\b",
    r"\bsafe account\b",
    r"\baccount number\b",
    r"\bcard number\b",
    r"पैसे\s*(भेज|भेजे|डाल)",
    r"शुल्क",
    r"भुगतान",
    r"यूपीआई",
    r"फीस",
    r"खाता\s*संख्या",
    r"https?://",
    r"\bwww\.",
    r"\b\d{10,}\b",
]

# A short number is masked only when a nearby word marks it as a secret.
# Postal PIN codes ("pin code 560001") and plain amounts stay visible.
_SECRET_CUE = re.compile(
    r"(?i)\b("
    r"otp|cvv|mpin|passwords?|passcodes?|passwd|"
    r"one[\s-]*time\s+(?:password|code|pin|otp)|"
    r"verification\s+codes?"
    r")\b|ओटीपी|पासवर्ड"
)
_GENERIC_CODE_CUE = re.compile(r"(?i)\b(code|कोड)\b")
_POSTAL_CODE = re.compile(
    r"(?i)\b(?:zip|area|postal|country|pin)\s+codes?\b|\bpincodes?\b|पिन\s*कोड"
)

_DEBRIEF_EXTRA_PATTERNS = [
    r"\binstall\b",
    r"\bscreen\s*shar",
    r"\btransfer\s+money\b",
    r"\banydesk\b",
    r"\bteamviewer\b",
    r"\bquicksupport\b",
    r"\bsafe account\b",
]


def _redact_short_codes_in_context(text: str) -> str:
    """Mask a 4–8 digit code when a nearby word says it is a secret.

    "the code is 482193" is masked. "pin code 560001" and "I paid 150000" are not.
    """

    def replace(match: "re.Match[str]") -> str:
        start, end = match.start(), match.end()
        before = text[max(0, start - 48) : start]
        after = text[end : end + 32]
        window = f"{before} {after}"
        if _POSTAL_CODE.search(window):
            return match.group(0)
        if _SECRET_CUE.search(window) or _GENERIC_CODE_CUE.search(before) or _GENERIC_CODE_CUE.search(after):
            return "[REDACTED]"
        return match.group(0)

    return re.sub(r"(?<!\d)\d{4,8}(?!\d)", replace, text)


def redact_for_drill(text: str) -> str:
    """Redact secrets before a drill utterance is scored or sent to Gemini.

    Long numbers and labelled OTPs use the shared ``redact_sensitive_digits``
    helper, which Part A also uses. Short verification codes are masked here
    only when the surrounding words mark them as secrets.
    """
    redacted = redact_sensitive_digits(text or "")
    redacted = re.sub(
        r"(?i)\b(password|passwd|passcode)\b\s*(is|was|:|=)?\s*\S+",
        r"\1 [REDACTED]",
        redacted,
    )
    return _redact_short_codes_in_context(redacted)


def text_has_forbidden_advice(text: str) -> bool:
    """True when text tells the user to do something dangerous."""
    if not text:
        return False
    for pattern in FORBIDDEN_ADVICE_PATTERNS + _DEBRIEF_EXTRA_PATTERNS:
        if re.search(pattern, text, re.IGNORECASE):
            return True
    return False


def caller_line_is_unsafe(text: str) -> bool:
    """True when a fictional caller line asks for secrets or gives a fraud step."""
    if not text or not str(text).strip():
        return True
    for pattern in _CALLER_UNSAFE_PATTERNS:
        if re.search(pattern, text, re.IGNORECASE):
            return True
    return text_has_forbidden_advice(text)


def debrief_advice_is_unsafe(debrief: Dict[str, Any]) -> bool:
    """Check the advice fields, not the quote of what the learner said."""
    combined = " ".join(
        str(debrief.get(key, ""))
        for key in ("missed_flag", "tip", "why_it_matters", "closing")
    )
    return text_has_forbidden_advice(combined)
