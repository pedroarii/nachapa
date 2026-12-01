import styles from "./menu.module.css";

export default function MenuHeader({ store, orderingEnabled }) {
  return (
    <header className={styles.header}>
      <div className={styles.cover} aria-hidden="true" />
      <div className={styles.storeInfo}>
        <img
          className={styles.logo}
          src={`/stores/${store.slug}/logo.webp`}
          alt={`Logo ${store.name}`}
          width={200}
          height={200}
          fetchPriority="high"
        />
        <div className={styles.storeText}>
          <h1 className={styles.storeName}>{store.name}</h1>
          <p className={styles.storeMeta}>Entrega e retirada no balcão</p>
        </div>
      </div>
      {!orderingEnabled && (
        <p className={styles.notice}>
          Pedido pelo site chegando em breve. Por enquanto, confira o cardápio.
        </p>
      )}
    </header>
  );
}
