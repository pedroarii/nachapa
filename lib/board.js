// Etapas do pedido no Painel da Chapa. Cada pedido anda uma etapa por vez;
// retirada termina no balcão, entrega passa pelo motoboy.
const STEPS = {
  paid: () => ({ status: "preparing", label: "Começar" }),
  preparing: () => ({ status: "ready", label: "Pronto" }),
  ready: ({ fulfillment }) =>
    fulfillment === "delivery"
      ? { status: "out_for_delivery", label: "Saiu para entrega" }
      : { status: "completed", label: "Entregue no balcão" },
  out_for_delivery: () => ({ status: "completed", label: "Entregue" }),
};

export const BOARD_STATUSES = Object.keys(STEPS);

const COLUMNS = [
  { status: "paid", title: "Novos" },
  { status: "preparing", title: "Na chapa" },
  { status: "ready", title: "Prontos" },
  { status: "out_for_delivery", title: "Saiu para entrega" },
];

export function nextStep(order) {
  return STEPS[order.status]?.(order) ?? null;
}

export function columnsFor(orders) {
  return COLUMNS.map((column) => ({
    ...column,
    orders: orders.filter((order) => order.status === column.status),
  }));
}

export function elapsedLabel(since, now = new Date()) {
  const minutes = Math.floor((now - new Date(since)) / 60_000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}
