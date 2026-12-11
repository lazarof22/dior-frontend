import axiosClient from './axiosClient';
import { round2, toNumber } from '@/utils/format';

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

/** Nueva clave de idempotencia por distribución (el backend la exige y repite ronda si se reusa). */
const newIdempotencyKey = () => crypto.randomUUID();

/* ───────────────────────── Banco ───────────────────────── */

/**
 * GET /api/bank/summary →
 * { totalBalance, totalMoved, roundsCount, updatedAt }
 *
 * `totalBalance` es el contador "BANCO ACUMULADO (5%)"; el historial del panel se arma con
 * las rondas, pero los totales se exponen tal como los devuelve el backend.
 */
export async function getBankSummary() {
  const { data } = await axiosClient.get('/api/bank/summary');

  return {
    total: money(data?.totalBalance),
    totalMoved: money(data?.totalMoved),
    roundsCount: toNumber(data?.roundsCount, 0),
    updatedAt: data?.updatedAt ?? null,
  };
}

/* ───────────────────────── Cálculo ───────────────────────── */

/** Una jugada de la UI (`name`/`side`/`amount`) al shape del backend. */
function toEntryDto(bettor) {
  return {
    bettorName: String(bettor?.name ?? '').trim(),
    phone: String(bettor?.phone ?? '').trim(),
    selectedColor: upper(bettor?.side),
    amountBet: round2(toNumber(bettor?.amount)),
  };
}

/** Cuerpo de `calculate` y de `entries` en `distribute`: { region, winnerColor, entries }. */
function toRoundDto({ region, winner, bettors }) {
  return {
    region: upper(region),
    winnerColor: upper(winner),
    entries: (bettors ?? []).map(toEntryDto),
  };
}

/**
 * Una jugada liquidada por el backend
 * (`{ bettorName, phone, phoneE164, sendable, selectedColor, amountBet, status, netProfit,
 *     bankCut, payout, loss }`) al shape que pinta la lista de resultados.
 */
function normalizeOperation(entry, index) {
  const won = upper(entry?.status) === 'WON';

  return {
    id: entry?.id ?? index + 1,
    name: String(entry?.bettorName ?? ''),
    phone: String(entry?.phone ?? ''),
    side: upper(entry?.selectedColor),
    amount: money(entry?.amountBet),
    won,
    net: money(entry?.netProfit),
    lost: money(entry?.loss),
  };
}

function normalizeCalculation(data, request) {
  const operations = (data?.entries ?? []).map(normalizeOperation);

  return {
    // El cálculo es una simulación: el backend no devuelve id ni escribe nada.
    calculationId: null,
    region: data?.region ?? request.region,
    winner: upper(data?.winnerColor ?? request.winner),
    operations,
    totalBet: money(data?.totalMoved),
    totalNet: round2(operations.reduce((sum, op) => sum + op.net, 0)),
    totalLost: round2(operations.reduce((sum, op) => sum + op.lost, 0)),
    bankProfit: money(data?.bankProfit),
  };
}

/**
 * POST /api/rounds/calculate
 * Envía { region, winnerColor, entries: [{ bettorName, phone, selectedColor, amountBet }] }
 * y devuelve la liquidación normalizada a { operations: [{ name, phone, side, amount, won, net, lost }],
 * totalBet, totalNet, totalLost, bankProfit }.
 */
export async function calculateRound({ region, winner, bettors }) {
  const request = { region, winner, bettors };
  const { data } = await axiosClient.post('/api/rounds/calculate', toRoundDto(request));
  return normalizeCalculation(data, request);
}

/* ───────────────────────── Distribución ───────────────────────── */

/**
 * POST /api/rounds/distribute   (multipart/form-data)
 * Campos: photo (archivo obligatorio), region, winnerColor, entries (JSON) e Idempotency-Key.
 * Responde { replayed, queued, bank: { totalBalance, ... }, round: { id, ... } }: se normaliza
 * a lo que consume el panel después de distribuir (ronda, total del banco y mensajes encolados).
 */
export async function distributeRound({ region, winner, bettors, photo }) {
  const { region: regionDto, winnerColor, entries } = toRoundDto({ region, winner, bettors });

  const form = new FormData();
  if (photo) form.append('photo', photo);
  form.append('region', regionDto);
  form.append('winnerColor', winnerColor);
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
 * Una ronda del backend (`{ id, region, winnerColor, photoUrl, bankProfit, totalMoved, totalPaid,
 * netMargin, solvencyWarning, createdAt, entries }`) a la fila que pinta la tabla.
 */
function normalizeRound(round) {
  const entries = (round?.entries ?? []).map(normalizeHistoryEntry);

  return {
    id: String(round?.id ?? ''),
    region: round?.region ?? null,
    date: round?.createdAt ?? null,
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
