import { EXCHANGE_RATE } from '@/config/app';
import { formatMoney, round2 } from '@/utils/format';

/**
 * Texto de los mensajes en el modo demo, con las plantillas del backend (`notifications/message.ts`):
 *
 *   apostador de la agenda       ANA PELEA 3 GANAS $19 USD ✅
 *                                📊 Hoy vas $19 USD arriba 🟢
 *                                📆 Acumulado Semana: $4 USD abajo 🔴
 *   jugada sin agenda            Ana / 🟢 Ganas $19.00 / Apostaste: $20.00
 *
 *  - Un apostador de la agenda recibe un solo mensaje por pelea, con el total de sus apuestas, en la moneda que
 *    se eligió para él (`messageCurrency`).
 *  - Sin agenda, un teléfono con varias jugadas al MISMO color recibe un mensaje por cada una; si apostó a los
 *    dos colores, uno solo con las sumas.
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

function balanceLine(label, amounts) {
  const parts = amounts.map(({ amount, currency }) => `${fightMoney(amount, currency)} ${amount > 0 ? 'arriba 🟢' : amount < 0 ? 'abajo 🔴' : '⚪'}`);
  return `${label} ${parts.join(' y ')}`;
}

/** Un importe ya calculado, en la otra moneda: redondeo al centavo, mitad hacia arriba, como el backend. */
export function exchange(amount, to, rate) {
  const cents = BigInt(Math.round(Math.abs(amount) * 100));
  const units = BigInt(Math.round(rate * 10 ** EXCHANGE_RATE.decimals));
  const one = 10n ** BigInt(EXCHANGE_RATE.decimals);
  const changed = Number(to === 'CUP' ? (cents * units + one / 2n) / one : (cents * one + units / 2n) / units) / 100;
  return amount < 0 ? -changed : changed;
}

/** Mensaje de una pelea. Sin `balance` sale solo el resultado: un saldo distinto no es motivo para reenviar. */
function fightLines(ops, { winner, currency: own, exchangeRate, fightNumber }, balance) {
  const currency = ops[0].messageCurrency ?? own;
  const told = (value) => (currency === own ? value : exchange(value, currency, exchangeRate));
  const title = `${ops[0].name.toLocaleUpperCase('es')} PELEA ${fightNumber}`;
  const won = told(sum(ops.filter((op) => op.won), (op) => op.net));
  const lost = told(sum(ops.filter((op) => !op.won), (op) => op.amount));
  const lines =
    ops[0].whatsappType === 'SWITCHED_BOTH'
      ? [title, `Bando ganador: ${winner}`, `🟢 Ganas ${fightMoney(won, currency)}`, `🔴 Pierdes ${fightMoney(lost, currency)}`]
      : [ops[0].won ? `${title} GANAS ${fightMoney(won, currency)} ✅` : `${title} PIERDES ${fightMoney(lost, currency)} ❌`];
  if (balance) lines.push(balanceLine('📊 Hoy vas', balance.today), balanceLine('📆 Acumulado Semana:', balance.week));
  return lines;
}

const singleType = (op) =>
  op.whatsappType === 'SINGLE_WIN' || op.whatsappType === 'SINGLE_LOSS' ? op.whatsappType : op.won ? 'SINGLE_WIN' : 'SINGLE_LOSS';

/**
 * Los mensajes de una ronda normalizada (`{ operations, currency, winner, fightNumber }`), en el orden de las jugadas:
 * [{ type, phone, phoneE164, names, ops, text }]. `balances` = Map(bettorId → { today, week }), cada uno una
 * lista [{ currency, amount }] que ya viene en la moneda del mensaje.
 */
export function buildMessages(settlement, { correction = false, balances } = {}) {
  const { operations = [], currency = 'USD', winner = '', fightNumber = null, exchangeRate = null } = settlement ?? {};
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
        ? fightLines(ops, { winner, currency, exchangeRate, fightNumber }, balances?.get(ops[0].bettorId))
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
    ops.some((op) => op.whatsappType === 'SWITCHED_BOTH')
      ? [make('SWITCHED_BOTH', ops)]
      : fightNumber != null && ops[0].bettorId
        ? [make(singleType(ops[0]), ops)]
        : ops.map((op) => make(singleType(op), [op])),
  );
}

/** Los mensajes como los responde la API: { phone, bettorNames, type, caption }. */
export const describeMessages = (messages) =>
  messages.map((message) => ({ phone: message.phoneE164 ?? message.phone, bettorNames: message.names, type: message.type, caption: message.text }));
