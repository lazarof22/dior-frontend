import { formatMoney, round2 } from '@/utils/format';

/**
 * Texto de los mensajes en el modo demo, con las plantillas del backend (`notifications/message.ts`):
 *
 *   apostador de la agenda       ANA PELEA 3 GANAS $19 USD ✅
 *                                📊 Hoy vas $19 USD arriba 🟢
 *                                📆 Acumulado Semana: $4 USD abajo 🔴
 *   jugada sin agenda            Ana / 🟢 Ganas $19.00 / Apostaste: $20.00
 *
 *  - Un teléfono con varias jugadas al MISMO color recibe un mensaje por cada jugada; si apostó a los dos
 *    colores, uno solo con las sumas.
 *  - Una jugada con `sendable: false` (teléfono sin WhatsApp) no recibe mensaje.
 *  - En una edición, el mensaje lleva `⚠️ CORRECCIÓN` como primera línea y el resto igual.
 */

export const CORRECTION_HEADER = '⚠️ CORRECCIÓN';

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

/** `$237.5 USD` / `5,000 CUP`: con su moneda y sin ceros de más, como lo escribe el cliente. */
function fightMoney(value, currency) {
  const amount = formatMoney(Math.abs(value), currency).replace(/ CUP$/, '').replace(/\.?0+$/, '');
  return `${amount} ${currency}`;
}

function balanceLine(label, value, currency) {
  const side = value > 0 ? 'arriba 🟢' : value < 0 ? 'abajo 🔴' : '⚪';
  return `${label} ${fightMoney(value, currency)} ${side}`;
}

/** Mensaje de una pelea. Sin `balance` sale solo el resultado: un saldo distinto no es motivo para reenviar. */
function fightLines(ops, { winner, currency, fightNumber }, balance) {
  const title = `${ops[0].name.toLocaleUpperCase('es')} PELEA ${fightNumber}`;
  const won = sum(ops.filter((op) => op.won), (op) => op.net);
  const lost = sum(ops.filter((op) => !op.won), (op) => op.amount);
  const lines =
    ops[0].whatsappType === 'SWITCHED_BOTH'
      ? [title, `Bando ganador: ${winner}`, `🟢 Ganas ${fightMoney(won, currency)}`, `🔴 Pierdes ${fightMoney(lost, currency)}`]
      : [ops[0].won ? `${title} GANAS ${fightMoney(won, currency)} ✅` : `${title} PIERDES ${fightMoney(lost, currency)} ❌`];
  if (balance) lines.push(balanceLine('📊 Hoy vas', balance.today, currency), balanceLine('📆 Acumulado Semana:', balance.week, currency));
  return lines;
}

const singleType = (op) =>
  op.whatsappType === 'SINGLE_WIN' || op.whatsappType === 'SINGLE_LOSS' ? op.whatsappType : op.won ? 'SINGLE_WIN' : 'SINGLE_LOSS';

/**
 * Los mensajes de una ronda normalizada (`{ operations, currency, winner, fightNumber }`), en el orden de las jugadas:
 * [{ type, phone, phoneE164, names, ops, text }]. `balances` = Map(bettorId → { today, week }).
 */
export function buildMessages(settlement, { correction = false, balances } = {}) {
  const { operations = [], currency = 'USD', winner = '', fightNumber = null } = settlement ?? {};
  const money = (value) => formatMoney(value, currency);

  const groups = new Map();
  for (const op of operations) {
    if (op.sendable === false) continue; // sin WhatsApp: no recibe mensaje
    const key = phoneKey(op) || `jugada-${op.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(op);
  }

  const make = (type, ops) => {
    const lines =
      fightNumber != null && ops[0].bettorId
        ? fightLines(ops, { winner, currency, fightNumber }, balances?.get(ops[0].bettorId))
        : type === 'SWITCHED_BOTH'
          ? switchedLines(ops, winner, money)
          : singleLines(ops[0], money);
    return {
      type,
      phone: ops[0].phone,
      phoneE164: ops[0].phoneE164 ?? null,
      names: [...new Set(ops.map((op) => op.name).filter(Boolean))],
      ops,
      text: (correction ? [CORRECTION_HEADER, ...lines] : lines).join('\n'),
    };
  };

  return [...groups.values()].flatMap((ops) =>
    ops.some((op) => op.whatsappType === 'SWITCHED_BOTH') ? [make('SWITCHED_BOTH', ops)] : ops.map((op) => make(singleType(op), [op])),
  );
}

/** Los mensajes como los responde la API: { phone, bettorNames, type, caption }. */
export const describeMessages = (messages) =>
  messages.map((message) => ({ phone: message.phoneE164 ?? message.phone, bettorNames: message.names, type: message.type, caption: message.text }));
