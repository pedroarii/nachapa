import { formatCpf, normalizeCpf } from "lib/cpf.js";

describe("normalizeCpf", () => {
  test.each([
    ["529.982.247-25", "52998224725"],
    ["52998224725", "52998224725"],
    [" 111.444.777-35 ", "11144477735"],
  ])("accepts %p as %p", (input, expected) => {
    expect(normalizeCpf(input)).toBe(expected);
  });

  test.each([
    ["529.982.247-24", "wrong check digit"],
    ["529.982.247-52", "swapped check digits"],
    ["111.111.111-11", "all digits equal"],
    ["00000000000", "all zeros"],
    ["5299822472", "10 digits"],
    ["529982247250", "12 digits"],
    ["abc", "letters"],
    ["", "empty"],
  ])("rejects %p (%s)", (input) => {
    expect(normalizeCpf(input)).toBeNull();
  });

  test.each([null, undefined, 52998224725])("rejects %p", (input) => {
    expect(normalizeCpf(input)).toBeNull();
  });
});

describe("formatCpf", () => {
  test("adds the dots and the dash as the customer types", () => {
    expect(formatCpf("529")).toBe("529");
    expect(formatCpf("5299")).toBe("529.9");
    expect(formatCpf("5299822")).toBe("529.982.2");
    expect(formatCpf("5299822472")).toBe("529.982.247-2");
    expect(formatCpf("529.982.247-25999")).toBe("529.982.247-25");
  });
});
