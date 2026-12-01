import styles from "./sheet.module.css";

export default function Stepper({
  label,
  value,
  canDecrease,
  canIncrease,
  onDecrease,
  onIncrease,
}) {
  return (
    <div className={styles.stepper} role="group" aria-label={label}>
      <button
        type="button"
        className={styles.stepperButton}
        onClick={onDecrease}
        disabled={!canDecrease}
        aria-label={`Tirar ${label}`}
      >
        −
      </button>
      <output className={styles.stepperValue} aria-live="polite">
        {value}
      </output>
      <button
        type="button"
        className={styles.stepperButton}
        onClick={onIncrease}
        disabled={!canIncrease}
        aria-label={`Adicionar ${label}`}
      >
        +
      </button>
    </div>
  );
}
