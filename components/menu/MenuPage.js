import Head from "next/head";
import { useState } from "react";
import { useCart } from "hooks/useCart.js";
import CartBar from "./CartBar.js";
import CartSheet from "./CartSheet.js";
import CategoryNav, { sectionId } from "./CategoryNav.js";
import CheckoutSheet from "./CheckoutSheet.js";
import MenuHeader from "./MenuHeader.js";
import ProductCard from "./ProductCard.js";
import ProductSheet from "./ProductSheet.js";
import styles from "./menu.module.css";

const EAGER_IMAGES = 2;

export default function MenuPage({ store, categories, orderingEnabled }) {
  const [openProduct, setOpenProduct] = useState(null);
  // Só uma folha da compra aberta por vez: a sacola ou o checkout.
  const [orderSheet, setOrderSheet] = useState(null);
  const cart = useCart(store.slug, categories);
  const showCart = orderingEnabled && cart.summary.count > 0;

  function handleAdd(product, item) {
    cart.add(product, item);
    setOpenProduct(null);
  }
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
        <meta name="theme-color" content="#b3120f" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <MenuHeader store={store} orderingEnabled={orderingEnabled} />

      {visibleCategories.length === 0 ? (
        <main className={styles.empty}>
          <p>O cardápio está sendo preparado. Volta daqui a pouco!</p>
        </main>
      ) : (
        <>
          <CategoryNav categories={visibleCategories} />
          <main
            className={`${styles.main} ${showCart ? styles.mainWithCart : ""}`}
          >
            {visibleCategories.map((category, categoryIndex) => (
              <section
                key={category.id}
                id={sectionId(category)}
                className={styles.section}
                aria-labelledby={`${sectionId(category)}-titulo`}
              >
                <h2
                  id={`${sectionId(category)}-titulo`}
                  className={styles.sectionTitle}
                >
                  {category.name}
                </h2>
                <div className={styles.grid}>
                  {category.products.map((product, productIndex) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      eager={categoryIndex === 0 && productIndex < EAGER_IMAGES}
                      onOpen={setOpenProduct}
                    />
                  ))}
                </div>
              </section>
            ))}
          </main>
        </>
      )}

      {openProduct && (
        <ProductSheet
          key={openProduct.id}
          product={openProduct}
          onAdd={orderingEnabled ? handleAdd : undefined}
          onClose={() => setOpenProduct(null)}
        />
      )}

      {showCart && (
        <CartBar summary={cart.summary} onOpen={() => setOrderSheet("cart")} />
      )}

      {orderingEnabled && orderSheet === "cart" && (
        <CartSheet
          cart={cart}
          onCheckout={() => setOrderSheet("checkout")}
          onClose={() => setOrderSheet(null)}
        />
      )}

      {orderingEnabled && orderSheet === "checkout" && (
        <CheckoutSheet
          storeSlug={store.slug}
          cart={cart}
          onBack={() => setOrderSheet("cart")}
          onClose={() => setOrderSheet(null)}
        />
      )}

      <footer className={styles.footer}>
        <p className={styles.footerName}>{store.name}</p>
      </footer>
    </>
  );
}
