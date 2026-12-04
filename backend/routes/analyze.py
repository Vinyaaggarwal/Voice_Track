from typing import Any, Dict, List, Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from services.llm import analyze_scam_input

router = APIRouter()

MAX_FOLLOWUPS = 2


class AnalyzeRequest(BaseModel):
    lang: str = Field(default="hi", pattern="^(hi|en)$")
    text: str = Field(default="")
    image: Optional[str] = Field(default=None)
    history: List[Dict[str, Any]] = Field(default_factory=list)


@router.post("/analyze")
async def analyze_message(req: AnalyzeRequest):
    """Analyze a suspicious message, call description, or screenshot (max 2 follow-ups)."""
    if not req.text.strip() and not req.image:
        raise HTTPException(
            status_code=400,
            detail="Please provide a message, call description, or screenshot.",
        )

    # Enforce maximum of 2 follow-up questions in backend code
    followup_count = sum(
        1 for item in req.history if item.get("role") == "assistant" and item.get("followup")
    )
    followup_allowed = followup_count < MAX_FOLLOWUPS

    result = analyze_scam_input(
        text=req.text,
        lang=req.lang,
        history=req.history,
        image_base64=req.image,
        followup_allowed=followup_allowed,
    )

    if not followup_allowed:
        result["followup"] = None

    return result
