import os
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routes.analyze import router as analyze_router
from routes.recovery import router as recovery_router
from routes.drill import router as drill_router
from routes.transcribe import router as transcribe_router

load_dotenv()

app = FastAPI(
    title="ScamSaathi API",
    description="Voice-first digital safety companion backend",
    version="0.1.0",
)

frontend_origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
allowed_origins = [
    frontend_origin,
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health_check():
    return {"status": "ok", "service": "scamsaathi-backend"}


app.include_router(transcribe_router, prefix="/api", tags=["transcribe"])
app.include_router(analyze_router, prefix="/api", tags=["analyze"])
app.include_router(recovery_router, prefix="/api", tags=["recovery"])
app.include_router(drill_router, prefix="/api", tags=["drill"])
