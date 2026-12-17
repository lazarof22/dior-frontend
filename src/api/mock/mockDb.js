import {
  BANK_RATE,
  CURRENCIES,
  DEFAULT_CURRENCY,
  MOCK_CREDENTIALS as CREDENTIALS,
  STORAGE_KEYS,
} from '@/config/app';
import { round2 } from '@/utils/format';

/**
 * Base de datos simulada (solo se usa con VITE_USE_MOCK=true).
 *
 * - Las rondas de ejemplo se generan relativas a "ahora", así los filtros
 *   Hoy / 7 días / 30 días siempre tienen datos. Todas están en USD.
 * - Las rondas que crees con "Distribuir" se guardan en localStorage, en USD o en CUP según la
 *   moneda elegida. Las guardadas antes de existir la moneda no la traen: cuentan como USD.
 */

export const MOCK_CREDENTIALS = CREDENTIALS ?? { username: 'operador', password: 'dior2026' };
export const MOCK_OPERATOR = { name: 'Carlos', username: 'carlos_habana99' };

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const bootTime = Date.now();

// [id, región, hace cuánto, ganador, total apostado, apostadores, estado]
const SEEDS = [
  ['R-1059', 'RD', 3 * HOUR, 'BLANCO', 3545.14, 7, 'COMPLETED'],
  ['R-1058', 'CUBA', 1.5 * HOUR, 'AZUL', 4200, 8, 'COMPLETED'],
  ['R-1057', 'RD', 30 * HOUR, 'AZUL', 8002.62, 12, 'COMPLETED'],
  ['R-1056', 'CUBA', 26 * HOUR, 'BLANCO', 2750.5, 6, 'COMPLETED'],
  ['R-1054', 'RD', 2 * DAY + 4 * HOUR, 'BLANCO', 176.99, 2, 'CANCELLED'],
  ['R-1053', 'CUBA', 2 * DAY + HOUR, 'AZUL', 1800, 4, 'COMPLETED'],
  ['R-1050', 'RD', 4 * DAY, 'AZUL', 1250, 5, 'COMPLETED'],
  ['R-1049', 'CUBA', 3 * DAY + 6 * HOUR, 'BLANCO', 600, 2, 'CANCELLED'],
  ['R-1047', 'RD', 6 * DAY, 'BLANCO', 640, 3, 'COMPLETED'],
  ['R-1046', 'CUBA', 5 * DAY + 2 * HOUR, 'AZUL', 5300, 10, 'COMPLETED'],
  ['R-1042', 'RD', 10 * DAY, 'AZUL', 2200, 6, 'COMPLETED'],
  ['R-1041', 'CUBA', 9 * DAY + 5 * HOUR, 'BLANCO', 950, 4, 'COMPLETED'],
  ['R-1037', 'CUBA', 14 * DAY, 'AZUL', 2100, 6, 'COMPLETED'],
  ['R-1036', 'RD', 17 * DAY, 'BLANCO', 980, 4, 'COMPLETED'],
  ['R-1030', 'CUBA', 21 * DAY, 'BLANCO', 3400, 8, 'COMPLETED'],
  ['R-1031', 'RD', 25 * DAY, 'AZUL', 4100, 9, 'COMPLETED'],
];

// En las rondas de ejemplo se asume apuesta pareja: el banco retiene el 5 % de la mitad ganadora
const seedRounds = SEEDS.map(([id, region, ago, winner, totalBet, bettorsCount, status]) => ({
  id,
  region,
  date: new Date(bootTime - ago).toISOString(),
  currency: DEFAULT_CURRENCY,
  winner,
  totalBet,
  bettorsCount,
  status,
  bankProfit: status === 'COMPLETED' ? round2((totalBet / 2) * BANK_RATE) : 0,
}));

/* ───────────── Persistencia de las rondas creadas ───────────── */

const EMPTY = { seq: 1060, created: [] };

const readDb = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.mockDb)) ?? { ...EMPTY };
  } catch {
    return { ...EMPTY };
  }
};

const writeDb = (db) => {
  try {
    localStorage.setItem(STORAGE_KEYS.mockDb, JSON.stringify(db));
  } catch {
    /* sin almacenamiento: las rondas nuevas no sobreviven a recargar */
  }
};

export const listRounds = (region) =>
  [...readDb().created, ...seedRounds]
    .filter((r) => !region || r.region === region)
    .sort((a, b) => new Date(b.date) - new Date(a.date));

/** Moneda de una ronda del demo (las guardadas antes de existir la moneda eran USD). */
export const currencyOf = (round) => (round?.currency === 'CUP' ? 'CUP' : DEFAULT_CURRENCY);

/** Banco acumulado (5 %) de una moneda: suma lo retenido en las rondas distribuidas en esa moneda. */
export const getBankTotal = (currency = DEFAULT_CURRENCY) =>
  round2(
    [...readDb().created, ...seedRounds]
      .filter((r) => r.status === 'COMPLETED' && currencyOf(r) === currency)
      .reduce((sum, r) => sum + r.bankProfit, 0),
  );

/** { CUP, USD }: los dos contadores de la barra superior. */
export const getBankBalances = () => Object.fromEntries(CURRENCIES.map((code) => [code, getBankTotal(code)]));

export function addRound({ region, winner, totalBet, bankProfit, bettorsCount, currency = DEFAULT_CURRENCY }) {
  const db = readDb();
  const round = {
    id: `R-${db.seq}`,
    region,
    date: new Date().toISOString(),
    currency,
    winner,
    totalBet,
    bettorsCount,
    status: 'COMPLETED',
    bankProfit,
  };
  db.seq += 1;
  db.created.unshift(round);
  writeDb(db);
  return round;
}

/** Útil desde la consola del navegador: borra las rondas que creaste en modo demo. */
export const resetMockDb = () => {
  try {
    localStorage.removeItem(STORAGE_KEYS.mockDb);
  } catch {
    /* noop */
  }
};

/* ───────────── Regla de negocio (misma que aplicará el backend) ─────────────
 *  Ganador:  ganancia neta = monto − 5 %   ·   el 5 % va al banco
 *  Perdedor: pierde el monto apostado
 * Se calcula en centavos para evitar errores de coma flotante.
 */
export function calculate({ winner, bettors }) {
  const operations = bettors.map((b, i) => {
    const cents = Math.round(Number(b.amount) * 100);
    const won = b.side === winner;
    const bankCents = won ? Math.round(cents * BANK_RATE) : 0;
    return {
      id: i + 1,
      name: b.name,
      phone: b.phone,
      side: b.side,
      amount: cents / 100,
      won,
      net: won ? (cents - bankCents) / 100 : 0,
      lost: won ? 0 : cents / 100,
      bankCut: bankCents / 100,
    };
  });
  const bankProfit = round2(operations.reduce((sum, o) => sum + o.bankCut, 0));
  const totalBet = round2(operations.reduce((sum, o) => sum + o.amount, 0));
  return { operations, bankProfit, totalBet };
}

if (typeof window !== 'undefined') {
  // Atajo de depuración: window.__diorMock.reset()
  window.__diorMock = { reset: resetMockDb };
}
