import { AxiosError } from 'axios';
import { addRound, calculate, getBankTotal, listRounds, MOCK_CREDENTIALS, MOCK_OPERATOR } from './mockDb';
import { SIDE_KEYS } from '@/utils/regions';

/**
 * Adaptador de axios que simula el backend Express (Readme §4).
 * Se activa con VITE_USE_MOCK=true. Responde con latencia artificial para que
 * se vean los estados de carga (Skeleton, LinearProgress, botones con spinner).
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

const httpError = (config, status, message) => {
  const response = buildResponse(config, status, { message });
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

/** Valida el cuerpo de calculate / distribute. */
function validateRound({ winner, bettors }) {
  if (!SIDE_KEYS.includes(winner)) return 'Elige el color ganador (AZUL o BLANCO).';
  if (!Array.isArray(bettors) || bettors.length === 0) return 'Agrega al menos un apostador.';
  const invalid = bettors.find(
    (b) => !String(b.name ?? '').trim() || !(Number(b.amount) > 0) || !SIDE_KEYS.includes(b.side),
  );
  return invalid ? 'Hay apostadores con datos incompletos.' : null;
}

export async function mockAdapter(config) {
  await latency();

  const method = String(config.method ?? 'get').toUpperCase();
  const path = new URL(config.url, 'http://mock.local').pathname;

  /* POST /api/auth/operator-login */
  if (method === 'POST' && path === '/api/auth/operator-login') {
    const { username, password } = parseJson(config.data);
    const ok =
      String(username ?? '').trim().toLowerCase() === MOCK_CREDENTIALS.username &&
      password === MOCK_CREDENTIALS.password;
    if (!ok) throw httpError(config, 401, 'Usuario o contraseña incorrectos.');
    return buildResponse(config, 200, { token: `mock-token-${Date.now()}`, operator: MOCK_OPERATOR });
  }

  // Todo lo demás exige sesión
  if (!hasBearer(config)) throw httpError(config, 401, 'Sesión expirada. Vuelve a iniciar sesión.');

  /* GET /api/bank/summary */
  if (method === 'GET' && path === '/api/bank/summary') {
    return buildResponse(config, 200, { total: getBankTotal(), currency: 'USD', updatedAt: new Date().toISOString() });
  }

  /* POST /api/rounds/calculate */
  if (method === 'POST' && path === '/api/rounds/calculate') {
    const body = parseJson(config.data);
    const problem = validateRound(body);
    if (problem) throw httpError(config, 422, problem);
    const { operations, bankProfit, totalBet } = calculate(body);
    return buildResponse(config, 200, { calculationId: `calc-${Date.now()}`, operations, bankProfit, totalBet });
  }

  /* POST /api/rounds/distribute  (multipart/form-data) */
  if (method === 'POST' && path === '/api/rounds/distribute') {
    const form = config.data;
    const photo = typeof form?.get === 'function' ? form.get('photo') : null;
    const region = form?.get?.('region');
    const winner = form?.get?.('winner');
    const bettors = parseJson(form?.get?.('bettors'), []);

    const problem = validateRound({ winner, bettors });
    if (problem) throw httpError(config, 422, problem);
    if (!photo || typeof photo === 'string') throw httpError(config, 422, 'Falta la foto de la apuesta.');

    const { bankProfit, totalBet } = calculate({ winner, bettors });
    await sleep(500); // "enviando WhatsApp…"
    const round = addRound({ region, winner, totalBet, bankProfit, bettorsCount: bettors.length });
    return buildResponse(config, 201, {
      roundId: round.id,
      messagesSent: bettors.length,
      bankTotal: getBankTotal(),
      message: 'Ronda distribuida correctamente.',
    });
  }

  /* GET /api/rounds/history?region= */
  if (method === 'GET' && path === '/api/rounds/history') {
    return buildResponse(config, 200, { rounds: listRounds(config.params?.region) });
  }

  throw httpError(config, 404, `Ruta no encontrada: ${method} ${path}`);
}
