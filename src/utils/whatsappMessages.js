import { formatMoney, round2 } from '@/utils/format';

/**
 * Mensajes de WhatsApp de una ronda: las plantillas reales y el formato de los importes, en UN solo
 * archivo. La vista previa de "Crear apuesta" y la de "Editar ronda" arman el texto desde aquí a partir
 * de la liquidación que devuelve el backend (`calculate` / `edit/preview`), así que si el backend
 * cambia la redacción solo hay que tocar este módulo.
 *
 * Reglas (una línea por fila, sin cabecera "DIOR"):
 *
 *   SINGLE_WIN      Ana                         ← nombre tal como lo escribió el operador
 *                   🟢 Ganas $19.00
 *                   Apostaste: $20.00
 *
 *   SINGLE_LOSS     Beto
 *                   🔴 Pierdes $10.00
 *
 *   SWITCHED_BOTH   Bando ganador: AZUL         ← un único mensaje por teléfono, sin nombre
 *                   🟢 Ganas $19.00                (Ganas = suma de la ganancia neta de sus jugadas ganadoras)
 *                   Apostaste: $20.00              (Apostaste = suma de lo apostado al color ganador)
 *                   🔴 Pierdes $10.00              (Pierdes = suma de lo apostado al color perdedor)
 *
 *  - Importes: USD → `$1,234.50` · CUP → `1,234.50 CUP` (comas de millares y 2 decimales).
 *  - Un teléfono con varias jugadas al MISMO color recibe un mensaje por cada jugada.
 *  - Una jugada con `sendable: false` (teléfono sin WhatsApp) no recibe mensaje.
 *  - En una edición, el mensaje lleva `⚠️ CORRECCIÓN` como primera línea y el resto igual.
 */

export const CORRECTION_HEADER = '⚠️ CORRECCIÓN';

export const MESSAGE_TYPES = ['SINGLE_WIN', 'SINGLE_LOSS', 'SWITCHED_BOTH'];
export const MESSAGE_TYPE_LABEL = { SINGLE_WIN: 'Ganó', SINGLE_LOSS: 'Perdió', SWITCHED_BOTH: 'Se viró' };

/** Motivos por los que una edición reenvía el mensaje de un teléfono (`messages.resend[].reasons`). */
export const RESEND_REASON_LABELS = {
  new_participant: 'Participante nuevo',
  amounts_changed: 'Cambiaron sus montos',
  winner_color_changed: 'Cambió el color ganador',
  exchange_rate_changed: 'Cambió el tipo de cambio',
  currency_changed: 'Cambió la moneda',
  becomes_combined: 'Pasa a recibir un mensaje combinado',
  stops_being_combined: 'Deja de recibir un mensaje combinado',
  text_changed: 'Cambió el texto del mensaje',
  entries_changed: 'Cambiaron sus apuestas',
};

export const reasonLabel = (code) => RESEND_REASON_LABELS[code] ?? String(code).replace(/_/g, ' ');

const digits = (value) => String(value ?? '').replace(/\D/g, '');

/** Identidad de un destinatario: el E.164 que resolvió el backend o, si no, los dígitos escritos. */
export const phoneKey = (op) => digits(op?.phoneE164) || digits(op?.phone);

const sum = (list, pick) => round2(list.reduce((total, item) => total + (Number(pick(item)) || 0), 0));

function singleLines(op, money) {
  if (op.won) return [op.name, `🟢 Ganas ${money(op.net)}`, `Apostaste: ${money(op.amount)}`];
  return [op.name, `🔴 Pierdes ${money(op.loss > 0 ? op.loss : op.amount)}`];
}

function switchedLines(ops, winner, money) {
  const winning = ops.filter((op) => op.side === winner);
  const losing = ops.filter((op) => op.side !== winner);
  return [
    `Bando ganador: ${winner}`,
    `🟢 Ganas ${money(sum(winning, (op) => op.net))}`,
    `Apostaste: ${money(sum(winning, (op) => op.amount))}`,
    `🔴 Pierdes ${money(sum(losing, (op) => op.amount))}`,
  ];
}

const singleType = (op) =>
  op.whatsappType === 'SINGLE_WIN' || op.whatsappType === 'SINGLE_LOSS' ? op.whatsappType : op.won ? 'SINGLE_WIN' : 'SINGLE_LOSS';

/**
 * Los mensajes reales que se mandarían para una liquidación (`{ operations, currency, winner }`):
 * [{ key, type, label, phone, phoneE164, names, ops, lines, text }], en el orden de las jugadas.
 * `correction: true` antepone `⚠️ CORRECCIÓN` (mensajes que reenvía una edición).
 */
export function buildMessages(settlement, { correction = false } = {}) {
  const { operations = [], currency = 'USD', winner = '' } = settlement ?? {};
  const money = (value) => formatMoney(value, currency);

  const groups = new Map();
  for (const op of operations) {
    if (op.sendable === false) continue; // sin WhatsApp: no recibe mensaje
    const key = phoneKey(op) || `jugada-${op.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(op);
  }

  const make = (key, type, ops, lines) => ({
    key,
    type,
    label: MESSAGE_TYPE_LABEL[type],
    phone: ops[0].phone,
    phoneE164: ops[0].phoneE164 ?? null,
    names: [...new Set(ops.map((op) => op.name).filter(Boolean))],
    ops,
    lines: correction ? [CORRECTION_HEADER, ...lines] : lines,
    text: (correction ? [CORRECTION_HEADER, ...lines] : lines).join('\n'),
  });

  const messages = [];
  for (const [key, ops] of groups) {
    if (ops.some((op) => op.whatsappType === 'SWITCHED_BOTH')) {
      messages.push(make(`${key}-combinado`, 'SWITCHED_BOTH', ops, switchedLines(ops, winner, money)));
    } else {
      ops.forEach((op) => messages.push(make(`${key}-${op.id}`, singleType(op), [op], singleLines(op, money))));
    }
  }
  return messages;
}

/** Cuántos mensajes hay de cada formato: { SINGLE_WIN, SINGLE_LOSS, SWITCHED_BOTH }. */
export function countByType(messages) {
  const counts = Object.fromEntries(MESSAGE_TYPES.map((type) => [type, 0]));
  for (const message of messages) counts[message.type] += 1;
  return counts;
}

/** Jugadas de la liquidación cuyo teléfono no recibirá WhatsApp (`sendable: false`). */
export const unsendableOperations = (settlement) => (settlement?.operations ?? []).filter((op) => op.sendable === false);
