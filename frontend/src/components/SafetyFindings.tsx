import { ChevronDown, CircleAlert, ExternalLink, Info } from "lucide-react";
import type { Report } from "../lib/api";
import styles from "./results.module.css";

export default function SafetyFindings({ report }: { report: Report }) {
  if (!report.findings.length) {
    if (report.status === "needs_review") return null;
    return (
      <section className={styles.panel}>
        <h3 className={styles.heading}><Info size={20} /> No matches in the rules checked</h3>
        <p className={styles.muted}>Other risks may exist. Ask a pharmacist to review your list.</p>
      </section>
    );
  }

  return (
    <section aria-label="Safety findings" className={styles.findings}>
      {report.findings.map((item, index) => (
        <article key={item.title} className={styles.finding} data-priority={item.severity}>
          <div className={styles.priority}>
            <CircleAlert size={17} aria-hidden />{item.severity} priority
            <span>{item.kind.replaceAll("_", " ")}</span>
          </div>
          <h3>{item.title}</h3>
          <p className={styles.products}>{item.medications.join(" · ")}</p>
          <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold text-teal-800">
            {item.ingredients.map((ingredient) => {
              const id = report.normalized.find((med) => med.ingredient_rxcuis[ingredient])
                ?.ingredient_rxcuis[ingredient];
              return id && <span key={ingredient}>{ingredient} · RxCUI {id}</span>;
            })}
          </div>
          <p>{item.mechanism}</p>
          <p className={styles.action}>{item.action}</p>
          {item.evidence.length > 0 && (
            <details className={styles.evidence} open={index === 0}>
              <summary><ChevronDown size={16} /> openFDA label evidence</summary>
              {item.evidence.map((entry, i) => (
                <figure key={i}>
                  <blockquote>{entry.quote}</blockquote>
                  <figcaption>
                    <a href={entry.source_url} target="_blank" rel="noreferrer">
                      {entry.source === "snapshot" ? "Saved excerpt · " : ""}
                      {entry.label_name} · {entry.section.replaceAll("_", " ")} <ExternalLink size={13} />
                    </a>
                  </figcaption>
                </figure>
              ))}
            </details>
          )}
          {item.source_url && (
            <a className={styles.rule} href={item.source_url} target="_blank" rel="noreferrer">
              Rule reference <ExternalLink size={13} />
            </a>
          )}
        </article>
      ))}
    </section>
  );
}
