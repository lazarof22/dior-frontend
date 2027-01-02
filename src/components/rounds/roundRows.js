import { DEFAULT_CURRENCY, MAX_FIGHT_NUMBER } from '@/config/app';
import { nameKey } from '@/utils/bettorName';
import { parseAmount } from '@/utils/exchange';
import { defaultCountry, parsePhone, phoneError } from '@/utils/phoneInput';
import { SIDE_KEYS } from '@/utils/regions';

/** Filas del formulario de una pelea: cómo nacen, cómo se validan y qué conviene mirar dos veces. Sin React. */

let rowSeq = 0;
let pairSeq = 0; // las parejas del formulario; al calcular se numeran 1, 2, 3… (ver `pairNumbers`)
export const newPairId = () => ++pairSeq;
export const newRow = (side, data = {}) => ({
  id: ++rowSeq,
  name: '',
  phone: { country: null, number: '' }, // sin país elegido, el de la región
  amount: '',
  currency: DEFAULT_CURRENCY,
  side,
  bettor: null, // apostador de la agenda; null = todavía sin elegir
  manual: false, // true = nombre y teléfono escritos en la fila (rondas anteriores a la agenda)
  pair: null, // las dos apuestas enfrentadas comparten número
  ...data,
});
/** Las dos filas de una pareja nueva: una de cada lado. */
export const newPair = (data) => {
  const pair = newPairId();
  return SIDE_KEYS.map((side) => newRow(side, { ...data, pair }));
};
/** Fila de una ronda guardada: el teléfono se separa en país y número, y se recuerda tal como estaba. */
export const savedRow = (row, region) => {
  const { phone, ...data } = row;
  // Con apostador se conserva el teléfono con que salió: si la agenda cambió después, no es un participante nuevo
  if (row.bettorId) return newRow(row.side, { ...data, bettor: { id: row.bettorId, name: row.name, phone } });
  return newRow(row.side, { ...data, manual: true, savedPhone: phone.trim(), savedRegion: region, phone: parsePhone(phone, region) });
};
/** Fila leída de la lista pegada. `source` es la línea original, para comparar; `pairId`, la pareja de esa línea. */
export const listRow = (line, side, person, currency, pairId) =>
  newRow(side, {
    pair: pairId,
    name: person.bettor?.name ?? person.name,
    bettor: person.bettor,
    suggestions: person.suggestions,
    amount: String(person.amount),
    currency,
    source: `Línea ${line.line}: ${line.raw}`,
  });
export const isBlank = (row) => !row.name.trim() && !row.amount.trim();
/** Filas de un borrador: las mismas, con id nuevo para no chocar con las que se agreguen después. */
export const draftRow = (row) => ({ ...row, id: ++rowSeq });
export function withCurrentBettor(row, bettors) {
  const current = row.bettor && bettors?.find((bettor) => bettor.id === row.bettor.id);
  const same = current && ['name', 'phone', 'commissionExempt'].every((key) => current[key] === row.bettor[key]);
  return !current || same ? row : { ...row, name: current.name, bettor: current };
}
/** Las filas de cada pareja, en el orden en que aparecen: Map(pareja → filas). */
function byPair(rows) {
  const pairs = new Map();
  for (const row of rows) pairs.set(row.pair, [...(pairs.get(row.pair) ?? []), row]);
  return pairs;
}
/** Las filas de las parejas a las que pertenecen `ids`. */
export function withMates(rows, ids) {
  const pairs = new Set(rows.filter((row) => ids.includes(row.id)).map((row) => row.pair));
  return rows.filter((row) => pairs.has(row.pair));
}
/** Ids de las filas sin contrario: solas en su pareja, o las dos del mismo lado. */
export function unpairedIds(rows) {
  const alone = [...byPair(rows).values()].filter((own) => own.length !== 2 || own[0].side === own[1].side);
  return new Set(alone.flat().map((row) => row.id));
}
/** El número de pareja de cada fila tal como viaja: 1, 2, 3… en el orden en que aparecen. */
export function pairNumbers(rows) {
  const numbers = new Map([...byPair(rows).keys()].map((pair, index) => [pair, index + 1]));
  return rows.map((row) => numbers.get(row.pair));
}
/**
 * Filas guardadas (una ronda o un borrador) con su pareja puesta y las dos seguidas. Las que ya la traen la
 * conservan, con un número propio de este formulario. Las de antes de las parejas se juntan por su línea de la
 * lista y, sin línea, con la vecina del otro lado; la que no tenga, queda sola a la vista.
 */
export function pairUp(rows) {
  const kept = new Map(); // número guardado → número de este formulario
  const lines = new Map(); // línea de la lista → pareja que espera su segunda fila
  const pairs = rows.map((row) => {
    if (row.pair != null) {
      if (!kept.has(row.pair)) kept.set(row.pair, newPairId());
      return kept.get(row.pair);
    }
    if (!row.source) return null;
    const waiting = lines.get(row.source);
    if (waiting) {
      lines.delete(row.source);
      return waiting;
    }
    const pair = newPairId();
    lines.set(row.source, pair);
    return pair;
  });
  rows.forEach((row, index) => {
    if (pairs[index]) return;
    pairs[index] = newPairId();
    const next = rows[index + 1];
    if (next && !pairs[index + 1] && next.side !== row.side) pairs[index + 1] = pairs[index];
  });
  return [...byPair(rows.map((row, index) => ({ ...row, pair: pairs[index] }))).values()].flat();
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
export const NO_OPPONENT = 'Falta su contrario';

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
 * Un renglón por pareja (una fila de cada lado); las que no tienen contrario, cada una en el suyo.
 * → [{ id, rows: [fila de arriba, fila de abajo] (null en el lado vacío) }]
 */
export function betLines(rows) {
  const alone = unpairedIds(rows);
  const pairs = byPair(rows);
  const lines = [];
  const done = new Set();
  for (const row of rows) {
    if (alone.has(row.id)) lines.push({ id: `r${row.id}`, rows: SIDE_KEYS.map((side) => (row.side === side ? row : null)) });
    else if (!done.has(row.pair)) {
      done.add(row.pair);
      lines.push({ id: `p${row.pair}`, rows: SIDE_KEYS.map((side) => pairs.get(row.pair).find((item) => item.side === side)) });
    }
  }
  return lines;
}
