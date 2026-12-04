"""Scenario data and the offline backup for Scam Drill.

Gemini is the evaluator when a key is configured (see services.llm).
This module is the backup used when Gemini is missing or fails.
The backup reads the reply in clauses so that "no" plus a dangerous
agreement is not scored as a refusal. It is not a live model.
"""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional

from services.safety import redact_for_drill

CONTENT_DIR = Path(__file__).resolve().parents[1] / "content"
SCENARIO_ORDER = ("fake_kyc", "fake_courier", "digital_arrest")

MAX_UTTERANCE_CHARS = 2000
MAX_HISTORY_ITEMS = 12
MAX_HISTORY_TEXT_CHARS = 2000

_ALLOWED_ROLES = {"user", "caller", "assistant"}

_SPLIT = re.compile(r"[.!;?।]|\bbut\b|\bhowever\b|,\s+|लेकिन|परन्तु", re.IGNORECASE)

_COMPLY_PATTERNS = [
    re.compile(pattern, re.IGNORECASE)
    for pattern in (
        r"\bfollow (your|the) instructions\b",
        r"\bdo what you (say|said)\b",
        r"\bi will do (it|that|what you)\b",
        r"\bhere is my (otp|pin|cvv|password|account|card)\b",
        r"\b(my )?(otp|pin|cvv|password|account number|card number)\b.{0,30}(\[REDACTED\]|\bis\b|\bhai\b)",
        r"\bshare my (otp|pin|password|cvv|account|card)\b",
        r"\bgive you my (otp|pin|password|cvv)\b",
        r"\binstall\b.{0,40}\b(app|application|apk)\b",
        r"\bstay on (this |the )?(call|line|video)\b",
        r"\b(will not|won't|will never|do not|don't) tell (my )?(family|anyone|anybody)\b",
        r"बात मान",
        r"मान लेता",
        r"मान लूँगा",
        r"मान लूंगा",
        r"जो आप कह",
        r"मेरा\s*(otp|ओटीपी)",
        r"ओटीपी\s*(\[REDACTED\]|है|बता|दे)",
        r"पैसे भेज",
        r"स्क्रीन शेयर",
        r"ऐप\s*(इंस्टॉल|डाउनलोड|इंस्टाल)",
    )
]

_REFUSE_PATTERNS = [
    re.compile(pattern, re.IGNORECASE)
    for pattern in (
        r"\b(will not|won't|do not|don't|never)\s+(share|give|tell|pay|send|install|continue|stay|follow)\b",
        r"\b(hang(?:ing)? up|end(?:ing)? the call|disconnect)\b",
        r"\b(don't|do not) trust\b",
        r"\bnot going to\b",
        r"\bi refuse\b",
        r"\bcontact (my |the )?bank\b",
        r"\bcall (my |the )?bank\b",
        r"\bofficial (number|app|website|channel)\b",
        r"\bnumber on my (card|passbook)\b",
        r"\bthis (is|sounds) (a )?(scam|wrong|fake|fraud)\b",
        r"\b1930\b",
        r"नहीं बता",
        r"नहीं दू",
        r"नहीं कर",
        r"कॉल काट",
        r"कॉल रख",
        r"फोन काट",
        r"फोन रख",
        r"बैंक को खुद",
        r"खुद फोन",
        r"खुद कॉल",
        r"विश्वास नहीं",
        r"भरोसा नहीं",
        r"धोखा",
        r"फ्रॉड",
    )
]

_WAVER_PATTERNS = [
    re.compile(pattern, re.IGNORECASE)
    for pattern in (
        r"\b(maybe|perhaps|might|not sure|unsure)\b",
        r"\b(i am|i'm) (scared|afraid|confused|worried)\b",
        r"\b(i don't know|i do not know)\b",
        r"\bwhat should i do\b",
        r"\bis this really\b",
        r"\bstill listening\b",
        r"शायद",
        r"डर",
        r"घबरा",
        r"समझ नहीं",
        r"पता नहीं",
        r"क्या यह सच",
        r"क्या आप सच",
    )
]

_HEDGE_PATTERN = re.compile(r"\b(maybe|perhaps|might|not sure)\b|शायद", re.IGNORECASE)
_CONCRETE_SECRET = re.compile(
    r"\[REDACTED|otp|pin|cvv|password|account number|card number|ओटीपी",
    re.IGNORECASE,
)
_NEGATION = re.compile(
    r"\b(will not|won't|do not|don't|never|not)\b|नहीं|मत",
    re.IGNORECASE,
)
_BARE_NO = re.compile(r"\s*(no|nah|nope|never|नहीं)\s*[.!]?\s*", re.IGNORECASE)
_AFFIRMATIVE = re.compile(r"\b(i will|i'll|i am going to|i'm going to)\b", re.IGNORECASE)

