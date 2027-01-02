import { AxiosError } from 'axios';
import {
  bankDelta,
  createRound,
  getRound,
  getRounds,
  getTemplates,
  havanaDate,
  MOCK_CREDENTIALS,
  MOCK_OPERATOR,
  photoExpired,
  presentRound,
  recallIdempotency,
  rememberIdempotency,
  saveRound,
  saveTemplates,
  settlePending,
  summarizeBank,
} from './mockDb';
import { bettorHistory, createBettor, fightBalances, isFightNumberTaken, listBettors, matchesSearch, parseList, pickFightNumber, resolveBettors, updateBettor, withExemptions } from './mockBettors';
import {
  buildMessages,
  DEFAULT_TEMPLATES,
  describeMessages,
  FIELDS,
  isPerPerson,
  KINDS,
  LINE_MAX,
  namedTemplateError,
  normalizeTemplate,
  phoneKey,
  previewTemplates,
  TEMPLATE_MAX,
} from './mockMessages';
import * as whatsapp from './mockWhatsapp';
import { ApiError, countMessages, diffMessages, messageType, resolvePhone, resolvePhones, settle, templatesOf, validateRoundBody, validationError } from './mockEngine';
import { CURRENCIES, MAX_PHOTO_MB, PHOTO_TYPES, REASON_MAX } from '@/config/app';
import { nameKey } from '@/utils/bettorName';
import { round2 } from '@/utils/format';
import { normalizeRound } from '@/api/normalizers';

/**
 * Adaptador de axios que simula el backend Express del contrato v4 (modo demo: VITE_USE_MOCK=true).
 * Responde con latencia artificial para que se vean los estados de carga y habla EXACTAMENTE el mismo contrato
 * que el servidor real, así `rounds.api.js` y `auth.api.js` funcionan igual con el demo y con el backend:
 *
 *   POST   /api/auth/operator-login        → { token, tokenType, expiresIn, operator }
 *   POST   /api/auth/logout                → 204
 *   GET    /api/bank/summary               → totalBalanceCUP/USD, totalMovedCUP/USD, roundsCount, updatedAt
 *   POST   /api/rounds/calculate           → liquidación (no escribe nada)
 *   POST   /api/rounds/distribute          → multipart + Idempotency-Key → 201 { replayed, queued, bank, round }
 *   GET    /api/rounds/history             → region, currency, voided, search, limit (1–100), offset → { rounds, pagination }
 *   DELETE /api/rounds/:id                 → anulación lógica con motivo opcional
 *   POST   /api/rounds/:id/edit/preview    → qué cambiaría (banco antes/después, mensajes a reenviar)
 *   PUT    /api/rounds/:id                 → editar con expectedRevision (409 REVISION_MISMATCH / PREVIEW_CHANGED / ROUND_VOIDED)
 *   POST   /api/rounds/:id/photo           → volver a subir la foto vencida (409 PHOTO_NOT_EXPIRED / ROUND_VOIDED)
 *   POST   /api/rounds/:id/resend          → reencola los mensajes fallidos
 *   PATCH  /api/rounds/:id/entries/:entryId/phone → corrige el teléfono de una jugada que no se envió
 *   POST   /api/rounds/preview             → liquidación, número de pelea y texto de los mensajes
 *   POST   /api/rounds/parse-list          → lee la lista de WhatsApp y la cruza con la agenda
 *   GET    /api/bettors · POST · PATCH /:id · GET /:id/history
 *   GET    /api/message-templates · PUT /:region · POST /preview
 *   GET    /api/whatsapp/status · /outbox   POST /api/whatsapp/reconnect · /unlink · POST · DELETE /pairing-code
 *
 * Errores con la forma del backend: `{ error: { code, message } }`.
 */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const latency = (min = 250, max = 600) => sleep(min + Math.random() * (max - min));

const buildResponse = (config, status, data) => ({
  data,
  status,
  statusText: status < 400 ? 'OK' : 'Error',
  headers: {},
  config,
  request: { mock: true },
});

/** Error con la forma del backend: `{ error: { code, message } }`. */
const httpError = (config, status, code, message) => {
  const response = buildResponse(config, status, { error: { code, message } });
  const axiosCode = status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST;
  return new AxiosError(message, axiosCode, config, response.request, response);
};

