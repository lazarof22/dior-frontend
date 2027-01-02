import { EXCHANGE_RATE } from '@/config/app';
import { nameKey } from '@/utils/bettorName';
import { formatMoney, formatRate, round2 } from '@/utils/format';
import { opponentsOf } from '@/utils/pairs';
import { REGIONS } from '@/utils/regions';

/**
 * Textos de los mensajes en el modo demo, con las reglas del backend. Todo lo que arma un texto vive aquí:
 *
 *  - Cada región tiene cinco textos, con campos entre llaves (ver `FIELDS`): `win` y `loss` (la persona tiene una
 *    apuesta en la pelea) y, si tiene dos o más, `many` con un renglón por apuesta hecho con `lineWin` o `lineLoss`.
 *    Cada pelea guarda los suyos al distribuirse.
 *  - Una persona recibe un solo mensaje por pelea, en la moneda que se eligió para ella (`messageCurrency`): la de
 *    la agenda, o, a mano, mismo teléfono y mismo nombre.
 *  - Una pelea guardada antes conserva sus textos (`win`, `loss`, `both`) y su forma de agrupar.
 *  - Un campo sin dato quita su línea, salvo que la línea diga quién o cuánto: ahí sale «—».
 *  - El reemplazo es de una sola pasada y el mensaje no pasa de 1024 caracteres.
 *  - Una jugada con `sendable: false` (teléfono sin WhatsApp) no recibe mensaje.
 *  - En una edición, el mensaje lleva `⚠️ CORRECCIÓN` como primera línea y el resto igual.
 */

export const CORRECTION_HEADER = '⚠️ CORRECCIÓN';
export const TEMPLATE_MAX = 600;
export const LINE_MAX = 200;
const MESSAGE_MAX = 1024;
/** Los mensajes que se mandan y los dos renglones de `many`. */
const CAPTIONS = ['win', 'loss', 'many'];
const LINES = ['lineWin', 'lineLoss'];
export const KINDS = [...CAPTIONS, ...LINES];
const KIND_NAMES = { win: 'Cuando gana', loss: 'Cuando pierde', many: 'Varias apuestas', lineWin: 'Renglón si ganó', lineLoss: 'Renglón si perdió' };
const NO_OPPONENT = 'otro apostador';
const MAX_NAMES = 10;

const lines = (...rows) => rows.join('\n');
const CUBA_TEXTS = {
  win: lines('{NOMBRE} GANAS {monto} contra {CONTRARIO} ✅', '📊 Hoy vas {hoy}'),
  loss: lines('{NOMBRE} PIERDES {monto} contra {CONTRARIO} ❌', '📊 Hoy vas {hoy}'),
  many: lines('{NOMBRE}', '{detalle}', '📊 Hoy vas {hoy}'),
  lineWin: '🟢 GANAS {monto} contra {CONTRARIO}',
  lineLoss: '🔴 PIERDES {monto} contra {CONTRARIO}',
};
export const DEFAULT_TEMPLATES = {
  CUBA: CUBA_TEXTS,
  RD: { ...CUBA_TEXTS, ...Object.fromEntries(CAPTIONS.map((kind) => [kind, `PELEA {pelea}\n${CUBA_TEXTS[kind]}`])) },
};
/** Si la pelea guardó textos de varias apuestas: las de antes no los tienen y siguen como entonces. */
export const isPerPerson = (templates) => templates?.many != null;

const BALANCES = ['📊 Hoy vas {hoy}', '📆 Acumulado Semana: {semana}'];
/** El texto de antes, dicho con estos campos: el que conservan las peleas guardadas sin textos propios. */
export const LEGACY_TEMPLATES = {
  win: lines('{NOMBRE} PELEA {pelea} GANAS {monto} ✅', ...BALANCES),
  loss: lines('{NOMBRE} PELEA {pelea} PIERDES {monto} ❌', ...BALANCES),
  both: lines('{NOMBRE} PELEA {pelea}', 'Bando ganador: {lado_ganador}', '🟢 Ganas {gana}', '🔴 Pierdes {pierde}', ...BALANCES),
};

