import { elapsedLabel, nextStep } from "lib/board.js";
import styles from "./board.module.css";

function optionLabel({ group_name, option_name, quantity }) {
  const name = quantity > 1 ? `${quantity}× ${option_name}` : option_name;
  return `${group_name}: ${name}`;
}

function formatPhone(digits) {
  const local = digits.slice(2);
  const split = local.length - 4;
  return `(${digits.slice(0, 2)}) ${local.slice(0, split)}-${local.slice(split)}`;
}

export default function OrderCard({ order, now, busy, onAdvance }) {
  const step = nextStep(order);
  const isDelivery = order.fulfillment === "delivery";
  const showAddress = isDelivery && order.status !== "paid";

  return (
    <article className={styles.card} aria-labelledby={`pedido-${order.id}`}>
      <header className={styles.cardHead}>
        <h3 id={`pedido-${order.id}`} className={styles.number}>
          #{order.number}
        </h3>
        <span className={styles.elapsed}>
          {elapsedLabel(order.paid_at, now)}
        </span>
      </header>

      <p className={styles.customer}>{order.customer_name}</p>
      <p className={isDelivery ? styles.tagDelivery : styles.tagPickup}>
        {isDelivery ? `Entrega · ${order.delivery_zone_name}` : "Retirada"}
      </p>

      <ul className={styles.items}>
        {order.items.map((item, index) => (
          <li key={index} className={styles.item}>
            <p className={styles.itemName}>
              <span className={styles.quantity}>{item.quantity}×</span>{" "}
              {item.product_name}
            </p>
            {item.options.length > 0 && (
              <ul className={styles.options}>
                {item.options.map((option, optionIndex) => (
                  <li key={optionIndex}>{optionLabel(option)}</li>
                ))}
              </ul>
            )}
            {item.note && <p className={styles.note}>Obs.: {item.note}</p>}
          </li>
        ))}
      </ul>

      {showAddress && (
        <div className={styles.address}>
          <p>{order.delivery_address}</p>
          <a href={`tel:+55${order.customer_phone}`}>
            {formatPhone(order.customer_phone)}
          </a>
        </div>
      )}

      {step && (
        <button
          type="button"
          className={styles.advance}
          disabled={busy}
          onClick={() => onAdvance(order, step.status)}
        >
          {busy ? "Salvando…" : step.label}
        </button>
      )}
    </article>
  );
}
