import heroUrl from '@/assets/event-hero.jpg';
import { MOCK_CREDENTIALS as CREDENTIALS, STORAGE_KEYS } from '@/config/app';
import { round2 } from '@/utils/format';
import { resolvePhone, settle } from './mockEngine';
import { DEFAULT_TEMPLATES, KINDS } from './mockMessages';

/**
 * Base de datos del backend simulado (solo se usa con VITE_USE_MOCK=true).
 *
 *  - ~30 rondas de ejemplo, generadas con una semilla fija y fechas relativas a "ahora" (así siempre hay
 *    datos recientes y hay más de 20 para probar la paginación): USD y CUP con distintos cambios, dos regiones,
 *    3 anuladas, 3 editadas (revisión 2), un teléfono que "se viró" y teléfonos sin WhatsApp. Las apuestas
 *    van de a dos, una contra otra.
 *  - Lo que haces en el demo (distribuir, anular, editar) se guarda en localStorage y sobrevive a recargar.
 *    `window.__diorMock.reset()` lo borra y vuelve a los datos de ejemplo.
 *  - Las rondas se guardan como las devuelve el backend (`winnerColor`, `entries[]`…), más el campo interno
 *    `queuedAt` de cada jugada (cuándo se encoló su WhatsApp) para simular que los pendientes pasan a enviados.
 */

export const MOCK_CREDENTIALS = CREDENTIALS ?? { username: 'operador', password: 'dior2026' };
export const MOCK_OPERATOR = { name: 'Carlos', username: 'carlos_habana99' };

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const PENDING_MS = 15_000; // lo que tarda el demo en pasar un WhatsApp de "Pendiente" a "Enviado"
const PHOTO_MS = DAY; // lo que dura la foto de una pelea sin mensajes en cola
const AGENDA_SINCE = 12 * DAY; // las rondas de ejemplo más viejas no tienen apostadores asociados
const bootTime = Date.now();
const iso = (ms) => new Date(ms).toISOString();

/* ───────────────────────── Datos de ejemplo ───────────────────────── */

// [id, región, hace cuánto, moneda, cambio, ganador, apostadores, ...opciones]
//   voided[:motivo] · edited · switch (un teléfono apuesta a los dos colores) · badphone (sin WhatsApp)
//   big (la ronda más grande en CUP) · pending (WhatsApp aún en cola)
//   mixed (la mitad de los montos se escribió en pesos)
const SEED_TABLE = [
  ['R-1059', 'RD', 3 * HOUR, 'USD', null, 'BLANCO', 7, 'pending'],
  ['R-1058', 'CUBA', 1.5 * HOUR, 'CUP', 1000, 'AZUL', 8, 'pending', 'switch'],
  ['R-1057', 'RD', 30 * HOUR, 'USD', null, 'AZUL', 6, 'switch'],
  ['R-1056', 'CUBA', 26 * HOUR, 'CUP', 1250.5, 'BLANCO', 6, 'badphone'],
  ['R-1055', 'CUBA', 2 * DAY, 'USD', null, 'AZUL', 5, 'edited'],
  ['R-1054', 'RD', 2 * DAY + 4 * HOUR, 'USD', null, 'BLANCO', 3, 'voided:Apuesta cargada dos veces'],
  ['R-1053', 'CUBA', 2 * DAY + 8 * HOUR, 'CUP', 1000, 'AZUL', 4],
  ['R-1052', 'RD', 3 * DAY, 'CUP', 1100, 'BLANCO', 5, 'mixed'],
  ['R-1051', 'CUBA', 3 * DAY + 6 * HOUR, 'CUP', 1250.5, 'BLANCO', 9, 'big'],
  ['R-1050', 'RD', 4 * DAY, 'USD', null, 'AZUL', 5],
  ['R-1049', 'CUBA', 4 * DAY + 3 * HOUR, 'USD', null, 'BLANCO', 2, 'voided'],
  ['R-1048', 'CUBA', 5 * DAY, 'CUP', 980.25, 'AZUL', 6, 'edited'],
  ['R-1047', 'RD', 6 * DAY, 'USD', null, 'BLANCO', 3],
  ['R-1046', 'CUBA', 6 * DAY + 2 * HOUR, 'USD', null, 'AZUL', 10],
  ['R-1045', 'RD', 7 * DAY, 'USD', null, 'AZUL', 4, 'switch'],
  ['R-1044', 'CUBA', 8 * DAY, 'CUP', 1000, 'BLANCO', 5],
  ['R-1043', 'CUBA', 9 * DAY, 'USD', null, 'AZUL', 4],
  ['R-1042', 'RD', 10 * DAY, 'USD', null, 'AZUL', 6],
  ['R-1041', 'CUBA', 11 * DAY, 'CUP', 1000, 'BLANCO', 4, 'voided:Foto equivocada'],
  ['R-1040', 'RD', 12 * DAY, 'USD', null, 'BLANCO', 5, 'edited'],
  ['R-1039', 'CUBA', 13 * DAY, 'USD', null, 'AZUL', 3],
  ['R-1038', 'CUBA', 14 * DAY, 'CUP', 1250.5, 'AZUL', 7],
  ['R-1037', 'RD', 15 * DAY, 'USD', null, 'AZUL', 6],
  ['R-1036', 'RD', 17 * DAY, 'USD', null, 'BLANCO', 4],
  ['R-1035', 'CUBA', 18 * DAY, 'USD', null, 'BLANCO', 5],
  ['R-1034', 'CUBA', 19 * DAY, 'CUP', 1000, 'AZUL', 6],
  ['R-1033', 'RD', 21 * DAY, 'USD', null, 'BLANCO', 3],
  ['R-1032', 'CUBA', 23 * DAY, 'USD', null, 'AZUL', 8],
  ['R-1031', 'RD', 25 * DAY, 'USD', null, 'AZUL', 9],
  ['R-1030', 'CUBA', 27 * DAY, 'CUP', 1100, 'BLANCO', 4],
];