const field = (group, key, label, example, kinds, common = false) => ({ key, label, group, example, kinds, common });
const ONE_BET = ['win', 'loss', 'lineWin', 'lineLoss'];
export const FIELDS = [
  field('Quién', 'NOMBRE', 'Nombre en mayúsculas', 'OSNEL', KINDS, true),
  field('Quién', 'nombre', 'Nombre', 'Osnel', KINDS),
  field('Quién', 'CONTRARIO', 'Contrario en mayúsculas', 'RAIDKEL', KINDS, true),
  field('Quién', 'contrario', 'Contrario', 'Raidkel', KINDS),
  field('Esta pelea', 'pelea', 'Número de pelea', '25', CAPTIONS, true),
  field('Esta pelea', 'fecha', 'Fecha', '01/01/2027', CAPTIONS),
  field('Esta pelea', 'dia', 'Día de la semana', 'viernes', CAPTIONS),
  field('Esta pelea', 'region', 'Región', 'Cuba', CAPTIONS),
  field('Esta pelea', 'lado_ganador', 'Lado que ganó', 'Azul', CAPTIONS),
  field('Esta pelea', 'su_lado', 'Su lado', 'Azul', ONE_BET),
  field('Esta pelea', 'moneda', 'Moneda', 'USD', CAPTIONS),
  field('Esta pelea', 'cambio', 'Tipo de cambio', '400', CAPTIONS),
  field('Esta pelea', 'detalle', 'Un renglón por cada apuesta', '🟢 GANAS $19 USD contra MARIO', ['many'], true),
  field('Esta pelea', 'apuestas', 'Cantidad de apuestas', '3', ['many']),
  field('Dinero', 'apostado', 'Lo que apostó', '$20 USD', KINDS),
  field('Dinero', 'apostado_contrario', 'Lo que apostó su contrario', '$20 USD', KINDS),
  field('Dinero', 'monto', 'Lo que gana o pierde', '$19 USD', ONE_BET, true),
  field('Dinero', 'cobra', 'Lo que cobra (su apuesta y la ganancia)', '$39 USD', ['win', 'lineWin']),
  field('Dinero', 'gana', 'Lo que gana', '$19 USD', ['many']),
  field('Dinero', 'pierde', 'Lo que pierde', '$10 USD', ['many']),
  field('Dinero', 'resultado', 'Resultado de la pelea', '$9 USD arriba 🟢', ['many']),
  field('Acumulados', 'hoy', 'Acumulado de hoy', '$20 USD abajo 🔴', CAPTIONS, true),
  field('Acumulados', 'semana', 'Acumulado de la semana', '$20 USD arriba 🟢', CAPTIONS),
  field('Acumulados', 'lista_hoy', 'Lista de las peleas de hoy', 'PELEA 3 🟢 $19 USD contra RAIDKEL', CAPTIONS, true),
  field('Acumulados', 'lista_semana', 'Lista de los días de la semana', 'Lunes 28: $20 USD arriba 🟢', CAPTIONS),
  field('Acumulados', 'peleas_hoy', 'Cantidad de peleas de hoy', '3', CAPTIONS),
  field('Acumulados', 'ganadas_hoy', 'Peleas ganadas hoy', '2', CAPTIONS),
  field('Acumulados', 'perdidas_hoy', 'Peleas perdidas hoy', '1', CAPTIONS),
];
const ACCUMULATED = FIELDS.filter((item) => item.group === 'Acumulados').map((item) => item.key);
/** Una línea con alguno de estos no se quita: lo que falte sale «—». */
const ESSENTIAL = ['NOMBRE', 'nombre', 'monto', 'gana', 'pierde', 'resultado', 'detalle'];
const PLACEHOLDER = /\{([^{}\n]*)\}/g;
/** Caracteres de control salvo el salto de línea. */
const CONTROL_CHARS = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/;

/* ───────────────────────── Validación ───────────────────────── */

export const normalizeTemplate = (text) => String(text ?? '').replace(/\r\n/g, '\n');

