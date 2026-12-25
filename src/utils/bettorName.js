/** Clave con la que se comparan los nombres, igual que en el backend: "Kóki.", "KOKI" y "Koki" son el mismo. */
export const nameKey = (name) =>
  String(name ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
