import { STORAGE_KEYS } from '@/config/app';

/**
 * El backend no tiene GET /api/rounds/:id: la pantalla de edición recibe la ronda desde la lista.
 * Además de pasarla por el estado del router, se guarda en sessionStorage para que sobreviva a un
 * "recargar" de la pestaña. Si tampoco hay copia (enlace abierto "en frío"), la pantalla vuelve a
 * buscar la ronda en el historial.
 */
const keyOf = (id) => `${STORAGE_KEYS.editRound}.${id}`;

export function stashRound(round) {
  try {
    sessionStorage.setItem(keyOf(round.id), JSON.stringify(round));
  } catch {
    /* sin almacenamiento: queda el estado del router o la búsqueda en el historial */
  }
}

export function readStashedRound(id) {
  try {
    const raw = sessionStorage.getItem(keyOf(id));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearStashedRound(id) {
  try {
    sessionStorage.removeItem(keyOf(id));
  } catch {
    /* nada que limpiar */
  }
}
