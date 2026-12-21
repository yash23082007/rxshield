# RxShield — OpenMotion Demo Brief (2:45 / 165s)

## Assets (all real captures, 1920×1080 @2x)

| File | Content |
|---|---|
| `01_landing.png` | Hero, upload/presets panel, DisclaimerBanner |
| `02_duplicate_catch.png` | HIGH "Duplicate acetaminophen" card + openFDA excerpt |
| `03_severe_interaction.png` | HIGH "Warfarin + Ibuprofen" + MODERATE card + DailySchedule |
| `04_confidence_gate.png` | Amber abstention gate, 58% confidence entry |
| `05_pipeline_trace.png` | Expanded PipelineTrace: extraction/RxNorm/openFDA/rules ms |
| `rxshield_walkthrough.webm` | Full live screen recording (78s) of the same flow — slow to 0.5× or hold frames for the 165s cut |

## Palette

- Background: white / slate-50
- Safe/neutral: emerald-700 (`#0f6b5c`)
- Caution/abstain: amber-500
- High alert: crimson-700
- Text: slate-900 / slate-600

## Shot list — total 165s

| Time | Dur | Visual | On-screen text / VO cue |
|---|---:|---|---|
| 0:00–0:08 | 8s | Kinetic title over `01_landing.png` slow zoom | "42B$/yr. 1.3M injuries. One hidden ingredient." |
| 0:08–0:20 | 12s | Pan across DisclaimerBanner + preset buttons | VO hook continues |
| 0:20–0:32 | 12s | `rxshield_walkthrough.webm` @ preset-1 click → findings | "Hidden duplicate: Tylenol + NyQuil" |
| 0:32–0:45 | 13s | Push-in on `02_duplicate_catch.png`, highlight FDA quote block | "Verbatim openFDA label excerpt" |
| 0:45–0:55 | 10s | Cut to walkthrough preset-2 click | "Warfarin + Advil + Lisinopril" |
| 0:55–1:15 | 20s | `03_severe_interaction.png` hold; crimson pulse on HIGH card, then DailySchedule pill timeline | "HIGH severity · verbatim FDA citation" |
| 1:15–1:30 | 15s | Walkthrough: language select → हिन्दी → Listen | "English + Hindi readout · $0 API cost" |
| 1:30–1:42 | 12s | `04_confidence_gate.png` hold; amber pulse on gate card | "58% confidence → refuses to guess" |
| 1:42–1:55 | 13s | Walkthrough: Confirm as read → re-check → reviewed | "Human-in-the-loop confirmation" |
| 1:55–2:10 | 15s | Architecture diagram (Mermaid render or motion graphic): Image → Extract → RxNorm → openFDA+Rules → Gate → Cited Output | "Deterministic pipeline, not an LLM wrapper" |
| 2:10–2:22 | 12s | Benchmark table kinetic type (real numbers: P/R/F1 1.000, abstention 100%, p95 3.5s) | "30 cases · measured, not claimed" |
| 2:22–2:32 | 10s | `05_pipeline_trace.png` expanded; highlight ms values | "Every stage timed" |
| 2:32–2:45 | 13s | Logo + GitHub + live URL + disclaimer card | "Educational prototype — not medical advice" |

## Audio

- VO: `voiceover_script.txt` (matches beats above)
- Music: low ambient electronic, −18 LUFS under VO
- SFX: soft click on preset select, subtle alert chime on HIGH card reveal (keep tasteful)

## Rules

- No fabricated metrics — only numbers from `benchmarks/benchmark_results.json`
- Show the persistent disclaimer at least once full-screen before close
- End card must include: github.com/yash23082007/rxshield + live Deployxa URL
