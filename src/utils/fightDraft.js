import { STORAGE_KEYS } from '@/config/app';

/**
 * Lo que no debe perderse mientras se carga una pelea, en sessionStorage (cada pestaña tiene lo suyo):
 *
 *  - el BORRADOR del formulario, uno por región: vuelve si se sale con Atrás, se recarga o vence la sesión;
 *  - el INTENTO de distribución: la Idempotency-Key y lo que se mandó con ella mientras no se sepa si se guardó.
 */

const memory = new Map(); // respaldo si el navegador bloquea el almacenamiento

function read(key) {
  if (memory.has(key)) return memory.get(key); // no se pudo guardar: lo de sessionStorage es viejo
  try {
    return JSON.parse(sessionStorage.getItem(key));
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
    memory.delete(key);
  } catch {
    memory.set(key, value);
  }
}

function remove(key) {
  memory.delete(key);
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* sin almacenamiento: ya se borró de la memoria */
  }
}

const draftKey = (region) => `${STORAGE_KEYS.fightDraft}.${region}`;

export const readDraft = (region) => read(draftKey(region));
export const saveDraft = (region, draft) => write(draftKey(region), draft);
export const clearDraft = (region) => remove(draftKey(region));

/** Marca de que con la misma clave se mandaron cosas distintas: no se sabe cuál de ellas quedó guardada. */
const SEVERAL = 'several';
const ATTEMPT = STORAGE_KEYS.distributeAttempt; // { key, unanswered, last }

/**
 * Empieza (o repite) el intento de distribuir. La clave NO cambia mientras haya un envío sin respuesta, aunque se
 * cambie la foto, un monto o la moneda del mensaje: con una nueva, la pelea podría guardarse dos veces.
 * `signature` identifica lo que se manda.
 * → { key, repeated, rejected(), end() }
 *  - `repeated`: con esta clave solo se mandó antes esto mismo; si ya estaba guardada, es lo que se ve.
 *  - `rejected()`: el servidor no guardó ESTE envío. Sin otro pendiente, la clave se suelta.
 *  - `end()`: se sabe qué se guardó con esta clave; la próxima pelea lleva otra.
 */
export function beginAttempt(signature, newKey) {
  const { key, unanswered } = read(ATTEMPT) ?? { key: newKey(), unanswered: null };
  const last = newKey(); // identifica este envío: el resultado de uno anterior no debe deshacer lo que anotó otro
  // Se anota antes de mandar: si la página se recarga en el medio, tampoco se sabrá si se guardó
  write(ATTEMPT, { key, unanswered: unanswered == null || unanswered === signature ? signature : SEVERAL, last });
  return {
    key,
    repeated: unanswered === signature,
    rejected: () => {
      if (read(ATTEMPT)?.last !== last) return;
      if (unanswered == null) remove(ATTEMPT);
      else write(ATTEMPT, { key, unanswered, last });
    },
    end: () => read(ATTEMPT)?.key === key && remove(ATTEMPT),
  };
}

/**
 * El operador dejó la pelea que se estaba enviando: lo que cargue ahora puede ser otra, aunque sea idéntica. Desde
 * aquí, si el servidor responde que ya estaba guardada, se pregunta siempre.
 */
export function abandonAttempt() {
  const attempt = read(ATTEMPT);
  if (attempt) write(ATTEMPT, { ...attempt, unanswered: SEVERAL });
}

/** true mientras haya un envío sin respuesta: puede haberse guardado o no. */
export const mayBeSaved = () => read(ATTEMPT) != null;
