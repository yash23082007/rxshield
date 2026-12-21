import { Clock3, Moon, Sun, Sunrise, Sunset } from "lucide-react";
import type { Report, ScheduleEntry } from "../lib/api";
import styles from "./results.module.css";

const periods = [
  ["Morning", Sunrise], ["Afternoon", Sun], ["Evening", Sunset], ["Night", Moon],
] as const;

function Entries({ items }: { items: ScheduleEntry[] }) {
  if (!items.length) return <span className={styles.empty}>—</span>;
  return (
    <ul className={styles.entries}>
      {items.map((item, i) => (
        <li key={i}>
          <strong>{item.name}</strong>
          <span>{[item.dosage, item.frequency].filter(Boolean).join(" · ")}</span>
        </li>
      ))}
    </ul>
  );
}

export default function DailySchedule({ report }: { report: Report }) {
  const { schedule } = report;
  if (!Object.values(schedule).some((items) => items.length)) return null;
  return (
    <section className={styles.panel}>
      <h3 className={styles.heading}><Clock3 size={20} /> Daily schedule</h3>
      <p className={styles.muted}>Only times from your list are shown. Confirm timing and any flagged combinations with a pharmacist.</p>
      <div className={styles.periods}>
        {periods.map(([period, Icon]) => (
          <div key={period}>
            <h4><Icon size={18} aria-hidden /> {period}</h4>
            <Entries items={schedule[period] ?? []} />
          </div>
        ))}
      </div>
      {!!schedule.Unspecified?.length && (
        <div className={styles.unspecified}>
          <h4>Time to confirm</h4>
          <Entries items={schedule.Unspecified} />
        </div>
      )}
    </section>
  );
}
