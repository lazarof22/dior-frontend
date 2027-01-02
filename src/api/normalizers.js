import { DEFAULT_CURRENCY } from '@/config/app';
import { round2, toNumber } from '@/utils/format';

/**
 * Traducción de las respuestas del backend a lo que consume la interfaz.
 * Es el único sitio que conoce los nombres de campo del backend (`bettorName`, `selectedColor`,
 * `amountBet`…); también lo usa el modo demo para armar sus propias respuestas.
 *
 * Importes: `rawAmount` es lo que el operador escribió, en la moneda `rawCurrency` (`amountCurrency` en el
 * backend), y `amountBet` el monto real en la moneda de la ronda (ya convertido si hacía falta). Los totales
 * (`totalMoved`, `netProfit`, `bankCut`, `payout`, `bankProfit`…) están en la moneda de la ronda.
 */

export const upper = (value) => String(value ?? '').trim().toUpperCase();
export const money = (value) => round2(toNumber(value, 0));
/** Moneda de una ronda: CUP o USD (USD si el backend no la informa). */
export const toCurrency = (value) => (upper(value) === 'CUP' ? 'CUP' : DEFAULT_CURRENCY);

/** Jugada de una liquidación o de una ronda guardada. */
export function normalizeEntry(entry, index = 0) {
  const won = upper(entry?.status) === 'WON';
  const amount = money(entry?.amountBet);
  const net = money(entry?.netProfit);
  const whatsappType = upper(entry?.whatsappType) || (won ? 'SINGLE_WIN' : 'SINGLE_LOSS');
  const whatsappError = entry?.whatsappError ?? null;

  return {
    id: String(entry?.id ?? `n${index + 1}`),
    bettorId: entry?.bettorId ?? null, // null = jugada cargada sin la agenda
    name: String(entry?.bettorName ?? ''),
    phone: String(entry?.phone ?? ''),
    phoneE164: entry?.phoneE164 ?? null,
    // `sendable: false` = ese teléfono no recibirá WhatsApp (en el historial llega como `invalid_phone`)
    sendable: entry?.sendable !== false && whatsappError !== 'invalid_phone',
    side: upper(entry?.selectedColor),
    rawAmount: entry?.rawAmount != null ? money(entry.rawAmount) : amount,
    rawCurrency: toCurrency(entry?.amountCurrency), // moneda en la que se escribió `rawAmount`
    messageCurrency: entry?.messageCurrency ? toCurrency(entry.messageCurrency) : null, // null = la de la ronda
    pair: Number.isInteger(entry?.pair) ? entry.pair : null, // null = guardada antes de las parejas
    commissionExempt: entry?.commissionExempt === true, // cobra el 100 %: lo pone el servidor desde la agenda
    amount,
    won,
    status: won ? 'WON' : 'LOST',
    net,
    bankCut: entry?.bankCut != null ? money(entry.bankCut) : won ? round2(amount - net) : 0,
    payout: money(entry?.payout),
    loss: entry?.loss != null ? money(entry.loss) : won ? 0 : amount,
    whatsappType,
    virado: whatsappType === 'SWITCHED_BOTH',
    whatsappStatus: upper(entry?.whatsappStatus) || null, // PENDING | SENT | FAILED
    whatsappError,
  };
}

