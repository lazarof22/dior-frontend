import { BANK_RATE, CURRENCIES, DEFAULT_CURRENCY, EXCHANGE_RATE, MAX_ENTRIES } from '@/config/app';
import { normalizeRound } from '@/api/normalizers';
import { buildMessages, isPerPerson, LEGACY_TEMPLATES, personKey, phoneKey } from './mockMessages';
import { nameKey } from '@/utils/bettorName';

/**
 * Lógica de negocio del backend simulado (modo demo), sin tocar el almacenamiento ni axios:
 * validación del cuerpo de una ronda, conversión USD → CUP con el tipo de cambio, liquidación al centavo,
 * teléfonos sin WhatsApp y la comparación de mensajes que hace la vista previa de una edición.
 * Implementa las mismas reglas que el contrato del backend real; si algo no coincide, manda el backend.
 */

const SIDES = ['AZUL', 'BLANCO'];
const REGION_CODES = ['RD', 'CUBA'];
const MIN_PHONE_DIGITS = 7;
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;
const BANK_PERCENT = Math.round(BANK_RATE * 100);
const MAX_PAIR = MAX_ENTRIES / 2;
const MISSING_PAIR = 'Cada apuesta necesita su contrario. Si no ves las parejas, recarga la página.';

/** Error HTTP del backend simulado: el adaptador lo convierte en la respuesta `{ error: { code, message } }`. */
export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const validationError = (message) => new ApiError(400, 'VALIDATION_ERROR', message);

const upper = (value) => String(value ?? '').trim().toUpperCase();
const digitsOf = (value) => String(value ?? '').replace(/\D/g, '');
const decimalsOk = (value, decimals) => Math.abs(value * 10 ** decimals - Math.round(value * 10 ** decimals)) < 1e-6;

/* ───────────────────────── Validación ───────────────────────── */

/**
 * Valida el cuerpo de calculate / edit-preview / PUT / distribute y lo devuelve normalizado.
 * Mensajes de error en español, como los del backend (VALIDATION_ERROR).
 */
