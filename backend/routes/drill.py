"""Scam Drill API (Person 2).

The phone sends text. This route returns the next caller line, or a debrief.
Speech stays in the browser.

Opening turn (beat 1, empty utterance):
    the authored first line from the scenario file. This line is not from Gemini.

Later turns:
    Gemini classifies the reply and writes the next caller line or the debrief.
    If Gemini is not configured or fails, the backup in services.drill_engine is used
    and the response says demo_mode true.

A practice call accepts 3 learner replies (max_turns on the scenario). The route,
not the model, decides when the call is over.
"""

from __future__ import annotations

import os
import time
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from services.drill_engine import (
    DrillInputError,
    MAX_UTTERANCE_CHARS,
    aggregate_session_outcome,
    annotate_praise,
    build_fallback_debrief,
    check_utterance_length,
    classify_utterance,
    clean_history,
    get_scenario,
    list_summaries,
    model_context,
    resolve_turn,
    scripted_caller_line,
)
from services.llm import (
    DrillModelError,
    evaluate_drill_response,
    gemini_configured,
    generate_drill_caller_line,
    generate_drill_debrief,
)
from services.safety import (
    caller_line_is_unsafe,
    debrief_advice_is_unsafe,
    redact_for_drill,
)

router = APIRouter()

# In-memory request counter for this process. Fine for a hackathon prototype.
_buckets: Dict[str, List[float]] = {}

Outcome = Literal["refused", "wavered", "complied"]


class DrillRequest(BaseModel):
    lang: str = Field(default="hi", pattern="^(hi|en)$")
    scenario: str = Field(default="fake_courier", max_length=40)
    beat: int = Field(default=1, ge=1, le=5)
    utterance: str = Field(default="")
    history: List[Dict[str, Any]] = Field(default_factory=list)


class DrillDebrief(BaseModel):
    praise: str
    missed_flag: str
    tip: str
    why_it_matters: str
    closing: str


class DrillResponse(BaseModel):
    caller_line: Optional[str] = None
    outcome: Optional[Outcome] = None
    session_outcome: Optional[Outcome] = None
    beat: int
    done: bool
    debrief: Optional[DrillDebrief] = None
    demo_mode: bool = False
    fallback_reason: Optional[str] = None


class ScenarioSummary(BaseModel):
    id: str
    title: Dict[str, str]
    description: Dict[str, str]
    max_turns: int
    practice_notice: Dict[str, str]


class ScenarioListResponse(BaseModel):
    scenarios: List[ScenarioSummary]


def _enforce_rate_limit(request: Request) -> None:
    raw = os.getenv("DRILL_RATE_LIMIT_PER_MINUTE", "60")
    try:
        limit = int(raw)
    except ValueError:
        limit = 60
    if limit <= 0:
        return

    now = time.monotonic()
    host = request.client.host if request.client else "unknown"
    recent = [stamp for stamp in _buckets.get(host, []) if now - stamp < 60]
    if len(recent) >= limit:
        raise HTTPException(
            status_code=429,
            detail="Too many practice requests. Please wait a minute and try again.",
        )
    recent.append(now)
    _buckets[host] = recent


def _http_input_error(exc: DrillInputError) -> HTTPException:
    return HTTPException(status_code=400, detail=str(exc))


def _clip(text: str, limit: int) -> str:
    clean = " ".join(str(text).split())
    if len(clean) > limit:
        return clean[: limit - 3].rstrip() + "..."
    return clean


def _safe_caller_line(candidate: Optional[str], scenario: Dict[str, Any], lang: str, turn: int) -> tuple[str, Optional[str]]:
    """Use the model line only when it does not ask for secrets. Otherwise use the script."""
    if candidate and not caller_line_is_unsafe(candidate):
        return _clip(candidate, 400), None
    return scripted_caller_line(scenario, lang, turn), "unsafe_caller_line"


def _safe_debrief(
    candidate: Optional[Dict[str, str]],
    scenario: Dict[str, Any],
    lang: str,
    utterance: str,
    history: List[Dict[str, str]],
    outcome: str,
) -> tuple[Dict[str, str], Optional[str]]:
    if candidate and not debrief_advice_is_unsafe(candidate):
        clipped = {key: _clip(value, 500) for key, value in candidate.items()}
        return clipped, None
    fallback = build_fallback_debrief(scenario, lang, utterance, history, outcome)
    reason = "unsafe_debrief" if candidate else None
    return fallback, reason


