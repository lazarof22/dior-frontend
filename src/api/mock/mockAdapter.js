import { AxiosError } from 'axios';
import {
  addRound,
  calculate,
  currencyOf,
  getBankBalances,
  getBankTotal,
  listRounds,
  MOCK_CREDENTIALS,
  MOCK_OPERATOR,
} from './mockDb';
import { CUP_MULTIPLIER, CUP_SENT_IN_THOUSANDS, CURRENCIES, DEFAULT_CURRENCY } from '@/config/app';
import { round2, samePhone } from '@/utils/format';
import { SIDE_KEYS } from '@/utils/regions';
import { viradoFlags } from '@/utils/virado';

/**
 * Adaptador de axios que simula el backend Express (contrato de `docs/API.md` del backend).
 * Se activa con VITE_USE_MOCK=true. Responde con latencia artificial para que
 * se vean los estados de carga (Skeleton, LinearProgress, botones con spinner).
 *
 * Habla el MISMO contrato que el backend real (login `{ user, password }`, rondas con
 * `winnerColor` / `entries`, errores `{ error: { code, message } }`), de modo que `rounds.api.js`
 * y `auth.api.js` funcionan igual con el demo y con el servidor.
 *
 * Moneda (Readme v3): `calculate` y `distribute` reciben `currency` (CUP o USD; si falta, USD). Con
 * `CUP_SENT_IN_THOUSANDS` los montos en CUP llegan en miles (20 = 20,000 CUP) y el demo hace la
 * conversión, igual que se espera del backend; todo lo que devuelve va en montos reales.
 */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const latency = (min = 350, max = 750) => sleep(min + Math.random() * (max - min));

const buildResponse = (config, status, data) => ({
  data,
  status,
  statusText: status < 400 ? 'OK' : 'Error',
  headers: {},
  config,
  request: { mock: true },
});

const ERROR_CODES = { 400: 'VALIDATION_ERROR', 401: 'UNAUTHORIZED', 404: 'NOT_FOUND' };

/** Error con la forma del backend: `{ error: { code, message } }`. */
const httpError = (config, status, message) => {
  const response = buildResponse(config, status, {
    error: { code: ERROR_CODES[status] ?? 'ERROR', message },
  });
  const code = status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST;
  return new AxiosError(message, code, config, response.request, response);
};

