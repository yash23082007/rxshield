import { Activity, ChevronDown, ExternalLink } from "lucide-react";
import type { Report } from "../lib/api";
import styles from "./results.module.css";

export default function PipelineTrace({ report }: { report: Report }) {
  const { timings, normalized, labels } = report;
  const stages = [
    ["Extraction", timings.extraction_ms],
    ["RxNorm", timings.rxnorm_ms],
    ["openFDA", timings.openfda_ms],
    ["Rules engine", timings.rules_ms],
  ] as const;
  return (
    <details className={styles.trace}>
      <summary>
        <Activity size={19} aria-hidden /> Pipeline trace
        <span>{timings.total_ms.toLocaleString()} ms</span>
        <ChevronDown size={18} aria-hidden />
      </summary>
      <dl className={styles.stages}>
        {stages.map(([stage, value]) => (
          <div key={stage}><dt>{stage}</dt><dd>{value.toLocaleString()} ms</dd></div>
        ))}
      </dl>
      {normalized.map((product, i) => (
        <div key={i} className={styles.match}>
          <div>
            <strong>{product.medication.name}</strong>
            <small>{product.rxcui ? `RxCUI ${product.rxcui}` : product.source.replaceAll("_", " ")}</small>
          </div>
          <div>
            {product.ingredients.map((drug) => (
              <div key={drug}>
                {drug}
                {product.ingredient_rxcuis[drug] && <small>RxCUI {product.ingredient_rxcuis[drug]}</small>}
              </div>
            ))}
            {!product.ingredients.length && "Unresolved"}
          </div>
        </div>
      ))}
      {Object.entries(labels).map(([drug, sections]) => sections.length > 0 && (
        <details className={styles.evidence} key={drug}>
          <summary><ChevronDown size={16} /> {drug} · {sections[0].source === "snapshot" ? "Saved label" : "openFDA label"}</summary>
          {sections.map((entry) => (
            <figure key={entry.section}>
              <figcaption>{entry.section.replaceAll("_", " ")}</figcaption>
              <blockquote>{entry.quote}</blockquote>
            </figure>
          ))}
          <a href={sections[0].source_url} target="_blank" rel="noreferrer">
            {sections[0].label_name} <ExternalLink size={13} />
          </a>
        </details>
      ))}
    </details>
  );
}
