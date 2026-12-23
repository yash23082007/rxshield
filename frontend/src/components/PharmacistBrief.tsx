"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Download, FileText, Printer } from "lucide-react";
import type { Report } from "../lib/api";
import { briefJson, briefMarkdown } from "../lib/brief";
import styles from "./results.module.css";

function download(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function printBrief(report: Report) {
  const md = briefMarkdown(report);
  const win = window.open("", "_blank", "width=820,height=1000");
  if (!win) return;
  win.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>RxShield Pharmacist Brief</title>
    <style>body{font-family:Georgia,serif;max-width:720px;margin:40px auto;color:#17233b;line-height:1.5}
    h1{color:#0f6b5c}h2{font-size:15px;margin-top:24px;color:#0f6b5c}pre{white-space:pre-wrap;font-family:inherit}</style>
    </head><body><pre>${md.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>
    <script>window.onload=()=>window.print()</script></body></html>`,
  );
  win.document.close();
}

export default function PharmacistBrief({ report }: { report: Report }) {
  const [copied, setCopied] = useState(false);
  const stamp = useMemo(
    () => new Date().toISOString().slice(0, 10),
    [report],
  );

  function copyJson() {
    navigator.clipboard.writeText(briefJson(report)).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  const hasContent =
    report.findings.length > 0 ||
    report.uncertain.length > 0 ||
    report.warnings.length > 0;

  return (
    <details className={styles.brief}>
      <summary>
        <FileText size={18} aria-hidden /> Pharmacist safety brief
        <ChevronDown size={16} aria-hidden />
      </summary>
      <div className={styles.briefBody}>
        <p className={styles.muted}>
          One-click summary for pharmacist review: flagged duplicates and
          interactions with verbatim openFDA citations, RxNorm RxCUIs, abstained
          entries, warnings, and pipeline timings.
        </p>
        <div className={styles.briefActions}>
          <button
            type="button"
            className={styles.briefButton}
            onClick={() =>
              download(`rxshield-brief-${stamp}.md`, briefMarkdown(report), "text/markdown")
            }
          >
            <Download size={15} /> Markdown
          </button>
          <button
            type="button"
            className={styles.briefButton}
            onClick={() =>
              download(`rxshield-brief-${stamp}.json`, briefJson(report), "application/json")
            }
          >
            <Download size={15} /> JSON
          </button>
          <button type="button" className={styles.briefButton} onClick={copyJson}>
            <FileText size={15} /> {copied ? "Copied!" : "Copy JSON"}
          </button>
          <button type="button" className={styles.briefButton} onClick={() => printBrief(report)}>
            <Printer size={15} /> Print / PDF
          </button>
        </div>
        {!hasContent && (
          <p className={styles.muted}>
            No findings, warnings, or abstentions in this report — the brief
            will contain the summary, timings, and disclaimer only.
          </p>
        )}
      </div>
    </details>
  );
}