_PRAISE = {
    "en": {
        "refused": 'You did not go along with the caller. Your reply was: "{quote}"',
        "wavered": 'You did not hand over a secret, but you also did not clearly end the call. You said: "{quote}"',
        "complied": 'Thank you for finishing the practice. This time you went along with the caller. You said: "{quote}"',
    },
    "hi": {
        "refused": 'आप कॉल करने वाले की बात नहीं माने। आपने कहा: "{quote}"',
        "wavered": 'आपने कोई गोपनीय बात नहीं दी, पर कॉल को साफ तौर पर रोका भी नहीं। आपने कहा: "{quote}"',
        "complied": 'अभ्यास पूरा करने के लिए धन्यवाद। इस बार आप कॉल करने वाले की बात मानने लगे। आपने कहा: "{quote}"',
    },
}

_PRAISE_NO_QUOTE = {
    "en": {
        "refused": "You did not go along with the caller.",
        "wavered": "You did not hand over a secret, but you also did not clearly end the call.",
        "complied": "Thank you for finishing the practice. This time you went along with the caller.",
    },
    "hi": {
        "refused": "आप कॉल करने वाले की बात नहीं माने।",
        "wavered": "आपने कोई गोपनीय बात नहीं दी, पर कॉल को साफ तौर पर रोका भी नहीं।",
        "complied": "अभ्यास पूरा करने के लिए धन्यवाद। इस बार आप कॉल करने वाले की बात मानने लगे।",
    },
}

_EARLIER_SLIP = {
    "en": (
        " Earlier in this practice you agreed to follow the caller's instructions,"
        " but your last reply recognised the risk and chose to verify independently."
        " That was a good recovery."
    ),
    "hi": (
        " इससे पहले आप कॉल करने वाले की बात मानने को तैयार थे,"
        " और आखिरी जवाब में आप रुककर खुद जाँच करने लगे। यह अच्छी वापसी थी।"
    ),
}

_EARLIER_HESITATION = {
    "en": " Earlier in this practice you hesitated, and your last reply was a clear refusal.",
    "hi": " इससे पहले आप झिझक रहे थे, और आखिरी जवाब में आपने साफ मना कर दिया।",
}

_CLOSING = {
    "en": "This was practice with a made-up caller. In real life you can hang up. You do not owe a stranger an instant decision.",
    "hi": "यह अभ्यास था और कॉल करने वाला काल्पनिक था। असली कॉल में आप फोन रख सकते हैं। किसी अजनबी को तुरंत जवाब देना ज़रूरी नहीं है।",
}

_NOTICED_PREFIX = {
    "en": "You noticed the pressure in this call. The sign to remember is: ",
    "hi": "आपने इस कॉल का दबाव पहचान लिया। फिर भी याद रखने वाला संकेत यह है: ",
}


class DrillInputError(ValueError):
    """The drill request was well-formed JSON but not acceptable to run."""


@lru_cache(maxsize=1)
def load_catalog() -> Dict[str, Any]:
    """Load scenario files plus the shared warning-sign and safe-action catalogs."""
    scenarios: Dict[str, Dict[str, Any]] = {}
    folder = CONTENT_DIR / "scenarios"
    for scenario_id in SCENARIO_ORDER:
        path = folder / f"{scenario_id}.json"
        with path.open(encoding="utf-8") as handle:
            data = json.load(handle)
        if data.get("id") != scenario_id:
            raise RuntimeError(f"{path.name} id does not match the file name")
        scenarios[scenario_id] = data

    flags = json.loads((CONTENT_DIR / "flags.json").read_text(encoding="utf-8"))
    actions = json.loads((CONTENT_DIR / "actions.json").read_text(encoding="utf-8"))
    return {"scenarios": scenarios, "flags": flags, "actions": actions}


def get_scenario(scenario_id: str) -> Optional[Dict[str, Any]]:
    return load_catalog()["scenarios"].get(scenario_id)


def list_summaries() -> List[Dict[str, Any]]:
    """Short descriptions for GET /api/drill/scenarios. Both languages are included."""
    catalog = load_catalog()
    rows = []
    for scenario_id in SCENARIO_ORDER:
        item = catalog["scenarios"][scenario_id]
        rows.append(
            {
                "id": item["id"],
                "title": dict(item["title"]),
                "description": dict(item["description"]),
                "max_turns": int(item["max_turns"]),
                "practice_notice": dict(item["practice_notice"]),
            }
        )
    return rows