const NAMES = [
  'Ana', 'Beto', 'Carla', 'Diego', 'Elena', 'Fidel', 'Gisela', 'Héctor', 'Iris', 'Jorge', 'Karina', 'Leo', 'Marta', 'Néstor',
  'Olga', 'Pablo', 'Quique', 'Rosa', 'Sergio', 'Teresa', 'Ulises', 'Vilma', 'Yoel', 'Zaida', 'Ariel', 'Bárbara', 'César', 'Dayana',
];
const USD_AMOUNTS = [20, 25, 40, 50, 60, 75, 100, 150, 200];
const CUP_AMOUNTS = [5, 10, 15, 20, 25, 30, 40, 50]; // en dólares: el cambio los convierte a CUP (salvo en `mixed`)

/** Generador pseudoaleatorio con semilla (mulberry32): los datos de ejemplo son siempre los mismos. */
function mulberry32(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makePhone(rand, region) {
  const digits = (n) => Array.from({ length: n }, () => Math.floor(rand() * 10)).join('');
  if (region === 'CUBA') {
    const number = `5${digits(7)}`;
    return [`+53 ${number.slice(0, 4)} ${number.slice(4)}`, `53${number}`, number][Math.floor(rand() * 3)];
  }
  const area = ['809', '829', '849'][Math.floor(rand() * 3)];
  const rest = digits(7);
  return [`+1 ${area} ${rest.slice(0, 3)} ${rest.slice(3)}`, `${area}-${rest.slice(0, 3)}-${rest.slice(3)}`, `${area}${rest}`][Math.floor(rand() * 3)];
}

const SEED_BETTORS = NAMES.map((name, index) => {
  const region = index % 3 === 0 ? 'RD' : 'CUBA';
  const phone = resolvePhone(region, makePhone(mulberry32(300 + index * 17), region)).phoneE164;
  return { id: `b-${index + 1}`, name, phone, active: index !== NAMES.length - 1, createdAt: iso(bootTime - 40 * DAY) };
});

/** El día de una pelea va con hora de Cuba: "2026-12-25". */
export const havanaDate = (time = Date.now()) => new Date(time).toLocaleDateString('en-CA', { timeZone: 'America/Havana' });

function buildSeed([id, region, ago, currency, rate, winner, count, ...flags], index) {
  const rand = mulberry32(7000 + index * 131);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const has = (flag) => flags.some((item) => item === flag || item.startsWith(`${flag}:`));
  const amounts = currency === 'CUP' ? CUP_AMOUNTS : USD_AMOUNTS;
  const loser = winner === 'AZUL' ? 'BLANCO' : 'AZUL';

  // Las rondas más viejas son anteriores a la agenda: sin apostador asociado ni número de pelea
  const listed = ago < AGENDA_SINCE;
  const people = [...SEED_BETTORS].sort(() => rand() - 0.5);
  const person = () => {
    const { id: bettorId, name, phone } = people.pop();
    return listed ? { bettorId, name, phone } : { bettorId: null, name, phone: makePhone(rand, region) };
  };
  // De a dos: una de cada lado, con el mismo número de pareja
  const bets = [];
  let pairs = 0;
  const addPair = (won, lost) => {
    pairs += 1;
    const two = [{ ...won, side: winner }, { ...lost, side: loser }].sort((a) => (a.side === 'AZUL' ? -1 : 1));
    bets.push(...two.map((bet) => ({ ...bet, pair: pairs })));
  };
  const stake = (i) => (has('big') ? amounts[amounts.length - 1 - (i % 2)] : pick(amounts));
  for (let i = 0; i < Math.ceil(count / 2); i += 1) addPair({ ...person(), amount: stake(i) }, { ...person(), amount: stake(i + 1) });

  // "Se viró": quien pierde la primera pareja apuesta además al color ganador en otra, con el mismo teléfono
  if (has('switch')) addPair({ ...bets.find((bet) => bet.side === loser), amount: pick(amounts) }, { ...person(), amount: pick(amounts) });
  if (has('badphone')) Object.assign(bets[1], { bettorId: null, phone: '1234567' }); // 7 dígitos: pasa la validación pero no resuelve a la región

  const settlement = settle({
    region,
    currency,
    exchangeRate: rate,
    winnerColor: winner,
    entries: bets.map((bet, i) => {
      const inPesos = has('mixed') && i % 2 === 1;
      return {
        bettorId: bet.bettorId,
        bettorName: bet.name,
        phone: bet.phone,
        selectedColor: bet.side,
        amountBet: inPesos ? round2(bet.amount * rate) : bet.amount,
        amountCurrency: inPesos ? 'CUP' : 'USD',
        pair: bet.pair,
      };
    }),
  });

  const createdAt = bootTime - ago;
  const queuedAt = has('pending') ? bootTime : createdAt + 30_000;
  const entries = settlement.entries.map((entry, i) => {
    let whatsappStatus = 'SENT';
    let whatsappError = null;
    if (!entry.sendable) {
      whatsappStatus = 'FAILED';
      whatsappError = 'invalid_phone';
    } else if (has('pending')) {
      whatsappStatus = 'PENDING';
    } else if ((index + i) % 13 === 6) {
      whatsappStatus = 'FAILED';
      whatsappError = 'delivery_failed';
    }
    return { id: `${id}-${i + 1}`, ...entry, whatsappStatus, whatsappError, queuedAt: iso(queuedAt) };
  });

  const voidFlag = flags.find((item) => item === 'voided' || item.startsWith('voided:'));
  return {
    id,
    ...settlement,
    entries,
    fightDate: listed ? havanaDate(createdAt) : null,
    fightNumber: null, // se numera por día al armar todas
    revision: has('edited') ? 2 : 1,
    createdAt: iso(createdAt),
    editedAt: has('edited') ? iso(createdAt + 45 * MIN) : null,
    voidedAt: voidFlag ? iso(createdAt + 20 * MIN) : null,
    voidedReason: voidFlag?.includes(':') ? voidFlag.slice(voidFlag.indexOf(':') + 1) : null,
    photoUrl: null, // se completa al servirla (la URL de la foto de ejemplo depende de dónde corre la app)
  };
}

/** Numera las peleas desde 1 cada día, en el orden en que se crearon. */
function numberFights(rounds) {
  const last = new Map();
  [...rounds]
    .filter((round) => round.fightDate)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
    .forEach((round) => {
      round.fightNumber = (last.get(round.fightDate) ?? 0) + 1;
      last.set(round.fightDate, round.fightNumber);
    });
  return rounds;
}

let seedCache = null;
function seeds() {
  if (!seedCache) {
    const rounds = numberFights(SEED_TABLE.map(buildSeed));
    // Retiro simulado del banco en CUP: deja el saldo en el 60 % de la ronda más grande, así anular R-1051 da
    // el error 409 BANK_REVERSAL_NEGATIVE (revertir más de lo que hay en el banco), y las demás se anulan bien.
    const active = rounds.filter((round) => round.currency === 'CUP' && !round.voidedAt);
    const accumulated = round2(active.reduce((sum, round) => sum + round.bankProfit, 0));
    const biggest = Math.max(...active.map((round) => round.bankProfit));
    seedCache = { rounds, adjustments: { USD: 0, CUP: -round2(accumulated - biggest * 0.6) } };
  }
  return seedCache;
}
const SEED_IDS = new Set(SEED_TABLE.map((row) => row[0]));

/* ───────────────────────── Persistencia ───────────────────────── */

const emptyDb = () => ({ seq: 1060, created: [], overrides: {}, idem: {}, bettors: SEED_BETTORS, templates: {} });

const readDb = () => {
  try {
    const db = JSON.parse(localStorage.getItem(STORAGE_KEYS.mockDb));
    return db && typeof db === 'object' ? { ...emptyDb(), ...db } : emptyDb();
  } catch {
    return emptyDb();
  }
};

const writeDb = (db) => {
  try {
    localStorage.setItem(STORAGE_KEYS.mockDb, JSON.stringify(db));
  } catch {
    /* sin almacenamiento: lo que hagas no sobrevive a recargar */
  }
};

/** Todas las rondas (ejemplo + creadas), la más reciente primero. Se devuelven tal cual se guardan. */
export function getRounds() {
  const db = readDb();
  const base = seeds().rounds.map((round) => db.overrides[round.id] ?? round);
  return [...db.created, ...base].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export const getRound = (id) => getRounds().find((round) => round.id === String(id)) ?? null;

/** Guarda los cambios de una ronda existente (de ejemplo o creada). */
export function saveRound(round) {
  const db = readDb();
  if (SEED_IDS.has(round.id)) db.overrides[round.id] = round;
  else db.created = db.created.map((item) => (item.id === round.id ? round : item));
  writeDb(db);
  return round;
}

/** Crea una ronda nueva (distribuir): le asigna el siguiente id y la guarda. */
export function createRound(build) {
  const db = readDb();
  const round = build(`R-${db.seq}`);
  db.seq += 1;
  db.created.unshift(round);
  writeDb(db);
  return round;
}

/* Agenda de apostadores: se guarda entera */
export const getBettors = () => readDb().bettors.map((bettor) => ({ ...bettor, commissionExempt: bettor.commissionExempt === true }));
export function saveBettors(bettors) {
  writeDb({ ...readDb(), bettors });
}

/* Textos de los mensajes de cada región: sin guardar nada, los originales */
export function getTemplates() {
  const stored = readDb().templates;
  // Lo guardado antes de las varias apuestas conserva sus textos y gana los originales de los que no tenía
  return Object.fromEntries(
    Object.entries(DEFAULT_TEMPLATES).map(([region, originals]) => [region, Object.fromEntries(KINDS.map((kind) => [kind, stored?.[region]?.[kind] ?? originals[kind]]))]),
  );
}
export function saveTemplates(region, texts) {
  const db = readDb();
  writeDb({ ...db, templates: { ...db.templates, [region]: texts } });
}

/* Idempotency-Key: la misma clave devuelve la ronda ya creada en vez de crear otra */
export const recallIdempotency = (key) => readDb().idem[key] ?? null;
export function rememberIdempotency(key, roundId) {
  const db = readDb();
  db.idem[key] = roundId;
  writeDb(db);
}

/** Útil desde la consola del navegador: borra lo que hiciste en modo demo y vuelve a los datos de ejemplo. */
export const resetMockDb = () => {
  try {
    localStorage.removeItem(STORAGE_KEYS.mockDb);
  } catch {
    /* noop */
  }
};

/* ───────────────────────── Banco ───────────────────────── */

/**
 * Resumen del banco en la forma de GET /api/bank/summary. Solo cuentan las rondas activas (no las anuladas)
 * y cada moneda va aparte: el banco es el 5 % de lo que perdieron los contrarios en esa moneda (más el ajuste del demo).
 */
export function summarizeBank(rounds = getRounds()) {
  const active = rounds.filter((round) => !round.voidedAt);
  const { adjustments } = seeds();
  const figure = (code, key) => round2(active.filter((round) => round.currency === code).reduce((sum, round) => sum + round[key], 0));

  const balanceUSD = round2(figure('USD', 'bankProfit') + adjustments.USD);
  const balanceCUP = round2(figure('CUP', 'bankProfit') + adjustments.CUP);
  const movedUSD = figure('USD', 'totalMoved');
  const movedCUP = figure('CUP', 'totalMoved');

  return {
    totalBalanceCUP: balanceCUP,
    totalBalanceUSD: balanceUSD,
    totalMovedCUP: movedCUP,
    totalMovedUSD: movedUSD,
    totalBalance: balanceUSD, // = USD (se mantiene por compatibilidad; el frontend lo ignora)
    totalMoved: movedUSD,
    roundsCount: active.length,
    updatedAt: new Date().toISOString(),
  };
}

/** `bank.delta` de una edición: después − antes, campo a campo. */
export function bankDelta(before, after) {
  return {
    totalBalanceCUP: round2(after.totalBalanceCUP - before.totalBalanceCUP),
    totalBalanceUSD: round2(after.totalBalanceUSD - before.totalBalanceUSD),
    totalMovedCUP: round2(after.totalMovedCUP - before.totalMovedCUP),
    totalMovedUSD: round2(after.totalMovedUSD - before.totalMovedUSD),
    roundsCount: after.roundsCount - before.roundsCount,
  };
}

/* ───────────────────────── Presentación ───────────────────────── */

/** Los WhatsApp pendientes pasan solos a "enviados" pasados unos segundos (simula la cola de envío). */
export function settlePending(round, now = Date.now()) {
  return {
    ...round,
    entries: round.entries.map((entry) =>
      entry.whatsappStatus === 'PENDING' && now - Date.parse(entry.queuedAt) > PENDING_MS ? { ...entry, whatsappStatus: 'SENT' } : entry,
    ),
  };
}

const omit = (object, key) => {
  const rest = { ...object };
  delete rest[key];
  return rest;
};

/** Venció: pasó un día desde que se subió y no le queda ningún mensaje en cola. */
export const photoExpired = (round) =>
  Date.now() - Date.parse(round.photoAt ?? round.createdAt) > PHOTO_MS && !settlePending(round).entries.some((entry) => entry.whatsappStatus === 'PENDING');

/** La ronda tal como la responde la API: sin campos internos y con la URL de la foto de ejemplo (null si venció). */
export function presentRound(round) {
  const settled = omit(omit(omit(settlePending(round), 'lastEditReason'), 'photoAt'), 'templates');
  return {
    ...settled,
    photoUrl: photoExpired(round) ? null : (round.photoUrl ?? new URL(heroUrl, window.location.href).href),
    entries: settled.entries.map((entry) => ({ ...omit(entry, 'queuedAt'), commissionExempt: entry.commissionExempt === true })),
  };
}

if (typeof window !== 'undefined') {
  // Atajo de depuración: window.__diorMock.reset()
  window.__diorMock = { reset: resetMockDb };
}
