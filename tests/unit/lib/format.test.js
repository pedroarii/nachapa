import { formatPrice } from "lib/format.js";

// O Intl separa "R$" do valor com espaço não separável.
const normalize = (text) => text.replace(/\s/g, " ");

describe("formatPrice", () => {
  test.each([
    [1900, "R$ 19,00"],
    [550, "R$ 5,50"],
    [0, "R$ 0,00"],
    [150050, "R$ 1.500,50"],
  ])("formats %p cents as %p", (cents, expected) => {
    expect(normalize(formatPrice(cents))).toBe(expected);
  });
});
