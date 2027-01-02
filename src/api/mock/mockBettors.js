import { getBettors, getRounds, havanaDate, saveBettors } from './mockDb';
import { ApiError, resolvePhone, validationError } from './mockEngine';
import { exchange, opponentNames } from './mockMessages';
import { normalizeSettlement } from '@/api/normalizers';
import { round2 } from '@/utils/format';
import { nameKey } from '@/utils/bettorName';

/** Agenda, saldos y lectura de la lista en el modo demo, con las reglas del backend. */

const byName = (a, b) => a.name.localeCompare(b.name, 'es');
const conflict = (code, message) => new ApiError(409, code, message);
const missing = () => new ApiError(404, 'NOT_FOUND', 'El apostador no existe');
const describe = (bettor) => `«${bettor.name}»${bettor.active ? '' : ' (desactivado)'}`;

/** Lo que una jugada le suma o le resta al saldo. En el backend: `bettors/balances.ts`. */
const entryNet = (entry) => (entry.status === 'WON' ? entry.netProfit : -entry.amountBet);
const sumNet = (entries) => round2(entries.reduce((total, entry) => total + entryNet(entry), 0));

/** Lunes de la semana de una fecha "2026-12-25". */
function weekStart(date) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/* El demo no borra peleas: estas semanas viejas hacen de resumen, como las que deja la limpieza del backend. */
const SUMMARIES = { 'b-1': [[5, 65, -5000], [6, -40, 0]], 'b-2': [[5, -25, 12500]] }; // [hace cuántas semanas, USD, CUP]
const summarizedWeeksOf = (id) =>
  (SUMMARIES[id] ?? []).map(([ago, USD, CUP]) => {
    const monday = addDays(weekStart(havanaDate()), -7 * ago);
    return { weekStart: monday, weekEnd: addDays(monday, 6), USD, CUP };
  });

/* ───────────────────────── Agenda ───────────────────────── */

export function listBettors({ search = '', includeInactive }) {
  const key = nameKey(search);
  const digits = search.replace(/\D/g, '');
  if (search.trim() && !key) return [];
  return getBettors()
    .filter((bettor) => (includeInactive || bettor.active) && (nameKey(bettor.name).includes(key) || (digits && bettor.phone.includes(digits))))
    .sort(byName)
    .map((bettor) => ({ ...bettor, balances: balancesOf(bettor.id) }));
}

function checkFields({ name, phone, region = 'CUBA', commissionExempt }, own) {
  const fields = {};
  const others = getBettors().filter((bettor) => bettor.id !== own?.id);
  if (name !== undefined) {
    fields.name = String(name).trim();
    if (!nameKey(fields.name)) throw validationError('El nombre tiene que tener al menos una letra o un número');
    const owner = others.find((bettor) => nameKey(bettor.name) === nameKey(fields.name));
    if (owner) throw conflict('BETTOR_NAME_TAKEN', `Ya existe el apostador ${describe(owner)}: no puede haber dos con el mismo nombre`);
  }
  if (phone !== undefined) {
    fields.phone = resolvePhone(region, phone).phoneE164;
    if (!fields.phone) throw validationError('phone no es un número de WhatsApp válido');
    const owner = others.find((bettor) => bettor.phone === fields.phone);
    if (owner) throw conflict('BETTOR_PHONE_TAKEN', `Ese teléfono ya es del apostador ${describe(owner)}`);
  }
  if (commissionExempt !== undefined) {
    if (typeof commissionExempt !== 'boolean') throw validationError('commissionExempt debe ser verdadero o falso.');
    fields.commissionExempt = commissionExempt;
  }
  return fields;
}

export function createBettor(body) {
  const fields = checkFields({ ...body, name: body.name ?? '', phone: body.phone ?? '' });
  const bettor = { id: `b-${Date.now()}`, commissionExempt: false, ...fields, active: true, createdAt: new Date().toISOString() };
  saveBettors([...getBettors(), bettor]);
  return bettor;
}

export function updateBettor(id, body) {
  const bettor = getBettors().find((item) => item.id === id);
  if (!bettor) throw missing();
  const updated = { ...bettor, ...checkFields(body, bettor), ...(typeof body.active === 'boolean' ? { active: body.active } : {}) };
  saveBettors(getBettors().map((item) => (item.id === id ? updated : item)));
  return updated;
}

/** Peleas activas en las que apostó, la más reciente primero. */
const fightsOf = (id) => getRounds().filter((round) => !round.voidedAt && round.fightDate && round.entries.some((entry) => entry.bettorId === id));

/** Saldo de hoy, de la semana en curso y total de un apostador, por moneda. */
function balancesOf(id) {
  const rounds = fightsOf(id);
  const today = havanaDate();
  const total = (currency, matches) =>
    sumNet(rounds.filter((round) => round.currency === currency && matches(round)).flatMap((round) => round.entries.filter((entry) => entry.bettorId === id)));
  const balance = (currency) => ({
    today: total(currency, (round) => round.fightDate === today),
    week: total(currency, (round) => round.fightDate >= weekStart(today) && round.fightDate <= today),
    total: round2(summarizedWeeksOf(id).reduce((sum, week) => sum + week[currency], total(currency, () => true))),
  });
  return { USD: balance('USD'), CUP: balance('CUP') };
}

