"""Runtime settings. External credentials are optional and stay on the server."""

import os

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.1-flash-lite")
OPENFDA_API_KEY = os.getenv("OPENFDA_API_KEY", "").strip()
CORS_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.getenv(
        "CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
    ).split(",")
    if origin.strip()
]
MAX_IMAGE_BYTES = 8 * 1024 * 1024
CONFIDENCE_THRESHOLD = 0.75
DISCLAIMER = (
    "Decision-support prototype — not medical advice. Limited checks cannot establish safety. "
    "Speak with a pharmacist or clinician before making medication changes."
)
