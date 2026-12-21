"""Request and response contracts shared by the extraction and review endpoints."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.config import CONFIDENCE_THRESHOLD, DISCLAIMER

Score = Annotated[float, Field(ge=0, le=1, allow_inf_nan=False, strict=True)]
Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)
]
Status = Literal["needs_review", "partial", "reviewed"]
MedicationField = Literal["name", "dosage", "frequency"]
ExtractionMethod = Literal["manual", "gemini", "tesseract"]


class Medication(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Name
    dosage: str = Field(default="", max_length=100)
    frequency: str = Field(default="", max_length=100)
    confidence: Score = 1.0
    confirmed: bool = Field(default=False, strict=True)
    field_confidence: dict[MedicationField, Score] = Field(default_factory=dict)

    @property
    def needs_review(self) -> bool:
        confidence = min([self.confidence, *self.field_confidence.values()])
        return not self.confirmed and confidence < CONFIDENCE_THRESHOLD


class VerifyRequest(BaseModel):
    medications: list[Medication] = Field(min_length=1, max_length=20)
    extraction_ms: int = Field(
        default=0,
        ge=0,
        le=600_000,
        description="Optional elapsed time returned by /api/extract. Omit for manual input.",
    )


class NormalizedMedication(BaseModel):
    medication: Medication
    rxcui: str | None = None
    ingredients: list[str] = Field(default_factory=list)
    ingredient_rxcuis: dict[str, str] = Field(default_factory=dict)
    source: Literal["rxnorm", "local_alias", "review", "unresolved"]
    suggestions: list[str] = Field(default_factory=list)


class Evidence(BaseModel):
    source: Literal["openfda", "snapshot"] = "openfda"
    ingredient: str
    label_name: str
    label_id: str
    section: str
    quote: str
    source_url: str


class Finding(BaseModel):
    kind: str
    severity: Literal["HIGH", "MODERATE", "INFO"]
    title: str
    medications: list[str]
    ingredients: list[str]
    mechanism: str
    action: str = (
        "Review with a pharmacist or clinician before changing medication use."
    )
    source_url: str | None = None
    evidence_terms: list[str] = Field(default_factory=list, exclude=True)
    evidence: list[Evidence] = Field(default_factory=list)


class ExtractResponse(BaseModel):
    medications: list[Medication]
    needs_review: bool
    method: ExtractionMethod
    message: str = ""
    extraction_ms: int = 0


class Timings(BaseModel):
    extraction_ms: int = 0
    rxnorm_ms: int = 0
    openfda_ms: int = 0
    rules_ms: int = 0
    total_ms: int = 0


class Summary(BaseModel):
    en: str
    hi: str


class ScheduleEntry(BaseModel):
    name: str
    dosage: str
    frequency: str


class VerifyResponse(BaseModel):
    status: Status
    timings: Timings
    summary: Summary
    uncertain: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    normalized: list[NormalizedMedication] = Field(default_factory=list)
    findings: list[Finding] = Field(default_factory=list)
    labels: dict[str, list[Evidence]] = Field(default_factory=dict)
    schedule: dict[str, list[ScheduleEntry]] = Field(default_factory=dict)
    disclaimer: str = DISCLAIMER


class Preset(BaseModel):
    id: str
    title: str
    medications: list[Medication]
    simulated: bool = False
