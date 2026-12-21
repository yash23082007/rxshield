import styles from "./MedicineArt.module.css";

export default function MedicineArt() {
  return (
    <div className={styles.scene} aria-hidden="true">
      <div className={styles.blister}>
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} className={styles.dome} />
        ))}
      </div>
      <div className={styles.capsule} />
      <div className={styles.smallCapsule} />
      <div className={styles.tablet} />
    </div>
  );
}
