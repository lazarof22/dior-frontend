import axiosClient from './axiosClient';
import {
  normalizeBank,
  normalizeBettor,
  normalizeEditMessages,
  normalizeMessages,
  normalizeRound,
  normalizeSettlement,
  toCurrency,
  upper,
} from './normalizers';
import { round2, toNumber } from '@/utils/format';

/**
 * Endpoints de rondas y banco. Este módulo traduce en los dos sentidos: lo que sale usa los nombres
 * del backend (`winnerColor`, `entries[].bettorName`, `amountBet`…) y lo que vuelve se normaliza (ver
 * `normalizers.js`) a lo que consumen los componentes.
 *
 * Moneda: cada monto viaja con la moneda en que se escribió (`amountCurrency`). En una ronda en CUP con
 * algún monto en dólares hace falta `exchangeRate` (CUP por 1 USD) y el backend convierte; el frontend no
 * multiplica nada. Con USD, o con todos los montos en pesos, no se envía `exchangeRate`, salvo que a alguien se
 * le escriba en otra moneda que la de la ronda (`messageCurrency`): ese texto se convierte con el cambio.
 */

/** Clave de idempotencia (UUID v4). `crypto.randomUUID` solo existe en contextos seguros (https/localhost). */
export function newIdempotencyKey() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/* ───────────────────────── Cuerpo de la petición ───────────────────────── */

/**
 * Cuerpo común de `preview`, de `edit/preview` y de `PUT`, y base de `distribute`.
 * `request` = { region, winner, currency, exchangeRate, fightNumber, bettors: [{ bettorId, name, phone, side, amount, currency, pair, messageCurrency }] }.
 * `bettorId` es el apostador de la agenda (el backend toma de ahí nombre y teléfono) y falta en las rondas
 * anteriores a ella; sin `fightNumber` el backend usa el siguiente del día. El resto,
 * con `amount` tal como lo escribió el operador, `currency` la moneda de ese monto (USD si falta) y
 * `exchangeRate` numérico (solo CUP con algún monto en dólares).
 */
function toRoundBody({ region, winner, bettors, currency, exchangeRate, fightNumber }) {
  const code = toCurrency(currency);
  const body = { region: upper(region), currency: code };

  const toldInOther = (bettor) => Boolean(bettor?.messageCurrency) && bettor.messageCurrency !== code;
  const converts = (bettor) => toldInOther(bettor) || (code === 'CUP' && toCurrency(bettor?.currency) === 'USD');
  if ((bettors ?? []).some(converts)) {
    const rate = Number(exchangeRate);
    if (!(rate > 0)) throw new Error('Falta el tipo de cambio (CUP por 1 USD).');
    body.exchangeRate = rate;
  }

  if (fightNumber != null) body.fightNumber = fightNumber;
  body.winnerColor = upper(winner);
  body.entries = (bettors ?? []).map((bettor) => ({
    ...(bettor?.bettorId ? { bettorId: bettor.bettorId } : {}),
    bettorName: String(bettor?.name ?? '').trim(),
    phone: String(bettor?.phone ?? '').trim(),
    selectedColor: upper(bettor?.side),
    amountBet: round2(toNumber(bettor?.amount)),
    amountCurrency: toCurrency(bettor?.currency),
    pair: bettor?.pair, // las dos apuestas enfrentadas comparten número
    ...(toldInOther(bettor) ? { messageCurrency: bettor.messageCurrency } : {}),
  }));
  return body;
}

/**
 * Un backend anterior a `amountCurrency` ignora el campo y tomaría 5000 pesos como 5000 dólares. Se detecta
 * porque no lo devuelve: se corta aquí, en el cálculo o la vista previa, antes de poder distribuir o guardar.
 */
function assertPesosUnderstood(request, entries) {
  const sent = (request.bettors ?? []).filter((bettor) => toCurrency(bettor?.currency) === 'CUP').length;
  const understood = (entries ?? []).filter((entry) => toCurrency(entry?.amountCurrency) === 'CUP').length;
  if (sent !== understood) throw new Error('El servidor todavía no acepta montos en pesos: hay que actualizarlo antes de usar esta opción.');
}