export function bettorHistory(id, { limit, offset }) {
  const bettor = getBettors().find((item) => item.id === id);
  if (!bettor) throw missing();

  const own = (round) => round.entries.filter((entry) => entry.bettorId === id);
  const rounds = fightsOf(id);

  return {
    bettor,
    balances: balancesOf(id),
    summarizedWeeks: summarizedWeeksOf(id),
    fights: rounds.slice(offset, offset + limit).map((round) => ({
      roundId: round.id,
      fightNumber: round.fightNumber,
      fightDate: round.fightDate,
      region: round.region,
      currency: round.currency,
      winnerColor: round.winnerColor,
      net: sumNet(own(round)),
      bets: own(round).map((entry) => ({
        entryId: entry.id,
        selectedColor: entry.selectedColor,
        amountBet: entry.amountBet,
        status: entry.status,
        net: entryNet(entry),
      })),
    })),
    pagination: { total: rounds.length, limit, offset },
  };
}

/* ───────────────────────── Peleas ───────────────────────── */

/**
 * Acumulados de cada apostador de la ronda, con todas sus peleas vigentes de la semana y en la moneda de su
 * mensaje: el saldo del día, el de la semana y cada pelea con su contrario. Cada pelea se convierte con su cambio
 * o, si no tiene, con el de esta; sin ninguno, va aparte.
 */
export function fightBalances(round) {
  const monday = weekStart(round.fightDate);
  const sunday = addDays(monday, 6);
  const others = getRounds().filter((other) => other.id !== round.id && !other.voidedAt && other.fightDate >= monday && other.fightDate <= sunday);
  const ids = new Set(round.entries.map((entry) => entry.bettorId).filter(Boolean));

  return new Map(
    [...ids].map((id) => {
      const own = (fight) => fight.entries.filter((entry) => entry.bettorId === id);
      const told = (round.exchangeRate == null ? null : own(round)[0].messageCurrency) ?? round.currency;
      const fights = [round, ...others.filter((other) => own(other).length > 0)].map((fight) => {
        const rate = fight.exchangeRate ?? round.exchangeRate;
        const same = fight.currency === told || rate == null;
        const { operations } = normalizeSettlement(fight);
        return {
          current: fight === round,
          number: fight.fightNumber,
          date: fight.fightDate,
          currency: same ? fight.currency : told,
          amount: same ? sumNet(own(fight)) : exchange(sumNet(own(fight)), told, rate),
          contrarios: opponentNames(operations.filter((op) => op.bettorId === id), operations),
        };
      });
      const balance = (list) => {
        const total = new Map([[told, 0]]);
        list.forEach(({ currency, amount }) => total.set(currency, round2((total.get(currency) ?? 0) + amount)));
        return [...total].filter(([currency, amount]) => currency === told || amount !== 0).map(([currency, amount]) => ({ currency, amount }));
      };
      return [id, { today: balance(fights.filter((fight) => fight.date === round.fightDate)), week: balance(fights), fights }];
    }),
  );
}

/** true si otra pelea vigente del mismo día ya lleva ese número. */
export const isFightNumberTaken = ({ id, fightDate, fightNumber }) =>
  fightNumber != null && getRounds().some((round) => round.id !== id && !round.voidedAt && round.fightDate === fightDate && round.fightNumber === fightNumber);

/** Buscador del historial: nombre, teléfono (4 cifras o más), número de pelea, fecha (25/12), total o comienzo del ID. */
export function matchesSearch(round, text) {
  const query = String(text ?? '').trim();
  if (!query) return true;
  const key = nameKey(query);
  if (key && round.entries.some((entry) => nameKey(entry.bettorName).includes(key))) return true;
  const digits = query.replace(/\D/g, '');
  if (digits.length >= 4 && /^[\d\s+().-]+$/.test(query) && round.entries.some((entry) => String(entry.phone).replace(/\D/g, '').includes(digits))) return true;
  const fight = /^(?:pelea\s*)?#?(\d{1,4})$/i.exec(query);
  if (fight && round.fightNumber === Number(fight[1])) return true;
  const total = query.replace(/^\$|\s*(?:usd|cup)$/gi, '').replace(/,(?=\d{3})/g, '');
  if (/^\d{1,13}(?:\.\d{1,2})?$/.test(total) && round.totalMoved === Number(total)) return true;
  const id = query.replace(/^#/, '').toLowerCase();
  if (id.length >= 6 && String(round.id).toLowerCase().startsWith(id)) return true;
  const date = /^(\d{1,2})\/(\d{1,2})(?:\/(?:20)?(\d{2}))?$/.exec(query);
  if (!date) return false;
  const [year, month, day] = (round.fightDate ?? havanaDate(new Date(round.createdAt))).split('-');
  return Number(day) === Number(date[1]) && Number(month) === Number(date[2]) && (!date[3] || year.slice(2) === date[3]);
}

/** Número pedido o el siguiente del día. */
export function pickFightNumber(value, date) {
  if (value == null || value === '') {
    return Math.max(0, ...getRounds().filter((round) => round.fightDate === date).map((round) => round.fightNumber)) + 1;
  }
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 9999) throw validationError('fightNumber debe ser un entero entre 1 y 9999');
  return number;
}

