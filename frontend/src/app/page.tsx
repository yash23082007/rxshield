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
      .catch(() => setError("Could not load demo presets. Check the API connection and refresh."));
  }, []);

  const update = useCallback((index: number, patch: Partial<Medication>) => {
    setReport(null);
    setError("");
    setMedications((list) =>
      list.map((med, i) => (i === index ? { ...med, ...patch, confirmed: false } : med)),
    );
  }, []);

  function loadPreset(preset: Preset) {
    setMedications(preset.medications);
    setExtractionMs(0);
    setReport(null);
    setError("");
    if (!preset.medications.some(isUncertain)) void runCheck(preset.medications, 0);
  }

  async function onUpload(file: File | undefined) {
    if (!file || busy) return;
    setReport(null);
    setBusy("extract");
    setError("");
    try {
      const result = await extractImage(file);
      if (result.medications.length) {
        setExtractionMs(result.extraction_ms);
        setMedications(result.medications);
      } else setError(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Extraction failed.");
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function runCheck(entries = medications, elapsed = extractionMs) {
    const list = entries.filter((med) => med.name.trim());
    if (entries.some(isUncertain)) return;
    if (!list.length) {
      setError("Add at least one medication name.");
      return;
    }
    setBusy("verify");
    setReport(null);
    setError("");
    try {
      setReport(await verify(list, elapsed));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setBusy(null);
    }
  }

  const needsReview = medications.some(isUncertain);

  function replaceList(list: Medication[]) {
    setMedications(list.length ? list : [{ ...blank }]);
    if (!list.length) setExtractionMs(0);
    setReport(null);
    setError("");
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 px-4 py-6 lg:px-8">
      <header className="flex items-center justify-between gap-4">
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
        <div className="hidden shrink-0 md:block"><MedicineArt /></div>
      </header>

      <DisclaimerBanner />

      <section className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <fieldset disabled={!!busy} className="flex min-w-0 flex-col gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <ScanLine size={19} aria-hidden /> Your medication list
            </h2>

            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-teal-300 bg-teal-50/50 p-3"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                void onUpload(event.dataTransfer.files[0]);
              }}>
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
                Or drop a JPEG, PNG or WebP here. Up to 8 MB.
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
                  className="grid grid-cols-2 items-end gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-[1.6fr_1fr_1.2fr_auto] [&_label]:min-w-0"
                >
                  <label className="text-xs font-medium text-slate-600">
                    Name
                    <input
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                      placeholder="e.g. warfarin"
                      value={med.name}
                      maxLength={160}
                      onPaste={(event) => {
                        const names = event.clipboardData.getData("text").split(/[\r\n;,]+/).map((s) => s.trim()).filter(Boolean);
                        if (names.length < 2) return;
                        event.preventDefault();
                        if (medications.length + names.length - 1 > 20) {
                          setError("Review up to 20 medications at once.");
                          return;
                        }
                        const next = [...medications];
                        next.splice(index, 1, ...names.map((name) => ({ ...blank, name })));
                        replaceList(next);
                      }}
                      onChange={(e) => update(index, { name: e.target.value })}
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-600">
                    Dose
                    <input
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                      placeholder="5 mg"
                      maxLength={100}
                      value={med.dosage ?? ""}
                      onChange={(e) => update(index, { dosage: e.target.value })}
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-600">
                    When
                    <input
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                      placeholder="Morning"
                      maxLength={100}
                      value={med.frequency ?? ""}
                      onChange={(e) => update(index, { frequency: e.target.value })}
                    />
                  </label>
                  <button
                    type="button"
                    aria-label="Remove medication"
                    onClick={() => replaceList(medications.filter((_, i) => i !== index))}
                    className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 size={17} />
                  </button>
                </li>
              ))}
            </ul>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={medications.length >= 20}
                onClick={() => replaceList([...medications, { ...blank }])}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <Plus size={15} /> Add medication
              </button>
              <button
                type="button"
                disabled={busy !== null || needsReview}
                onClick={() => void runCheck()}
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

          <ConfidenceGate medications={medications} onChange={replaceList} />
        </fieldset>

        <div aria-live="polite" className="flex min-w-0 flex-col gap-4 [overflow-wrap:anywhere]">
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
                {busy === "verify" ? "Checking medications…" : busy === "extract" ? "Reading label…" : "Results appear here"}
              </h2>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                Add medications or paste a list into the name field. Choose a preset to try a sample review.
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