const parseJson = (raw, fallback = {}) => {
  if (raw && typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

const hasBearer = (config) => {
  const headers = config.headers;
  const value = headers?.Authorization ?? headers?.get?.('Authorization');
  return typeof value === 'string' && value.startsWith('Bearer ');
};

const upper = (value) => String(value ?? '').trim().toUpperCase();

/** Moneda del cuerpo: si falta, USD (como antes de existir la moneda). */
const readCurrency = (value) => (value == null || value === '' ? DEFAULT_CURRENCY : upper(value));

/** Por cuánto se multiplica el monto recibido para tener el real: solo el CUP "en miles". */
const amountFactor = (currency) => (currency === 'CUP' && CUP_SENT_IN_THOUSANDS ? CUP_MULTIPLIER : 1);

/** Jugadas del backend (`bettorName`/`selectedColor`/`amountBet`) al shape que usa `mockDb.calculate`. */
const toBettors = (entries, factor = 1) =>
  (Array.isArray(entries) ? entries : []).map((entry) => ({
    name: entry?.bettorName,
    phone: entry?.phone,
    side: upper(entry?.selectedColor),
    amount: round2(Number(entry?.amountBet) * factor),
  }));

/** Valida el cuerpo de calculate / distribute con los mensajes del backend. */
function validateRound({ winnerColor, currency, entries }) {
  if (!SIDE_KEYS.includes(upper(winnerColor))) return 'winnerColor inválido (esperado AZUL o BLANCO).';
  if (!CURRENCIES.includes(readCurrency(currency))) return 'currency inválida (esperado CUP o USD).';
  if (!Array.isArray(entries) || entries.length === 0) return 'entries debe tener al menos una jugada.';
  const invalid = entries.find(
    (e) =>
      !String(e?.bettorName ?? '').trim() ||
      !(Number(e?.amountBet) > 0) ||
      !SIDE_KEYS.includes(upper(e?.selectedColor)),
  );
  return invalid ? 'Hay jugadas con datos incompletos.' : null;
}

/** Liquidación en la forma del backend (montos reales, en la moneda de la ronda). */
function toCalculation({ region, winnerColor, currency: rawCurrency, entries }) {
  const currency = readCurrency(rawCurrency);
  const { operations, bankProfit, totalBet } = calculate({
    winner: upper(winnerColor),
    bettors: toBettors(entries, amountFactor(currency)),
  });
  // Igual que el backend real, marca los "virados": el mismo teléfono apostando a los dos lados.
  const virados = viradoFlags(operations);

  return {
    region: upper(region),
    winnerColor: upper(winnerColor),
    currency,
    entries: operations.map((op, index) => ({
      bettorName: op.name,
      phone: op.phone,
      selectedColor: op.side,
      amountBet: op.amount,
      status: op.won ? 'WON' : 'LOST',
      netProfit: op.net,
      bankCut: op.bankCut,
      loss: op.lost,
      virado: virados[index],
    })),
    totalMoved: totalBet,
    bankProfit,
  };
}

/** Mensajes de WhatsApp de una ronda: uno por apostador; quien "se vira" recibe uno solo con sus dos jugadas. */
function countMessages(entries) {
  const merged = new Set();
  let messages = 0;
  entries.forEach((entry, index) => {
    if (merged.has(index)) return;
    messages += 1;
    if (!entry.virado) return;
    entries.forEach((other, j) => {
      if (j > index && other.virado && samePhone(entry.phone, other.phone)) merged.add(j);
    });
  });
  return messages;
}

/** Ronda de ejemplo del demo en la forma del backend (el demo no guarda jugadas por ronda). */
function toBackendRound(round) {
  const count = Math.max(0, Number(round.bettorsCount) || 0);
  const each = count ? round2(round.totalBet / count) : 0;

  return {
    id: round.id,
    region: round.region,
    winnerColor: round.winner,
    currency: currencyOf(round),
    photoUrl: null,
    bankProfit: round.bankProfit,
    totalMoved: round.totalBet,
    createdAt: round.date,
    entries: Array.from({ length: count }, (_, index) => ({
      id: `${round.id}-${index + 1}`,
      bettorName: `Apostador ${index + 1}`,
      phone: '',
      phoneE164: null,
      selectedColor: round.winner,
      amountBet: each,
      status: 'WON',
      netProfit: round2(each * 0.95),
      whatsappStatus: 'SENT',
      whatsappError: null,
    })),
  };
}

export async function mockAdapter(config) {
  await latency();

  const method = String(config.method ?? 'get').toUpperCase();
  const path = new URL(config.url, 'http://mock.local').pathname;

  /* POST /api/auth/operator-login   { user, password } */
  if (method === 'POST' && path === '/api/auth/operator-login') {
    const { user, password } = parseJson(config.data);
    const ok =
      String(user ?? '').trim().toLowerCase() === MOCK_CREDENTIALS.username &&
      password === MOCK_CREDENTIALS.password;
    if (!ok) throw httpError(config, 401, 'Credenciales inválidas');
    return buildResponse(config, 200, { token: `mock-token-${Date.now()}`, user: MOCK_OPERATOR });
  }

  // Todo lo demás exige sesión
  if (!hasBearer(config)) throw httpError(config, 401, 'Falta el token del operador');

  /* GET /api/bank/summary */
  if (method === 'GET' && path === '/api/bank/summary') {
    const completed = listRounds().filter((r) => r.status === 'COMPLETED');
    const balances = getBankBalances();
    return buildResponse(config, 200, {
      totalBalance: balances.USD, // número = USD, como antes de existir la moneda
      balances, // { CUP, USD }: los dos contadores de la barra superior
      totalMoved: round2(
        completed.filter((r) => currencyOf(r) === DEFAULT_CURRENCY).reduce((sum, r) => sum + r.totalBet, 0),
      ),
      roundsCount: completed.length,
      updatedAt: new Date().toISOString(),
    });
  }

  /* POST /api/rounds/calculate */
  if (method === 'POST' && path === '/api/rounds/calculate') {
    const body = parseJson(config.data);
    const problem = validateRound(body);
    if (problem) throw httpError(config, 400, problem);
    return buildResponse(config, 200, toCalculation(body));
  }

  /* POST /api/rounds/distribute  (multipart/form-data) */
  if (method === 'POST' && path === '/api/rounds/distribute') {
    const form = config.data;
    const photo = typeof form?.get === 'function' ? form.get('photo') : null;
    const body = {
      region: form?.get?.('region'),
      winnerColor: form?.get?.('winnerColor'),
      currency: form?.get?.('currency'),
      entries: parseJson(form?.get?.('entries'), []),
    };

    const problem = validateRound(body);
    if (problem) throw httpError(config, 400, problem);
    if (!photo || typeof photo === 'string') throw httpError(config, 400, 'La foto del evento es obligatoria');

    const { bankProfit, totalMoved, currency, entries: settled } = toCalculation(body);
    await sleep(500); // "enviando WhatsApp…"
    const round = addRound({
      region: upper(body.region),
      winner: upper(body.winnerColor),
      totalBet: totalMoved,
      bankProfit,
      bettorsCount: body.entries.length,
      currency,
    });
    return buildResponse(config, 201, {
      replayed: false,
      queued: countMessages(settled),
      bank: { currency, totalBalance: getBankTotal(currency) },
      round: { id: round.id, currency },
    });
  }

  /* GET /api/rounds/history?region= */
  if (method === 'GET' && path === '/api/rounds/history') {
    const rounds = listRounds(config.params?.region)
      // El backend solo devuelve rondas distribuidas: no existe un estado de cancelación.
      .filter((r) => r.status === 'COMPLETED')
      .map(toBackendRound);
    return buildResponse(config, 200, {
      rounds,
      pagination: { page: 1, pageSize: rounds.length, total: rounds.length },
    });
  }

  throw httpError(config, 404, `Ruta no encontrada: ${method} ${path}`);
}