const fromRequest = ({ region, winner, currency, exchangeRate }) => ({ region, winner, currency, exchangeRate });

/* ───────────────────────── Banco ───────────────────────── */

/**
 * GET /api/bank/summary → { balances: { USD, CUP }, moved: { USD, CUP }, roundsCount, updatedAt }
 * (el backend repite `totalBalance` y `totalMoved` en USD: se ignoran).
 */
export async function getBankSummary() {
  const { data } = await axiosClient.get('/api/bank/summary');
  return normalizeBank(data);
}

/* ───────────────────────── Cálculo ───────────────────────── */

/**
 * POST /api/rounds/preview  (no escribe nada)
 * → { calculation, fightNumber, fightNumberTaken, previewToken, messages }: la liquidación normalizada ({ region, currency, exchangeRate, winner,
 *   operations[], totalBet, totalPaid, bankProfit, netMargin, solvencyWarning, totalNet, totalLost }), el número
 *   que llevará la pelea (y si ya hay otra con ese número hoy) y el texto exacto de cada mensaje, con los saldos de
 *   cada apostador. `previewToken` identifica esos mensajes: al distribuir, el backend no guarda nada si ya cambiaron.
 */
export async function previewRound(request) {
  const { data } = await axiosClient.post('/api/rounds/preview', toRoundBody(request));
  assertPesosUnderstood(request, data?.settlement?.entries);
  return {
    calculation: normalizeSettlement(data?.settlement, fromRequest(request)),
    fightNumber: data?.fightNumber ?? null,
    fightNumberTaken: data?.fightNumberTaken === true,
    previewToken: data?.previewToken,
    messages: normalizeMessages(data?.messages),
  };
}

/**
 * POST /api/rounds/parse-list { text }: lee la lista de WhatsApp y busca cada nombre en la agenda.
 * → { winner: 'AZUL' | 'BLANCO' | '', roosters: { up, down } | null, pairs: [{ line, raw, up, down }], issues: [{ line, raw, reason }] }
 * Cada lado es { name, amount, bettor | null, suggestions[] }. Lo que no se entiende llega en `issues`.
 */
export async function parseBetList(text) {
  const { data } = await axiosClient.post('/api/rounds/parse-list', { text });
  const side = (value) => ({
    name: String(value?.name ?? ''),
    amount: toNumber(value?.amount),
    bettor: value?.bettor ? normalizeBettor(value.bettor) : null,
    suggestions: (value?.suggestions ?? []).map(normalizeBettor),
  });
  return {
    winner: upper(data?.winnerColor),
    roosters: data?.roosters ?? null,
    pairs: (data?.pairs ?? []).map((pair) => ({ line: pair.line, raw: pair.raw, up: side(pair.up), down: side(pair.down) })),
    issues: data?.issues ?? [],
  };
}

/* ───────────────────────── Distribución ───────────────────────── */

/**
 * POST /api/rounds/distribute  (multipart/form-data)
 * Campos: photo (JPG/PNG/WEBP ≤ 10 MB), region, currency, exchangeRate (texto, solo si hay algo que convertir), winnerColor,
 * fightNumber (opcional), previewToken (el de la vista previa aprobada: 409 PREVIEW_CHANGED si ya no vale),
 * entries (JSON en texto). La cabecera `Idempotency-Key` es obligatoria: el que llama genera UNA clave
 * por intento de distribución y la reutiliza hasta saber si se guardó (así el backend no duplica la ronda).
 * → { replayed, queued, bank, round }
 */