export function validateRoundBody(body) {
  const region = upper(body?.region);
  if (!REGION_CODES.includes(region)) throw validationError('region inválida (esperado RD o CUBA).');

  const currency = body?.currency == null || body.currency === '' ? DEFAULT_CURRENCY : upper(body.currency);
  if (!CURRENCIES.includes(currency)) throw validationError('currency inválida (esperado USD o CUP).');

  const hasRate = body?.exchangeRate !== undefined && body.exchangeRate !== null && body.exchangeRate !== '';
  const amountCurrencyOf = (entry) => (entry?.amountCurrency == null ? DEFAULT_CURRENCY : upper(entry.amountCurrency));
  const messageCurrencyOf = (entry) => (entry?.messageCurrency == null || upper(entry.messageCurrency) === currency ? null : upper(entry.messageCurrency));
  const tellsInOther = Array.isArray(body?.entries) && body.entries.some((entry) => messageCurrencyOf(entry));
  // El cambio solo sobra cuando todos los montos se escribieron en pesos y a nadie se le escribe en otra moneda
  const allInCup = Array.isArray(body?.entries) && body.entries.length > 0 && body.entries.every((entry) => amountCurrencyOf(entry) === 'CUP');
  let exchangeRate = null;
  if (tellsInOther || (currency === 'CUP' && (hasRate || !allInCup))) {
    if (!hasRate) throw validationError('exchangeRate es obligatorio para convertir');
    exchangeRate = Number(body.exchangeRate);
    if (!Number.isFinite(exchangeRate)) throw validationError('exchangeRate debe ser un número.');
    if (!(exchangeRate > 0)) throw validationError('exchangeRate debe ser mayor que 0.');
    if (exchangeRate > EXCHANGE_RATE.max) throw validationError(`exchangeRate no puede superar ${EXCHANGE_RATE.max.toLocaleString('en-US')}.`);
    if (!decimalsOk(exchangeRate, EXCHANGE_RATE.decimals)) throw validationError(`exchangeRate admite como máximo ${EXCHANGE_RATE.decimals} decimales.`);
  } else if (currency !== 'CUP' && hasRate) {
    throw validationError('exchangeRate solo se permite con currency CUP.');
  }

  const winnerColor = upper(body?.winnerColor);
  if (!SIDES.includes(winnerColor)) throw validationError('winnerColor inválido (esperado AZUL o BLANCO).');

  const entries = body?.entries;
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > MAX_ENTRIES) {
    throw validationError(`entries debe tener entre 1 y ${MAX_ENTRIES} jugadas.`);
  }
  entries.forEach((entry, index) => {
    const at = `entries[${index}]`;
    if (!String(entry?.bettorName ?? '').trim()) throw validationError(`${at}.bettorName es obligatorio.`);
    const phone = String(entry?.phone ?? '').trim();
    if (CONTROL_CHARS.test(phone) || digitsOf(phone).length < MIN_PHONE_DIGITS) {
      throw validationError(`${at}.phone debe tener al menos ${MIN_PHONE_DIGITS} dígitos.`);
    }
    if (!SIDES.includes(upper(entry?.selectedColor))) throw validationError(`${at}.selectedColor inválido (esperado AZUL o BLANCO).`);
    const amountCurrency = amountCurrencyOf(entry);
    if (!CURRENCIES.includes(amountCurrency)) throw validationError(`${at}.amountCurrency inválida: ${entry.amountCurrency} (esperado CUP o USD)`);
    if (amountCurrency === 'CUP' && currency !== 'CUP') throw validationError(`${at}.amountCurrency CUP solo se permite con currency CUP`);
    const messageCurrency = messageCurrencyOf(entry);
    if (messageCurrency && !CURRENCIES.includes(messageCurrency)) throw validationError(`${at}.messageCurrency inválida: ${entry.messageCurrency} (esperado CUP o USD)`);
    if (messageCurrency && !entry.bettorId) throw validationError(`${at}.messageCurrency solo se permite para un apostador de la agenda`);
    if (entry.bettorId && body.entries.some((other) => other?.bettorId === entry.bettorId && messageCurrencyOf(other) !== messageCurrency)) {
      throw validationError(`${at}.messageCurrency no coincide con la de las otras apuestas de «${entry.bettorName}»`);
    }
    const amount = Number(entry?.amountBet);
    if (!Number.isFinite(amount) || !(amount > 0) || !decimalsOk(amount, 2)) {
      throw validationError(`${at}.amountBet debe ser un número mayor que 0 con hasta 2 decimales.`);
    }
  });

  checkPairs(entries);

  return {
    region,
    currency,
    exchangeRate,
    winnerColor,
    entries: entries.map((entry) => ({
      bettorId: entry.bettorId ?? null,
      bettorName: String(entry.bettorName).trim(),
      phone: String(entry.phone).trim(),
      selectedColor: upper(entry.selectedColor),
      amountBet: Number(entry.amountBet),
      amountCurrency: amountCurrencyOf(entry),
      messageCurrency: messageCurrencyOf(entry),
      pair: entry.pair,
      commissionExempt: entry.commissionExempt === true, // ya resuelto contra la agenda (ver `withExemptions`)
    })),
  };
}

/** Cada número de pareja va exactamente dos veces, una en AZUL y otra en BLANCO (S5), como en el backend. */
function checkPairs(entries) {
  const pairs = new Map();
  entries.forEach(({ pair, selectedColor }, index) => {
    if (pair === undefined || pair === null) throw validationError(MISSING_PAIR);
    if (!Number.isInteger(pair) || pair < 1 || pair > MAX_PAIR) throw validationError(`entries[${index}].pair debe ser un entero de 1 a ${MAX_PAIR}`);
    pairs.set(pair, [...(pairs.get(pair) ?? []), upper(selectedColor)]);
  });
  for (const [pair, sides] of pairs) {
    if (sides.length !== 2 || sides[0] === sides[1]) throw validationError(`La pareja ${pair} tiene que tener una apuesta en AZUL y otra en BLANCO`);
  }
}

/* ───────────────────────── Teléfonos ───────────────────────── */

/**
 * Resuelve el teléfono a la región (E.164) o lo marca como no enviable. El demo acepta:
 *   Cuba → 8 dígitos (con o sin el 53)        · República Dominicana → 809 / 829 / 849 + 7 dígitos (con o sin el 1)
 *   un número internacional con "+" (10 a 15 dígitos)
 * Cualquier otra cosa se guarda igual, pero sin WhatsApp (`invalid_phone`).
 */