/** Por qué ese texto no se puede guardar, o null. Los renglones son cortos y de una sola línea. */
export function templateError(kind, text) {
  const template = normalizeTemplate(text);
  const line = LINES.includes(kind);
  if (template.length === 0) return 'El texto está vacío.';
  if (line && template.includes('\n')) return 'El renglón no puede tener saltos de línea.';
  if (line && template.length > LINE_MAX) return `El renglón pasa de ${LINE_MAX} caracteres: acórtalo.`;
  if (template.length > TEMPLATE_MAX) return `El texto pasa de ${TEMPLATE_MAX} caracteres: acórtalo.`;
  if (CONTROL_CHARS.test(template)) return 'El texto tiene caracteres que no se pueden enviar, como tabulaciones. Bórralos.';

  const used = new Set();
  for (const [placeholder, key] of template.matchAll(PLACEHOLDER)) {
    const known = FIELDS.find((item) => item.key === key);
    if (!known) return `El campo ${placeholder} no existe. Fíjate en las mayúsculas y minúsculas.`;
    if (!known.kinds.includes(kind)) return `El campo ${placeholder} no se puede usar en este texto.`;
    used.add(key);
  }
  if (!line && !used.has('NOMBRE') && !used.has('nombre')) return 'Falta el nombre: agrega {NOMBRE} o {nombre}.';
  if (kind !== 'many' && !used.has('monto')) return 'Falta {monto}: es lo que gana o pierde.';
  if (kind === 'many' && !used.has('detalle') && !used.has('resultado') && !(used.has('gana') && used.has('pierde'))) {
    return 'Falta el detalle: agrega {detalle}, o {resultado}, o {gana} y {pierde}.';
  }
  return null;
}

/** El mismo error, diciendo en cuál de los tres textos está. */
export const namedTemplateError = (kind, text) => {
  const error = templateError(kind, text);
  return error && `${KIND_NAMES[kind]}: ${error}`;
};

/* ───────────────────────── Piezas ───────────────────────── */

const digits = (value) => String(value ?? '').replace(/\D/g, '');

/** Identidad de un teléfono: el E.164 que resolvió el backend o, si no, los dígitos escritos. */
export const phoneKey = (op) => digits(op?.phoneE164) || digits(op?.phone);

const sum = (list, pick) => round2(list.reduce((total, item) => total + (Number(pick(item)) || 0), 0));

/** `$237.5 USD` / `5,000 CUP`: con su moneda y sin ceros de más, como lo escribe el cliente. */
function fightMoney(value, currency) {
  const amount = formatMoney(Math.abs(value), currency).replace(/ CUP$/, '').replace(/\.?0+$/, '');
  return `${amount} ${currency}`;
}

const mark = (amount) => (amount > 0 ? '🟢' : amount < 0 ? '🔴' : '⚪');
const way = (amount) => (amount > 0 ? 'arriba 🟢' : amount < 0 ? 'abajo 🔴' : '⚪');
const balanceText = (amounts) => amounts.map(({ amount, currency }) => `${fightMoney(amount, currency)} ${way(amount)}`).join(' y ');

/** Un importe ya calculado, en la otra moneda: redondeo al centavo, mitad hacia arriba, como el backend. */
export function exchange(amount, to, rate) {
  const cents = BigInt(Math.round(Math.abs(amount) * 100));
  const units = BigInt(Math.round(rate * 10 ** EXCHANGE_RATE.decimals));
  const one = 10n ** BigInt(EXCHANGE_RATE.decimals);
  const changed = Number(to === 'CUP' ? (cents * units + one / 2n) / one : (cents * one + units / 2n) / units) / 100;
  return amount < 0 ? -changed : changed;
}

/** Contra quién fue cada una de esas jugadas, en el orden de sus parejas; sin pareja, «otro apostador». */
export function opponentNames(own, operations) {
  const opponents = opponentsOf(operations);
  return [...own].sort((a, b) => (a.pair ?? 0) - (b.pair ?? 0)).map((op) => opponents.get(op.id)?.name ?? NO_OPPONENT);
}

const upper = (name) => name.toLocaleUpperCase('es');

/** «A, B y C»; con más de 10, los 10 primeros «y N más». Sin repetir. */
function joinNames(names, uppercase = false) {
  const unique = [...new Set(names)].map((name) => (uppercase ? upper(name) : name));
  if (unique.length > MAX_NAMES) return `${unique.slice(0, MAX_NAMES).join(', ')} y ${unique.length - MAX_NAMES} más`;
  const last = unique.pop();
  return unique.length === 0 ? last : `${unique.join(', ')} y ${last}`;
}

