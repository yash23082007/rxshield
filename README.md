# RxShield

Medication-list safety prototype: normalize a medication list against **RxNorm**,
screen a curated **interaction/duplicate rule engine**, abstain on low-confidence
extractions, and cite **openFDA** label text verbatim with RxCUI identifiers.
Bilingual (English/Hindi) speech readout included. Educational only — not medical
advice.

**[Live app](https://rxshield.deployxa.online)** · [API docs](https://rxshield-api1.deployxa.online/docs)

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI[Next.js 16 + Tailwind UI<br/>Upload · Presets · ConfidenceGate<br/>SafetyFindings · DailySchedule<br/>VoiceReadout · PipelineTrace]
    end

    subgraph Backend["FastAPI backend"]
        EXT[/api/extract<br/>Gemini OCR → Tesseract fallback/]
        VER[/api/verify/]
        PRE[/api/presets/]
        RX[RxNorm normalizer<br/>+ local alias table]
        FDA[openFDA label client<br/>+ saved snapshot fallback]
        RULES[Deterministic rules engine<br/>interactions · duplicates]
        SCH[Daily schedule grouper]
    end

    UI -->|POST image| EXT
    UI -->|POST medications| VER
    UI -->|GET| PRE
    EXT --> VER
    VER --> RX --> RULES
    VER --> FDA --> RULES
    RULES --> SCH
    RX -.RxCUI.-> UI
    FDA -.verbatim quotes.-> UI

    EXT -.->|Gemini API| G[(Google Gemini)]
    RX -.->|approximateTerm/RxNav| N[(NLM RxNorm)]
    FDA -.->|label JSON| F[(openFDA)]
```

## Quick start (Docker)

```bash
cp .env.example .env        # optional: add GEMINI_API_KEY / OPENFDA_API_KEY
docker compose up --build
```

- Frontend: http://localhost:3000
- Backend API docs: http://localhost:8000/docs

## Local development

```bash
# backend
cd backend
python -m venv .venv && .venv/Scripts/activate   # Windows; use `source .venv/bin/activate` on *nix
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# frontend (separate terminal)
cd frontend
npm install
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000 npm run dev
```

`NEXT_PUBLIC_API_URL` is inlined into the client bundle at build time — set it to an
address reachable from the **browser**, not the compose-internal hostname.

## Deployxa deployment

Deployxa runs Docker images directly — no platform-specific config needed.

1. Push this repo to GitHub (done: `main`).
2. In Deployxa, create two services from the same repo:
   - **backend**: Dockerfile `backend/Dockerfile`, port `8000`
   - **frontend**: Dockerfile `frontend/Dockerfile`, port `3000`
3. Set env vars on the **backend** service:
   - `GEMINI_API_KEY` *(optional — enables remote OCR; presets/manual entry work without it)*
   - `OPENFDA_API_KEY` *(optional — raises openFDA rate limits)*
   - `CORS_ORIGINS` — set to the frontend's public URL, e.g. `https://rxshield-frontend.<your-domain>`
4. Set build arg on the **frontend** service:
   - `NEXT_PUBLIC_API_URL=https://<backend-public-url>` (baked into the bundle at
     build time — must be the browser-reachable backend URL, not an internal one)
5. Health check: `GET /health` on the backend returns
   `{"status":"ok","services":{"rxnorm":"live","openfda":"live"}}`.

Alternatively, deploy the whole stack with `docker compose up -d --build` on any
Docker host.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Liveness + upstream service probes (RxNorm, openFDA) |
| POST | `/api/extract` | Multipart image → medication list (Gemini, Tesseract fallback) |
| POST | `/api/verify` | Medication list → findings, schedule, timings, warnings |
| GET | `/api/presets` | Demo scenarios (duplicate trap, severe interaction, blurry scan) |

Confidence gate: entries with confidence `< 0.75` (and not user-confirmed) make
`/api/verify` return `status: "needs_review"` with no findings — the UI surfaces a
`ConfidenceGate` panel to confirm or correct them first.

## Benchmarks

Measured by `backend/benchmarks/run_benchmark.py` against the live `/api/verify`
endpoint (30 synthetic cases: 10 severe interactions, 10 duplicate-ingredient
traps, 5 safe controls, 5 low-confidence abstentions). Full per-case data:
`backend/benchmarks/benchmark_results.json`; summary:
`backend/benchmarks/benchmark_summary.md`.

| Precision | Recall | F1 | Abstention rate | p50 latency | p95 latency |
|---:|---:|---:|---:|---:|---:|
| 100.0% | 100.0% | 1.000 | 100.0% | 5 ms | 10 ms |

Cold-start note: the first run of the suite (empty caches, live RxNorm/openFDA
round-trips) measured p50 ≈ 707 ms and p95 ≈ 4225 ms; the table above is the warm
run at 2026-12-21. Low-confidence inputs are supplied directly (no image
recognition in the measured path).

## Why this exists — medication safety context

WHO's **Medication Without Harm** campaign targets the ~$42B/year global cost of
medication errors, including an estimated **1.3 million injuries per year in the
US** alone. WHO defines polypharmacy as the concurrent use of **five or more
medications** (including OTC and traditional products) and flags it as a major
driver of medication-related harm — see the WHO *Medication Safety in
Polypharmacy* brief. Meta-analytic estimates put polypharmacy prevalence among
adults ≥60 at roughly **39%** worldwide (2024 systematic review, 57M+ individuals
across 122 studies), with Europe and North America above 40%. Hidden duplicate
ingredients across branded products (e.g. acetaminophen in both Tylenol and
NyQuil) and severe drug–drug interactions are the two highest-yield,
lowest-cost checks for this population — exactly what this prototype demonstrates.

## Safety & limitations

- Decision-support prototype — **not medical advice**. A persistent disclaimer is
  shown in the UI and returned by the API.
- The rule set is small and curated; "no findings" does not establish safety.
- openFDA label excerpts are quoted verbatim; when the live API is unavailable a
  saved snapshot excerpt is used and flagged in warnings.
- Never enter real patient data into a public deployment.