export async function distributeRound({ photo, idempotencyKey, previewToken, ...request }) {
  if (!idempotencyKey) throw new Error('distributeRound necesita una Idempotency-Key por intento.');
  const body = toRoundBody(request);

  const form = new FormData();
  if (photo) form.append('photo', photo);
  form.append('region', body.region);
  form.append('currency', body.currency);
  if (body.exchangeRate != null) form.append('exchangeRate', String(body.exchangeRate));
  if (body.fightNumber != null) form.append('fightNumber', String(body.fightNumber));
  if (previewToken) form.append('previewToken', previewToken);
  form.append('winnerColor', body.winnerColor);
  form.append('entries', JSON.stringify(body.entries));

  const { data } = await axiosClient.post('/api/rounds/distribute', form, {
    headers: { 'Content-Type': 'multipart/form-data', 'Idempotency-Key': idempotencyKey },
    timeout: 120_000, // subir la foto y encolar los WhatsApp puede tardar
  });

  return {
    replayed: data?.replayed === true, // true = reintento: la ronda ya existía y no se creó otra
    queued: toNumber(data?.queued, 0), // mensajes de WhatsApp realmente encolados en esta petición
    bank: normalizeBank(data?.bank),
    round: normalizeRound(data?.round),
  };
}

/* ───────────────────────── Historial ───────────────────────── */

/**
 * GET /api/rounds/history?region&currency&voided&search&limit&offset
 * Por defecto solo las rondas activas; `voided: true` lista únicamente las anuladas. `search`
 * busca en todas las páginas: nombre, teléfono, número de pelea o fecha. Llegan las más recientes primero. → { rounds[], pagination: { total, limit, offset } }
 */
export async function getHistory({ region, currency, voided = false, search = '', limit = 20, offset = 0 } = {}) {
  const params = { limit, offset };
  if (region) params.region = upper(region);
  if (currency) params.currency = upper(currency);
  if (voided) params.voided = 'true';
  if (search.trim()) params.search = search.trim();

  const { data } = await axiosClient.get('/api/rounds/history', { params });
  const rounds = (data?.rounds ?? []).map(normalizeRound);
  return {
    rounds,
    pagination: {
      total: toNumber(data?.pagination?.total, rounds.length),
      limit: toNumber(data?.pagination?.limit, limit),
      offset: toNumber(data?.pagination?.offset, offset),
    },
  };
}

const MAX_SCAN_PAGES = 20; // 2,000 rondas como máximo al buscar una por id

/**
 * No existe GET /api/rounds/:id, así que una ronda se localiza recorriendo el historial:
 * primero entre las activas y luego entre las anuladas. → { round, voided } o null si no aparece.
 */
export async function findRound(id) {
  const wanted = String(id);
  for (const voided of [false, true]) {
    let offset = 0;
    for (let page = 0; page < MAX_SCAN_PAGES; page += 1) {
      const { rounds, pagination } = await getHistory({ voided, limit: 100, offset });
      const round = rounds.find((item) => item.id === wanted);
      if (round) return { round, voided };
      offset += 100;
      if (offset >= pagination.total) break;
    }
  }
  return null;
}

/**
 * POST /api/rounds/:id/photo (multipart, campo `photo`): vuelve a subir la foto de una ronda cuya foto venció. No
 * envía nada ni cambia la revisión. Errores: 404, 409 PHOTO_NOT_EXPIRED / ROUND_VOIDED, 400, 502. → ronda
 */
export async function uploadRoundPhoto(id, photo) {
  const form = new FormData();
  form.append('photo', photo);
  const { data } = await axiosClient.post(`/api/rounds/${encodeURIComponent(id)}/photo`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120_000,
  });
  return normalizeRound(data?.round);
}

/* ───────────────────────── Anular y editar ───────────────────────── */

/**
 * DELETE /api/rounds/:id  (anulación lógica; repetirla es seguro) con motivo opcional (≤ 200).
 * Revierte el banco en la moneda de la ronda, cancela los mensajes pendientes y no avisa a nadie.
 * Errores: 404, 409 BANK_REVERSAL_NEGATIVE. → { round, bank }
 */
