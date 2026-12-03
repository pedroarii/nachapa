import { formatPrice } from "lib/format.js";
import { optionLabels } from "lib/cart.js";
import { MAX_QUANTITY } from "lib/item.js";
import Sheet from "./Sheet.js";
import Stepper from "./Stepper.js";
import styles from "./sheet.module.css";

export default function CartSheet({ cart, onCheckout, onClose }) {
  const { lines, summary } = cart;

  const footer = (
    <>
      <button
        type="button"
        className={styles.add}
        disabled={lines.length === 0}
        onClick={onCheckout}
      >
        <span>Finalizar pedido</span>
        <span>{formatPrice(summary.totalCents)}</span>
      </button>
    </>
  );

  return (
    <Sheet labelledBy="sacola-titulo" onClose={onClose} footer={footer}>
      <h2 id="sacola-titulo" className={styles.name}>
        Sua sacola
      </h2>

      {lines.length === 0 ? (
        <p className={styles.emptyCart}>
          Sua sacola está vazia. Escolha um lanche no cardápio.
        </p>
      ) : (
        <ul className={styles.lines}>
          {lines.map((line) => {
            const labels = optionLabels(line.product, line.selection);
            return (
              <li key={line.key} className={styles.line}>
                <div className={styles.lineText}>
                  <p className={styles.lineName}>{line.product.name}</p>
                  {labels.length > 0 && (
                    <p className={styles.lineDetail}>{labels.join(", ")}</p>
                  )}
                  {line.note && (
                    <p className={styles.lineDetail}>Obs.: {line.note}</p>
                  )}
                  <p className={styles.linePrice}>
                    {formatPrice(line.totalCents)}
                  </p>
                </div>
                <Stepper
                  label={line.product.name}
                  value={line.quantity}
                  canDecrease
                  canIncrease={line.quantity < MAX_QUANTITY}
                  onDecrease={() =>
                    cart.setQuantity(line.key, line.quantity - 1)
                  }
                  onIncrease={() =>
                    cart.setQuantity(line.key, line.quantity + 1)
                  }
                />
              </li>
            );
          })}
        </ul>
      )}

      <p className={styles.cartTotal}>
        <span>Total</span>
        <span>{formatPrice(summary.totalCents)}</span>
      </p>
    </Sheet>
  );
}