export function resolvePhone(region, phone) {
  const raw = String(phone ?? '').trim();
  const digits = digitsOf(raw);
  let e164 = null;

  if (raw.startsWith('+') && digits.length >= 10 && digits.length <= 15) e164 = `+${digits}`;
  else if (region === 'CUBA' && /^(53)?\d{8}$/.test(digits)) e164 = `+53${digits.slice(-8)}`;
  else if (region === 'RD' && /^1?(809|829|849)\d{7}$/.test(digits)) e164 = `+1${digits.slice(-10)}`;

  return { phoneE164: e164, sendable: e164 != null };
}

/* ───────────────────────── Liquidación ───────────────────────── */

/** typed (centavos de USD) × cambio (CUP por USD, hasta 4 decimales) → centavos de CUP, redondeo "half up". */
function convertCents(typedCents, rate) {
  const scaled = BigInt(Math.round(rate * 10 ** EXCHANGE_RATE.decimals));
  const unit = BigInt(10 ** EXCHANGE_RATE.decimals);
  return Number((BigInt(typedCents) * scaled * 2n + unit) / (unit * 2n));
}

/**
 * Lo que depende de los teléfonos de una ronda: a qué número va cada jugada y quién apostó a los dos colores
 * ("se vira"). Una persona es su apostador y su teléfono resuelto (o, si no resuelve, sus dígitos); `byName`, además
 * su nombre: dos que comparten teléfono no se juntan. Las peleas de antes van sin él.
 * → [{ phoneE164, sendable, switched }] en el orden de `entries` ({ bettorId, bettorName, phone, selectedColor }).
 */
export function resolvePhones(region, entries, { byName = true } = {}) {
  const resolved = entries.map((entry) => ({ entry, ...resolvePhone(region, entry.phone) }));
  const identityOf = ({ entry, phoneE164 }) =>
    JSON.stringify([
      entry.bettorId ?? null,
      digitsOf(phoneE164) || digitsOf(entry.phone),
      byName && !entry.bettorId ? nameKey(entry.bettorName) || entry.bettorName : '',
    ]);
  const sidesByPhone = new Map();
  resolved.forEach((item) => {
    const key = identityOf(item);
    sidesByPhone.set(key, new Set([...(sidesByPhone.get(key) ?? []), item.entry.selectedColor]));
  });
  return resolved.map((item) => ({ phoneE164: item.phoneE164, sendable: item.sendable, switched: sidesByPhone.get(identityOf(item)).size > 1 }));
}

export const messageType = (switched, won) => (switched ? 'SWITCHED_BOTH' : won ? 'SINGLE_WIN' : 'SINGLE_LOSS');

/**
 * Liquida una ronda (cuerpo ya validado) con la regla del banco:
 *   monto real = lo escrito · en una ronda en CUP, lo escrito en USD se convierte: round(escrito × cambio) al centavo
 *   ganador:  ganancia neta = 95 % del monto real de su contrario, redondeado una vez   ·   el resto va al banco
 *             (con «sin 5 %», solo para quien está en la agenda: el 100 % y nada al banco)
 *             cobra su monto real + la ganancia neta
 *   perdedor: pierde su monto real
 * Así el banco nunca pierde: `netMargin` = `bankProfit` y no hay `solvencyWarning`.
 * Todo en centavos enteros. Devuelve la forma del backend (lo que responde `calculate`).
 */
