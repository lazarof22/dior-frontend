import axiosClient from './axiosClient';
import { normalizeBalances, normalizeBettor, normalizeBettorFight, normalizeWeek } from './normalizers';
import { toNumber } from '@/utils/format';

/**
 * Agenda de apostadores. El nombre es único (sin distinguir mayúsculas, tildes, puntos ni espacios) porque la lista de
 * WhatsApp trae solo nombres; el teléfono también. Si ya están tomados, el backend responde 409
 * BETTOR_NAME_TAKEN / BETTOR_PHONE_TAKEN con un mensaje que dice de quién son.
 */

/** GET /api/bettors?search&includeInactive → [{ id, name, phone, active, balances }] en orden alfabético. */
export async function getBettors({ search = '', includeInactive = false } = {}) {
  const params = {};
  if (search.trim()) params.search = search.trim();
  if (includeInactive) params.includeInactive = 'true';
  const { data } = await axiosClient.get('/api/bettors', { params });
  return (data?.bettors ?? []).map(normalizeBettor);
}

/** POST /api/bettors con el teléfono completo ("+5353512345"). `commissionExempt`: cobra el 100 % cuando gana. */
export async function createBettor({ name, phone, commissionExempt }) {
  const { data } = await axiosClient.post('/api/bettors', { name: name.trim(), phone, commissionExempt });
  return normalizeBettor(data?.bettor);
}

/** PATCH /api/bettors/:id con lo que cambia: name, phone, commissionExempt o active. Las peleas ya cargadas no se tocan. */
export async function updateBettor(id, patch) {
  const { data } = await axiosClient.patch(`/api/bettors/${encodeURIComponent(id)}`, patch);
  return normalizeBettor(data?.bettor);
}

/**
 * GET /api/bettors/:id/history → { bettor, balances: { USD, CUP }, fights[], total, summarizedWeeks[] }. Cada saldo es
 * { today, week, total } en su moneda; las peleas anuladas no cuentan. `summarizedWeeks` son las semanas cuyas peleas ya
 * se borraron ({ start, end, USD, CUP }): `total` ya las incluye. Un backend anterior no las manda.
 */
export async function getBettorHistory(id, { limit = 20, offset = 0 } = {}) {
  const { data } = await axiosClient.get(`/api/bettors/${encodeURIComponent(id)}/history`, { params: { limit, offset } });
  const fights = (data?.fights ?? []).map(normalizeBettorFight);
  return {
    bettor: normalizeBettor(data?.bettor),
    balances: normalizeBalances(data?.balances),
    fights,
    total: toNumber(data?.pagination?.total, fights.length),
    summarizedWeeks: (data?.summarizedWeeks ?? []).map(normalizeWeek),
  };
}
