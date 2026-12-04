const EXPIRY_PATTERN = /^\d{4}-(\d{2})-(\d{2}) (\d{2}):(\d{2})/;

// O Asaas manda o vencimento no horário de Brasília ("2026-12-04 23:59:59").
export function formatPixExpiry(expiresAt) {
  const match = EXPIRY_PATTERN.exec(expiresAt ?? "");
  if (!match) return null;
  const [, month, day, hour, minute] = match;
  return `${day}/${month} às ${hour}:${minute}`;
}
