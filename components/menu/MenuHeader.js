import styles from "./menu.module.css";

export default function MenuHeader({ store }) {
  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <img
          className={styles.logo}
          src={`/stores/${store.slug}/logo.webp`}
          alt={`Logo ${store.name}`}
          width={200}
          height={200}
          fetchPriority="high"
        />
        <div>
          <h1 className={styles.storeName}>{store.name}</h1>
          <p className={styles.tagline}>
            Lanche grande, na chapa, pra quem come de verdade.
          </p>
        </div>
      </div>
      <p className={styles.notice}>
        Pedido pelo site chegando em breve. Por enquanto, confira o cardápio.
      </p>
    </header>
  );
}
