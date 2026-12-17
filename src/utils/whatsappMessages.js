import { BANK_RATE } from '@/config/app';
import { formatMoney, formatSigned, samePhone } from '@/utils/format';

/**
 * Mensajes de WhatsApp de una ronda (Readme v3 §1 y §3.3). Hay 3 formatos, según el resultado
 * de cada participante:
 *
 *   WON    → ganó
 *   LOST   → perdió
 *   VIRADO → apostó a los dos bandos ("Se vira (Ambos bandos)"): un único mensaje con ambas jugadas
 *
 * Si el backend informa el texto exacto de una jugada (`message`), la vista previa lo muestra
 * tal cual. Si no, se arma con las plantillas de este archivo: para cambiar la redacción de los
 * mensajes edita SOLO esta sección. Formato de WhatsApp: *negrita*.
 */
export const MESSAGE_TYPES = ['WON', 'LOST', 'VIRADO'];

const pct = (rate) => `${Math.round(rate * 100)}%`;
const firstName = (name) => String(name ?? '').trim().split(/\s+/)[0] || 'apostador';

/** Texto del mensaje de un destinatario (`recipient` sale de `buildRecipients`). */
export function buildMessage(recipient, { region, winner, currency }) {
  const exact = recipient.legs.find((leg) => leg.message)?.message;
  if (exact) return exact;

  const money = (value) => formatMoney(value, currency);
  const side = (key) => region.sideLabels[key] ?? key;
  const hello = firstName(recipient.name);
  const [leg] = recipient.legs;
  const head = ['🟢', '🔴', '🔁'][MESSAGE_TYPES.indexOf(recipient.type)];
  const results = `Ganó *${side(winner)}* (${region.label}).`;
  const bye = 'Gracias por jugar con DIOR.';

  if (recipient.type === 'WON') {
    return [
      `${head} *DIOR · Resultado de la pelea*`,
      results,
      '',
      `Hola ${hello}, ¡ganaste! 🎉`,
      `• Apostaste: ${side(leg.side)} · ${money(leg.amount)}`,
      `• Ganancia neta (${pct(1 - BANK_RATE)}): *${formatSigned(leg.net, '+', currency)}*`,
      `• Banco (${pct(BANK_RATE)}): ${money(leg.bankCut)}`,
      '',
      bye,
    ].join('\n');
  }

  if (recipient.type === 'LOST') {
    return [
      `${head} *DIOR · Resultado de la pelea*`,
      results,
      '',
      `Hola ${hello}, esta vez no hubo suerte.`,
      `• Apostaste: ${side(leg.side)} · ${money(leg.amount)}`,
      `• Pérdida: *${formatSigned(leg.lost || leg.amount, '-', currency)}*`,
      '',
      bye,
    ].join('\n');
  }

  return [
    `${head} *DIOR · Se vira (Ambos bandos)*`,
    results,
    '',
    `Hola ${hello}, apostaste a los dos bandos:`,
    ...recipient.legs.map((l) => `• ${side(l.side)}: ${money(l.amount)}`),
    `Resultado neto: *${formatSigned(recipient.net, recipient.net >= 0 ? '+' : '-', currency)}*`,
    '',
    bye,
  ].join('\n');
}

/**
 * Un destinatario por persona: las jugadas ganadoras y perdedoras salen cada una en su mensaje y
 * las de quien "se vira" se agrupan por teléfono en un solo mensaje.
 */
export function buildRecipients(calculation) {
  const ops = calculation?.operations ?? [];
  const taken = new Set();
  const recipients = [];

  ops.forEach((op, index) => {
    if (taken.has(index)) return;
    taken.add(index);

    if (!op.virado) {
      recipients.push({ key: `op-${index}`, type: op.won ? 'WON' : 'LOST', name: op.name, phone: op.phone, legs: [op] });
      return;
    }

    const legs = [op];
    ops.forEach((other, j) => {
      if (j !== index && !taken.has(j) && other.virado && samePhone(op.phone, other.phone)) {
        legs.push(other);
        taken.add(j);
      }
    });
    const net = legs.reduce((sum, leg) => sum + (leg.net - leg.lost), 0);
    recipients.push({ key: `op-${index}`, type: 'VIRADO', name: op.name, phone: op.phone, legs, net: Math.round(net * 100) / 100 });
  });

  return recipients;
}

/** Destinatario de ejemplo para enseñar el formato de un mensaje que esta ronda no necesita. */
export function sampleRecipient(type, { winner, currency }) {
  const k = currency === 'CUP' ? 200 : 1; // 100 USD ↔ 20,000 CUP
  const other = winner === 'AZUL' ? 'BLANCO' : 'AZUL';
  const won = { side: winner, amount: 100 * k, won: true, net: 95 * k, lost: 0, bankCut: 5 * k };
  const lost = { side: other, amount: type === 'VIRADO' ? 50 * k : 100 * k, won: false, net: 0, lost: type === 'VIRADO' ? 50 * k : 100 * k, bankCut: 0 };

  if (type === 'WON') return { key: 'sample', type, name: 'Ana', phone: '', legs: [won], sample: true };
  if (type === 'LOST') return { key: 'sample', type, name: 'Ana', phone: '', legs: [lost], sample: true };
  return { key: 'sample', type, name: 'Ana', phone: '', legs: [won, lost], net: won.net - lost.lost, sample: true };
}
