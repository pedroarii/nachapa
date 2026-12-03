import { normalizeNeighborhood } from "lib/neighborhood.js";

describe("normalizeNeighborhood", () => {
  test.each([
    ["Setor Bueno", "setor bueno"],
    ["  SETOR   BUENO ", "setor bueno"],
    ["Jardim América", "jardim america"],
    ["Conceição", "conceicao"],
    ["St. Bueno", "setor bueno"],
    ["St Bueno", "setor bueno"],
    ["Jd. América", "jardim america"],
    ["Jd America", "jardim america"],
    ["Vl. Nova", "vila nova"],
    ["Pq. Amazônia", "parque amazonia"],
    ["Res. Eldorado", "residencial eldorado"],
    ["Cj. Vera Cruz", "conjunto vera cruz"],
    ["Setor Leste-Universitário", "setor leste universitario"],
  ])("normalizes %p to %p", (name, expected) => {
    expect(normalizeNeighborhood(name)).toBe(expected);
  });

  test("only expands abbreviations at the start of a word", () => {
    expect(normalizeNeighborhood("Setor Stella")).toBe("setor stella");
  });

  test.each([null, undefined, 42, "   "])("returns empty for %p", (value) => {
    expect(normalizeNeighborhood(value)).toBe("");
  });
});
