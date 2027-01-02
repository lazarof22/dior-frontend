import axiosClient from './axiosClient';
import { toNumber } from '@/utils/format';

/** Conexión de WhatsApp del backend y cola de mensajes de salida (`/api/whatsapp/*`). */

const KNOWN_STATUS = ['connected', 'connecting', 'qr', 'disconnected', 'not_applicable'];
const CONTROL_TIMEOUT_MS = 60_000; // cerrar la sesión en WhatsApp puede tardar

/** El código para vincular que está vigente: { code, phone, expiresAt } o null. */
const toPairing = (value) =>
  value?.code ? { code: String(value.code), phone: String(value.phone ?? ''), expiresAt: value.expiresAt ?? null } : null;

/**
 * GET /api/whatsapp/status → { provider, status, qr, pairing, phone, connectedSince }
 * `status`: connected | connecting | qr | disconnected | not_applicable (proveedores sin teléfono vinculado).
 * `qr` solo llega con valor mientras se espera el escaneo; `phone` y `connectedSince`, con la sesión abierta.
 * `pairing` es el código pedido y todavía vigente; `undefined` = el servidor es anterior y no vincula con código.
 */
export async function getWhatsappStatus() {
  const { data } = await axiosClient.get('/api/whatsapp/status');
  return {
    provider: String(data?.provider ?? ''),
    status: KNOWN_STATUS.includes(data?.status) ? data.status : 'disconnected',
    qr: data?.qr || null,
    pairing: data?.pairing === undefined ? undefined : toPairing(data.pairing),
    phone: data?.phone ? `+${String(data.phone).replace(/\D/g, '')}` : null,
    connectedSince: data?.connectedSince ?? null,
  };
}

/** GET /api/whatsapp/outbox → contadores de TODA la cola: { pending, sent, failed, oldestPendingAt, nextAttemptAt } */
export async function getWhatsappOutbox() {
  const { data } = await axiosClient.get('/api/whatsapp/outbox');
  return {
    pending: toNumber(data?.pending, 0),
    sent: toNumber(data?.sent, 0),
    failed: toNumber(data?.failed, 0),
    oldestPendingAt: data?.oldestPendingAt ?? null,
    nextAttemptAt: data?.nextAttemptAt ?? null,
  };
}

/** POST /api/whatsapp/reconnect: cierra la conexión y abre otra conservando el teléfono vinculado. */
export const reconnectWhatsapp = () => axiosClient.post('/api/whatsapp/reconnect', undefined, { timeout: CONTROL_TIMEOUT_MS });

/** POST /api/whatsapp/unlink: cierra la sesión en WhatsApp; después hay que escanear un QR nuevo. */
export const unlinkWhatsapp = () => axiosClient.post('/api/whatsapp/unlink', undefined, { timeout: CONTROL_TIMEOUT_MS });

/** POST /api/whatsapp/pairing-code con el número completo ("+5353512345"): pide un código de 8 caracteres. */
export const requestPairingCode = (phone) => axiosClient.post('/api/whatsapp/pairing-code', { phone }, { timeout: CONTROL_TIMEOUT_MS });

/** DELETE /api/whatsapp/pairing-code: cancela el código pedido y vuelve el QR. */
export const cancelPairingCode = () => axiosClient.delete('/api/whatsapp/pairing-code', { timeout: CONTROL_TIMEOUT_MS });
