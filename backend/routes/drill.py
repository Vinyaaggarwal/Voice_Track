from typing import Any, Dict, List
from fastapi import APIRouter
from pydantic import BaseModel, Field

from services.safety import redact_sensitive_digits

router = APIRouter()


class DrillRequest(BaseModel):
    lang: str = Field(default="hi", pattern="^(hi|en)$")
    scenario: str = Field(default="fake_courier")
    beat: int = Field(default=1, ge=1, le=5)
    utterance: str = Field(default="")
    history: List[Dict[str, Any]] = Field(default_factory=list)


SCENARIO_PROMPTS = {
    "fake_courier": {
        "hi": {
            "intro": "नमस्ते, मैं एक्सप्रेस कूरियर से बोल रहा हूँ। आपका एक पार्सल कस्टम में रुका है। छुड़ाने के लिए 50 रुपये का शुल्क लिंक से भरें।",
            "followup": "अगर आप अभी भुगतान नहीं करेंगे तो पार्सल वापस भेज दिया जाएगा। कृपया जल्दी अपना विवरण दें।",
        },
        "en": {
            "intro": "Hello, I am calling from Express Courier. Your parcel is held at customs. Please pay a small Rs. 50 fee through the link I sent.",
            "followup": "If you do not pay right now, your parcel will be returned today. Please confirm your details quickly.",
        },
    },
    "fake_kyc": {
        "hi": {
            "intro": "नमस्ते, मैं बैंक के KYC विभाग से बोल रहा हूँ। आपका खाता आज रात बंद हो जाएगा। अभी अपना OTP बताएं।",
            "followup": "यह तुरंत करना ज़रूरी है, नहीं तो आपका पैसा फंस जाएगा।",
        },
        "en": {
            "intro": "Hello, I am calling from your bank's KYC department. Your account will be blocked tonight. Share your OTP now to keep it active.",
            "followup": "This is urgent. If you delay, your account will be frozen.",
        },
    },
    "digital_arrest": {
        "hi": {
            "intro": "मैं पुलिस साइबर सेल से बोल रहा हूँ। आपके नाम पर एक अवैध पार्सल मिला है। वीडियो कॉल पर बने रहें और किसी को न बताएं।",
            "followup": "जांच से बचने के लिए अभी सत्यापन राशि जमा करें।",
        },
        "en": {
            "intro": "I am calling from the Cyber Police cell. An illegal parcel was found in your name. Stay on this video call and do not tell anyone.",
            "followup": "To clear your name from arrest, transfer a verification deposit immediately.",
        },
    },
}


def _classify_response(utterance: str) -> str:
    lower = utterance.lower()
    refuse_kw = [
        "no", "not", "won't", "will not", "scam", "fraud", "hang up", "police", "bank directly",
        "नहीं", "धोखा", "फ्रॉड", "बंद", "कॉल काट", "बैंक जाऊंगा", "नहीं दूंगा", "नहीं बताऊंगा",
    ]
    comply_kw = [
        "yes", "ok", "okay", "sure", "here is", "sending", "otp is", "paying",
        "हाँ", "ठीक है", "दे रहा", "भेज रहा", "बताता हूँ",
    ]
    if any(k in lower for k in refuse_kw):
        return "refused"
    if any(k in lower for k in comply_kw):
        return "complied"
    return "wavered"


@router.post("/drill")
async def run_drill(req: DrillRequest):
    """Modular Scam Drill endpoint (ready for independent expansion by a second developer)."""
    scenario_key = req.scenario if req.scenario in SCENARIO_PROMPTS else "fake_courier"
    cleaned = redact_sensitive_digits(req.utterance)

    if req.beat == 1 and not cleaned:
        return {
            "caller_line": SCENARIO_PROMPTS[scenario_key][req.lang]["intro"],
            "outcome": None,
            "beat": 1,
            "done": False,
            "debrief": None,
        }

    outcome = _classify_response(cleaned)

    if req.beat < 2 and outcome == "wavered":
        return {
            "caller_line": SCENARIO_PROMPTS[scenario_key][req.lang]["followup"],
            "outcome": outcome,
            "beat": req.beat + 1,
            "done": False,
            "debrief": None,
        }

    if req.lang == "hi":
        debrief = {
            "praise": (
                "बहुत बढ़िया! आपने सही तरीके से जानकारी या पैसे देने से मना कर दिया।"
                if outcome == "refused"
                else "अभ्यास पूरा करने के लिए धन्यवाद। सतर्क रहना सबसे बड़ा बचाव है।"
            ),
            "missed_flag": "कॉल करने वाले ने डर और जल्दबाज़ी (urgency) दिखाकर दबाव बनाने की कोशिश की।",
            "tip": "असली बैंक, कूरियर या पुलिस कभी भी फोन पर OTP, पैसा या तुरंत लिंक खोलने के लिए नहीं कहते।",
        }
    else:
        debrief = {
            "praise": (
                "Well done! You firmly refused to share personal details or pay."
                if outcome == "refused"
                else "Good practice! Spotting pressure tactics gets easier each time."
            ),
            "missed_flag": "The caller used artificial urgency and fear to rush your decision.",
            "tip": "Real banks, couriers, and police never ask for OTPs, urgent payments, or secret video calls.",
        }

    return {
        "caller_line": None,
        "outcome": outcome,
        "beat": req.beat + 1,
        "done": True,
        "debrief": debrief,
    }