export async function voidRound(id, reason) {
  const text = String(reason ?? '').trim();
  const { data } = await axiosClient.delete(`/api/rounds/${encodeURIComponent(id)}`, text ? { data: { reason: text } } : undefined);
  return { round: normalizeRound(data?.round), bank: normalizeBank(data?.bank) };
}

/**
 * POST /api/rounds/:id/resend: vuelve a poner en cola los mensajes fallidos de una ronda. Sin `entryIds` se
 * miran todas las jugadas; las ya enviadas o pendientes se omiten. Errores: 404, 409 ROUND_VOIDED.
 * → { requeued, skipped: [{ entryId, reason }] }
 */
export async function resendRound(id, entryIds) {
  const { data } = await axiosClient.post(`/api/rounds/${encodeURIComponent(id)}/resend`, entryIds ? { entryIds } : {});
  return { requeued: toNumber(data?.requeued, 0), skipped: data?.skipped ?? [] };
}

/**
 * PATCH /api/rounds/:roundId/entries/:entryId/phone: corrige el teléfono de una jugada cuyo mensaje no salió.
 * `sendable: false` = se guardó, pero el número no sirve para la región. Sube la revisión de la ronda.
 * Errores: 409 ALREADY_SENT · 409 ROUND_VOIDED · 404 · 400. → { sendable, revision }
 */
export async function correctEntryPhone(roundId, entryId, phone) {
  const { data } = await axiosClient.patch(`/api/rounds/${encodeURIComponent(roundId)}/entries/${encodeURIComponent(entryId)}/phone`, { phone });
  return { sendable: data?.sendable === true, revision: data?.revision ?? null };
}

/**
 * POST /api/rounds/:id/edit/preview  (no escribe nada; mismo cuerpo que calculate)
 * → { roundId, revision, fightNumberTaken, previewToken, settlement, bank: { before, after, delta }, messages: { resend, unchanged, removed }, previews }
 * `previews` es el texto exacto de cada corrección que se enviará.
 */
export async function previewRoundEdit(id, request) {
  const { data } = await axiosClient.post(`/api/rounds/${encodeURIComponent(id)}/edit/preview`, toRoundBody(request));
  assertPesosUnderstood(request, data?.settlement?.entries);
  const revision = Number(data?.revision);
  return {
    roundId: String(data?.roundId ?? id),
    revision: Number.isInteger(revision) ? revision : null,
    fightNumberTaken: data?.fightNumberTaken === true,
    previewToken: data?.previewToken,
    settlement: normalizeSettlement(data?.settlement, fromRequest(request)),
    bank: {
      before: normalizeBank(data?.bank?.before),
      after: normalizeBank(data?.bank?.after),
      delta: normalizeBank(data?.bank?.delta),
    },
    messages: normalizeEditMessages(data?.messages),
    previews: normalizeMessages(data?.previews),
  };
}

/**
 * PUT /api/rounds/:id  (editar): el cuerpo de calculate más `expectedRevision` (obligatorio: la revisión
 * que cargó la pantalla), el `previewToken` aprobado y `reason` opcional (≤ 200). Reenvía WhatsApp solo a los teléfonos afectados.
 * Errores: 409 REVISION_MISMATCH · 409 PREVIEW_CHANGED · 409 ROUND_VOIDED · 404 · 400.
 * → { round, bank, queued, messages }
 */
export async function updateRound(id, { expectedRevision, reason, previewToken, ...request }) {
  if (!Number.isInteger(expectedRevision)) throw new Error('Falta la revisión de la ronda: recárgala.');
  const body = { ...toRoundBody(request), expectedRevision };
  const text = String(reason ?? '').trim();
  if (text) body.reason = text;
  if (previewToken) body.previewToken = previewToken;

  const { data } = await axiosClient.put(`/api/rounds/${encodeURIComponent(id)}`, body);
  return {
    round: normalizeRound(data?.round),
    bank: normalizeBank(data?.bank),
    queued: toNumber(data?.queued, 0),
    messages: normalizeEditMessages(data?.messages),
  };
}