export function settle({ region, currency, exchangeRate, winnerColor, entries, byName }) {
  const phones = resolvePhones(region, entries, { byName });
  const typed = entries.map((entry) => Math.round(entry.amountBet * 100));
  const real = entries.map((entry, i) => (currency === 'CUP' && entry.amountCurrency !== 'CUP' ? convertCents(typed[i], exchangeRate) : typed[i]));
  // Lo que apostó cada lado de cada pareja: el contrario es el del otro lado
  const staked = new Map(entries.map((entry, i) => [`${entry.pair} ${entry.selectedColor}`, real[i]]));

  let totalMoved = 0;
  let totalPaid = 0;
  let bankProfit = 0;

  const rows = entries.map((entry, i) => {
    const { phoneE164, sendable, switched } = phones[i];
    const cents = real[i];
    const won = entry.selectedColor === winnerColor;
    const lostByOpponent = won ? staked.get(`${entry.pair} ${SIDES.find((side) => side !== winnerColor)}`) : 0;
    const exempt = Boolean(entry.bettorId) && entry.commissionExempt === true;
    // 95 % redondeado al centavo (half up); sin el 5 %, todo
    const net = exempt ? lostByOpponent : Math.floor((lostByOpponent * (100 - BANK_PERCENT) + 50) / 100);
    const bankCut = lostByOpponent - net; // el banco se queda con el resto, como en el backend
    const payout = won ? cents + net : 0;
    totalMoved += cents;
    totalPaid += payout;
    bankProfit += bankCut;

    return {
      bettorId: entry.bettorId ?? null,
      bettorName: entry.bettorName,
      phone: entry.phone,
      phoneE164,
      sendable,
      selectedColor: entry.selectedColor,
      rawAmount: typed[i] / 100,
      amountCurrency: entry.amountCurrency ?? DEFAULT_CURRENCY,
      messageCurrency: entry.messageCurrency ?? null,
      amountBet: cents / 100,
      pair: entry.pair,
      commissionExempt: exempt,
      status: won ? 'WON' : 'LOST',
      netProfit: net / 100,
      bankCut: bankCut / 100,
      payout: payout / 100,
      loss: won ? 0 : cents / 100,
      whatsappType: messageType(switched, won),
    };
  });

  const settlement = {
    region,
    currency,
    winnerColor,
    entries: rows,
    totalMoved: totalMoved / 100,
    totalPaid: totalPaid / 100,
    bankProfit: bankProfit / 100,
    netMargin: (totalMoved - totalPaid) / 100,
    solvencyWarning: false,
  };
  if (exchangeRate != null) settlement.exchangeRate = exchangeRate;
  return settlement;
}

/* ───────────────────────── Mensajes de WhatsApp ───────────────────────── */

/** Los textos que la pelea guardó; las de antes conservan los de entonces. */
export const templatesOf = (round) => round.templates ?? LEGACY_TEMPLATES;

const groupBy = (items, keyOf) => items.reduce((groups, item) => groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]), new Map());
const phoneOf = (op) => op.phoneE164 ?? op.phone;

/** Lo que dice cada mensaje sin acumulados ni listas, que cambien no es motivo para reenviar. */
const comparable = (round, templates) => buildMessages(normalizeRound(round), { templates, compare: true });

/** Qué jugadas van juntas en los mensajes de cada teléfono. */
const partitionByPhone = (messages) =>
  new Map(
    [...groupBy(messages, (message) => phoneKey(message.ops[0]))].map(([phone, own]) => [
      phone,
      JSON.stringify(own.map((message) => message.ops.map((op) => op.id).sort()).sort()),
    ]),
  );

/** Motivos por los que cambia el mensaje de un teléfono entre la ronda guardada y la editada. */
function resendReasons(before, after, previous, next) {
  const reasons = [];
  if (before.currency !== after.currency) reasons.push('currency_changed');
  else if (
    after.currency === 'CUP' &&
    Number(before.exchangeRate) !== Number(after.exchangeRate) &&
    // A quien apostó en pesos el cambio solo lo afecta si gana y su contrario apostó en dólares
    (next.ops.some((op) => op.rawCurrency !== 'CUP') ||
      next.ops.some((op) => op.won && after.entries.some((other) => other.pair === op.pair && other.status === 'LOST' && other.amountCurrency !== 'CUP')))
  ) {
    reasons.push('exchange_rate_changed');
  }
  if (before.winnerColor !== after.winnerColor) reasons.push('winner_color_changed');
  if (!previous.combined && next.combined) reasons.push('becomes_combined');
  if (previous.combined && !next.combined) reasons.push('stops_being_combined');

  const colors = (group) => group.ops.map((op) => op.side).sort().join(',');
  // Lo que ganó cuenta como monto: cambia cuando cambia lo que apostó su contrario
  const typed = (group) => group.ops.map((op) => `${op.side}:${op.rawAmount}:${op.rawCurrency}:${op.net}`).sort().join('|');
  if (typed(previous) !== typed(next)) reasons.push(colors(previous) === colors(next) ? 'amounts_changed' : 'entries_changed');

  return reasons.length ? reasons : ['text_changed'];
}

