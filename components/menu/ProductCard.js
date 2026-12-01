import { formatPrice } from "lib/format.js";
import styles from "./menu.module.css";

function initials(name) {
  return name
    .split(/[\s-]+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

export default function ProductCard({ product, eager, onOpen }) {
  return (
    <article className={styles.card}>
      <div className={styles.cardBody}>
        <h3 className={styles.productName}>
          <button
            type="button"
            className={styles.cardButton}
            onClick={() => onOpen(product)}
          >
            {product.name}
          </button>
        </h3>
        {product.description && (
          <p className={styles.description}>{product.description}</p>
        )}
        <div className={styles.cardFooter}>
          <span className={styles.price}>
            {formatPrice(product.price_cents)}
          </span>
          {product.pickup_only && (
            <span className={`${styles.tag} ${styles.tagAlert}`}>
              Só no balcão
            </span>
          )}
        </div>
      </div>
      {product.image_url ? (
        <img
          className={styles.photo}
          src={product.image_url}
          alt=""
          width={200}
          height={200}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
        />
      ) : (
        <div
          className={`${styles.photo} ${styles.photoEmpty}`}
          aria-hidden="true"
        >
          {initials(product.name)}
        </div>
      )}
    </article>
  );
}
