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

// Palavras que só dizem o tipo do loteamento. Os Correios e o dono da loja nem
// sempre usam as mesmas ("Conjunto Residencial Aruanã I" e "Aruana 1"), então a
// chave de comparação fica só com o que identifica o bairro.
const TYPE_WORDS = new Set([
  "conjunto",
  "residencial",
  "condominio",
  "loteamento",
  "jardim",
  "parque",
  "park",
  "setor",
  "vila",
]);

const ROMAN_NUMERALS = {
  i: "1",
  ii: "2",
  iii: "3",
  iv: "4",
  v: "5",
  vi: "6",
  vii: "7",
  viii: "8",
  ix: "9",
  x: "10",
};

export function neighborhoodKey(name) {
  const words = normalizeNeighborhood(name).split(" ").filter(Boolean);
  const meaningful = words.filter((word) => !TYPE_WORDS.has(word));
  if (meaningful.length === 0) return words.join(" ");

  return meaningful.map((word) => ROMAN_NUMERALS[word] ?? word).join(" ");
}
