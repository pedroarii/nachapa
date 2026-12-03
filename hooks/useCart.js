import { useEffect, useMemo, useState } from "react";
import {
  addToCart,
  cartLines,
  cartSummary,
  indexProducts,
  parseStoredCart,
  setLineQuantity,
} from "lib/cart.js";

function storageKey(storeSlug) {
  return `nachapa:sacola:${storeSlug}`;
}

// A sacola fica no navegador do cliente; se o armazenamento estiver bloqueado,
// ela continua funcionando só enquanto a página estiver aberta.
function readStored(storeSlug) {
  try {
    return parseStoredCart(window.localStorage.getItem(storageKey(storeSlug)));
  } catch {
    return [];
  }
}

function writeStored(storeSlug, cart) {
  try {
    window.localStorage.setItem(storageKey(storeSlug), JSON.stringify(cart));
  } catch {
    // Sem armazenamento (aba anônima, cota cheia): a sacola segue só em memória.
  }
}

export function useCart(storeSlug, categories) {
  const [cart, setCart] = useState([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const products = useMemo(() => indexProducts(categories), [categories]);

  useEffect(() => {
    setCart(readStored(storeSlug));
    setIsLoaded(true);
  }, [storeSlug]);

  useEffect(() => {
    if (isLoaded) writeStored(storeSlug, cart);
  }, [storeSlug, cart, isLoaded]);

  const lines = useMemo(() => cartLines(cart, products), [cart, products]);

  return {
    lines,
    summary: cartSummary(lines),
    add: (product, item) =>
      setCart((current) => addToCart(current, product, item)),
    setQuantity: (key, quantity) =>
      setCart((current) => setLineQuantity(current, key, quantity)),
    clear: () => setCart([]),
  };
}