const parseJson = (raw, fallback = {}) => {
  if (raw && typeof raw === 'object' && !(raw instanceof FormData)) return raw;
  try {
    return JSON.parse(raw) ?? fallback;
  } catch {
    return fallback;
  }
};

const readHeader = (config, name) => config.headers?.get?.(name) ?? config.headers?.[name] ?? null;
const hasBearer = (config) => String(readHeader(config, 'Authorization') ?? '').startsWith('Bearer ');
const upper = (value) => String(value ?? '').trim().toUpperCase();

const notFound = () => new ApiError(404, 'NOT_FOUND', 'Ronda no encontrada.');
const roundVoided = () => new ApiError(409, 'ROUND_VOIDED', 'La ronda ya está anulada.');

function readReason(value) {
  if (value == null || value === '') return null;
  const text = String(value).trim();
  if (text.length > REASON_MAX) throw validationError(`reason no puede superar ${REASON_MAX} caracteres.`);
  return text || null;
}

/** La persona de una jugada guardada, como la mira `diffMessages` (`keyOf` recibe la forma del panel). */
const keyed = (keyOf) => (entry) => keyOf({ ...entry, name: entry.bettorName });

/** Jugadas listas para guardar: con id y el estado de su WhatsApp (los pendientes se encolan ahora). */
function toStoredEntries(roundId, entries, previousByKey = new Map(), resendKeys = new Set(), keyOf = phoneKey) {
  const now = new Date().toISOString();
  return entries.map((entry, index) => {
    const key = keyed(keyOf)(entry);
    const stored = { id: `${roundId}-${index + 1}`, ...entry, whatsappStatus: 'PENDING', whatsappError: null, queuedAt: now };

    if (!entry.sendable) {
      // El teléfono no resuelve a la región: la jugada se guarda igual, pero sin WhatsApp
      stored.whatsappStatus = 'FAILED';
      stored.whatsappError = 'invalid_phone';
    } else if (!resendKeys.has(key) && previousByKey.has(key)) {
      // Quien no recibe nada en una edición conserva su estado de envío
      const { whatsappStatus, whatsappError, queuedAt } = previousByKey.get(key);
      Object.assign(stored, { whatsappStatus, whatsappError, queuedAt });
    }
    return stored;
  });
}

/* ───────────────────────── Rutas ───────────────────────── */

function login(config) {
  const { user, password } = parseJson(config.data);
  const ok = String(user ?? '').trim().toLowerCase() === MOCK_CREDENTIALS.username && password === MOCK_CREDENTIALS.password;
  if (!ok) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Credenciales inválidas');
  return [200, { token: `mock-token-${Date.now()}`, tokenType: 'Bearer', expiresIn: 28_800, operator: MOCK_OPERATOR }];
}

/** Los textos con que queda una ronda editada: los suyos, salvo que cambie de región. */
const editTemplates = (round, region) => (region === round.region ? templatesOf(round) : getTemplates()[region]);

/**
 * La liquidación de un cuerpo ya resuelto, con el «sin 5 %» que diga la agenda (o lo guardado en `previous`) y la
 * forma de reconocer a una persona que corresponda a sus textos.
 */
function settleBody(body, previous) {
  const valid = validateRoundBody(withExemptions(body, previous));
  return settle({ ...valid, byName: !previous || isPerPerson(editTemplates(previous, valid.region)) });
}

function calculate(config) {
  return [200, settleBody(parseJson(config.data))];
}

/** Identifica los mensajes que se vieron: si al guardar ya no son esos, no se guarda nada. */
const previewTokenOf = ({ fightDate, fightNumber, templates }, messages) =>
  JSON.stringify([fightDate, fightNumber, templates, messages.map(({ phone, text }) => [phone, text])]);
function checkPreview(token, round, messages) {
  if (token && token !== previewTokenOf(round, messages)) {
    throw new ApiError(409, 'PREVIEW_CHANGED', 'Los mensajes cambiaron desde la vista previa: no se guardó nada, revisalos otra vez');
  }
}
const messagesOf = (round) => buildMessages(normalizeRound(round), { balances: fightBalances(round), templates: templatesOf(round) });

