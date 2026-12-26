import { STORAGE_KEYS } from '@/config/app';

/**
 * Lo que no debe perderse mientras se carga una pelea, en sessionStorage (cada pestaña tiene lo suyo):
 *
 *  - el BORRADOR del formulario, uno por región: vuelve si se sale con Atrás, se recarga o vence la sesión;
 *  - el INTENTO de distribución: la Idempotency-Key y lo que se mandó con ella mientras no se sepa si se guardó.
 */

const memory = new Map(); // respaldo si el navegador bloquea el almacenamiento

function read(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key));
  } catch {
    return memory.get(key) ?? null;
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

/**
 * Empieza (o repite) el intento de distribuir. La clave NO cambia mientras haya un envío sin respuesta, aunque se
 * cambie la foto, un monto o la moneda del mensaje: con una nueva, la pelea podría guardarse dos veces.
 * `signature` identifica lo que se manda. → { key, rejected() }; `rejected` anota que el servidor no guardó ESTE envío.
 */
export function beginAttempt(signature, newKey) {
  const { key, unanswered = null } = read(STORAGE_KEYS.distributeAttempt) ?? { key: newKey() };
  // Se anota antes de mandar: si la página se recarga en el medio, tampoco se sabrá si se guardó
  write(STORAGE_KEYS.distributeAttempt, { key, unanswered: unanswered == null || unanswered === signature ? signature : SEVERAL });
  return { key, rejected: () => write(STORAGE_KEYS.distributeAttempt, { key, unanswered }) };
}

/** true si todo lo que se mandó con esta clave era idéntico: lo guardado es exactamente lo que se ve. */
export const sentOnlyThis = () => read(STORAGE_KEYS.distributeAttempt)?.unanswered !== SEVERAL;

/** true mientras haya un envío sin respuesta: puede haberse guardado o no. */
export const mayBeSaved = () => read(STORAGE_KEYS.distributeAttempt)?.unanswered != null;

/** Se sabe qué pasó con el intento: la próxima pelea lleva otra clave. */
export const endAttempt = () => remove(STORAGE_KEYS.distributeAttempt);
