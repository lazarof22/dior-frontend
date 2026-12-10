import axiosClient from './axiosClient';
import { BANK_RATE } from '@/config/app';
import { round2, toNumber } from '@/utils/format';

/**
 * Métodos del Readme §2:  getBankSummary · calculateRound · distributeRound · getHistory
 *
 * El Readme define los endpoints pero no el formato JSON exacto, así que cada
 * método NORMALIZA la respuesta (acepta algunos alias de campo comunes) y
 * entrega a la interfaz siempre la misma forma. Si tu backend usa otros
 * nombres, ajusta únicamente este archivo.
 */

const pick = (obj, keys) => {
  for (const key of keys) {
    if (obj?.[key] !== undefined && obj?.[key] !== null) return obj[key];
  }
  return undefined;
};
const upper = (v) => String(v ?? '').trim().toUpperCase();
const unwrap = (data) => data?.data ?? data ?? {};

/* ───────────────────────── Banco ───────────────────────── */

/** GET /api/bank/summary → { total } (contador "BANCO ACUMULADO (5%)") */
export async function getBankSummary() {
  const { data } = await axiosClient.get('/api/bank/summary');
  const body = unwrap(data);
  const total = toNumber(pick(body, ['total', 'bankTotal', 'accumulated', 'accumulatedTotal', 'balance', 'amount']), 0);
  return { total, updatedAt: pick(body, ['updatedAt', 'updated_at']) ?? null };
}

/* ───────────────────────── Cálculo ───────────────────────── */

const WON_WORDS = ['GANO', 'GANÓ', 'WON', 'WIN', 'WINNER', 'GANADOR'];

function normalizeOperation(op, index) {
  const amount = round2(toNumber(pick(op, ['amount', 'bet', 'monto', 'stake'])));
  const flag = pick(op, ['won', 'isWinner']);
  const won = typeof flag === 'boolean' ? flag : WON_WORDS.includes(upper(pick(op, ['result', 'status', 'outcome'])));
  const net = pick(op, ['net', 'netProfit', 'profit', 'gain', 'ganancia']);
  const lost = pick(op, ['lost', 'loss', 'lostAmount', 'perdida']);

  return {
    id: pick(op, ['id', '_id']) ?? index + 1,
    name: String(pick(op, ['name', 'bettorName', 'nombre']) ?? ''),
    phone: String(pick(op, ['phone', 'whatsapp', 'telefono']) ?? ''),
    side: upper(pick(op, ['side', 'color', 'lado'])),
    amount,
    won,
    // ganancia neta = monto − 5 % (Readme §3.5)
    net: won ? round2(net !== undefined ? toNumber(net) : amount * (1 - BANK_RATE)) : 0,
    lost: won ? 0 : round2(lost !== undefined ? toNumber(lost) : amount),
  };
}

function normalizeCalculation(data, request) {
  const body = unwrap(data);
  const operations = (pick(body, ['operations', 'results', 'items', 'bettors']) ?? []).map(normalizeOperation);
  const bank = pick(body, ['bankProfit', 'bank_profit', 'bankEarnings', 'bankGain', 'bankShare']);

  return {
    calculationId: pick(body, ['calculationId', 'roundId', 'id']) ?? null,
    region: request.region,
    winner: request.winner,
    operations,
    totalBet: round2(operations.reduce((sum, o) => sum + o.amount, 0)),
    totalNet: round2(operations.reduce((sum, o) => sum + o.net, 0)),
    totalLost: round2(operations.reduce((sum, o) => sum + o.lost, 0)),
    bankProfit: round2(
      bank !== undefined
        ? toNumber(bank)
        : operations.filter((o) => o.won).reduce((sum, o) => sum + o.amount * BANK_RATE, 0),
    ),
  };
}

/**
 * POST /api/rounds/calculate
 * Body: { region, winner, bettors: [{ name, phone, amount, side }] }
 * Respuesta esperada: { operations: [{ name, phone, amount, side, won, net, lost }], bankProfit }
 */
export async function calculateRound({ region, winner, bettors }) {
  const request = { region, winner, bettors };
  const { data } = await axiosClient.post('/api/rounds/calculate', request);
  return normalizeCalculation(data, request);
}

/* ───────────────────────── Distribución ───────────────────────── */