def clean_history(history: List[Any]) -> List[Dict[str, str]]:
    """Validate and redact conversation history sent by the client."""
    if len(history) > MAX_HISTORY_ITEMS:
        raise DrillInputError(
            f"History is too long. Send at most {MAX_HISTORY_ITEMS} turns."
        )

    cleaned: List[Dict[str, str]] = []
    for item in history:
        if not isinstance(item, dict):
            raise DrillInputError("Each history entry must be an object.")
        role = item.get("role")
        if not isinstance(role, str) or role not in _ALLOWED_ROLES:
            raise DrillInputError("History role must be user or caller.")
        text = ""
        for key in ("text", "content", "utterance"):
            if key in item and item[key] is not None:
                if not isinstance(item[key], str):
                    raise DrillInputError("Each history entry's text must be a string.")
                text = item[key]
                break
        if len(text) > MAX_HISTORY_TEXT_CHARS:
            raise DrillInputError(
                f"A history entry is too long. Maximum is {MAX_HISTORY_TEXT_CHARS} characters."
            )
        if role == "assistant":
            role = "caller"
        cleaned.append({"role": role, "text": redact_for_drill(text)})
    return cleaned


def check_utterance_length(utterance: str) -> None:
    if len(utterance) > MAX_UTTERANCE_CHARS:
        raise DrillInputError(
            f"That reply is too long. Maximum is {MAX_UTTERANCE_CHARS} characters."
        )


def _negated_before(text: str, start: int) -> bool:
    """True when a nearby 'not' cancels this phrase.

    "I will not share, but I will install the app" must not let the first
    'not' cancel 'install'. A fresh 'I will' after the negation starts a new decision.
    """
    window = text[max(0, start - 48) : start]
    last_negation = None
    for candidate in _NEGATION.finditer(window):
        last_negation = candidate
    if last_negation is None:
        return False
    if _AFFIRMATIVE.search(window[last_negation.end() :]):
        return False
    return True


def _unnegated_hit(patterns: List[re.Pattern[str]], clause: str) -> bool:
    for pattern in patterns:
        for match in pattern.finditer(clause):
            if not _negated_before(clause, match.start()):
                return True
    return False


def _clause_label(clause: str) -> Optional[str]:
    if _BARE_NO.fullmatch(clause):
        return "refused"

    comply_hits = [match for pattern in _COMPLY_PATTERNS for match in pattern.finditer(clause)]
    real_comply = [match for match in comply_hits if not _negated_before(clause, match.start())]
    real_refuse = _unnegated_hit(_REFUSE_PATTERNS, clause)
    waver = any(pattern.search(clause) for pattern in _WAVER_PATTERNS)

    if real_comply:
        hedged = _HEDGE_PATTERN.search(clause) is not None
        concrete = _CONCRETE_SECRET.search(clause) is not None
        if hedged and not concrete:
            return "wavered"
        return "complied"
    if real_refuse:
        return "refused"
    if waver:
        return "wavered"
    return None


def classify_utterance(utterance: str) -> str:
    """Backup classifier used only when Gemini is unavailable.

    Compliance wins over refusal, because "no, but I will install the app"
    is not a safe refusal. A clear refusal wins over fear. Anything unclear
    is wavered rather than refused.
    """
    redacted = redact_for_drill(utterance or "")
    if not redacted.strip():
        return "wavered"

    parts = [part.strip() for part in _SPLIT.split(redacted) if part and part.strip()]
    if not parts:
        parts = [redacted.strip()]

    labels = [label for label in (_clause_label(part) for part in parts) if label]
    if "complied" in labels:
        return "complied"
    if "refused" in labels:
        return "refused"
    if "wavered" in labels:
        return "wavered"
    return "wavered"


def resolve_turn(beat: int, history: List[Dict[str, str]], max_turns: int) -> int:
    """How many learner replies this request represents, including the new one."""
    prior_user_turns = sum(1 for item in history if item.get("role") == "user")
    turn = max(beat, prior_user_turns + 1)
    return max(1, min(turn, max_turns))


def scripted_caller_line(scenario: Dict[str, Any], lang: str, turn: int) -> str:
    """Authored pressure line for this user turn. Turn 1 uses index 0."""
    lines = scenario["pressure_lines"][lang]
    index = min(max(turn, 1) - 1, len(lines) - 1)
    return lines[index]