def _from_model(
    scenario: Dict[str, Any],
    lang: str,
    turn: int,
    utterance: str,
    history: List[Dict[str, str]],
    done: bool,
) -> tuple[str, Optional[str], Optional[Dict[str, str]], Optional[str]]:
    """Returns outcome, caller line, debrief, and a note if a piece was replaced."""
    context = model_context(scenario, lang, turn, utterance, history)
    outcome = evaluate_drill_response(context)
    note = None
    caller_line = None
    debrief = None
    if done:
        context["outcome"] = outcome
        context["session_outcome"] = aggregate_session_outcome(history, outcome)
        debrief, note = _safe_debrief(
            generate_drill_debrief(context),
            scenario,
            lang,
            utterance,
            history,
            outcome,
        )
    else:
        caller_line, note = _safe_caller_line(
            generate_drill_caller_line(context),
            scenario,
            lang,
            turn,
        )
    return outcome, caller_line, debrief, note


def _fallback_turn(
    scenario: Dict[str, Any],
    lang: str,
    turn: int,
    utterance: str,
    history: List[Dict[str, str]],
    done: bool,
    reason: str,
) -> DrillResponse:
    outcome = classify_utterance(utterance)
    caller_line = None if done else scripted_caller_line(scenario, lang, turn)
    debrief = (
        build_fallback_debrief(scenario, lang, utterance, history, outcome) if done else None
    )
    return _attach_session(
        DrillResponse(
            caller_line=caller_line,
            outcome=outcome,  # type: ignore[arg-type]
            beat=turn if done else turn + 1,
            done=done,
            debrief=DrillDebrief(**debrief) if debrief else None,
            demo_mode=True,
            fallback_reason=reason,
        ),
        history,
        lang,
    )


@router.get("/drill/scenarios", response_model=ScenarioListResponse)
def list_drill_scenarios() -> ScenarioListResponse:
    """List the practice calls. Titles and descriptions are in Hindi and English."""
    return ScenarioListResponse(scenarios=[ScenarioSummary(**row) for row in list_summaries()])


@router.post("/drill", response_model=DrillResponse)
def run_drill(req: DrillRequest, request: Request) -> DrillResponse:
    """Run one step of a practice scam call.

    Send beat 1 and an empty utterance to hear the opening line.
    Then send each learner reply with the beat from the previous response.
    After the third reply, done is true and debrief is filled in.
    """
    _enforce_rate_limit(request)

    scenario = get_scenario(req.scenario)
    if scenario is None:
        raise HTTPException(
            status_code=400,
            detail="Unknown scenario. Use fake_kyc, fake_courier, or digital_arrest.",
        )

    try:
        history = clean_history(req.history)
        check_utterance_length(req.utterance)
    except DrillInputError as exc:
        raise _http_input_error(exc) from exc

    lang = req.lang
    redacted_utterance = redact_for_drill(req.utterance)
    opening = (
        not redacted_utterance.strip()
        and req.beat == 1
        and not any(item["role"] == "user" and item["text"].strip() for item in history)
    )
    if opening:
        return DrillResponse(
            caller_line=scenario["initial_line"][lang],
            outcome=None,
            beat=1,
            done=False,
            debrief=None,
            demo_mode=False,
            fallback_reason="authored_opening",
        )

    if not redacted_utterance.strip():
        raise HTTPException(
            status_code=400,
            detail="Please say or type what you would reply to the caller.",
        )

    max_turns = int(scenario["max_turns"])
    if req.beat > max_turns:
        raise HTTPException(
            status_code=400,
            detail=f"This practice call ends after {max_turns} replies.",
        )

    turn = resolve_turn(req.beat, history, max_turns)
    done = turn >= max_turns

    if gemini_configured():
        try:
            outcome, caller_line, debrief, note = _from_model(
                scenario,
                lang,
                turn,
                redacted_utterance,
                history,
                done,
            )
            return _attach_session(
                DrillResponse(
                    caller_line=caller_line,
                    outcome=outcome,  # type: ignore[arg-type]
                    beat=turn if done else turn + 1,
                    done=done,
                    debrief=DrillDebrief(**debrief) if debrief else None,
                    demo_mode=False,
                    fallback_reason=note,
                ),
                history,
                lang,
            )
        except DrillModelError as exc:
            return _fallback_turn(
                scenario, lang, turn, redacted_utterance, history, done, exc.reason
            )

    return _fallback_turn(
        scenario, lang, turn, redacted_utterance, history, done, "missing_key"
    )


def _attach_session(response: DrillResponse, history: List[Dict[str, str]], lang: str) -> DrillResponse:
    """Fill session_outcome from reply text. Ignore any label the client sent."""
    session = aggregate_session_outcome(history, response.outcome)
    response.session_outcome = session  # type: ignore[assignment]
    if response.debrief and response.outcome and session:
        praise = annotate_praise(response.debrief.praise, response.outcome, session, lang)
        response.debrief = response.debrief.model_copy(update={"praise": praise})
    return response
