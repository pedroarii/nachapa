import { useEffect, useRef } from "react";
import styles from "./sheet.module.css";

// Folha modal: sobe de baixo no celular e centraliza no computador.
// Fecha no ×, no Esc ou tocando fora; o pai decide o que fazer em onClose.
export default function Sheet({ labelledBy, onClose, footer, children }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
  }, []);

  function handleBackdropClick(event) {
    if (event.target === dialogRef.current) dialogRef.current.close();
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.sheet}
      aria-labelledby={labelledBy}
      onClose={onClose}
      onClick={handleBackdropClick}
    >
      <div className={styles.panel}>
        <div className={styles.bar}>
          <button
            type="button"
            className={styles.close}
            onClick={() => dialogRef.current.close()}
            aria-label="Fechar"
          >
            ×
          </button>
        </div>
        <div className={styles.scroll}>{children}</div>
        {footer && <footer className={styles.footer}>{footer}</footer>}
      </div>
    </dialog>
  );
}
