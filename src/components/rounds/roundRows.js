import { DEFAULT_CURRENCY, MAX_FIGHT_NUMBER } from '@/config/app';
import { nameKey } from '@/utils/bettorName';
import { parseAmount } from '@/utils/exchange';
import { defaultCountry, parsePhone, phoneError } from '@/utils/phoneInput';
import { SIDE_KEYS } from '@/utils/regions';

/** Filas del formulario de una pelea: cómo nacen, cómo se validan y qué conviene mirar dos veces. Sin React. */

let rowSeq = 0;
export const newRow = (side, data = {}) => ({
  id: ++rowSeq,
  name: '',
  phone: { country: null, number: '' }, // sin país elegido, el de la región
  amount: '',
  currency: DEFAULT_CURRENCY,
  side,
  bettor: null, // apostador de la agenda; null = todavía sin elegir
  manual: false, // true = nombre y teléfono escritos en la fila (rondas anteriores a la agenda)
  ...data,
});
/** Fila de una ronda guardada: el teléfono se separa en país y número, y se recuerda tal como estaba. */
export const savedRow = (row, region) => {
  const { phone, ...data } = row;
  // Con apostador se conserva el teléfono con que salió: si la agenda cambió después, no es un participante nuevo
  if (row.bettorId) return newRow(row.side, { ...data, bettor: { id: row.bettorId, name: row.name, phone } });
  return newRow(row.side, { ...data, manual: true, savedPhone: phone.trim(), savedRegion: region, phone: parsePhone(phone, region) });
};
/** Fila leída de la lista pegada. `source` es la línea original, para comparar. */
export const listRow = (pair, side, person, currency) =>
  newRow(side, {
    name: person.bettor?.name ?? person.name,
    bettor: person.bettor,
    suggestions: person.suggestions,
    amount: String(person.amount),
    currency,
    source: `Línea ${pair.line}: ${pair.raw}`,
  });
export const isBlank = (row) => !row.name.trim() && !row.amount.trim();
/** Filas de un borrador: las mismas, con id nuevo para no chocar con las que se agreguen después. */
export const draftRow = (row) => ({ ...row, id: ++rowSeq });
export function withCurrentBettor(row, bettors) {
  const current = row.bettor && bettors?.find((bettor) => bettor.id === row.bettor.id);
  return !current || (current.name === row.bettor.name && current.phone === row.bettor.phone) ? row : { ...row, name: current.name, bettor: current };
}
const lineOf = (source) => source.slice(0, source.indexOf(':'));

/**
 * Líneas de la lista que conviene mirar dos veces: las que repiten otra y las que enfrentan a alguien consigo mismo.
 * Se calcula con las filas como están ahora, así el aviso se va al corregirlas. → [{ source, text }]
 */
export function doubtfulLines(rows) {
  const lines = new Map();
  for (const row of rows) {
    if (!row.source || !nameKey(row.name)) continue;
    lines.set(row.source, [...(lines.get(row.source) ?? []), row]);
  }
  const seen = new Map();
  const doubtful = [];
  for (const [source, own] of lines) {
    if (own.length < 2) continue;
    if (own.every((row) => nameKey(row.name) === nameKey(own[0].name))) doubtful.push({ source, text: 'los dos lados son de la misma persona' });
    const bets = JSON.stringify(own.map((row) => [row.side, nameKey(row.name), row.amount.trim(), row.currency]).sort());
    if (seen.has(bets)) doubtful.push({ source, text: `es igual a la ${lineOf(seen.get(bets)).toLowerCase()}` });
    else seen.set(bets, source);
  }
  return doubtful;
}
/** Vacío = que lo ponga el backend; si no, un entero de 1 a 9999. */
export const fightNumberError = (text) =>
  !text || (Number(text) >= 1 && Number(text) <= MAX_FIGHT_NUMBER) ? undefined : `De 1 a ${MAX_FIGHT_NUMBER}`;
export const rowPhone = (row, region) => ({ ...row.phone, country: row.phone.country ?? defaultCountry(region) });
export const opposite = (side) => (side === 'AZUL' ? 'BLANCO' : 'AZUL');

export const validateRow = (row, region) => {
  const errors = {};
  if (row.manual) {
    if (row.name.trim().length < 2) errors.name = 'Escribe el nombre';
    // Un teléfono guardado que nadie tocó no se vuelve a juzgar: no debe impedir editar lo demás
    const phone = row.savedPhone ? undefined : phoneError(rowPhone(row, region));
    if (phone) errors.phone = phone;
  } else if (!row.bettor) {
    errors.name = row.name.trim() ? 'No está en la agenda' : 'Elige un apostador';
  }
  const amount = parseAmount(row.amount, row.currency);
  if (!amount.ok) errors.amount = amount.error;
  return errors;
};

/**
 * Un renglón por pareja de la lista (las dos filas de una línea, una de cada lado); las demás filas, cada una en
 * el suyo. → [{ id, rows: [fila de arriba, fila de abajo] (null en el lado vacío) }]
 */
export function betLines(rows) {
  const bySource = new Map();
  for (const row of rows) {
    if (row.source) bySource.set(row.source, [...(bySource.get(row.source) ?? []), row]);
  }
  const lines = [];
  const done = new Set();
  for (const row of rows) {
    const group = row.source ? bySource.get(row.source) : null;
    const isPair = group?.length === 2 && group[0].side !== group[1].side;
    if (!isPair) lines.push({ id: String(row.id), rows: SIDE_KEYS.map((side) => (row.side === side ? row : null)) });
    else if (!done.has(row.source)) {
      done.add(row.source);
      lines.push({ id: row.source, rows: SIDE_KEYS.map((side) => group.find((item) => item.side === side)) });
    }
  }
  return lines;
}
