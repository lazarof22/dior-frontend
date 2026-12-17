import axiosClient from './axiosClient';
import { CUP_SENT_IN_THOUSANDS, DEFAULT_CURRENCY } from '@/config/app';
import { realAmount, round2, toNumber } from '@/utils/format';
import { viradoFlags } from '@/utils/virado';

/**
 * Métodos del Readme §2:  getBankSummary · calculateRound · distributeRound · getHistory
 *
 * El contrato real del backend está en `docs/API.md` (repo backend). La interfaz sigue
 * trabajando con su propio shape (bet `winner`/`bettors`, rondas con `date`/`totalBet`/`status`),
 * así que este módulo es el único lugar que traduce en los dos sentidos: lo que sale usa los
 * nombres del backend y lo que vuelve se normaliza a lo que consumen los componentes.
 */

const upper = (value) => String(value ?? '').trim().toUpperCase();
const money = (value) => round2(toNumber(value, 0));
/** Moneda de una ronda: CUP o USD (si el backend no la informa, USD como antes). */
const toCurrency = (value) => (upper(value) === 'CUP' ? 'CUP' : DEFAULT_CURRENCY);

/** Nueva clave de idempotencia por distribución (el backend la exige y repite ronda si se reusa). */
const newIdempotencyKey = () => crypto.randomUUID();

/* ───────────────────────── Banco ───────────────────────── */

/**
 * Saldo de una moneda dentro del resumen del banco. El Readme v3 pide el contador en CUP y USD
 * sin fijar los nombres de los campos, así que se aceptan las formas habituales:
 *   { balances: { CUP, USD } } · { totalBalance: { CUP, USD } } · { totalBalanceCUP, totalBalanceUSD }
 * y, para un backend anterior a la moneda, un `totalBalance` numérico que cuenta como USD.
 */
function readBalance(data, currency) {
  const code = currency.toLowerCase();
  const group = [data?.balances, data?.totalBalance, data?.bank].find((o) => o && typeof o === 'object');
  const nested = group && Object.keys(group).find((key) => key.toLowerCase() === code);
  if (nested !== undefined) return group[nested];

  const flat = Object.keys(data ?? {}).find((key) => /balance|bank/i.test(key) && key.toLowerCase().includes(code));
  if (flat !== undefined) return data[flat];

  return currency === DEFAULT_CURRENCY && typeof data?.totalBalance !== 'object' ? data?.totalBalance : 0;
}

/**
 * GET /api/bank/summary →
 * { totalBalance, totalMoved, roundsCount, updatedAt } + el saldo en CUP (ver `readBalance`)
 *
 * Los saldos son el contador "BANCO ACUMULADO (5%)" en CUP y USD (Readme v3 §4); `total` sigue
 * siendo el de USD. El historial del panel se arma con las rondas, pero los totales se exponen
 * tal como los devuelve el backend.
 */
export async function getBankSummary() {
  const { data } = await axiosClient.get('/api/bank/summary');
  const balances = { USD: money(readBalance(data, 'USD')), CUP: money(readBalance(data, 'CUP')) };

  return {
    total: balances.USD,
    balances,
    totalMoved: money(data?.totalMoved),
    roundsCount: toNumber(data?.roundsCount, 0),
    updatedAt: data?.updatedAt ?? null,
  };
}

/* ───────────────────────── Cálculo ───────────────────────── */

/**
 * Una jugada de la UI (`name`/`side`/`amount`) al shape del backend. En CUP el monto es el que
 * escribió el operador, en miles (20 = 20,000 CUP): ver `CUP_SENT_IN_THOUSANDS`.
 */
function toEntryDto(bettor, currency) {
  const typed = round2(toNumber(bettor?.amount));
  return {
    bettorName: String(bettor?.name ?? '').trim(),
    phone: String(bettor?.phone ?? '').trim(),
    selectedColor: upper(bettor?.side),
    amountBet: currency === 'CUP' && !CUP_SENT_IN_THOUSANDS ? realAmount(typed, 'CUP') : typed,
  };
}