const rateOrNull = (value) => {
  const n = Number(value);
  return value != null && value !== '' && Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * Liquidación (respuesta de `calculate`, y también el cuerpo de una ronda):
 * { region, currency, exchangeRate, winner, operations[], totalBet, totalPaid, bankProfit, netMargin,
 *   solvencyWarning, totalNet, totalLost }
 * `fallback` completa lo que la respuesta no repita (región, moneda, ganador, cambio de la petición).
 */
export function normalizeSettlement(data, fallback = {}) {
  const currency = toCurrency(data?.currency ?? fallback.currency);
  const operations = (data?.entries ?? []).map(normalizeEntry);

  return {
    region: data?.region ?? fallback.region ?? null,
    currency,
    exchangeRate: rateOrNull(data?.exchangeRate ?? fallback.exchangeRate), // en USD solo si algún mensaje va en pesos
    winner: upper(data?.winnerColor ?? fallback.winner),
    operations,
    totalBet: money(data?.totalMoved),
    totalPaid: money(data?.totalPaid),
    bankProfit: money(data?.bankProfit),
    netMargin: money(data?.netMargin),
    // true = la ronda paga más de lo que recauda: se avisa, pero no se bloquea nada
    solvencyWarning: data?.solvencyWarning === true,
    totalNet: round2(operations.reduce((total, op) => total + op.net, 0)),
    totalLost: round2(operations.reduce((total, op) => total + op.loss, 0)),
  };
}

/** Ronda guardada (historial, distribute, anular y editar): la liquidación más sus metadatos. */
export function normalizeRound(round) {
  const settlement = normalizeSettlement(round);
  const revision = Number(round?.revision);

  return {
    ...settlement,
    id: String(round?.id ?? ''),
    // Las rondas anteriores a la agenda no tienen número ni día de pelea
    fightNumber: round?.fightNumber ?? null,
    fightDate: round?.fightDate ?? null,
    date: round?.createdAt ?? null,
    revision: Number.isInteger(revision) ? revision : null,
    editedAt: round?.editedAt ?? null,
    voidedAt: round?.voidedAt ?? null,
    voidedReason: round?.voidedReason ?? null,
    voided: Boolean(round?.voidedAt),
    photoUrl: round?.photoUrl ?? null,
    photoExpired: round?.photoUrl === null, // el backend la manda null cuando venció; sin el campo no se sabe
    bettorsCount: settlement.operations.length,
  };
}

/**
 * Resumen del banco (`GET /api/bank/summary`; también `bank.before/after/delta` de una edición).
 * Siempre dos cifras separadas, CUP y USD: nunca se suman entre sí.
 */
export function normalizeBank(data) {
  // `bank.before/after/delta` de una edición debería repetir los campos del resumen; por si alguna cifra llega
  // como `{ USD: 10, CUP: 20 }`, también se acepta (solo números sueltos).
  const bare = (code) => (typeof data?.[code] === 'number' ? data[code] : undefined);
  return {
    balances: { USD: money(data?.totalBalanceUSD ?? bare('USD')), CUP: money(data?.totalBalanceCUP ?? bare('CUP')) },
    moved: { USD: money(data?.totalMovedUSD), CUP: money(data?.totalMovedCUP) },
    roundsCount: toNumber(data?.roundsCount, 0),
    updatedAt: data?.updatedAt ?? null,
  };
}

/** Saldo de un apostador en una moneda: positivo = va arriba. */
const normalizeBalance = (balance) => ({ today: money(balance?.today), week: money(balance?.week), total: money(balance?.total) });
export const normalizeBalances = (balances) => ({ USD: normalizeBalance(balances?.USD), CUP: normalizeBalance(balances?.CUP) });

/** Apostador de la agenda. */
export const normalizeBettor = (bettor) => ({
  id: String(bettor?.id ?? ''),
  name: String(bettor?.name ?? ''),
  phone: String(bettor?.phone ?? ''),
  active: bettor?.active !== false,
  commissionExempt: bettor?.commissionExempt === true,
  balances: bettor?.balances ? normalizeBalances(bettor.balances) : null, // solo viene en la lista de la agenda
});

/** Semana vieja de un apostador: sus peleas ya se borraron y queda lo que ganó o perdió en cada moneda. */
export const normalizeWeek = (week) => ({ start: week?.weekStart ?? null, end: week?.weekEnd ?? null, USD: money(week?.USD), CUP: money(week?.CUP) });

/** Pelea del historial de un apostador, con sus apuestas y lo que ganó o perdió (`net`). */
export const normalizeBettorFight = (fight) => ({
  roundId: String(fight?.roundId ?? ''),
  number: fight?.fightNumber ?? null,
  date: fight?.fightDate ?? null,
  region: fight?.region ?? null,
  currency: toCurrency(fight?.currency),
  winner: upper(fight?.winnerColor),
  net: money(fight?.net),
  bets: (fight?.bets ?? []).map((bet) => ({
    id: String(bet?.entryId ?? ''),
    side: upper(bet?.selectedColor),
    amount: money(bet?.amountBet),
    won: upper(bet?.status) === 'WON',
    net: money(bet?.net),
  })),
});

/** Mensajes de WhatsApp con el texto exacto que arma el backend, listos para pintar. */
export const normalizeMessages = (messages) =>
  (messages ?? []).map((message, index) => ({
    key: `${message?.phone}-${index}`,
    type: upper(message?.type),
    phone: String(message?.phone ?? ''),
    names: (message?.bettorNames ?? []).map(String),
    text: String(message?.caption ?? ''),
  }));

/** `messages` de una edición: a quién se reenvía (con motivos), cuántos quedan igual y quién sale. */
export function normalizeEditMessages(data) {
  const list = (value) => (Array.isArray(value) ? value.map(String) : []);
  return {
    resend: (data?.resend ?? []).map((item) => ({ phone: String(item?.phone ?? ''), reasons: list(item?.reasons) })),
    unchanged: toNumber(data?.unchanged, 0),
    removed: (data?.removed ?? []).map((item) => ({ phone: String(item?.phone ?? ''), bettorNames: list(item?.bettorNames) })),
  };
}
