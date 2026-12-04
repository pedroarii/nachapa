import { useEffect, useState } from "react";

const PIX_ERROR = "Não foi possível gerar o PIX agora. Tente de novo.";

// Pede o PIX do pedido assim que ele é criado; `retry` pede de novo. O servidor
// reaproveita a mesma cobrança, então repetir não cobra duas vezes.
export function usePix(storeSlug, orderId) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });

    fetch(`/api/v1/stores/${storeSlug}/orders/${orderId}/pix`, {
      method: "POST",
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error ?? PIX_ERROR);
        setState({ status: "ready", pix: body });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setState({ status: "error", error: error.message || PIX_ERROR });
      });

    return () => controller.abort();
  }, [storeSlug, orderId, attempt]);

  return { ...state, retry: () => setAttempt((current) => current + 1) };
}
