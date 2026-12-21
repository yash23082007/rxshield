import { ShieldAlert } from "lucide-react";
import styles from "./results.module.css";

interface Props {
  text?: string;
}

export default function DisclaimerBanner({
  text = "Decision-support prototype — not medical advice. Limited checks cannot establish safety. Speak with a pharmacist or clinician before making medication changes.",
}: Props) {
  return (
    <aside className={styles.disclaimer} role="note">
      <ShieldAlert size={18} aria-hidden />
      <p>{text}</p>
    </aside>
  );
}
