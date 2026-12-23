import type { Report } from "./api";

function evidenceLines(report: Report): string[] {
  const lines: string[] = [];
  for (const f of report.findings) {
    lines.push(`### ${f.severity} — ${f.title}`);
    lines.push(`- Kind: ${f.kind}`);
    lines.push(`- Medications: ${f.medications.join(", ")}`);
    lines.push(`- Ingredients: ${f.ingredients.join(", ")}`);
    lines.push(`- Mechanism: ${f.mechanism}`);
    lines.push(`- Action: ${f.action}`);
    if (f.source_url) lines.push(`- Rule reference: ${f.source_url}`);
    for (const e of f.evidence) {
      lines.push(`- openFDA excerpt (${e.label_name} · ${e.section}): "${e.quote}"`);
      lines.push(`  Source: ${e.source_url}`);
    }
    lines.push("");
  }
  return lines;
}

export function briefMarkdown(report: Report): string {
  const out: string[] = [];
  out.push("# RxShield — Pharmacist Safety Brief");
  out.push("");
  out.push(`Generated: ${new Date().toISOString()}`);
  out.push(`Status: ${report.status}`);
  out.push(`Pipeline: extraction ${report.timings.extraction_ms}ms · RxNorm ${report.timings.rxnorm_ms}ms · openFDA ${report.timings.openfda_ms}ms · rules ${report.timings.rules_ms}ms · total ${report.timings.total_ms}ms`);
  out.push("");
  out.push("## Summary");
  out.push(report.summary.en);
  out.push("");
  if (report.findings.length) {
    out.push("## Safety findings");
    out.push(...evidenceLines(report));
  } else {
    out.push("## Safety findings");
    out.push("No matches in the limited rule set. Other risks may exist.");
    out.push("");
  }
  if (report.uncertain.length) {
    out.push("## Abstained entries (confidence gate < 0.75)");
    for (const name of report.uncertain) out.push(`- ${name} — held for manual confirmation`);
    out.push("");
  }
  const norm = report.normalized.filter((n) => n.rxcui || n.ingredients.length);
  if (norm.length) {
    out.push("## Normalized ingredients (RxNorm)");
    for (const n of norm) {
      const rxcui = n.rxcui ? `RxCUI ${n.rxcui}` : n.source.replaceAll("_", " ");
      const ings = n.ingredients
        .map((i) => (n.ingredient_rxcuis[i] ? `${i} (RxCUI ${n.ingredient_rxcuis[i]})` : i))
        .join(", ");
      out.push(`- ${n.medication.name} — ${rxcui}${ings ? ` — ${ings}` : ""}`);
    }
    out.push("");
  }
  if (report.warnings.length) {
    out.push("## Warnings");
    for (const w of report.warnings) out.push(`- ${w}`);
    out.push("");
  }
  out.push("## Disclaimer");
  out.push(report.disclaimer);
  return out.join("\n");
}

export function briefJson(report: Report): string {
  return JSON.stringify(
    {
      generated_at: new Date().toISOString(),
      status: report.status,
      summary: report.summary,
      findings: report.findings,
      uncertain: report.uncertain,
      warnings: report.warnings,
      normalized: report.normalized,
      timings: report.timings,
      disclaimer: report.disclaimer,
    },
    null,
    2,
  );
}
