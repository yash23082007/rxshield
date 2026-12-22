const LOCAL_API = "http://127.0.0.1:8000";
const DEPLOYED_API = "https://rxshield-api1.deployxa.online";

// Resolve at runtime so build-time env vars can never point the deployed
// bundle at localhost. Local dev (localhost/127.0.0.1) uses the local API;
// every other host uses the deployed backend.
function resolveApiUrl(): string {
  if (typeof window === "undefined") return DEPLOYED_API;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1" ? LOCAL_API : DEPLOYED_API;
}

const API_URL = resolveApiUrl();

export type MedicationField = "name" | "dosage" | "frequency";

export interface Medication {
  name: string;
  dosage?: string;
  frequency?: string;
  confidence?: number;
  confirmed?: boolean;
  field_confidence?: Partial<Record<MedicationField, number>>;
}

export interface Evidence {
  source: "openfda" | "snapshot";
  ingredient: string;
  label_name: string;
  label_id: string;
  section: string;
  quote: string;
  source_url: string;
}

export interface Finding {
  kind: string;
  severity: "HIGH" | "MODERATE" | "INFO";
  title: string;
  medications: string[];
  ingredients: string[];
  mechanism: string;
  action: string;
  source_url: string | null;
  evidence: Evidence[];
}

export interface NormalizedMedication {
  medication: Medication;
  rxcui: string | null;
  ingredients: string[];
  ingredient_rxcuis: Record<string, string>;
  source: string;
  suggestions: string[];
}

export interface ScheduleEntry {
  name: string;
  dosage: string;
  frequency: string;
}

export interface Timings {
  extraction_ms: number;
  rxnorm_ms: number;
  openfda_ms: number;
  rules_ms: number;
  total_ms: number;
}

export interface Summary {
  en: string;
  hi: string;
}

export interface Report {
  status: "needs_review" | "partial" | "reviewed";
  timings: Timings;
  summary: Summary;
  uncertain: string[];
  warnings: string[];
  normalized: NormalizedMedication[];
  findings: Finding[];
  labels: Record<string, Evidence[]>;
  schedule: Record<string, ScheduleEntry[]>;
  disclaimer: string;
}

export interface Preset {
  id: string;
  title: string;
  medications: Medication[];
  simulated?: boolean;
}

export interface ExtractResponse {
  medications: Medication[];
  needs_review: boolean;
  method: "manual" | "gemini" | "tesseract";
  message: string;
  extraction_ms: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, init);
  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = await response.json();
      detail = body.detail ?? detail;
    } catch {
      /* keep status text */
    }
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  return response.json() as Promise<T>;
}

export function fetchPresets(): Promise<Preset[]> {
  return request<Preset[]>("/api/presets");
}

export async function extractImage(file: File): Promise<ExtractResponse> {
  const form = new FormData();
  form.append("file", file);
  return request<ExtractResponse>("/api/extract", { method: "POST", body: form });
}

export function verify(
  medications: Medication[],
  extractionMs = 0,
): Promise<Report> {
  return request<Report>("/api/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ medications, extraction_ms: extractionMs }),
  });
}

export function apiUrl(path: string): string {
  return `${API_URL}${path}`;
}
