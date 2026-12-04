import { useRef, useState } from "react";
import { usePix } from "hooks/usePix.js";
import { formatPixExpiry } from "lib/pix.js";
import styles from "./pix.module.css";

function CopyCode({ payload }) {
  const fieldRef = useRef(null);
  const [copy, setCopy] = useState("idle");

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(payload);
      setCopy("done");
    } catch {
      // Sem permissão para a área de transferência: deixa o código selecionado.
      fieldRef.current.select();
      setCopy("manual");
    }
  }

  return (
    <div className={styles.copy}>
      <label htmlFor="pix-copia-e-cola" className={styles.copyLabel}>
        PIX copia e cola
      </label>
      <textarea
        ref={fieldRef}
        id="pix-copia-e-cola"
        className={styles.code}
        rows={4}
        readOnly
        value={payload}
        onFocus={(event) => event.target.select()}
      />
      <button
        type="button"
        className={`${styles.copyButton} ${copy === "done" ? styles.copied : ""}`}
        onClick={handleCopy}
      >
        {copy === "done" ? "Copiado!" : "Copiar código"}
      </button>
      {copy === "manual" && (
        <p className={styles.hint} aria-live="polite">
          Código selecionado: é só copiar.
        </p>
      )}
    </div>
  );
}

export function PaymentConfirmed({ number }) {
  return (
    <section className={`${styles.pix} ${styles.paid}`} role="status">
      <h3 className={styles.title}>Pagamento confirmado</h3>
      <p className={styles.steps}>
        O pedido nº {number} já está na fila da chapa.
      </p>
    </section>
  );
}

export default function PixPayment({ storeSlug, orderId }) {
  const pix = usePix(storeSlug, orderId);

  if (pix.status === "loading") {
    return (
      <section className={styles.pix} aria-busy="true">
        <div className={styles.skeleton} aria-hidden="true" />
        <p className={styles.hint} aria-live="polite">
          Gerando o PIX…
        </p>
      </section>
    );
  }

  if (pix.status === "error") {
    return (
      <section className={styles.pix}>
        <p className={styles.error} role="alert">
          {pix.error}
        </p>
        <button type="button" className={styles.retry} onClick={pix.retry}>
          Tentar de novo
        </button>
      </section>
    );
  }

  const expiry = formatPixExpiry(pix.pix.expires_at);
  return (
    <section className={styles.pix} aria-labelledby="pix-titulo">
      <h3 id="pix-titulo" className={styles.title}>
        Pague com PIX
      </h3>
      <p className={styles.steps}>
        No app do seu banco, escolha PIX e leia o QR Code ou cole o código.
      </p>
      <img
        className={styles.qr}
        src={`data:image/png;base64,${pix.pix.encoded_image}`}
        alt="QR Code do PIX"
        width={220}
        height={220}
      />
      <CopyCode payload={pix.pix.payload} />
      {expiry && <p className={styles.expiry}>Pague até {expiry}</p>}
    </section>
  );
}
