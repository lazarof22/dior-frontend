import { COUNTRIES, countryOf } from '@/utils/countries';
import { REGIONS } from '@/utils/regions';

/**
 * Teléfonos escritos como país + número: `{ country, number }`. Al backend viaja siempre completo
 * ("+5353512345"), así que no depende de la región de la ronda. El backend sigue teniendo la última palabra.
 */
const digitsOf = (value) => String(value ?? '').replace(/\D/g, '');

const DIALS = COUNTRIES.filter((country) => country.dial).sort((a, b) => b.dial.length - a.dial.length);
const MIN_FULL_DIGITS = 10; // con menos, un "+…" todavía se está escribiendo

const fits = (country, number) =>
  country.pattern ? country.pattern.test(number) : number.length >= country.digits[0] && number.length <= country.digits[1];

/** +1 lo comparten varios países: 809, 829 y 849 son de República Dominicana. */
const northAmerican = (number) => (/^(809|829|849)/.test(number) ? 'DO' : 'US');

function fromFullDigits(digits) {
  const match = DIALS.find((country) => digits.startsWith(country.dial));
  if (!match) return { country: 'OTHER', number: digits };
  const number = digits.slice(match.dial.length);
  return { country: match.dial === '1' ? northAmerican(number) : match.code, number };
}

/** El país con el que arranca un teléfono vacío de esa región. */
export const defaultCountry = (region) => REGIONS[region]?.country ?? 'OTHER';

/** Separa un número ya guardado con las mismas reglas del backend: con "+", local de la región o con código y sin "+". */
export function parsePhone(text, region) {
  const digits = digitsOf(text);
  if (String(text ?? '').trim().startsWith('+') && digits) return fromFullDigits(digits);

  const local = countryOf(defaultCountry(region));
  const national = digits.startsWith(local.dial) && digits.length === local.dial.length + local.digits[1] ? digits.slice(local.dial.length) : digits;
  const complete = national.length === local.digits[1];
  return { country: complete && local.dial === '1' ? northAmerican(national) : local.code, number: national };
}

/** El número completo ("+5353512345"), o vacío si no hay número. */
export function composePhone({ country, number }) {
  const digits = digitsOf(number);
  return digits ? `+${countryOf(country).dial}${digits}` : '';
}

/**
 * Lo que el operador escribe o pega en el campo. Un número completo ("+34 612 345 678", o con el código del
 * país elegido y sin "+") se separa solo; lo demás queda como se escribió.
 */
export function typePhone(current, text) {
  const typed = text.replace(/[^\d+()\-\s]/g, '');
  const digits = digitsOf(typed);
  if (typed.trim().startsWith('+')) return digits.length >= MIN_FULL_DIGITS ? fromFullDigits(digits) : { ...current, number: typed };

  const country = countryOf(current.country);
  const withoutDial = digits.slice(country.dial.length);
  if (country.dial && !fits(country, digits) && digits.startsWith(country.dial) && fits(country, withoutDial)) {
    return { ...current, number: withoutDial };
  }
  return { ...current, number: typed };
}

/** Por qué ese número no puede ser de ese país, o `undefined` si está bien. */
export function phoneError({ country: code, number }) {
  const country = countryOf(code);
  const digits = digitsOf(number);
  if (!digits) return 'Escribe el número';
  if (!String(number).trim().startsWith('+') && fits(country, digits)) return undefined;
  if (country.rule) return country.rule;
  const [min, max] = country.digits;
  if (digits.length >= min && digits.length <= max) return `Ese número no existe en ${country.name}`;
  return `Sin el código, son ${min === max ? min : `${min} a ${max}`} dígitos`;
}