/** Completa nombre y teléfono de las jugadas con `bettorId`; al editar conserva los que ya tenía la ronda. */
export function resolveBettors(body, previous = null) {
  if (!Array.isArray(body?.entries)) return body;
  return {
    ...body,
    entries: body.entries.map((entry) => {
      if (!entry?.bettorId) return entry;
      if (previous && !previous.fightDate) {
        throw validationError('Esta ronda es anterior al historial: sus jugadas no admiten apostadores de la agenda');
      }
      const kept = previous?.entries.find((item) => item.bettorId === entry.bettorId && [item.phone, item.phoneE164].includes(entry.phone));
      if (kept) return { ...entry, bettorName: kept.bettorName, phone: kept.phone };
      const bettor = getBettors().find((item) => item.id === entry.bettorId);
      if (!bettor) throw validationError('El apostador no existe en la agenda');
      if (!bettor.active) throw validationError(`El apostador «${bettor.name}» está desactivado`);
      return { ...entry, bettorName: bettor.name, phone: bettor.phone };
    }),
  };
}

/**
 * El «sin 5 %» de cada jugada lo pone siempre el servidor desde la agenda: lo que mande el cliente no vale. Al editar
 * (`previous`), quien ya estaba en la pelea conserva lo que se guardó.
 */
export function withExemptions(body, previous = null) {
  if (!Array.isArray(body?.entries)) return body;
  const bettors = getBettors();
  return {
    ...body,
    entries: body.entries.map((entry) => {
      const source = entry?.bettorId
        ? (previous?.entries.find((item) => item.bettorId === entry.bettorId) ?? bettors.find((bettor) => bettor.id === entry.bettorId))
        : null;
      return { ...entry, commissionExempt: source?.commissionExempt === true };
    }),
  };
}

/* ───────────────────────── Lista de WhatsApp ───────────────────────── */

const AMOUNTS = /\$?\s*(\d[\d.,]*)(?:\s*(?:\/|-|a|x|vs|contra)\s*\$?\s*(\d[\d.,]*))?/i;
const cleanName = (text) => text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})]+$/gu, '').replace(/\s+/g, ' ');

function matchSide(name, amount) {
  const wanted = nameKey(name);
  const bettors = getBettors();
  const exact = bettors.find((bettor) => nameKey(bettor.name) === wanted);
  if (exact?.active) return { name, amount, bettor: exact, suggestions: [] };
  // El backend compara letra por letra; al demo le basta con los que empiezan igual
  const similar = bettors.filter((bettor) => bettor.active && nameKey(bettor.name).slice(0, 3) === wanted.slice(0, 3));
  return { name, amount, bettor: null, suggestions: [...(exact ? [exact] : []), ...similar].slice(0, 3) };
}

/** Versión reducida de `bet-list.ts` del backend: "Koki. 20/16. Yulixan", "Koki 20 a 16 Yulixan" o
 * "Koki 20 Yulixan", con encabezado "Arriba Abajo" o los gallos, y "Ganó" o "G". */
export function parseList(text) {
  if (!String(text ?? '').trim()) throw validationError('text es obligatorio');
  const pairs = [];
  const issues = [];
  let winnerColor = null;
  let roosters = null;

  String(text)
    .split(/\r?\n/)
    .forEach((original, index) => {
      const raw = original.trim();
      if (!raw) return;
      const key = nameKey(raw);
      if (/^(arriba|abajo|azul|blanco|gano|g| )+$/.test(key)) {
        if (/gano|g$/.test(key)) winnerColor = /abajo|blanco/.test(key) || original.search(/g/i) > 10 ? 'BLANCO' : 'AZUL';
        return;
      }
      const heading = pairs.length === 0 && !/\d/.test(raw) ? raw.split(/\s{2,}|\t/).map(cleanName) : [];
      if (!roosters && heading.length === 2) {
        roosters = { up: heading[0], down: heading[1] };
        return;
      }
      const issue = (reason) => issues.push({ line: index + 1, raw, reason });
      const match = AMOUNTS.exec(raw);
      if (!match) return issue('unreadable');
      const names = [raw.slice(0, match.index), raw.slice(match.index + match[0].length)].map(cleanName);
      const amounts = [match[1], match[2] ?? match[1]].map((value) => value.replace(/[.,]+$/, ''));
      if (names.some((name) => !name)) return issue('missing_name');
      if (amounts.some((value) => !/^\d+([.,]\d{1,2})?$/.test(value))) return issue('ambiguous_amount');
      const [up, down] = amounts.map((value) => Number(value.replace(',', '.')));
      if (!up || !down) return issue('invalid_amount');
      pairs.push({ line: index + 1, raw, up: matchSide(names[0], up), down: matchSide(names[1], down) });
    });

  return { winnerColor, roosters, pairs, issues };
}