/** La pelea tal como quedaría si se distribuye ahora, con sus mensajes. */
function preview(config) {
  const body = parseJson(config.data);
  const settlement = settleBody(resolveBettors(body));
  const fightDate = havanaDate();
  const round = { ...settlement, fightDate, fightNumber: pickFightNumber(body.fightNumber, fightDate), templates: getTemplates()[settlement.region] };
  const messages = messagesOf(round);
  return [
    200,
    { settlement, fightNumber: round.fightNumber, fightNumberTaken: isFightNumberTaken(round), fightDate, messages: describeMessages(messages), previewToken: previewTokenOf(round, messages) },
  ];
}

/** Valida la foto de "distribute" (JPG / PNG / WEBP, máximo 10 MB). */
function checkPhoto(photo) {
  if (!photo || typeof photo !== 'object' || typeof photo.size !== 'number') {
    throw new ApiError(400, 'INVALID_UPLOAD', 'Falta la foto de la apuesta (campo "photo").');
  }
  if (!PHOTO_TYPES.includes(photo.type)) throw new ApiError(400, 'INVALID_UPLOAD', 'La foto debe ser JPG, PNG o WEBP.');
  if (photo.size > MAX_PHOTO_MB * 1024 * 1024) throw new ApiError(400, 'INVALID_UPLOAD', `La foto no puede superar los ${MAX_PHOTO_MB} MB.`);
}

/** Vuelve a subir la foto vencida: no envía nada ni cambia la revisión. */
function restorePhoto(config, id) {
  const round = getRound(id);
  if (!round) throw notFound();
  if (round.voidedAt) throw roundVoided();
  const photo = config.data instanceof FormData ? config.data.get('photo') : null;
  if (!photo) throw validationError('Falta el campo "photo".');
  checkPhoto(photo);
  if (!photoExpired(round)) throw new ApiError(409, 'PHOTO_NOT_EXPIRED', 'La ronda todavía tiene su foto.');
  return [200, { round: presentRound(saveRound({ ...round, photoAt: new Date().toISOString() })) }];
}

function distribute(config) {
  const key = String(readHeader(config, 'Idempotency-Key') ?? '').trim();
  if (!key) throw validationError('La cabecera Idempotency-Key es obligatoria.');

  // Mismo intento (misma clave): se devuelve la ronda que ya existe, sin crear otra ni volver a encolar mensajes
  const previous = recallIdempotency(key);
  if (previous && getRound(previous)) {
    return [200, { replayed: true, queued: 0, bank: summarizeBank(), round: presentRound(getRound(previous)) }];
  }

  const form = config.data;
  if (!(form instanceof FormData)) throw validationError('distribute espera multipart/form-data.');
  checkPhoto(form.get('photo'));

  let entries;
  try {
    entries = JSON.parse(form.get('entries'));
  } catch {
    throw validationError('entries debe ser un JSON válido.');
  }
  const rate = form.get('exchangeRate');
  const settlement = settleBody(resolveBettors({
    region: form.get('region'),
    currency: form.get('currency'),
    ...(rate != null ? { exchangeRate: rate } : {}),
    winnerColor: form.get('winnerColor'),
    entries,
  }));

  const fightDate = havanaDate();
  const fightNumber = pickFightNumber(form.get('fightNumber'), fightDate);
  const templates = getTemplates()[settlement.region]; // la pelea se queda con los de ahora
  const planned = { ...settlement, fightDate, fightNumber, templates };
  checkPreview(form.get('previewToken'), planned, messagesOf(planned));
  const round = createRound((id) => ({
    id,
    ...settlement,
    fightDate,
    fightNumber,
    templates,
    entries: toStoredEntries(id, settlement.entries),
    revision: 1,
    createdAt: new Date().toISOString(),
    editedAt: null,
    voidedAt: null,
    voidedReason: null,
    photoUrl: null,
  }));
  rememberIdempotency(key, round.id);

  return [201, { replayed: false, queued: countMessages(round), bank: summarizeBank(), round: presentRound(round) }];
}

