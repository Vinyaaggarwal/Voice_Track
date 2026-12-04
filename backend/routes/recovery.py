from typing import Any, Dict
from fastapi import APIRouter
from pydantic import BaseModel, Field

from services.safety import redact_sensitive_digits

router = APIRouter()

ORDERED_FIELDS = ["incident", "when", "amount", "payment_method"]

QUESTIONS = {
    "hi": {
        "incident": "क्या हुआ था? कृपया संक्षेप में बताएं (जैसे: नकली कूरियर कॉल या KYC लिंक)।",
        "when": "यह घटना कब हुई थी? (जैसे: 10 मिनट पहले, आज सुबह, कल)",
        "amount": "लगभग कितने रुपये का नुकसान हुआ?",
        "payment_method": "पैसे किस माध्यम से गए? (जैसे: UPI, बैंक ट्रांसफर, कार्ड)",
    },
    "en": {
        "incident": "What happened? Please describe briefly (e.g., fake courier call or KYC link).",
        "when": "When did this happen? (e.g., 10 minutes ago, this morning, yesterday)",
        "amount": "Approximately how much money was lost?",
        "payment_method": "Which payment method was used? (e.g., UPI, bank transfer, card)",
    },
}


class RecoveryRequest(BaseModel):
    lang: str = Field(default="hi", pattern="^(hi|en)$")
    facts: Dict[str, Any] = Field(default_factory=dict)
    utterance: str = Field(default="")


def _build_summary(facts: Dict[str, Any]) -> Dict[str, str]:
    incident = facts.get("incident", "Not specified")
    when = facts.get("when", "Not specified")
    amount = facts.get("amount", "Not specified")
    method = facts.get("payment_method", "Not specified")

    english = (
        "Cyber Fraud Incident Summary:\n"
        f"- What happened: {incident}\n"
        f"- When it happened: {when}\n"
        f"- Approximate amount lost: {amount}\n"
        f"- Payment method used: {method}\n"
        "Next steps: Call 1930 immediately, report at https://cybercrime.gov.in, "
        "and inform your bank through its official helpline."
    )

    local = (
        "साइबर धोखाधड़ी शिकायत सारांश:\n"
        f"- क्या हुआ: {incident}\n"
        f"- कब हुआ: {when}\n"
        f"- लगभग राशि: {amount}\n"
        f"- भुगतान का माध्यम: {method}\n"
        "अगला कदम: तुरंत 1930 पर कॉल करें, https://cybercrime.gov.in पर रिपोर्ट दर्ज करें, "
        "और अपने बैंक के आधिकारिक नंबर पर सूचित करें।"
    )

    return {"local": local, "english": english}


@router.post("/recovery")
async def recovery_step(req: RecoveryRequest):
    """Collect incident details one question at a time and generate a complaint summary."""
    facts = {k: v for k, v in req.facts.items() if k in ORDERED_FIELDS and str(v).strip()}
    cleaned_utterance = redact_sensitive_digits(req.utterance.strip())

    # Assign the user's latest answer to the first missing field
    if cleaned_utterance:
        for field in ORDERED_FIELDS:
            if field not in facts:
                facts[field] = cleaned_utterance
                break

    # Find the next missing field
    next_field = None
    for field in ORDERED_FIELDS:
        if field not in facts:
            next_field = field
            break

    if next_field is not None:
        return {
            "facts": facts,
            "next_question": QUESTIONS[req.lang][next_field],
            "done": False,
            "summary": None,
        }

    return {
        "facts": facts,
        "next_question": None,
        "done": True,
        "summary": _build_summary(facts),
    }
