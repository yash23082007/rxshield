"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FlaskConical,
  ImagePlus,
  Loader2,
  Pill,
  Plus,
  ScanLine,
  Trash2,
} from "lucide-react";
import MedicineArt from "@/components/MedicineArt";
import ConfidenceGate, { isUncertain } from "@/components/ConfidenceGate";
import DisclaimerBanner from "@/components/DisclaimerBanner";
import DailySchedule from "@/components/DailySchedule";
import PharmacistBrief from "@/components/PharmacistBrief";
import PipelineTrace from "@/components/PipelineTrace";
import SafetyFindings from "@/components/SafetyFindings";
import VoiceReadout from "@/components/VoiceReadout";
import {
  extractImage,
  fetchPresets,
  verify,
  type Medication,
  type Preset,
  type Report,
} from "@/lib/api";

const blank: Medication = { name: "", dosage: "", frequency: "", confidence: 1 };

export default function Home() {
  const [medications, setMedications] = useState<Medication[]>([{ ...blank }]);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState<"extract" | "verify" | null>(null);
  const [error, setError] = useState("");
  const [extractionMs, setExtractionMs] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchPresets()
      .then(setPresets)
      .catch(() => setPresets([]));
  }, []);

  const update = useCallback((index: number, patch: Partial<Medication>) => {
    setMedications((list) =>
      list.map((med, i) => (i === index ? { ...med, ...patch } : med)),
    );
  }, []);

  function loadPreset(preset: Preset) {
    setMedications(
      preset.medications.map((med) => ({
        name: med.name,
        dosage: med.dosage ?? "",
        frequency: med.frequency ?? "",
        confidence: med.confidence ?? 1,
        confirmed: med.confirmed ?? false,
        field_confidence: med.field_confidence,
      })),
    );
    setReport(null);
    setError("");
  }

  async function onUpload(file: File | undefined) {
    if (!file) return;
    setBusy("extract");
    setError("");
    try {
      const result = await extractImage(file);
      setExtractionMs(result.extraction_ms);
      if (result.medications.length) {
        setMedications(
          result.medications.map((med) => ({
            name: med.name,
            dosage: med.dosage ?? "",
            frequency: med.frequency ?? "",
            confidence: med.confidence ?? 1,
            confirmed: med.confirmed ?? false,
            field_confidence: med.field_confidence,
          })),
        );
      }
      if (result.message) setError(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Extraction failed.");
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function runCheck() {
    const list = medications.filter((med) => med.name.trim());
    if (!list.length) {
      setError("Add at least one medication name.");
      return;
    }
    setBusy("verify");
    setError("");
    try {
      setReport(await verify(list, extractionMs));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setBusy(null);
    }
  }

  const needsReview = medications.some((med) => med.name.trim() && isUncertain(med));

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 px-4 py-6 lg:px-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-teal-800">
            <Pill size={16} aria-hidden /> RxShield prototype
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
            Medication safety check
          </h1>
          <p className="mt-1 max-w-xl text-sm text-slate-600">
            Upload a label photo or type your list. We normalize against RxNorm,
            screen a limited rule set, and quote openFDA label evidence.
          </p>
        </div>
        <MedicineArt />
      </header>

      <DisclaimerBanner />

      <section className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <ScanLine size={19} aria-hidden /> Your medication list
            </h2>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => onUpload(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-teal-800 disabled:opacity-50"
              >
                {busy === "extract" ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <ImagePlus size={16} />
                )}
                Upload label photo
              </button>
              <span className="text-xs text-slate-500">
                JPEG, PNG or WebP up to 8 MB.
              </span>
            </div>

            {presets.length > 0 && (
              <div className="mt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Try a preset
                </h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {presets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => loadPreset(preset)}
                      className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-900 transition hover:bg-teal-100"
                      title={preset.title}
                    >
                      <FlaskConical size={12} className="mr-1 inline" aria-hidden />
                      {preset.title}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <ul className="mt-4 flex flex-col gap-2">
              {medications.map((med, index) => (
                <li
                  key={index}
                  className="grid grid-cols-[1fr_auto] items-end gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-[2fr_1fr_1fr_auto]"
                >
                  <label className="text-xs font-medium text-slate-600">
                    Name
                    <input
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                      placeholder="e.g. warfarin"
                      value={med.name}
                      onChange={(e) => update(index, { name: e.target.value })}
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-600">
                    Dose
                    <input
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                      placeholder="5 mg"
                      value={med.dosage ?? ""}
                      onChange={(e) => update(index, { dosage: e.target.value })}
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-600">
                    When
                    <input
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                      placeholder="every morning"
                      value={med.frequency ?? ""}
                      onChange={(e) => update(index, { frequency: e.target.value })}
                    />
                  </label>
                  <button
                    type="button"
                    aria-label="Remove medication"
                    onClick={() =>
                      setMedications((list) => list.filter((_, i) => i !== index))
                    }
                    className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 size={17} />
                  </button>
                </li>
              ))}
            </ul>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMedications((list) => [...list, { ...blank }])}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <Plus size={15} /> Add medication
              </button>
              <button
                type="button"
                disabled={busy !== null || needsReview}
                onClick={runCheck}
                title={needsReview ? "Resolve low-confidence entries first" : undefined}
                className="ml-auto inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy === "verify" ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : null}
                Check interactions
              </button>
            </div>
            {needsReview && !report && (
              <p className="mt-2 text-xs text-amber-700">
                Confirm the flagged low-confidence entries below before running
                the check.
              </p>
            )}
          </div>

          <ConfidenceGate medications={medications} onChange={setMedications} />
        </div>

        <div className="flex flex-col gap-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          {report ? (
            <>
              <section
                className={`rounded-2xl border p-5 shadow-sm ${
                  report.status === "needs_review"
                    ? "border-amber-300 bg-amber-50"
                    : report.status === "partial"
                      ? "border-sky-200 bg-sky-50"
                      : "border-emerald-200 bg-emerald-50"
                }`}
              >
                <h2 className="text-lg font-semibold capitalize">
                  {report.status.replace("_", " ")}
                </h2>
                <p className="mt-1 text-sm text-slate-700">
                  {report.status === "needs_review"
                    ? "Review paused. Confirm or correct the uncertain entries before checking."
                    : report.summary.en}
                </p>
                {report.status === "needs_review" && report.summary.hi && (
                  <p className="mt-1 text-sm text-slate-600" lang="hi">
                    {report.summary.hi}
                  </p>
                )}
                {!!report.warnings.length && (
                  <ul className="mt-3 list-disc pl-5 text-xs text-slate-600">
                    {report.warnings.map((warning, i) => (
                      <li key={i}>{warning}</li>
                    ))}
                  </ul>
                )}
              </section>

              <SafetyFindings report={report} />
              <DailySchedule report={report} />
              <VoiceReadout report={report} />
              <PharmacistBrief report={report} />
              <PipelineTrace report={report} />
            </>
          ) : (
            <section className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 p-10 text-center">
              <ScanLine size={36} className="text-slate-300" aria-hidden />
              <h2 className="mt-3 text-lg font-semibold text-slate-700">
                Results appear here
              </h2>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                Add medications or load a preset, then run the check. Severity
                cards cite openFDA label text verbatim with RxCUI identifiers.
              </p>
            </section>
          )}
        </div>
      </section>

      <footer className="pb-2 text-center text-xs text-slate-400">
        RxShield — educational prototype. RxNorm, openFDA and rule checks only;
        not a substitute for professional review.
      </footer>
    </main>
  );
}
