import { useEffect, useState } from "react";

const POLL_MS = 3000;
const WAITING = "pending_payment";

// Enquanto o pedido espera o pagamento, pergunta o status de tempos em tempos
// e também na volta do app do banco (quando a aba fica visível de novo).
export function useOrderStatus(storeSlug, orderId, initialStatus) {
  const [status, setStatus] = useState(initialStatus);
  const isWaiting = status === WAITING;

  useEffect(() => {
    if (!isWaiting) return undefined;

    let controller = null;
    async function check() {
      controller?.abort();
      controller = new AbortController();
      try {
        const response = await fetch(
          `/api/v1/stores/${storeSlug}/orders/${orderId}`,
          { signal: controller.signal },
        );
        if (!response.ok) return;
        const body = await response.json();
        setStatus(body.status);
      } catch {
        // Falha de rede: tenta de novo na próxima volta.
      }
    }
    function checkWhenVisible() {
      if (document.visibilityState === "visible") check();
    }

    const timer = setInterval(check, POLL_MS);
    document.addEventListener("visibilitychange", checkWhenVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", checkWhenVisible);
      controller?.abort();
    };
  }, [storeSlug, orderId, isWaiting]);

  return status;
}
