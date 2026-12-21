import type { Medication, Report } from "../lib/api";
import styles from "./results.module.css";

export const CONFIDENCE_THRESHOLD = 0.75;

export function isUncertain(med: Medication): boolean {
  const score = Math.min(med.confidence ?? 1, ...Object.values(med.field_confidence ?? {}));
  return !med.confirmed && score < CONFIDENCE_THRESHOLD;
}

interface Props {
  medications: Medication[];
  onChange: (medications: Medication[]) => void;
}

export default function ConfidenceGate({ medications, onChange }: Props) {
  const flagged = medications
    .map((med, index) => ({ med, index }))
    .filter(({ med }) => isUncertain(med));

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
        Extraction confidence below {Math.round(CONFIDENCE_THRESHOLD * 100)}% is
        held back. Confirm or correct each entry before the check runs — the API
        will abstain until every entry is resolved.
      </p>
      <ul className={styles.gateList}>
        {flagged.map(({ med, index }) => {
          const score = Math.min(
            med.confidence ?? 1,
            ...Object.values(med.field_confidence ?? {}),
          );
          return (
            <li key={index} className={styles.gateItem}>
              <div>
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
                <span className={styles.score}>
                  {Math.round(score * 100)}% confidence
                </span>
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
