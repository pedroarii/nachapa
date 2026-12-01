// Deixa nomes de bairro comparáveis: sem acento, minúsculo e com as abreviações
// comuns dos Correios por extenso ("St. Bueno" e "Setor Bueno" viram o mesmo).
const ABBREVIATIONS = {
  st: "setor",
  jd: "jardim",
  vl: "vila",
  pq: "parque",
  res: "residencial",
  cj: "conjunto",
};

export function normalizeNeighborhood(name) {
  if (typeof name !== "string") return "";

  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((word) => ABBREVIATIONS[word] ?? word)
    .join(" ");
}
