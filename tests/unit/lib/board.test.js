import { columnsFor, elapsedLabel, nextStep } from "lib/board.js";

describe("nextStep", () => {
  test.each([
    ["paid", "pickup", { status: "preparing", label: "Começar" }],
    ["preparing", "delivery", { status: "ready", label: "Pronto" }],
    [
      "ready",
      "delivery",
      { status: "out_for_delivery", label: "Saiu para entrega" },
    ],
    ["ready", "pickup", { status: "completed", label: "Entregue no balcão" }],
    [
      "out_for_delivery",
      "delivery",
      { status: "completed", label: "Entregue" },
    ],
  ])("%s (%s) goes to the next step", (status, fulfillment, step) => {
    expect(nextStep({ status, fulfillment })).toEqual(step);
  });

  test.each(["pending_payment", "completed", "canceled"])(
    "%s has no next step on the board",
    (status) => {
      expect(nextStep({ status, fulfillment: "pickup" })).toBeNull();
    },
  );
});

describe("columnsFor", () => {
  test("puts each order in its column, keeping the order it came in", () => {
    const orders = [
      { id: "a", status: "paid" },
      { id: "b", status: "preparing" },
      { id: "c", status: "paid" },
      { id: "d", status: "out_for_delivery" },
    ];

    expect(
      columnsFor(orders).map(({ title, orders: list }) => [
        title,
        list.map(({ id }) => id),
      ]),
    ).toEqual([
      ["Novos", ["a", "c"]],
      ["Na chapa", ["b"]],
      ["Prontos", []],
      ["Saiu para entrega", ["d"]],
    ]);
  });
});

describe("elapsedLabel", () => {
  const now = new Date("2026-12-04T12:00:00Z");

  test.each([
    ["2026-12-04T11:59:40Z", "agora"],
    ["2026-12-04T11:59:00Z", "1 min"],
    ["2026-12-04T11:35:00Z", "25 min"],
    ["2026-12-04T10:50:00Z", "1 h 10 min"],
    ["2026-12-04T10:00:00Z", "2 h"],
  ])("since %s is %s", (since, label) => {
    expect(elapsedLabel(since, now)).toBe(label);
  });
});
