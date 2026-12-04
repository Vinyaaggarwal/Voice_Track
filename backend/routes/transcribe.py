from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from services.whisper_service import transcribe_audio_bytes

router = APIRouter()


@router.post("/transcribe")
async def transcribe_audio(
    file: UploadFile = File(...),
    lang: str = Form("hi"),
):
    """Accept browser MediaRecorder audio and transcribe via Whisper (or demo fallback)."""
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio file received.")

    normalized_lang = "hi" if lang == "hi" else "en"
    try:
        result = transcribe_audio_bytes(
            audio_bytes=audio_bytes,
            filename=file.filename or "recording.webm",
            lang=normalized_lang,
        )
        return result
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Transcription failed: {str(exc)}",
        ) from exc