/** Para comparar: en orden fijo y sin recortar, así renumerar parejas no cambia nada. */
const allNames = (names, uppercase = false) => [...new Set([...names].sort())].map((name) => (uppercase ? upper(name) : name)).join(', ');

/** Desde el domingo, como `getUTCDay`. */
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const weekdayOf = (date) => WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];

/* ───────────────────────── Armado ───────────────────────── */

/** Una sola pasada: lo que traiga un valor (un nombre con `{monto}`) sale tal cual. */
function fill(template, values) {
  return template
    .split('\n')
    .flatMap((line) => {
      const keys = [...line.matchAll(PLACEHOLDER)].map((match) => match[1]);
      if (keys.some((key) => values[key] == null) && !keys.some((key) => ESSENTIAL.includes(key))) return [];
      return [line.replace(PLACEHOLDER, (_, key) => values[key] ?? '—')];
    })
    .join('\n');
}

/** Corta sin partir un emoji por la mitad. */
const cut = (text, max) => (text.length <= max ? text : `${text.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, '')}…`);

/**
 * El mensaje sin pasar de `max`: primero se quitan de `{lista_hoy}` las peleas más viejas (la de esta pelea queda
 * siempre); si no alcanza, `{detalle}` se queda con las primeras apuestas que entran y, por último, se corta el final.
 */
function render(template, values, today, detail, max) {
  const more = (count, one, many) => (count === 1 ? `… y 1 ${one} más` : `… y ${count} ${many} más`);
  const parts = { ...values };
  let text;
  const build = () => {
    text = fill(template, parts);
    return text.length > max;
  };
  const listToday = (items, dropped) => [...(dropped ? [more(dropped, 'pelea', 'peleas')] : []), ...items.map((item) => item.text)].join('\n');

  if (today) parts.lista_hoy = listToday(today, 0);
  if (detail) parts.detalle = detail.join('\n');
  let over = build();
  const older = today?.filter((item) => !item.current) ?? [];
  for (let dropped = 1; over && dropped <= older.length; dropped += 1) {
    const gone = new Set(older.slice(0, dropped));
    parts.lista_hoy = listToday(today.filter((item) => !gone.has(item)), dropped);
    over = build();
  }
  for (let dropped = 1; over && detail && dropped <= detail.length; dropped += 1) {
    parts.detalle = [...detail.slice(0, detail.length - dropped), more(dropped, 'apuesta', 'apuestas')].join('\n');
    over = build();
  }
  return cut(text, max);
}

const byOrder = (a, b) => a.date.localeCompare(b.date) || (a.number ?? 0) - (b.number ?? 0) || (a.createdMs < b.createdMs ? -1 : a.createdMs > b.createdMs ? 1 : 0);

/* Saldos en centavos por moneda; la del mensaje va siempre primera, aunque quede en cero */
function totalsOf(fights, currency) {
  const total = new Map([[currency, 0]]);
  fights.forEach((fight) => total.set(fight.currency, (total.get(fight.currency) ?? 0) + Math.round(fight.amount * 100)));
  return [...total];
}
const asAmounts = (entries) => entries.map(([currency, cents]) => ({ currency, amount: cents / 100 }));
const balanceOf = (fights, currency) => asAmounts(totalsOf(fights, currency).filter(([, cents], index) => index === 0 || cents !== 0));
/** Como `balanceOf`, pero un día sin nada en la moneda del mensaje no la nombra en cero. */
const dayBalanceOf = (fights, currency) => {
  const moved = totalsOf(fights, currency).filter(([, cents]) => cents !== 0);
  return moved.length ? asAmounts(moved) : balanceOf(fights, currency);
};