/**
 * POST /api/rounds/distribute   (multipart/form-data)
 * Campos: photo (archivo), region, winner, bettors (JSON), calculationId?
 * El backend sube la foto, guarda en PostgreSQL, envía los WhatsApp y suma al banco.
 */
export async function distributeRound({ region, winner, bettors, calculationId, photo }) {
  const form = new FormData();
  if (photo) form.append('photo', photo);
  form.append('region', region);
  form.append('winner', winner);
  form.append('bettors', JSON.stringify(bettors));
  if (calculationId) form.append('calculationId', String(calculationId));

  const { data } = await axiosClient.post('/api/rounds/distribute', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120_000, // la subida de la foto + los mensajes de WhatsApp pueden tardar
  });
  const body = unwrap(data);
  const bankTotal = pick(body, ['bankTotal', 'bank_total']);

  return {
    roundId: pick(body, ['roundId', 'id', '_id']) ?? null,
    messagesSent: toNumber(pick(body, ['messagesSent', 'sent', 'whatsappSent', 'notified']), bettors.length),
    bankTotal: bankTotal !== undefined ? toNumber(bankTotal) : null,
    message: pick(body, ['message']) ?? 'Ronda distribuida correctamente.',
  };
}

/* ───────────────────────── Historial ───────────────────────── */

const STATUS_MAP = {
  COMPLETED: 'COMPLETED',
  COMPLETADA: 'COMPLETED',
  COMPLETADO: 'COMPLETED',
  DISTRIBUTED: 'COMPLETED',
  DISTRIBUIDA: 'COMPLETED',
  DONE: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  CANCELED: 'CANCELLED',
  CANCELADA: 'CANCELLED',
  CANCELADO: 'CANCELLED',
};

const normalizeRegion = (value) => {
  const key = upper(value).replace(/[^A-Z]/g, '');
  if (!key) return null;
  if (key === 'RD' || key.includes('DOMINICANA')) return 'RD';
  if (key.includes('CUBA')) return 'CUBA';
  return key;
};

function normalizeRound(r, index) {
  const bettors = pick(r, ['bettors', 'operations']);
  return {
    id: String(pick(r, ['id', '_id', 'roundId']) ?? `R-${index + 1}`),
    region: normalizeRegion(pick(r, ['region', 'zone', 'country'])),
    date: pick(r, ['date', 'createdAt', 'created_at', 'distributedAt']) ?? null,
    winner: upper(pick(r, ['winner', 'winnerSide', 'ganador'])),
    totalBet: round2(toNumber(pick(r, ['totalBet', 'total_bet', 'totalAmount', 'total', 'amount']))),
    bankProfit: round2(toNumber(pick(r, ['bankProfit', 'bank_profit', 'bankEarnings', 'bankGain']))),
    bettorsCount: toNumber(pick(r, ['bettorsCount', 'bettors_count', 'participants']), Array.isArray(bettors) ? bettors.length : 0),
    status: STATUS_MAP[upper(pick(r, ['status', 'state', 'estado']))] ?? 'COMPLETED',
    photoUrl: pick(r, ['photoUrl', 'photo_url', 'photo']) ?? null,
  };
}

function extractHistory(data, regionCode) {
  const body = data?.data ?? data;
  if (Array.isArray(body)) return body;
  if (!body || typeof body !== 'object') return [];

  const direct = pick(body, ['rounds', 'history', 'items', 'rows']);
  if (Array.isArray(direct)) return direct;

  // Respuesta separada por región: { RD: [...], CUBA: [...] }
  const aliases =
    regionCode === 'RD'
      ? ['RD', 'rd', 'republicaDominicana', 'republica_dominicana', 'REPUBLICA_DOMINICANA', 'dominicana']
      : ['CUBA', 'cuba', 'Cuba'];
  const byRegion = pick(body, aliases);
  return Array.isArray(byRegion) ? byRegion : [];
}

/**
 * GET /api/rounds/history?region=RD|CUBA
 * Lista las apuestas ya liquidadas, separadas por región (Readme §4).
 */
export async function getHistory({ region } = {}) {
  const { data } = await axiosClient.get('/api/rounds/history', { params: region ? { region } : undefined });
  return extractHistory(data, region)
    .map(normalizeRound)
    // Si el backend devolvió ambas regiones mezcladas, filtramos aquí
    .filter((round) => !region || !round.region || round.region === region)
    .sort((a, b) => new Date(b.date ?? 0) - new Date(a.date ?? 0));
}
