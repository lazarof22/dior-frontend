import { AMOUNT_DECIMALS, EXCHANGE_RATE, STORAGE_KEYS } from '@/config/app';

/**
 * Montos y tipo de cambio escritos a mano.
 *
 * Cada monto se escribe en dólares o en pesos. En una ronda en CUP, los dólares llevan además el cambio
 * (CUP por 1 USD) y el backend convierte: monto real = redondeo al centavo de (monto × cambio). Los pesos
 * se escriben en miles, como en la lista del cliente (20 = 20,000 CUP), y viajan ya multiplicados.
 * Este módulo solo valida lo que se escribe y calcula la misma conversión como ayuda visual (≈ 25,010.00 CUP); la cifra oficial es la
 * que devuelve `calculate`. Se trabaja con enteros (centavos y cambio × 10⁴) para no arrastrar
 * errores de coma flotante.
 */

const SIMPLE = /^(\d*)(?:[.,](\d*))?$/; // 1250 · 1250,5 · 1250.5 · ,5
const US_THOUSANDS = /^(?!0+,)\d{1,3}(?:,\d{3})+(?:\.(\d*))?$/; // 1,250.50 (solo para montos)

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

const RATE_THOUSANDS = /^[1-9]\d{0,2}(?:[.,]\d{3})+(?:[.,]\d*)?$/; // 1.250 · 1,250 · 1,250.50 · 1.250,50
const DOT_THOUSANDS = /^[1-9]\d{0,2}(?:\.\d{3})+$/; // 5.000 · 1.250.000: miles con punto, no decimales

const trimZeros = (frac) => frac.replace(/0+$/, '');
const cleanInt = (int) => int.replace(/^0+(?=\d)/, '') || '0';

/** Lo escrito tiene algo que no es parte de un número (20/16, 1e5): se señala en el momento y nunca se descarta. */
export const hasStrayText = (text) => /[^\d.,]/.test(String(text ?? '').trim());
const STRAY_TEXT = 'Escribe solo el número';

/** Tres decimales justos se leerían como miles (333.333): se completan con un cero (333.3330). */
const unambiguous = (text) => (/^[1-9]\d{0,2}\.\d{3}$/.test(text) ? `${text}0` : text);

/** Cómo se escribe un cambio guardado para volver a editarlo. */
export const rateText = (value) => unambiguous(String(value));

/**
 * Tipo de cambio: acepta coma o punto como decimal ("1250,5" = "1250.5") y ningún separador de miles: "1,250" y
 * "1.250" se rechazan, porque leerlos como 1.25 dividiría por mil todos los montos.
 * → { ok: true, value, text, scaled } con `text` en forma canónica ("1250.5") y `scaled` = cambio × 10⁴
 *   (BigInt), o { ok: false, error } con el mensaje para el operador.
 */
export function parseRate(text) {
  if (!String(text ?? '').trim()) return { ok: false, error: 'Escribe el tipo de cambio (CUP por 1 USD).' };
  if (hasStrayText(text)) return { ok: false, error: STRAY_TEXT };
  const raw = String(text).trim();
  if (RATE_THOUSANDS.test(raw)) {
    // El último separador es decimal si es distinto de los anteriores o si no lo siguen tres cifras
    const [, start, mark, tail] = /^(.*)([.,])(\d*)$/.exec(raw);
    const decimal = tail.length !== 3 || (/[.,]/.test(start) && !start.includes(mark));
    const whole = (decimal ? start : start + tail).replace(/[.,]/g, '');
    return { ok: false, error: `Para miles escribe ${whole}${decimal && tail ? `.${tail}` : ''}` };
  }
  const parts = splitNumber(raw);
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
  return { ok: true, value, text: rateText(canonical), scaled: BigInt(int + frac.padEnd(EXCHANGE_RATE.decimals, '0')) };
}

/** Decimales de lo escrito en cada moneda: siempre hasta el centavo, y en pesos se escribe en miles. */
const TYPED_DECIMALS = { USD: AMOUNT_DECIMALS, CUP: AMOUNT_DECIMALS + 3 };

/**
 * Monto escrito en `currency`, mayor que 0. Acepta "20", "20.5", "20,5" y, en dólares, "1,250.50".
 * En pesos lo escrito son miles: "20" vale 20,000 CUP.
 * Los miles con punto ("5.000") se rechazan: leerlos como decimales convertiría 5000 en 5. En pesos se
 * rechazan todos los separadores de miles: "5,000" valdría cinco millones.
 * → { ok: true, value, cents } con el monto real, o { ok: false, error }.
 */
export function parseAmount(text, currency = 'USD') {
  if (!String(text ?? '').trim()) return { ok: false, error: 'Monto mayor a 0' };
  const raw = String(text).trim();
  if (currency === 'CUP' && (DOT_THOUSANDS.test(raw) || US_THOUSANDS.test(raw))) {
    const whole = Number(raw.replace(/[.,]/g, ''));
    return { ok: false, error: `En CUP son miles: para ${whole.toLocaleString('en-US')} escribe ${amountText(whole, currency)}` };
  }
  if (DOT_THOUSANDS.test(raw)) return { ok: false, error: `Para miles escribe ${raw.replace(/\./g, '')}` };
  const parts = splitNumber(raw, { thousands: true });
  if (!parts) return { ok: false, error: hasStrayText(raw) ? STRAY_TEXT : 'Monto inválido' };

  const frac = trimZeros(parts.frac);
  const decimals = TYPED_DECIMALS[currency];
  if (frac.length > decimals) return { ok: false, error: `Máximo ${decimals} decimales` };

  const cents = Number(cleanInt(parts.int)) * 10 ** decimals + Number(frac.padEnd(decimals, '0'));
  if (!Number.isSafeInteger(cents)) return { ok: false, error: 'Monto demasiado grande' };
  if (!(cents > 0)) return { ok: false, error: 'Monto mayor a 0' };
  return { ok: true, value: cents / 100, cents };
}

/** Lo contrario de `parseAmount`: cómo se escribe un monto real para volver a editarlo. */
export function amountText(value, currency) {
  const decimals = TYPED_DECIMALS[currency];
  const digits = String(Math.round(value * 100)).padStart(decimals + 1, '0');
  const frac = trimZeros(digits.slice(-decimals));
  return unambiguous(digits.slice(0, -decimals) + (frac && `.${frac}`));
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
    return rateText(localStorage.getItem(STORAGE_KEYS.lastRate) || '');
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