/** Los acumulados; sin ellos (una jugada a mano) cada campo queda sin dato. */
function accumulated(data) {
  if (!data) return { values: {}, today: null };
  const fights = [...data.fights].sort(byOrder);
  const current = fights.find((fight) => fight.current);
  const currency = data.currency ?? current.currency;
  const today = fights.filter((fight) => fight.date === current.date);
  const days = [...new Set(fights.map((fight) => fight.date))];
  return {
    values: {
      hoy: balanceText(balanceOf(today, currency)),
      semana: balanceText(balanceOf(fights, currency)),
      lista_semana: days
        .map((day) => {
          const name = weekdayOf(day);
          const own = fights.filter((fight) => fight.date === day);
          return `${upper(name[0])}${name.slice(1)} ${Number(day.slice(8))}: ${balanceText(dayBalanceOf(own, currency))}`;
        })
        .join('\n'),
      peleas_hoy: String(today.length),
      ganadas_hoy: String(today.filter((fight) => fight.amount > 0).length),
      perdidas_hoy: String(today.filter((fight) => fight.amount < 0).length),
    },
    today: today.map((fight) => ({
      current: fight.current,
      text: `PELEA ${fight.number ?? 0} ${mark(fight.amount)} ${fightMoney(fight.amount, fight.currency)} contra ${joinNames(fight.contrarios, true)}`,
    })),
  };
}

/** Quién y en qué moneda: lo que comparten el mensaje y sus renglones. */
function moneyFor(ops, round) {
  const { currency: own = 'USD', exchangeRate = null } = round;
  const currency = exchangeRate == null ? own : (ops[0].messageCurrency ?? own);
  const told = (value) => (exchangeRate == null || currency === own ? value : exchange(value, currency, exchangeRate));
  return { currency, told, money: (value) => fightMoney(told(value), currency) };
}

/**
 * Lo que gana (+) o pierde (-) cada apuesta, en la moneda del mensaje. Los centavos que el redondeo deja de diferencia con
 * el total se reparten de a uno entre las apuestas más grandes, así los renglones suman lo que dice `{resultado}`. Al
 * comparar no se reparten: reordenar las apuestas los cambiaría de renglón.
 */
function toldNets(ops, round, compare) {
  const { told } = moneyFor(ops, round);
  const netOf = (op) => (op.won ? op.net : -op.amount);
  const cents = (value) => Math.round(value * 100);
  const nets = ops.map((op) => cents(told(netOf(op))));
  if (!compare) {
    const missing = cents(told(sum(ops, netOf))) - nets.reduce((total, net) => total + net, 0);
    const largest = [...nets.keys()].sort((a, b) => Math.abs(nets[b]) - Math.abs(nets[a]));
    largest.slice(0, Math.abs(missing)).forEach((index) => {
      nets[index] += Math.sign(missing);
    });
  }
  return nets.map((net) => net / 100);
}

/** Los campos de un mensaje. `nets`: lo de cada renglón, si los lleva. `compare`: para saber si a alguien le cambió su resultado, sin acumulados. */
function valuesOf(ops, round, data, compare, nets = null) {
  const { operations = [], exchangeRate = null, fightNumber = null, fightDate = null, winner = '' } = round;
  const region = REGIONS[round.region] ?? REGIONS.CUBA;
  const { currency, told, money } = moneyFor(ops, round);
  const won = ops.filter((op) => op.won);
  const opponents = opponentsOf(operations);
  const names = opponentNames(ops, operations);
  const named = compare ? allNames : joinNames;
  const win = sum(won, (op) => op.net);
  const loss = sum(ops.filter((op) => !op.won), (op) => op.amount);
  const net = told(round2(win - loss)); // se convierte el neto, no cada parte: así coincide con los saldos

  return {
    NOMBRE: upper(ops[0].name),
    nombre: ops[0].name,
    CONTRARIO: named(names, true),
    contrario: named(names),
    pelea: fightNumber == null ? null : String(fightNumber),
    fecha: fightDate ? fightDate.split('-').reverse().join('/') : null,
    dia: fightDate ? weekdayOf(fightDate) : null,
    region: region.label,
    lado_ganador: region.sideLabels[winner] ?? null,
    su_lado: region.sideLabels[ops[0].side],
    moneda: currency,
    cambio: exchangeRate == null ? null : formatRate(exchangeRate),
    apuestas: String(ops.length),
    apostado: money(sum(ops, (op) => op.amount)),
    apostado_contrario: ops.every((op) => opponents.has(op.id)) ? money(sum(ops, (op) => opponents.get(op.id).amount)) : null,
    monto: money(won.length > 0 ? win : loss),
    cobra: money(sum(won, (op) => op.payout)),
    gana: nets ? fightMoney(sum(nets.filter((_net, index) => ops[index].won), (value) => value), currency) : money(win),
    pierde: nets ? fightMoney(Math.abs(sum(nets.filter((_net, index) => !ops[index].won), (value) => value)), currency) : money(loss),
    resultado: balanceText([{ amount: net, currency }]),
    ...(compare ? Object.fromEntries(ACCUMULATED.map((key) => [key, '·'])) : data.values),
  };
}