function history(config, query) {
  const params = { ...Object.fromEntries(query), ...(config.params ?? {}) };

  const region = params.region ? upper(params.region) : null;
  if (region && !['RD', 'CUBA'].includes(region)) throw validationError('region inválida (esperado RD o CUBA).');
  const currency = params.currency ? upper(params.currency) : null;
  if (currency && !CURRENCIES.includes(currency)) throw validationError('currency inválida (esperado USD o CUP).');
  const voided = params.voided === true || params.voided === 'true';

  const limit = params.limit == null || params.limit === '' ? 20 : Number(params.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw validationError('limit debe ser un entero entre 1 y 100.');
  const offset = params.offset == null || params.offset === '' ? 0 : Number(params.offset);
  if (!Number.isInteger(offset) || offset < 0) throw validationError('offset debe ser un entero mayor o igual que 0.');

  const matching = getRounds().filter(
    (round) => Boolean(round.voidedAt) === voided && (!region || round.region === region) && (!currency || round.currency === currency) && matchesSearch(round, params.search),
  );
  return [200, { rounds: matching.slice(offset, offset + limit).map(presentRound), pagination: { total: matching.length, limit, offset } }];
}

function voidRound(config, id) {
  const { reason } = parseJson(config.data);
  const text = readReason(reason);
  const round = getRound(id);
  if (!round) throw notFound();

  // Repetir la anulación es seguro: devuelve la ronda ya anulada
  if (round.voidedAt) return [200, { round: presentRound(round), bank: summarizeBank() }];

  // Anular revierte de ESA moneda lo que la ronda aportó al banco; si no alcanza, el banco quedaría en negativo
  const bank = summarizeBank();
  const balance = bank[`totalBalance${round.currency}`];
  if (round2(balance - round.bankProfit) < 0) {
    throw new ApiError(409, 'BANK_REVERSAL_NEGATIVE', `No se puede anular: el banco en ${round.currency} quedaría en negativo.`);
  }

  const settled = settlePending(round);
  const voided = saveRound({
    ...settled,
    voidedAt: new Date().toISOString(),
    voidedReason: text,
    // Los mensajes que seguían en cola se cancelan; a nadie se le avisa
    entries: settled.entries.map((entry) =>
      entry.whatsappStatus === 'PENDING' ? { ...entry, whatsappStatus: 'FAILED', whatsappError: 'round_voided' } : entry,
    ),
  });
  return [200, { round: presentRound(voided), bank: summarizeBank() }];
}

/** La ronda con el cuerpo de la edición ya liquidado (todavía sin guardar). Si pasa a USD, se borra el cambio. */
function applyEdit(round, settlement, { fightNumber }) {
  if (fightNumber != null && !round.fightDate) throw validationError('Esta ronda es anterior al historial: no lleva número de pelea');
  return {
    ...round,
    ...settlement,
    // La pelea conserva sus textos; si cambia de región, toma los vigentes de la nueva
    templates: editTemplates(round, settlement.region),
    exchangeRate: settlement.exchangeRate ?? null,
    fightNumber: fightNumber == null ? round.fightNumber : pickFightNumber(fightNumber, round.fightDate),
  };
}

/** Las correcciones que saldrían de una edición, con el saldo de ahora. */
function correctionsOf(edited, { keyOf, resendKeys }) {
  const balances = edited.fightDate ? fightBalances(edited) : undefined;
  return buildMessages(normalizeRound(edited), { correction: true, balances, templates: templatesOf(edited) }).filter((message) =>
    resendKeys.has(keyOf(message.ops[0])),
  );
}

/** El informe de una edición tal como lo responde la API. */
const reportOf = ({ resend, unchanged, removed }) => ({ resend, unchanged, removed });

function editPreview(config, id) {
  const round = getRound(id);
  if (!round) throw notFound();
  if (round.voidedAt) throw roundVoided();

  const body = parseJson(config.data);
  const settlement = settleBody(resolveBettors(body, round), round);
  const edited = applyEdit(round, settlement, body);
  const diff = diffMessages(round, edited);
  const corrections = correctionsOf(edited, diff);
  const rounds = getRounds();
  const before = summarizeBank(rounds);
  const after = summarizeBank(rounds.map((item) => (item.id === round.id ? edited : item)));

  return [
    200,
    {
      roundId: round.id,
      revision: round.revision,
      settlement,
      bank: { before, after, delta: bankDelta(before, after) },
      messages: reportOf(diff),
      previews: describeMessages(corrections),
      fightNumberTaken: isFightNumberTaken(edited),
      previewToken: previewTokenOf(edited, corrections),
    },
  ];
}

function editRound(config, id) {
  const body = parseJson(config.data);
  const round = getRound(id);
  if (!round) throw notFound();
  if (round.voidedAt) throw roundVoided();

  const settlement = settleBody(resolveBettors(body, round), round);
  if (!Number.isInteger(body.expectedRevision)) throw validationError('expectedRevision es obligatorio (entero).');
  const reason = readReason(body.reason);
  if (body.expectedRevision !== round.revision) {
    throw new ApiError(409, 'REVISION_MISMATCH', 'La ronda cambió mientras la editabas: recarga la ronda');
  }

  const settled = settlePending(round);
  const edited = applyEdit(settled, settlement, body);
  const diff = diffMessages(settled, edited);
  checkPreview(body.previewToken, edited, correctionsOf(edited, diff));
  const previousByKey = new Map();
  settled.entries.forEach((entry) => {
    const key = keyed(diff.keyOf)(entry);
    if (!previousByKey.has(key)) previousByKey.set(key, entry);
  });

  const updated = saveRound({
    ...edited,
    entries: toStoredEntries(round.id, settlement.entries, previousByKey, diff.resendKeys, diff.keyOf),
    revision: round.revision + 1,
    editedAt: new Date().toISOString(),
    lastEditReason: reason,
  });

  // Mensajes de corrección encolados: uno por cada persona afectada
  const queued = correctionsOf(updated, diff).length;
  return [200, { round: presentRound(updated), bank: summarizeBank(), queued, messages: reportOf(diff) }];
}

/* ───────────────────────── Textos de los mensajes ───────────────────────── */

const REGION_NAMES = ['CUBA', 'RD'];

/** Rechaza el cuerpo como el backend: nombra cada campo que falta. */
function checkBody(body, { region = false } = {}) {
  const issues = KINDS.filter((kind) => typeof body[kind] !== 'string').map((kind) => `${kind}: ${kind} es obligatorio y debe ser un texto`);
  if (region && !REGION_NAMES.includes(body.region)) issues.push('region: region inválida (esperado RD o CUBA)');
  if (issues.length) throw validationError(`Cuerpo inválido: ${issues.join('; ')}`);
}

const messageTemplates = () => [
  200,
  { templates: getTemplates(), defaults: DEFAULT_TEMPLATES, fields: FIELDS, maxLength: TEMPLATE_MAX, lineMaxLength: LINE_MAX },
];

/** Guarda los cinco textos de una región; si alguno no vale, no guarda ninguno. */
function saveRegionTemplates(config, region) {
  if (!REGION_NAMES.includes(region)) throw validationError(`region inválida: ${region} (esperado RD o CUBA)`);
  const body = parseJson(config.data);
  checkBody(body);
  const errors = KINDS.map((kind) => namedTemplateError(kind, body[kind])).filter(Boolean);
  if (errors.length) throw validationError(errors.join(' '));
  const texts = Object.fromEntries(KINDS.map((kind) => [kind, normalizeTemplate(body[kind])]));
  saveTemplates(region, texts);
  return [200, { region, templates: texts }];
}

function previewMessageTemplates(config) {
  const body = parseJson(config.data);
  checkBody(body, { region: true });
  return [200, previewTemplates(body.region, body)];
}

/* ───────────────────────── WhatsApp ───────────────────────── */

/** Ronda vigente con sus pendientes al día, para reenviar o corregir un teléfono. */
function activeRound(id) {
  const round = getRound(id);
  if (!round) throw notFound();
  if (round.voidedAt) throw roundVoided();
  return settlePending(round);
}

/** Las apuestas de una persona en una pelea salen en un solo mensaje (a mano, desde las varias apuestas). */
function sharesMessage(a, b, round) {
  if (a.bettorId || b.bettorId) return a.bettorId === b.bettorId;
  return isPerPerson(templatesOf(round)) && phoneKey(a) === phoneKey(b) && nameKey(a.bettorName) === nameKey(b.bettorName);
}

const queuedNow = () => ({ whatsappStatus: 'PENDING', whatsappError: null, queuedAt: new Date().toISOString() });

function resend(config, id) {
  const { entryIds, force = false } = parseJson(config.data);
  const round = activeRound(id);
  const skipped = [];
  const requeued = new Set();
  let messages = 0; // las jugadas que comparten mensaje cuentan una vez

  (entryIds ?? round.entries.map((entry) => entry.id)).forEach((entryId) => {
    const entry = round.entries.find((item) => item.id === entryId);
    const reason = !entry
      ? 'not_found'
      : !entry.sendable
        ? 'invalid_phone'
        : entry.whatsappStatus === 'PENDING'
          ? 'already_pending'
          : entry.whatsappStatus === 'SENT' && !force
            ? 'already_sent'
            : null;
    if (reason) skipped.push({ entryId, reason });
    else {
      if (!requeued.has(entry.id)) messages += 1;
      round.entries.filter((item) => item === entry || sharesMessage(item, entry, round)).forEach((item) => requeued.add(item.id));
    }
  });

  saveRound({ ...round, entries: round.entries.map((entry) => (requeued.has(entry.id) ? { ...entry, ...queuedNow() } : entry)) });
  return [200, { requeued: messages, skipped }];
}

function fixPhone(config, id, entryId) {
  const phone = String(parseJson(config.data).phone ?? '').trim();
  if (!phone || phone.length > 40) throw validationError('phone es obligatorio (hasta 40 caracteres).');
  const round = activeRound(id);
  const target = round.entries.find((entry) => entry.id === entryId);
  if (!target) throw new ApiError(404, 'NOT_FOUND', 'La jugada no pertenece a esa ronda');
  const moves = (entry) => entry === target || sharesMessage(entry, target, round);
  if (round.entries.some((entry) => moves(entry) && entry.whatsappStatus === 'SENT')) throw new ApiError(409, 'ALREADY_SENT', 'La jugada ya se envió: el teléfono no se puede corregir');

  // Con el número nuevo puede cambiar quién "se vira" y si el teléfono sirve. La plata guardada no se toca.
  const numbers = round.entries.map(({ bettorId, bettorName, selectedColor, ...entry }, index) => ({
    bettorId,
    bettorName,
    selectedColor,
    phone: moves(round.entries[index]) ? phone : entry.phone,
  }));
  const resolved = resolvePhones(round.region, numbers, { byName: isPerPerson(templatesOf(round)) });
  const updated = saveRound({
    ...round,
    revision: round.revision + (phone === target.phone ? 0 : 1),
    entries: round.entries.map((entry, index) => {
      const { phoneE164, sendable, switched } = resolved[index];
      const next = { ...entry, phone: numbers[index].phone, phoneE164, sendable, whatsappType: messageType(switched, entry.status === 'WON') };
      if (!moves(entry)) return next;
      return next.sendable ? { ...next, ...queuedNow() } : { ...next, whatsappStatus: 'FAILED', whatsappError: 'invalid_phone' };
    }),
  });
  const entry = presentRound(updated).entries.find((item) => item.id === entryId);
  return [200, { entry, sendable: entry.sendable, revision: updated.revision }];
}

function outbox() {
  const counts = { pending: 0, sent: 0, failed: 0 };
  let oldest = null;
  getRounds().map((round) => settlePending(round)).forEach((round) => {
    round.entries.forEach((entry) => {
      if (!entry.sendable) return; // sin teléfono válido nunca entró en la cola
      counts[entry.whatsappStatus.toLowerCase()] += 1;
      if (entry.whatsappStatus === 'PENDING' && (!oldest || entry.queuedAt < oldest)) oldest = entry.queuedAt;
    });
  });
  return [200, { ...counts, oldestPendingAt: oldest, nextAttemptAt: oldest }];
}

function whatsappControl(action) {
  action();
  return [202, { status: whatsapp.status().status }];
}

function pairingCode(config) {
  if (whatsapp.status().status === 'connected') throw new ApiError(409, 'ALREADY_CONNECTED', 'WhatsApp ya está vinculado.');
  const phone = String(parseJson(config.data).phone ?? '');
  // E.164: el país ya viene en el número, la región no importa
  if (!/^\+\d+$/.test(phone) || !resolvePhone('CUBA', phone).sendable) throw validationError('phone no es un número de WhatsApp válido');
  return [200, whatsapp.requestPairing(phone)];
}

/* ───────────────────────── Despacho ───────────────────────── */

function route(config) {
  const method = String(config.method ?? 'get').toUpperCase();
  const url = new URL(config.url, 'http://mock.local');
  const path = url.pathname;

  if (method === 'POST' && path === '/api/auth/operator-login') return login(config);
  if (method === 'POST' && path === '/api/auth/logout') return [204, null];

  // Todo lo demás exige sesión
  if (!hasBearer(config)) throw new ApiError(401, 'UNAUTHORIZED', 'Falta el token del operador');

  if (method === 'GET' && path === '/api/bank/summary') return [200, summarizeBank()];
  if (method === 'POST' && path === '/api/rounds/calculate') return calculate(config);
  if (method === 'POST' && path === '/api/rounds/preview') return preview(config);
  if (method === 'POST' && path === '/api/rounds/parse-list') return [200, parseList(parseJson(config.data).text)];
  if (method === 'POST' && path === '/api/rounds/distribute') return distribute(config);
  if (method === 'GET' && path === '/api/rounds/history') return history(config, url.searchParams);

  if (method === 'GET' && path === '/api/whatsapp/status') return [200, whatsapp.status()];
  if (method === 'GET' && path === '/api/whatsapp/outbox') return outbox();
  if (method === 'POST' && path === '/api/whatsapp/reconnect') return whatsappControl(whatsapp.reconnect);
  if (method === 'POST' && path === '/api/whatsapp/unlink') return whatsappControl(whatsapp.unlink);
  if (method === 'POST' && path === '/api/whatsapp/pairing-code') return pairingCode(config);
  if (method === 'DELETE' && path === '/api/whatsapp/pairing-code') return whatsappControl(whatsapp.cancelPairing);

  if (method === 'GET' && path === '/api/message-templates') return messageTemplates();
  if (method === 'POST' && path === '/api/message-templates/preview') return previewMessageTemplates(config);
  const templatesPath = path.match(/^\/api\/message-templates\/([^/]+)$/);
  if (method === 'PUT' && templatesPath) return saveRegionTemplates(config, decodeURIComponent(templatesPath[1]));

  if (path === '/api/bettors') {
    const { search, includeInactive } = config.params ?? {};
    if (method === 'GET') return [200, { bettors: listBettors({ search, includeInactive: includeInactive === 'true' }) }];
    if (method === 'POST') return [201, { bettor: createBettor(parseJson(config.data)) }];
  }
  const bettorPath = path.match(/^\/api\/bettors\/([^/]+)(\/history)?$/);
  if (bettorPath) {
    const id = decodeURIComponent(bettorPath[1]);
    if (method === 'PATCH' && !bettorPath[2]) return [200, { bettor: updateBettor(id, parseJson(config.data)) }];
    if (method === 'GET' && bettorPath[2]) return [200, bettorHistory(id, { limit: 20, offset: 0, ...config.params })];
  }

  const photoPath = path.match(/^\/api\/rounds\/([^/]+)\/photo$/);
  if (method === 'POST' && photoPath) return restorePhoto(config, decodeURIComponent(photoPath[1]));
  const resendPath = path.match(/^\/api\/rounds\/([^/]+)\/resend$/);
  if (method === 'POST' && resendPath) return resend(config, decodeURIComponent(resendPath[1]));
  const phonePath = path.match(/^\/api\/rounds\/([^/]+)\/entries\/([^/]+)\/phone$/);
  if (method === 'PATCH' && phonePath) return fixPhone(config, decodeURIComponent(phonePath[1]), decodeURIComponent(phonePath[2]));

  const byId = path.match(/^\/api\/rounds\/([^/]+)(\/edit\/preview)?$/);
  if (byId) {
    const id = decodeURIComponent(byId[1]);
    if (method === 'DELETE' && !byId[2]) return voidRound(config, id);
    if (method === 'PUT' && !byId[2]) return editRound(config, id);
    if (method === 'POST' && byId[2]) return editPreview(config, id);
  }

  throw new ApiError(404, 'NOT_FOUND', `Ruta no encontrada: ${method} ${path}`);
}

export async function mockAdapter(config) {
  await latency();
  try {
    const [status, data] = route(config);
    return buildResponse(config, status, data);
  } catch (error) {
    if (error instanceof ApiError) throw httpError(config, error.status, error.code, error.message);
    throw error;
  }
}