/** Las mismas apuestas una a una: de quién, a qué teléfono y de qué lado. */
const bets = (ops) => JSON.stringify(ops.map((op) => JSON.stringify([op.bettorId, op.name, phoneOf(op), op.side])).sort());
const bothSides = (ops) => new Set(ops.map((op) => op.side)).size > 1;

/**
 * A quién se le vuelve a escribir si la ronda guardada (`before`) pasa a `after` (ambas en la forma del backend),
 * como el backend: se decide por persona (en las peleas de antes, por teléfono) comparando lo que le pasó dicho con
 * los textos con que queda la ronda. El informe va por teléfono:
 * { resend: [{ phone, reasons }], unchanged, removed: [{ phone, bettorNames }] }, más `keyOf` y `resendKeys` para
 * saber qué mensajes salen. Corregir solo el número de la pelea no reenvía.
 */
export function diffMessages(before, after) {
  const templates = templatesOf(after);
  const older = !isPerPerson(templatesOf(before));
  const keyOf = older || !isPerPerson(templates) ? phoneKey : personKey;

  const oldRound = { ...before };
  const newRound = { ...after, fightNumber: before.fightNumber };
  const oldMessages = comparable(oldRound, templates);
  const textsOf = (messages) =>
    new Map([...groupBy(messages, (message) => keyOf(message.ops[0]))].map(([key, own]) => [key, JSON.stringify(own.map((message) => message.text).sort())]));
  const oldTexts = textsOf(oldMessages);
  const newTexts = textsOf(comparable(newRound, templates));
  const oldGroups = groupBy(normalizeRound(oldRound).operations, keyOf);
  const newGroups = groupBy(normalizeRound(newRound).operations, keyOf);

  // Si una pelea de antes cambia además de textos y con eso cambia qué va junto, se vuelve a escribir
  const regrouped = new Set();
  if (older && isPerPerson(templates)) {
    const was = partitionByPhone(comparable(oldRound, templatesOf(before)));
    partitionByPhone(oldMessages).forEach((partition, phone) => was.get(phone) !== partition && regrouped.add(phone));
  }

  const resend = new Map();
  const resendKeys = new Set();
  const changed = new Set();
  const write = (key, phone, reasons) => {
    changed.add(phone);
    if (!newTexts.has(key)) return; // sin WhatsApp: no hay a quién
    resendKeys.add(key);
    resend.set(phone, new Set([...(resend.get(phone) ?? []), ...reasons]));
  };

  newGroups.forEach((ops, key) => {
    const phone = phoneOf(ops[0]);
    const old = oldGroups.get(key);
    if (!old) write(key, phone, ['new_participant']);
    else if (oldTexts.get(key) !== newTexts.get(key)) {
      write(key, phone, resendReasons(before, after, { ops: old, combined: bothSides(old) }, { ops, combined: bothSides(ops) }));
    } else if (bets(old) !== bets(ops) || regrouped.has(phoneKey(ops[0]))) write(key, phone, ['entries_changed']);
  });

  const removed = new Map();
  oldGroups.forEach((ops, key) => {
    if (newGroups.has(key)) return;
    const phone = phoneOf(ops[0]);
    removed.set(phone, new Set([...(removed.get(phone) ?? []), ...ops.map((op) => op.name)]));
  });

  const phones = new Set(normalizeRound(newRound).operations.map(phoneOf));
  return {
    resend: [...resend].map(([phone, reasons]) => ({ phone, reasons: [...reasons] })),
    unchanged: [...phones].filter((phone) => !changed.has(phone)).length,
    removed: [...removed].map(([phone, names]) => ({ phone, bettorNames: [...names] })),
    keyOf,
    resendKeys,
  };
}

/** Cuántos mensajes de WhatsApp genera una ronda (uno por persona; sin agenda, uno por apuesta). */
export const countMessages = (round) => buildMessages(normalizeRound(round), { templates: templatesOf(round) }).length;
