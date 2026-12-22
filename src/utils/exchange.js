import { AMOUNT_DECIMALS, EXCHANGE_RATE, STORAGE_KEYS } from '@/config/app';

/**
 * Montos y tipo de cambio escritos a mano.
 *
 * Cada monto se escribe en dólares o en pesos. En una ronda en CUP, los dólares llevan además el cambio
 * (CUP por 1 USD) y el backend convierte: monto real = redondeo al centavo de (monto × cambio); los pesos
 * quedan como se escribieron. Este módulo solo valida lo que se
 * escribe y calcula la misma conversión como ayuda visual (≈ 25,010.00 CUP); la cifra oficial es la
 * que devuelve `calculate`. Se trabaja con enteros (centavos y cambio × 10⁴) para no arrastrar
 * errores de coma flotante.
 */

const SIMPLE = /^(\d*)(?:[.,](\d*))?$/; // 1250 · 1250,5 · 1250.5 · ,5
const US_THOUSANDS = /^\d{1,3}(?:,\d{3})+(?:\.(\d*))?$/; // 1,250.50 (solo para montos)

/** Parte entera y decimales de un número escrito, sin pasar por coma flotante. */
function splitNumber(text, { thousands = false } = {}) {
  const raw = String(text ?? '').trim();
  if (!raw) return null;
  if (thousands && US_THOUSANDS.test(raw)) {
    const [int, frac = ''] = raw.replace(/,/g, '').split('.');
    return { int, frac };
  }
  const match = SIMPLE.exec(raw);
  if (!match || (!match[1] && !match[2])) return null;
  return { int: match[1] || '0', frac: match[2] ?? '' };
}

const DOT_THOUSANDS = /^[1-9]\d{0,2}(?:\.\d{3})+$/; // 5.000 · 1.250.000: miles con punto, no decimales

const trimZeros = (frac) => frac.replace(/0+$/, '');
const cleanInt = (int) => int.replace(/^0+(?=\d)/, '') || '0';

/**
 * Tipo de cambio: acepta coma o punto como decimal ("1250,5" = "1250.5") y ningún separador de miles.
 * → { ok: true, value, text, scaled } con `text` en forma canónica ("1250.5") y `scaled` = cambio × 10⁴
 *   (BigInt), o { ok: false, error } con el mensaje para el operador.
 */
export function parseRate(text) {
  if (!String(text ?? '').trim()) return { ok: false, error: 'Escribe el tipo de cambio (CUP por 1 USD).' };
  const parts = splitNumber(text);
  if (!parts) return { ok: false, error: 'Usa solo números, con coma o punto para los decimales.' };

  const frac = trimZeros(parts.frac);
  if (frac.length > EXCHANGE_RATE.decimals) return { ok: false, error: `Máximo ${EXCHANGE_RATE.decimals} decimales.` };

  const int = cleanInt(parts.int);
  const canonical = frac ? `${int}.${frac}` : int;
  const value = Number(canonical);
  if (!(value > 0)) return { ok: false, error: 'El cambio debe ser mayor a 0.' };
  if (value > EXCHANGE_RATE.max) {
    return { ok: false, error: `El cambio no puede superar ${EXCHANGE_RATE.max.toLocaleString('en-US')}.` };
  }
  return { ok: true, value, text: canonical, scaled: BigInt(int + frac.padEnd(EXCHANGE_RATE.decimals, '0')) };
}

/**
 * Monto (dólares o pesos): hasta 2 decimales, mayor que 0. Acepta "20", "20.5", "20,5" y "1,250.50".
 * Los miles con punto ("5.000") se rechazan: leerlos como decimales convertiría 5000 pesos en 5.
 * → { ok: true, value, cents } o { ok: false, error }.
 */
export function parseAmount(text) {
  if (!String(text ?? '').trim()) return { ok: false, error: 'Monto mayor a 0' };
  const raw = String(text).trim();
  if (DOT_THOUSANDS.test(raw)) return { ok: false, error: `Para miles escribe ${raw.replace(/\./g, '')}` };
  const parts = splitNumber(raw, { thousands: true });
  if (!parts) return { ok: false, error: 'Monto inválido' };

  const frac = trimZeros(parts.frac);
  if (frac.length > AMOUNT_DECIMALS) return { ok: false, error: `Máximo ${AMOUNT_DECIMALS} decimales` };

  const cents = Number(cleanInt(parts.int)) * 100 + Number(frac.padEnd(AMOUNT_DECIMALS, '0') || 0);
  if (!Number.isSafeInteger(cents)) return { ok: false, error: 'Monto demasiado grande' };
  if (!(cents > 0)) return { ok: false, error: 'Monto mayor a 0' };
  return { ok: true, value: cents / 100, cents };
}

/**
 * Dólares → CUP al centavo, con el mismo redondeo que el backend (mitad hacia arriba).
 * `amount` y `rate` son los resultados de `parseAmount` / `parseRate`; devuelve null si falta alguno.
 * Ejemplo: 20 con cambio 1000 → 20000 · 20 con cambio 1250,5 → 25010
 */
export function convertToCup(amount, rate) {
  if (!amount?.ok || !rate?.ok) return null;
  const scale = 10n ** BigInt(EXCHANGE_RATE.decimals);
  const cents = (BigInt(amount.cents) * rate.scaled + scale / 2n) / scale;
  return Number(cents) / 100;
}

/**
 * Monto real en CUP de lo que se escribió en `currency`: los pesos quedan igual y los dólares se convierten.
 * Devuelve null si falta el monto o, para dólares, el cambio.
 */
export function amountInCup(amount, currency, rate) {
  if (currency !== 'CUP') return convertToCup(amount, rate);
  return amount?.ok ? amount.value : null;
}

/** Último cambio usado: solo sirve para precargar el campo (nunca se asume uno por defecto). */
export function readLastRate() {
  try {
    return localStorage.getItem(STORAGE_KEYS.lastRate) || '';
  } catch {
    return '';
  }
}

export function saveLastRate(text) {
  try {
    localStorage.setItem(STORAGE_KEYS.lastRate, String(text));
  } catch {
    /* sin almacenamiento: el campo simplemente no se precarga */
  }
}
