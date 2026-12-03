import { neighborhoodKey, normalizeNeighborhood } from "lib/neighborhood.js";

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

describe("neighborhoodKey", () => {
  test.each([
    ["Conjunto Riviera", "riviera"],
    ["Residencial Sonho Verde", "sonho verde"],
    ["Conjunto Residencial Aruanã I", "aruana 1"],
    ["Aruana 1", "aruana 1"],
    ["Conjunto Residencial Aruanã III", "aruana 3"],
    ["Park Lozandes", "lozandes"],
    ["Lozandes Park", "lozandes"],
    ["Residencial Vale do Araguaia", "vale do araguaia"],
    ["Jd. Goiás", "goias"],
    ["Vila Morais", "morais"],
    ["Condomínio Residencial Santa Maria I", "santa maria 1"],
    ["Loteamento Água Branca", "agua branca"],
    ["Setor Bueno", "bueno"],
  ])("reduces %p to %p", (name, expected) => {
    expect(neighborhoodKey(name)).toBe(expected);
  });

  test("keeps neighborhoods that differ beyond the type apart", () => {
    expect(neighborhoodKey("Vila Santa Maria - Conjunto Caiçara")).not.toBe(
      neighborhoodKey("Parque Santa Maria"),
    );
    expect(neighborhoodKey("Conjunto Morada Nova")).not.toBe(
      neighborhoodKey("Nova Morada"),
    );
  });

  test("keeps the type word when it is the whole name", () => {
    expect(neighborhoodKey("Setor Central")).toBe("central");
    expect(neighborhoodKey("Jardim")).toBe("jardim");
  });

  test.each([null, undefined, "   "])("returns empty for %p", (value) => {
    expect(neighborhoodKey(value)).toBe("");
  });
});
