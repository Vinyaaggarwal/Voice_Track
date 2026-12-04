import io
import os
from typing import Dict, Any
from openai import OpenAI


def transcribe_audio_bytes(
    audio_bytes: bytes,
    filename: str = "recording.webm",
    lang: str = "hi",
) -> Dict[str, Any]:
    """
    Transcribe audio bytes using OpenAI Whisper API.
    Falls back to a clearly labeled demo transcript if OPENAI_API_KEY is not set.
    """
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    whisper_model = os.getenv("WHISPER_MODEL", "whisper-1").strip()
    whisper_lang = "hi" if lang == "hi" else "en"

    if not api_key:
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

    client = OpenAI(api_key=api_key, timeout=20.0)
    audio_file = io.BytesIO(audio_bytes)
    audio_file.name = filename or "recording.webm"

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