/** Un renglón por apuesta, en el orden de la pelea, cada uno con sus propios datos. */
function detailLines(ops, round, texts, nets, compare) {
  const { operations = [] } = round;
  const region = REGIONS[round.region] ?? REGIONS.CUBA;
  const opponents = opponentsOf(operations);
  const rows = ops.map((op, index) => {
    const { currency, told, money } = moneyFor([op], round);
    const rival = opponents.get(op.id);
    const contrario = rival?.name ?? NO_OPPONENT;
    return fill(op.won ? texts.lineWin : texts.lineLoss, {
      NOMBRE: upper(op.name),
      nombre: op.name,
      CONTRARIO: upper(contrario),
      contrario,
      su_lado: region.sideLabels[op.side],
      apostado: money(op.amount),
      apostado_contrario: rival ? money(rival.amount) : null,
      monto: fightMoney(Math.abs(nets[index]), currency),
      cobra: op.won ? fightMoney(round2(told(op.amount) + nets[index]), currency) : null,
    });
  });
  return compare ? rows.sort() : rows; // para comparar, el orden no cuenta
}

const singleType = (op) =>
  op.whatsappType === 'SINGLE_WIN' || op.whatsappType === 'SINGLE_LOSS' ? op.whatsappType : op.won ? 'SINGLE_WIN' : 'SINGLE_LOSS';
const switched = (op) => op.whatsappType === 'SWITCHED_BOTH';

/** De quién es una jugada: el apostador de la agenda con su teléfono; a mano, el teléfono y el nombre. */
export const personKey = (op) => JSON.stringify([op.bettorId ?? null, phoneKey(op), op.bettorId ? null : nameKey(op.name) || op.name]);

/** Quién comparte mensaje. En las peleas de antes, a mano solo se junta lo del que se vira. */
const groupKey = (op, perPerson) => {
  if (op.bettorId || perPerson) return personKey(op);
  return switched(op) ? `virado ${phoneKey(op)}` : `jugada ${op.id}`;
};

/**
 * Los mensajes de una ronda normalizada, en el orden de sus primeras jugadas:
 * [{ type, phone, phoneE164, names, ops, text }]. `templates` = los textos de la pelea (sin ellos, los originales de
 * su región). `balances` = Map(bettorId → { currency, fights }): `currency` es la moneda del mensaje y `fights`, sus
 * peleas de la semana con esta (`current`): { number, date, createdMs, amount, currency, contrarios }. `compare`: sin
 * acumulados, con los contrarios y renglones en orden fijo y sin recortar.
 */
export function buildMessages(settlement, { correction = false, balances, templates, compare = false } = {}) {
  const round = settlement ?? {};
  const texts = templates ?? DEFAULT_TEMPLATES[round.region] ?? DEFAULT_TEMPLATES.CUBA;
  const perPerson = isPerPerson(texts);
  const header = correction ? `${CORRECTION_HEADER}\n` : '';
  const max = compare ? Infinity : MESSAGE_MAX - header.length;

  const groups = new Map();
  for (const op of round.operations ?? []) {
    if (op.sendable === false) continue; // sin WhatsApp: no recibe mensaje
    const key = groupKey(op, perPerson);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(op);
  }

  return [...groups.values()].map((ops) => {
    const both = ops[0].bettorId || perPerson ? new Set(ops.map((op) => op.side)).size > 1 : switched(ops[0]);
    const type = both ? 'SWITCHED_BOTH' : singleType(ops[0]);
    const many = perPerson && ops.length > 1;
    const kind = many ? 'many' : !perPerson && both ? 'both' : ops[0].won ? 'win' : 'loss';
    const data = accumulated(ops[0].bettorId ? balances?.get(ops[0].bettorId) : null);
    const nets = many ? toldNets(ops, round, compare) : null;
    const detail = many ? detailLines(ops, round, texts, nets, compare) : null;
    return {
      type,
      phone: ops[0].phone,
      phoneE164: ops[0].phoneE164 ?? null,
      names: [...new Set(ops.map((op) => op.name).filter(Boolean))],
      ops,
      text: header + render(texts[kind], valuesOf(ops, round, data, compare, nets), compare ? null : data.today, detail, max),
    };
  });
}