/** Cuerpo de `calculate` y de `entries` en `distribute`: { region, winnerColor, currency, entries }. */
function toRoundDto({ region, winner, bettors, currency }) {
  const code = toCurrency(currency);
  return {
    region: upper(region),
    winnerColor: upper(winner),
    currency: code,
    entries: (bettors ?? []).map((bettor) => toEntryDto(bettor, code)),
  };
}

/**
 * Una jugada liquidada por el backend
 * (`{ bettorName, phone, phoneE164, sendable, selectedColor, amountBet, status, netProfit,
 *     bankCut, payout, loss }`) al shape que pinta la lista de resultados.
 * `virado` llega marcado por el backend si lo informa (`virado`, `isVirado` o `status: 'VIRADO'`);
 * en `normalizeCalculation` se completa con la detección por teléfono. `message` es el texto
 * exacto de WhatsApp, si el backend lo devuelve.
 */
function normalizeOperation(entry, index) {
  const status = upper(entry?.status);
  const won = status === 'WON';
  const amount = money(entry?.amountBet);
  const net = money(entry?.netProfit);

  return {
    id: entry?.id ?? index + 1,
    name: String(entry?.bettorName ?? ''),
    phone: String(entry?.phone ?? ''),
    side: upper(entry?.selectedColor),
    amount,
    won,
    net,
    lost: money(entry?.loss),
    bankCut: entry?.bankCut != null ? money(entry.bankCut) : won ? round2(amount - net) : 0,
    virado: status === 'VIRADO' || entry?.virado === true || entry?.isVirado === true,
    viradoOnly: status === 'VIRADO',
    message: typeof entry?.message === 'string' && entry.message.trim() ? entry.message : null,
  };
}

function normalizeCalculation(data, request) {
  const currency = toCurrency(data?.currency ?? request.currency);
  const raw = (data?.entries ?? []).map(normalizeOperation);
  const flags = viradoFlags(raw);
  const operations = raw.map((op, index) => ({ ...op, virado: op.virado || flags[index] }));
  const totalBet = money(data?.totalMoved);

  // Control de unidades: lo que devuelve el servidor debe coincidir con lo que se escribió (en CUP,
  // multiplicado por 1000). Si no, el contrato de moneda no está alineado y se avisa antes de distribuir.
  const expected = round2((request.bettors ?? []).reduce((sum, b) => sum + realAmount(toNumber(b?.amount), currency), 0));

  return {
    // El cálculo es una simulación: el backend no devuelve id ni escribe nada.
    calculationId: null,
    region: data?.region ?? request.region,
    winner: upper(data?.winnerColor ?? request.winner),
    currency,
    operations,
    totalBet,
    totalNet: round2(operations.reduce((sum, op) => sum + op.net, 0)),
    totalLost: round2(operations.reduce((sum, op) => sum + op.lost, 0)),
    bankProfit: money(data?.bankProfit),
    amountCheck: { expected, received: totalBet, ok: Math.abs(expected - totalBet) < 0.01 },
  };
}

/**
 * POST /api/rounds/calculate
 * Envía { region, winnerColor, currency, entries: [{ bettorName, phone, selectedColor, amountBet }] }
 * y devuelve la liquidación normalizada a { currency, operations: [{ name, phone, side, amount, won,
 * net, lost, bankCut, virado }], totalBet, totalNet, totalLost, bankProfit }.
 */
export async function calculateRound({ region, winner, bettors, currency }) {
  const request = { region, winner, bettors, currency };
  const { data } = await axiosClient.post('/api/rounds/calculate', toRoundDto(request));
  return normalizeCalculation(data, request);
}

/* ───────────────────────── Distribución ───────────────────────── */

