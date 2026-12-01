import { formatPrice } from "lib/format.js";
import styles from "./menu.module.css";

export default function CartBar({ summary, onOpen }) {
  const items = `${summary.count} ${summary.count === 1 ? "item" : "itens"}`;

  return (
    <div className={styles.cartBar}>
      <button type="button" className={styles.cartButton} onClick={onOpen}>
        <span className={styles.cartCount}>{items}</span>
        <span>Ver sacola</span>
        <span>{formatPrice(summary.totalCents)}</span>
      </button>
    </div>
  );
}