/** Los mensajes como los responde la API: { phone, bettorNames, type, caption }. */
export const describeMessages = (messages) =>
  messages.map((message) => ({ phone: message.phoneE164 ?? message.phone, bettorNames: message.names, type: message.type, caption: message.text }));

/* ───────────────────────── Vista previa de los textos ───────────────────────── */

const SAMPLE_DATE = '2027-01-01'; // un viernes
const SAMPLE_MONDAY = '2026-12-28';
/** OSNEL en la pelea 25, con el lado Azul ganador: gana, pierde, o tiene tres apuestas. [lado, monto, contrario] */
const SAMPLE_BETS = {
  win: [['AZUL', 20, 'Raidkel']],
  loss: [['BLANCO', 20, 'Raidkel']],
  many: [['BLANCO', 18, 'Raidkel'], ['AZUL', 20, 'Mario'], ['AZUL', 10, 'Koki']],
};

/** Los datos de ejemplo, por el mismo código que arma los mensajes reales. */
function sampleCaption(region, kind, templates) {
  const operations = SAMPLE_BETS[kind].flatMap(([side, amount, rival], index) => {
    const won = side === 'AZUL';
    const net = won ? round2(amount * 0.95) : 0;
    const op = { side, amount, won, net, payout: won ? amount + net : 0, pair: index + 1 };
    return [
      { ...op, id: `o${index}`, bettorId: 'osnel', name: 'Osnel', phone: '1' },
      { ...op, id: `r${index}`, name: rival, side: won ? 'BLANCO' : 'AZUL', sendable: false },
    ];
  });
  const own = operations.filter((op) => op.bettorId);
  const net = sum(own, (op) => (op.won ? op.net : -op.amount));
  const fight = (date, number, amount, contrarios = ['Raidkel'], current = false) => ({ date, number, createdMs: number, amount, currency: 'USD', contrarios, current });
  // Antes de esta, el lunes una ganada y hoy una ganada y una perdida
  const fights = [
    fight(SAMPLE_MONDAY, 7, 20),
    fight(SAMPLE_DATE, 23, 19),
    fight(SAMPLE_DATE, 24, -19),
    fight(SAMPLE_DATE, 25, net, SAMPLE_BETS[kind].map((bet) => bet[2]), true),
  ];
  const round = { region, currency: 'USD', exchangeRate: 400, winner: 'AZUL', fightNumber: 25, fightDate: SAMPLE_DATE, operations };
  const balances = new Map([['osnel', { currency: 'USD', fights }]]);
  return buildMessages(round, { balances, templates })[0].text;
}

/** Cómo se verían los tres mensajes con los datos de ejemplo (`captions`) y el error de cada uno de los cinco textos. */
export function previewTemplates(region, texts) {
  const errors = Object.fromEntries(KINDS.map((kind) => [kind, templateError(kind, texts?.[kind])]));
  const draft = { ...DEFAULT_TEMPLATES[region], ...Object.fromEntries(KINDS.filter((kind) => !errors[kind]).map((kind) => [kind, normalizeTemplate(texts[kind])])) };
  const needed = { win: ['win'], loss: ['loss'], many: ['many', ...LINES] };
  const captions = Object.fromEntries(
    CAPTIONS.map((kind) => [kind, needed[kind].some((part) => errors[part]) ? null : sampleCaption(region, kind, draft)]),
  );
  return { captions, errors };
}
