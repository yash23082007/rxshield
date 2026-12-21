"""FastAPI entry point for the RxShield medication review prototype."""

import asyncio
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.config import CORS_ORIGINS, MAX_IMAGE_BYTES, OPENFDA_API_KEY
from app.schemas import (
    Evidence,
    ExtractResponse,
    Finding,
    Medication,
    NormalizedMedication,
    Preset,
    Summary,
    Timings,
    VerifyRequest,
    VerifyResponse,
)
from app.services import extractor, openfda, rules_engine, rxnorm, scheduler
from app.services.data import RULES
from app.services.http import JsonClient


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    yield
    await asyncio.gather(rxnorm.client.close(), openfda.client.close())


app = FastAPI(title="RxShield", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


def elapsed(start: float) -> int:
    return round((time.perf_counter() - start) * 1000)


async def probe(client: JsonClient, path: str, params: dict[str, str]) -> str:
    try:
        response = await asyncio.wait_for(
            client.pool.get(path, params=params), timeout=3
        )
        if response.is_success and response.json():
            return "live"
    except (TimeoutError, httpx.HTTPError, ValueError):
        return "unavailable"
    return "unavailable"


@app.get("/health")
async def health() -> dict[str, object]:
    """Keep the process healthy during upstream outages. Cache probes to conserve quota."""
    now = time.monotonic()
    if now >= getattr(app.state, "probe_due", 0):
        params = {"count": "openfda.product_type.exact", "limit": "1"}
        if OPENFDA_API_KEY:
            params["api_key"] = OPENFDA_API_KEY
        rx, fda = await asyncio.gather(
            probe(rxnorm.client, "/version.json", {}),
            probe(openfda.client, openfda.ENDPOINT, params),
        )
        app.state.services = {"rxnorm": rx, "openfda": fda}
        app.state.probe_due = now + (300 if rx == fda == "live" else 30)
    return {"status": "ok", "services": app.state.services}


@app.post("/api/extract")
async def extract(file: UploadFile) -> ExtractResponse:
    """Transcribe a JPEG, PNG or WebP. A configured Gemini key enables remote processing."""
    start = time.perf_counter()
    data = await file.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Image exceeds 8 MB")
    try:
        result = await extractor.extract(data)
    except (ValueError, OSError) as exc:
        raise HTTPException(
            422, "Supply one valid JPEG, PNG or WebP up to 25 megapixels."
        ) from exc
    result.extraction_ms = elapsed(start)
    return result


async def fetch_labels(
    ingredients: list[str], timings: Timings
) -> dict[str, list[Evidence]]:
    start = time.perf_counter()
    results = await asyncio.gather(
        *(openfda.labels(ingredient) for ingredient in ingredients)
    )
    timings.openfda_ms = elapsed(start)
    return dict(zip(ingredients, results))


async def run_rules(
    normalized: list[NormalizedMedication], timings: Timings
) -> list[Finding]:
    start = time.perf_counter()
    findings = await asyncio.to_thread(rules_engine.check, normalized)
    timings.rules_ms = elapsed(start)
    return findings


def make_summary(findings: list[Finding], partial: bool) -> Summary:
    en = "Some checks were incomplete. " if partial else ""
    hi = "कुछ जाँचें अधूरी हैं। " if partial else ""
    if findings:
        first = findings[0]
        names = " + ".join(first.ingredients)
        en += f"{len(findings)} potential issues. {first.title}. {first.mechanism} "
        if first.kind == "duplicate":
            hi += f"{len(findings)} संभावित समस्याएँ। एक से अधिक दवाओं में {names} है। "
        else:
            hi += f"{len(findings)} संभावित समस्याएँ। {names} को साथ लेने के जोखिम की जाँच कराएँ। "
    else:
        en += "No matches in the limited rule set. Other risks may exist. "
        hi += "इन सीमित नियमों से कोई समस्या नहीं मिली। अन्य जोखिम हो सकते हैं। "
    return Summary(
        en=en
        + "This is an educational prototype. Review with a pharmacist before making changes.",
        hi=hi + "यह केवल शैक्षिक जानकारी है। बदलाव से पहले फ़ार्मासिस्ट से सलाह लें।",
    )


def review_warnings(
    normalized: list[NormalizedMedication],
    labels: dict[str, list[Evidence]],
    findings: list[Finding],
) -> list[str]:
    warnings = []
    for item in normalized:
        if not item.ingredients:
            warnings.append(
                f"Could not identify {item.medication.name}. Check the name and strength."
            )
        elif item.source == "local_alias" and not set(item.ingredients).intersection(
            RULES["exposures"]
        ):
            warnings.append(
                f"Local match for {item.medication.name}. Confirm the ingredients on the package."
            )
    for ingredient, sections in labels.items():
        if not sections:
            warnings.append(f"No matching openFDA label available for {ingredient}.")
        elif sections[0].source == "snapshot":
            warnings.append(f"Using a saved openFDA excerpt for {ingredient}.")
    for finding in findings:
        if not finding.evidence:
            warnings.append(
                f"No matching label excerpt found for {finding.title}. See the rule source."
            )
    return warnings


@app.post("/api/verify")
async def verify(request: VerifyRequest) -> VerifyResponse:
    """Gate uncertain input before lookup. Screen resolved ingredients using local rules."""
    start = time.perf_counter()
    timings = Timings(extraction_ms=request.extraction_ms)
    uncertain = [med.name for med in request.medications if med.needs_review]
    if uncertain:
        timings.total_ms = timings.extraction_ms + elapsed(start)
        return VerifyResponse(
            status="needs_review",
            uncertain=uncertain,
            timings=timings,
            warnings=["UNCERTAIN — MANUAL CONFIRMATION REQUIRED"],
            summary=Summary(
                en="Review paused. Confirm or correct the uncertain entries before checking.",
                hi="जाँच रुकी हुई है। पहले अस्पष्ट प्रविष्टियों की पुष्टि करें या उन्हें सुधारें।",
            ),
        )

    normalized = list(
        await asyncio.gather(*(rxnorm.normalize(med) for med in request.medications))
    )
    timings.rxnorm_ms = elapsed(start)
    ingredients = sorted(
        {
            ingredient for item in normalized for ingredient in item.ingredients
        }.difference(RULES["exposures"])
    )
    labels, findings = await asyncio.gather(
        fetch_labels(ingredients, timings), run_rules(normalized, timings)
    )
    for finding in findings:
        finding.evidence = openfda.matching_excerpts(finding, labels)

    warnings = review_warnings(normalized, labels, findings)
    unknown = [item.medication.name for item in normalized if not item.ingredients]
    entries = [
        item.medication
        for item in normalized
        if set(item.ingredients).intersection(ingredients)
    ]
    response = VerifyResponse(
        status="needs_review" if unknown else "partial" if warnings else "reviewed",
        normalized=normalized,
        warnings=warnings,
        uncertain=unknown,
        findings=findings,
        labels={drug: openfda.preview(items) for drug, items in labels.items()},
        schedule={} if unknown else scheduler.schedule(entries),
        timings=timings,
        summary=make_summary(findings, bool(warnings)),
    )
    response.timings.total_ms = timings.extraction_ms + elapsed(start)
    return response


@app.get("/api/presets")
async def presets() -> list[Preset]:
    """Synthetic examples for demonstration, including a deliberately uncertain scan."""
    return [
        Preset(
            id="duplicate",
            title="Caregiver Catch: Hidden Duplicate",
            medications=[
                Medication(
                    name="Tylenol Extra Strength", dosage="500 mg", confirmed=True
                ),
                Medication(name="NyQuil Cold & Flu", confirmed=True),
            ],
        ),
        Preset(
            id="interaction",
            title="Severe Interaction Alert",
            medications=[
                Medication(name="Warfarin", dosage="5 mg", confirmed=True),
                Medication(name="Advil", dosage="400 mg", confirmed=True),
                Medication(name="Lisinopril", dosage="10 mg", confirmed=True),
            ],
        ),
        Preset(
            id="blurry",
            title="Low-Confidence Blurry Scan",
            simulated=True,
            medications=[
                Medication(
                    name="Warfarin", confidence=0.58, field_confidence={"name": 0.58}
                ),
            ],
        ),
    ]
