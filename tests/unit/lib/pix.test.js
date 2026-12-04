import { formatPixExpiry } from "lib/pix.js";

describe("formatPixExpiry", () => {
  test("shows the day and time the PIX stops working", () => {
    expect(formatPixExpiry("2026-12-04 23:59:59")).toBe("04/12 às 23:59");
  });

  test.each([[undefined], [null], [""], ["amanhã"], ["2026-12-04"]])(
    "returns null for %p",
    (value) => {
      expect(formatPixExpiry(value)).toBeNull();
    },
  );
});
