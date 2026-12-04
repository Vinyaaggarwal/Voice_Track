import io
import logging
import os
from typing import Any, Dict
from openai import OpenAI

logger = logging.getLogger("scamsaathi.whisper")


def transcribe_audio_bytes(
    audio_bytes: bytes,
    filename: str = "recording.webm",
    lang: str = "hi",
) -> Dict[str, Any]:
    """
    Transcribe audio bytes using OpenAI Whisper API (or Groq Whisper if gsk_ key is set).
    Falls back to a clearly labeled demo transcript if OPENAI_API_KEY is not set.
    """
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    whisper_lang = "hi" if lang == "hi" else "en"

    if not api_key:
        logger.info("Whisper fallback: OPENAI_API_KEY is not set (lang=%s)", whisper_lang)
        demo_text = (
            "मुझे एक मैसेज आया है कि मेरा बैंक खाता बंद हो जाएगा, KYC अपडेट करने के लिए लिंक पर क्लिक करें।"
            if whisper_lang == "hi"
            else "I received a message saying my bank account will be blocked unless I update my KYC using a link."
        )
        return {
            "text": demo_text,
            "language": whisper_lang,
            "demo_mode": True,
            "note": "OPENAI_API_KEY is not set. Returning demo transcript so you can edit or test the flow.",
        }

    is_groq = api_key.startswith("gsk_")
    if is_groq:
        whisper_model = os.getenv("GROQ_WHISPER_MODEL", "whisper-large-v3-turbo").strip()
        client = OpenAI(
            api_key=api_key,
            base_url="https://api.groq.com/openai/v1",
            timeout=20.0,
        )
    else:
        whisper_model = os.getenv("WHISPER_MODEL", "whisper-1").strip()
        client = OpenAI(api_key=api_key, timeout=20.0)

    audio_file = io.BytesIO(audio_bytes)
    audio_file.name = filename or "recording.webm"

    logger.info(
        "Transcribing audio: bytes=%d lang=%s provider=%s model=%s",
        len(audio_bytes),
        whisper_lang,
        "groq" if is_groq else "openai",
        whisper_model,
    )
    transcript = client.audio.transcriptions.create(
        model=whisper_model,
        file=audio_file,
        language=whisper_lang,
    )
    text = getattr(transcript, "text", "") or ""
    return {
        "text": text.strip(),
        "language": whisper_lang,
        "demo_mode": False,
        "note": None,
    }