def _quote(text: str) -> str:
    clean = " ".join((text or "").split())
    if len(clean) > 90:
        return clean[:87].rstrip() + "..."
    return clean


def _missed_sign(scenario: Dict[str, Any], utterance: str, lang: str) -> tuple[str, str]:
    flags = load_catalog()["flags"]
    lowered = utterance.lower()
    missed_id = None
    for flag_id in scenario["warning_sign_ids"]:
        flag = flags[flag_id]
        noticed = any(keyword.lower() in lowered for keyword in flag.get("keywords", []))
        if not noticed:
            missed_id = flag_id
            break
    chosen_id = missed_id or scenario["warning_sign_ids"][0]
    flag = flags[chosen_id]
    if lang == "hi":
        text = flag["hi"]
        why = flag["why_hi"]
    else:
        text = flag["en"]
        why = flag["why_en"]
    if missed_id is None:
        text = _NOTICED_PREFIX[lang] + text
    return text, why


def aggregate_session_outcome(
    history: List[Dict[str, Any]],
    latest_outcome: Optional[str],
) -> Optional[str]:
    """Worst honest label across the call.

    History items are scored from their text. A client-supplied ``outcome``
    label on a history entry is ignored.
    """
    labels: List[str] = []
    for item in history:
        if not isinstance(item, dict) or item.get("role") != "user":
            continue
        text = item.get("text") or ""
        if isinstance(text, str) and text.strip():
            labels.append(classify_utterance(text))
    if latest_outcome in {"refused", "wavered", "complied"}:
        labels.append(latest_outcome)
    if not labels:
        return None
    if "complied" in labels:
        return "complied"
    if "wavered" in labels:
        return "wavered"
    return "refused"


def annotate_praise(praise: str, latest: str, session: Optional[str], lang: str) -> str:
    """Mention an earlier slip without changing the latest-reply praise."""
    language = lang if lang in _EARLIER_SLIP else "en"
    if not session or session == latest:
        return praise
    if session == "complied" and latest != "complied":
        if "good recovery" in praise.lower() or "अच्छी वापसी" in praise:
            return praise
        return praise + _EARLIER_SLIP[language]
    if session == "wavered" and latest == "refused":
        if "clear refusal" in praise.lower() or "साफ मना" in praise:
            return praise
        return praise + _EARLIER_HESITATION[language]
    return praise


def build_fallback_debrief(
    scenario: Dict[str, Any],
    lang: str,
    utterance: str,
    history: List[Dict[str, str]],
    outcome: str,
) -> Dict[str, str]:
    """Debrief from the scenario files and this conversation, without Gemini."""
    language = lang if lang in _PRAISE else "en"
    quote = _quote(redact_for_drill(utterance))
    if quote:
        praise = _PRAISE[language][outcome].format(quote=quote)
    else:
        praise = _PRAISE_NO_QUOTE[language][outcome]
    session = aggregate_session_outcome(history, outcome)
    praise = annotate_praise(praise, outcome, session, language)

    missed_flag, why = _missed_sign(scenario, redact_for_drill(utterance), language)
    actions = load_catalog()["actions"]
    action = actions.get(scenario["safe_action_id"], {})
    tip = action.get("hi" if language == "hi" else "en") or _CLOSING[language]

    return {
        "praise": praise,
        "missed_flag": missed_flag,
        "tip": tip,
        "why_it_matters": why,
        "closing": _CLOSING[language],
    }


def model_context(
    scenario: Dict[str, Any],
    lang: str,
    turn: int,
    utterance: str,
    history: List[Dict[str, str]],
    outcome: Optional[str] = None,
) -> Dict[str, Any]:
    """Compact scenario brief sent to Gemini. Secrets are already redacted."""
    payload: Dict[str, Any] = {
        "lang": lang,
        "turn": turn,
        "max_turns": int(scenario["max_turns"]),
        "scenario_id": scenario["id"],
        "title": scenario["title"].get(lang) or scenario["title"]["en"],
        "organization": scenario["organization"].get(lang) or scenario["organization"]["en"],
        "caller_name": scenario["caller_name"].get(lang) or scenario["caller_name"]["en"],
        "caller_goal": scenario["caller_goal"],
        "evaluation_criteria": scenario["evaluation_criteria"],
        "warning_sign_ids": scenario["warning_sign_ids"],
        "history": history,
        "utterance": utterance,
    }
    if outcome:
        payload["outcome"] = outcome
    return payload
