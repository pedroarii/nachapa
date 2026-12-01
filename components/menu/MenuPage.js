import Head from "next/head";
import CategoryNav, { sectionId } from "./CategoryNav.js";
import MenuHeader from "./MenuHeader.js";
import ProductCard from "./ProductCard.js";
import styles from "./menu.module.css";

const EAGER_IMAGES = 2;

export default function MenuPage({ store, categories }) {
  const visibleCategories = categories.filter(
    (category) => category.products.length > 0,
  );

  return (
    <>
      <Head>
        <title>{`${store.name} | Cardápio`}</title>
        <meta
          name="description"
          content={`Cardápio do ${store.name}: sanduíches, batatas, bebidas e sobremesas.`}
        />
        <meta name="theme-color" content="#9b0a0a" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <MenuHeader store={store} />

      {visibleCategories.length === 0 ? (
        <main className={styles.empty}>
          <p>O cardápio está sendo preparado. Volta daqui a pouco!</p>
        </main>
      ) : (
        <>
          <CategoryNav categories={visibleCategories} />
          <main className={styles.main}>
            {visibleCategories.map((category, categoryIndex) => (
              <section
                key={category.id}
                id={sectionId(category)}
                className={styles.section}
                aria-labelledby={`${sectionId(category)}-titulo`}
              >
                <div className={styles.sectionHead}>
                  <h2
                    id={`${sectionId(category)}-titulo`}
                    className={styles.sectionTitle}
                  >
                    {category.name}
                  </h2>
                  <span className={styles.count}>
                    {category.products.length}{" "}
                    {category.products.length === 1 ? "item" : "itens"}
                  </span>
                </div>
                <div className={styles.grid}>
                  {category.products.map((product, productIndex) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      eager={categoryIndex === 0 && productIndex < EAGER_IMAGES}
                    />
                  ))}
                </div>
              </section>
            ))}
          </main>
        </>
      )}

      <footer className={styles.footer}>
        <p className={styles.footerName}>{store.name}</p>
      </footer>
    </>
  );
}