/**
 * POST /api/rounds/distribute   (multipart/form-data)
 * Campos: photo (archivo obligatorio), region, winnerColor, currency, entries (JSON) e Idempotency-Key.
 * Responde { replayed, queued, bank: { totalBalance, ... }, round: { id, ... } }: se normaliza
 * a lo que consume el panel después de distribuir (ronda, total del banco y mensajes encolados).
 */
export async function distributeRound({ region, winner, bettors, currency, photo }) {
  const { region: regionDto, winnerColor, currency: currencyDto, entries } = toRoundDto({ region, winner, bettors, currency });

  const form = new FormData();
  if (photo) form.append('photo', photo);
  form.append('region', regionDto);
  form.append('winnerColor', winnerColor);
  form.append('currency', currencyDto);
  form.append('entries', JSON.stringify(entries));

  const { data } = await axiosClient.post('/api/rounds/distribute', form, {
    headers: {
      'Content-Type': 'multipart/form-data',
      'Idempotency-Key': newIdempotencyKey(),
    },
    timeout: 120_000, // la subida de la foto + el envío de WhatsApp pueden tardar
  });

  return {
    roundId: data?.round?.id ?? null,
    // `queued` son los mensajes encolados en esta petición (0 en un reintento idempotente).
    messagesSent: toNumber(data?.queued, 0),
    bankTotal: data?.bank?.totalBalance !== undefined ? money(data.bank.totalBalance) : null,
    message: 'Ronda distribuida correctamente.',
  };
}

/* ───────────────────────── Historial ───────────────────────── */

/**
 * Una jugada del historial
 * (`{ id, bettorName, phone, phoneE164, selectedColor, amountBet, netProfit, bankCut, payout,
 *     status, whatsappStatus, whatsappError }`) al shape del detalle del panel.
 * El historial no trae `loss`: lo perdido por una jugada perdedora es su monto completo.
 */
function normalizeHistoryEntry(entry, index) {
  const won = upper(entry?.status) === 'WON';

  return {
    id: String(entry?.id ?? index + 1),
    name: String(entry?.bettorName ?? ''),
    phone: String(entry?.phone ?? ''),
    phoneE164: entry?.phoneE164 ?? null,
    side: upper(entry?.selectedColor),
    amount: money(entry?.amountBet),
    won,
    net: money(entry?.netProfit),
    lost: won ? 0 : money(entry?.amountBet),
    whatsappStatus: upper(entry?.whatsappStatus),
    whatsappError: entry?.whatsappError ?? null,
  };
}

/**
 * Una ronda del backend (`{ id, region, winnerColor, currency, photoUrl, bankProfit, totalMoved,
 * totalPaid, netMargin, solvencyWarning, createdAt, entries }`) a la fila que pinta la tabla.
 * Los importes de la ronda están en su `currency` (CUP o USD).
 */
function normalizeRound(round) {
  const entries = (round?.entries ?? []).map(normalizeHistoryEntry);

  return {
    id: String(round?.id ?? ''),
    region: round?.region ?? null,
    date: round?.createdAt ?? null,
    currency: toCurrency(round?.currency),
    winner: upper(round?.winnerColor),
    totalBet: money(round?.totalMoved),
    bankProfit: money(round?.bankProfit),
    bettorsCount: entries.length,
    // El backend solo devuelve rondas distribuidas: no existe un estado de cancelación.
    status: 'COMPLETED',
    photoUrl: round?.photoUrl ?? null,
    entries,
  };
}

/**
 * GET /api/rounds/history?region=RD|CUBA
 * El backend filtra por región y devuelve { rounds: [...], pagination }. Llega la más reciente
 * primero: no se reordena ni se vuelve a filtrar acá.
 */
export async function getHistory({ region } = {}) {
  const { data } = await axiosClient.get('/api/rounds/history', {
    params: region ? { region } : undefined,
  });
  return (data?.rounds ?? []).map(normalizeRound);
}
