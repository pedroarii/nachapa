import { useCallback, useEffect, useState } from "react";

const POLL_MS = 5000;
const URL = "/api/v1/painel/orders";

// Pedidos do painel, atualizados de tempos em tempos e logo depois de cada
// mudança de etapa. Sessão vencida leva de volta ao login.
export function useBoard(initialOrders) {
  const [orders, setOrders] = useState(initialOrders);
  const [notice, setNotice] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(URL);
      if (response.status === 401) {
        window.location.assign("/painel/entrar");
        return;
      }
      if (!response.ok) return;
      const body = await response.json();
      setOrders(body.orders);
    } catch {
      // Sem internet por um instante: tenta de novo na próxima volta.
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(refresh, POLL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  async function advance(order, status) {
    setBusyId(order.id);
    setNotice(null);
    try {
      const response = await fetch(`${URL}/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setNotice(body.error ?? "Não foi possível atualizar o pedido.");
      }
    } catch {
      setNotice("Sem conexão. Tente de novo.");
    } finally {
      await refresh();
      setBusyId(null);
    }
  }

  return { orders, notice, busyId, advance };
}
