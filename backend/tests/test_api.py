import asyncio
import httpx
from main import app


def _request(method: str, path: str, **kwargs):
    async def _call():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.request(method, path, **kwargs)

    return asyncio.run(_call())


def test_health():
    res = _request("GET", "/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_analyze_scam_kyc_hindi():
    res = _request(
        "POST",
        "/api/analyze",
        json={
            "lang": "hi",
            "text": "आपका बैंक खाता बंद हो जाएगा, KYC लिंक पर क्लिक करें।",
            "history": [],
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["verdict"] == "scam"
    assert data["speak"]
    assert data["card"]["action"]


def test_analyze_safe_never_absolute():
    res = _request(
        "POST",
        "/api/analyze",
        json={
            "lang": "en",
            "text": "Your monthly bank statement is ready in your official app.",
            "history": [],
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["verdict"] in {"safe", "unsure"}
    assert "official" in data["card"]["action"].lower()


def test_analyze_enforces_max_two_followups():
    history = [
        {"role": "user", "text": "Someone called me"},
        {"role": "assistant", "verdict": "unsure", "followup": "Q1?"},
        {"role": "user", "text": "They said bank"},
        {"role": "assistant", "verdict": "unsure", "followup": "Q2?"},
    ]
    res = _request(
        "POST",
        "/api/analyze",
        json={"lang": "en", "text": "Still not sure", "history": history},
    )
    assert res.status_code == 200
    assert res.json()["followup"] is None


def test_recovery_flow_and_redaction():
    facts = {}
    answers = [
        "Paid fake courier link",
        "10 minutes ago",
        "5000 rupees",
        "UPI from card 1234567890123456",
    ]
    last_res = None
    for ans in answers:
        r = _request(
            "POST",
            "/api/recovery",
            json={"lang": "en", "facts": facts, "utterance": ans},
        )
        assert r.status_code == 200
        last_res = r.json()
        facts = last_res["facts"]

    assert last_res["done"] is True
    assert last_res["summary"]["local"]
    assert last_res["summary"]["english"]
    assert "1234567890123456" not in last_res["summary"]["english"]
    assert "[REDACTED_NUMBER]" in last_res["summary"]["english"]


def test_drill_flow(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    start = _request(
        "POST",
        "/api/drill",
        json={"lang": "en", "scenario": "fake_courier", "beat": 1, "utterance": ""},
    )
    assert start.status_code == 200
    assert start.json()["caller_line"]
    assert start.json()["done"] is False

    history = [{"role": "caller", "text": start.json()["caller_line"]}]
    beat = start.json()["beat"]
    last = None
    for _ in range(3):
        utterance = "No, this is a scam, I will not pay."
        reply = _request(
            "POST",
            "/api/drill",
            json={
                "lang": "en",
                "scenario": "fake_courier",
                "beat": beat,
                "utterance": utterance,
                "history": history,
            },
        )
        assert reply.status_code == 200
        last = reply.json()
        assert last["outcome"] == "refused"
        history.append({"role": "user", "text": utterance})
        if last.get("caller_line"):
            history.append({"role": "caller", "text": last["caller_line"]})
        beat = last["beat"]

    assert last["done"] is True
    assert last["debrief"]["tip"]


def test_transcribe_demo_fallback(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "")
    res = _request(
        "POST",
        "/api/transcribe",
        files={"file": ("test.webm", b"dummy-audio-bytes", "audio/webm")},
        data={"lang": "en"},
    )
    assert res.status_code == 200
    assert res.json()["text"]
