import { useEffect, useState } from "react";
import { isCompleteCep } from "lib/checkout.js";

const IDLE = { status: "idle", quote: null, error: null };

// Consulta a taxa assim que o CEP fica completo. Se o cliente mudar o CEP no
// meio, a resposta antiga é descartada.
export function useDeliveryQuote(storeSlug, cep) {
  const [state, setState] = useState(IDLE);
  const isComplete = isCompleteCep(cep);
  const digits = cep.replace(/\D/g, "");

  useEffect(() => {
    if (!isComplete) {
      setState(IDLE);
      return undefined;
    }

    const controller = new AbortController();
    setState({ status: "loading", quote: null, error: null });

    fetch(`/api/v1/stores/${storeSlug}/delivery-quote?cep=${digits}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error);
        setState({ status: "ready", quote: body, error: null });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setState({
          status: "error",
          quote: null,
          error: error.message || "Não foi possível consultar o CEP agora.",
        });
      });

    return () => controller.abort();
  }, [storeSlug, digits, isComplete]);

  return state;
}
