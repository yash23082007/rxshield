import type { Medication } from "../lib/api";
import styles from "./results.module.css";

export const CONFIDENCE_THRESHOLD = 0.75;

const FIELD_LABELS: Record<string, string> = {
  name: "Name",
  dosage: "Dose",
  frequency: "Schedule",
};

function fieldScores(med: Medication): Record<string, number> {
  const scores: Record<string, number> = { name: med.confidence ?? 1 };
  for (const [field, value] of Object.entries(med.field_confidence ?? {})) {
    if (value !== undefined) scores[field] = value;
  }
  return scores;
}

export function isUncertain(med: Medication): boolean {
  const scores = Object.values(fieldScores(med));
  const score = Math.min(med.confidence ?? 1, ...scores);
  return !med.confirmed && score < CONFIDENCE_THRESHOLD;
}

interface Props {
  medications: Medication[];
  onChange: (medications: Medication[]) => void;
}

export default function ConfidenceGate({ medications, onChange }: Props) {
  const flagged = medications
    .map((med, index) => ({ med, index }))
    .filter(({ med }) => med.name.trim() && isUncertain(med));

  if (!flagged.length) return null;

  function update(index: number, patch: Partial<Medication>) {
    onChange(
      medications.map((med, i) => (i === index ? { ...med, ...patch } : med)),
    );
  }

  function confirm(index: number) {
    update(index, { confirmed: true });
  }

  return (
    <section className={styles.gate} aria-label="Low confidence review">
      <h3 className={styles.gateHeading}>
        Low-confidence entries need your confirmation
      </h3>
      <p className={styles.muted}>
        The gate abstains whenever the weakest signal falls below{" "}
        {Math.round(CONFIDENCE_THRESHOLD * 100)}% — a wrong drug name is worse
        than no answer. Each entry below shows exactly which field triggered the
        hold. Confirm or correct it, then re-run the check.
      </p>
      <ul className={styles.gateList}>
        {flagged.map(({ med, index }) => {
          const scores = fieldScores(med);
          const overall = Math.min(med.confidence ?? 1, ...Object.values(scores));
          const weakest = Object.entries(scores).sort((a, b) => a[1] - b[1])[0];
          return (
            <li key={index} className={styles.gateItem}>
              <div className={styles.gateItemMain}>
                <label className={styles.gateLabel}>
                  Name
                  <input
                    className={styles.input}
                    value={med.name}
                    onChange={(e) =>
                      update(index, {
                        name: e.target.value,
                        confidence: Math.max(med.confidence ?? 1, 0.9),
                      })
                    }
                  />
                </label>
                <div className={styles.scoreBlock}>
                  <span className={styles.score}>
                    {Math.round(overall * 100)}% overall — held by{" "}
                    {FIELD_LABELS[weakest?.[0] ?? "name"] ?? weakest?.[0]} at{" "}
                    {Math.round((weakest?.[1] ?? 0) * 100)}%
                  </span>
                  <div className={styles.scoreBars}>
                    {Object.entries(scores).map(([field, value]) => (
                      <div key={field} className={styles.scoreBarRow}>
                        <span>{FIELD_LABELS[field] ?? field}</span>
                        <span className={styles.scoreBarTrack}>
                          <span
                            className={styles.scoreBarFill}
                            data-low={value < CONFIDENCE_THRESHOLD}
                            style={{ width: `${Math.round(value * 100)}%` }}
                          />
                        </span>
                        <span className={styles.scoreBarValue}>
                          {Math.round(value * 100)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className={styles.confirmButton}
                onClick={() => confirm(index)}
              >
                Confirm as read
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
