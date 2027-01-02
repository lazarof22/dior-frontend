import { EXCHANGE_RATE } from '@/config/app';
import { formatMoney, formatRate, round2 } from '@/utils/format';
import { opponentsOf } from '@/utils/pairs';
import { REGIONS } from '@/utils/regions';

/**
 * Textos de los mensajes en el modo demo, con las reglas del backend. Todo lo que arma un texto vive aquí:
 *
 *  - Cada región tiene tres textos: `win` (gana), `loss` (pierde) y `both` (apostó a los dos lados), con campos
 *    entre llaves (ver `FIELDS`). Cada pelea guarda los suyos al distribuirse.
 *  - Un apostador de la agenda recibe un solo mensaje por pelea, con el total de sus apuestas, en la moneda que
 *    se eligió para él (`messageCurrency`). Sin agenda, un teléfono con varias jugadas al mismo color recibe un
 *    mensaje por cada una; si apostó a los dos colores, uno solo.
 *  - Un campo sin dato quita su línea, salvo que la línea diga quién o cuánto: ahí sale «—».
 *  - El reemplazo es de una sola pasada y el mensaje no pasa de 1024 caracteres.
 *  - Una jugada con `sendable: false` (teléfono sin WhatsApp) no recibe mensaje.
 *  - En una edición, el mensaje lleva `⚠️ CORRECCIÓN` como primera línea y el resto igual.
 */

export const CORRECTION_HEADER = '⚠️ CORRECCIÓN';
export const TEMPLATE_MAX = 600;
const MESSAGE_MAX = 1024;
export const KINDS = ['win', 'loss', 'both'];
const KIND_NAMES = { win: 'Cuando gana', loss: 'Cuando pierde', both: 'Cuando apostó a los dos lados' };
const NO_OPPONENT = 'otro apostador';
const MAX_NAMES = 10;

const lines = (...rows) => rows.join('\n');
const CUBA_TEXTS = {
  win: lines('{NOMBRE} GANAS {monto} contra {CONTRARIO} ✅', '📊 Hoy vas {hoy}'),
  loss: lines('{NOMBRE} PIERDES {monto} contra {CONTRARIO} ❌', '📊 Hoy vas {hoy}'),
  both: lines('{NOMBRE} apostaste a los dos lados contra {CONTRARIO}', '🟢 Ganas {gana}', '🔴 Pierdes {pierde}', '📊 Hoy vas {hoy}'),
};
export const DEFAULT_TEMPLATES = {
  CUBA: CUBA_TEXTS,
  RD: Object.fromEntries(KINDS.map((kind) => [kind, `PELEA {pelea}\n${CUBA_TEXTS[kind]}`])),
};

const BALANCES = ['📊 Hoy vas {hoy}', '📆 Acumulado Semana: {semana}'];
/** El texto de antes, dicho con estos campos: el que conservan las peleas guardadas sin textos propios. */
export const LEGACY_TEMPLATES = {
  win: lines('{NOMBRE} PELEA {pelea} GANAS {monto} ✅', ...BALANCES),
  loss: lines('{NOMBRE} PELEA {pelea} PIERDES {monto} ❌', ...BALANCES),
  both: lines('{NOMBRE} PELEA {pelea}', 'Bando ganador: {lado_ganador}', '🟢 Ganas {gana}', '🔴 Pierdes {pierde}', ...BALANCES),
};

const field = (group, key, label, example, kinds = KINDS) => ({ key, label, group, example, kinds });
export const FIELDS = [
  field('Quién', 'NOMBRE', 'Nombre en mayúsculas', 'OSNEL'),
  field('Quién', 'nombre', 'Nombre', 'Osnel'),
  field('Quién', 'CONTRARIO', 'Contrario en mayúsculas', 'RAIDKEL'),
  field('Quién', 'contrario', 'Contrario', 'Raidkel'),
  field('Esta pelea', 'pelea', 'Número de pelea', '25'),
  field('Esta pelea', 'fecha', 'Fecha', '02/01/2027'),
  field('Esta pelea', 'dia', 'Día de la semana', 'viernes'),
  field('Esta pelea', 'region', 'Región', 'Cuba'),
  field('Esta pelea', 'lado_ganador', 'Lado que ganó', 'Azul'),
  field('Esta pelea', 'su_lado', 'Su lado', 'Azul', ['win', 'loss']),
  field('Esta pelea', 'moneda', 'Moneda', 'USD'),
  field('Esta pelea', 'cambio', 'Tipo de cambio', '400'),
  field('Dinero', 'apostado', 'Lo que apostó', '$20 USD'),
  field('Dinero', 'apostado_contrario', 'Lo que apostó su contrario', '$20 USD'),
  field('Dinero', 'monto', 'Lo que gana o pierde', '$19 USD', ['win', 'loss']),
  field('Dinero', 'cobra', 'Lo que cobra (su apuesta y la ganancia)', '$39 USD', ['win']),
  field('Dinero', 'gana', 'Lo que gana', '$19 USD', ['both']),
  field('Dinero', 'pierde', 'Lo que pierde', '$10 USD', ['both']),
  field('Dinero', 'resultado', 'Resultado de la pelea', '$9 USD arriba 🟢', ['both']),
  field('Acumulados', 'hoy', 'Acumulado de hoy', '$20 USD abajo 🔴'),
  field('Acumulados', 'semana', 'Acumulado de la semana', '$20 USD arriba 🟢'),
  field('Acumulados', 'lista_hoy', 'Lista de las peleas de hoy', 'PELEA 3 🟢 $19 USD contra RAIDKEL'),
  field('Acumulados', 'lista_semana', 'Lista de los días de la semana', 'Lunes 28: $20 USD arriba 🟢'),
  field('Acumulados', 'peleas_hoy', 'Cantidad de peleas de hoy', '3'),
  field('Acumulados', 'ganadas_hoy', 'Peleas ganadas hoy', '2'),
  field('Acumulados', 'perdidas_hoy', 'Peleas perdidas hoy', '1'),
];
const ACCUMULATED = FIELDS.filter((item) => item.group === 'Acumulados').map((item) => item.key);
/** Una línea con alguno de estos no se quita: lo que falte sale «—». */
const ESSENTIAL = ['NOMBRE', 'nombre', 'monto', 'gana', 'pierde', 'resultado'];
const PLACEHOLDER = /\{([^{}\n]*)\}/g;
/** Caracteres de control salvo el salto de línea. */
const CONTROL_CHARS = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/;

/* ───────────────────────── Validación ───────────────────────── */

export const normalizeTemplate = (text) => String(text ?? '').replace(/\r\n/g, '\n');

/** Por qué ese texto no se puede guardar, o null. */
export function templateError(kind, text) {
  const template = normalizeTemplate(text);
  if (template.length === 0) return 'El texto está vacío.';
  if (template.length > TEMPLATE_MAX) return `El texto pasa de ${TEMPLATE_MAX} caracteres: acórtalo.`;
  if (CONTROL_CHARS.test(template)) return 'El texto tiene caracteres que no se pueden enviar, como tabulaciones. Bórralos.';

  const used = new Set();
  for (const [placeholder, key] of template.matchAll(PLACEHOLDER)) {
    const known = FIELDS.find((item) => item.key === key);
    if (!known) return `El campo ${placeholder} no existe. Fíjate en las mayúsculas y minúsculas.`;
    if (!known.kinds.includes(kind)) return `El campo ${placeholder} no se puede usar en este texto.`;
    used.add(key);
  }
  if (!used.has('NOMBRE') && !used.has('nombre')) return 'Falta el nombre: agrega {NOMBRE} o {nombre}.';
  if (kind !== 'both' && !used.has('monto')) return 'Falta {monto}: es lo que gana o pierde.';
  if (kind === 'both' && !used.has('resultado') && !(used.has('gana') && used.has('pierde'))) {
    return 'Falta el resultado: agrega {resultado}, o {gana} y {pierde}.';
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
 * siempre) y, si aun así no entra, se corta el final.
 */
function render(template, values, today, max) {
  if (!today) return cut(fill(template, values), max);

  const list = (items, dropped) => [
    ...(dropped ? [dropped === 1 ? '… y 1 pelea más' : `… y ${dropped} peleas más`] : []),
    ...items.map((item) => item.text),
  ].join('\n');
  let text = fill(template, { ...values, lista_hoy: list(today, 0) });
  const older = today.filter((item) => !item.current);
  for (let dropped = 1; text.length > max && dropped <= older.length; dropped += 1) {
    const gone = new Set(older.slice(0, dropped));
    text = fill(template, { ...values, lista_hoy: list(today.filter((item) => !gone.has(item)), dropped) });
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

/** Los campos de un mensaje. `compare`: para saber si a alguien le cambió su resultado, sin acumulados. */
function valuesOf(ops, round, data, compare) {
  const { operations = [], currency: own = 'USD', exchangeRate = null, fightNumber = null, fightDate = null, winner = '' } = round;
  const region = REGIONS[round.region] ?? REGIONS.CUBA;
  const currency = exchangeRate == null ? own : (ops[0].messageCurrency ?? own);
  const told = (value) => (exchangeRate == null || currency === own ? value : exchange(value, currency, exchangeRate));
  const money = (value) => fightMoney(told(value), currency);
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
    apostado: money(sum(ops, (op) => op.amount)),
    apostado_contrario: ops.every((op) => opponents.has(op.id)) ? money(sum(ops, (op) => opponents.get(op.id).amount)) : null,
    monto: money(won.length > 0 ? win : loss),
    cobra: money(sum(won, (op) => op.payout)),
    gana: money(win),
    pierde: money(loss),
    resultado: balanceText([{ amount: net, currency }]),
    ...(compare ? Object.fromEntries(ACCUMULATED.map((key) => [key, '·'])) : data.values),
  };
}

const KIND_OF = { SINGLE_WIN: 'win', SINGLE_LOSS: 'loss', SWITCHED_BOTH: 'both' };
const singleType = (op) =>
  op.whatsappType === 'SINGLE_WIN' || op.whatsappType === 'SINGLE_LOSS' ? op.whatsappType : op.won ? 'SINGLE_WIN' : 'SINGLE_LOSS';

/**
 * Los mensajes de una ronda normalizada, en el orden de sus primeras jugadas:
 * [{ type, phone, phoneE164, names, ops, text }]. `templates` = { win, loss, both } de la pelea (sin ellos, los
 * originales de su región). `balances` = Map(bettorId → { currency, fights }): `currency` es la moneda del mensaje
 * y `fights`, sus peleas de la semana con esta (`current`): { number, date, createdMs, amount, currency,
 * contrarios }. `compare`: sin acumulados, con los contrarios en orden fijo y sin recortar.
 */
export function buildMessages(settlement, { correction = false, balances, templates, compare = false } = {}) {
  const round = settlement ?? {};
  const texts = templates ?? DEFAULT_TEMPLATES[round.region] ?? DEFAULT_TEMPLATES.CUBA;
  const header = correction ? `${CORRECTION_HEADER}\n` : '';
  const max = compare ? Infinity : MESSAGE_MAX - header.length;
  const switched = (op) => op.whatsappType === 'SWITCHED_BOTH';

  // Quien está en la agenda recibe uno por pelea; de lo cargado a mano solo se junta lo del que se vira
  const groups = new Map();
  for (const op of round.operations ?? []) {
    if (op.sendable === false) continue; // sin WhatsApp: no recibe mensaje
    const key = op.bettorId ? `agenda ${op.bettorId} ${phoneKey(op)}` : switched(op) ? `virado ${phoneKey(op)}` : `jugada ${op.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(op);
  }

  return [...groups.values()].map((ops) => {
    const both = ops[0].bettorId ? new Set(ops.map((op) => op.side)).size > 1 : switched(ops[0]);
    const type = both ? 'SWITCHED_BOTH' : singleType(ops[0]);
    const data = accumulated(ops[0].bettorId ? balances?.get(ops[0].bettorId) : null);
    return {
      type,
      phone: ops[0].phone,
      phoneE164: ops[0].phoneE164 ?? null,
      names: [...new Set(ops.map((op) => op.name).filter(Boolean))],
      ops,
      text: header + render(texts[KIND_OF[type]], valuesOf(ops, round, data, compare), compare ? null : data.today, max),
    };
  });
}

/** Los mensajes como los responde la API: { phone, bettorNames, type, caption }. */
export const describeMessages = (messages) =>
  messages.map((message) => ({ phone: message.phoneE164 ?? message.phone, bettorNames: message.names, type: message.type, caption: message.text }));

/* ───────────────────────── Vista previa de los textos ───────────────────────── */

const SAMPLE_DATE = '2027-01-01'; // un viernes
const SAMPLE_MONDAY = '2026-12-28';
/** OSNEL contra RAIDKEL en la pelea 25: gana, pierde, o juega a los dos lados. Gana el lado Azul. */
const SAMPLE_BETS = { win: [['AZUL', 20]], loss: [['BLANCO', 20]], both: [['AZUL', 20], ['BLANCO', 10]] };

/** Los mismos datos de ejemplo que el servidor, por el mismo código que arma los mensajes reales. */
function sampleCaption(region, kind, template) {
  const operations = SAMPLE_BETS[kind].flatMap(([side, amount], index) => {
    const won = side === 'AZUL';
    const net = won ? round2(amount * 0.95) : 0;
    const op = { side, amount, won, net, payout: won ? amount + net : 0, pair: index + 1 };
    return [
      { ...op, id: `o${index}`, bettorId: 'osnel', name: 'Osnel', phone: '1' },
      { ...op, id: `r${index}`, name: 'Raidkel', side: won ? 'BLANCO' : 'AZUL', sendable: false },
    ];
  });
  const net = sum(operations.filter((op) => op.bettorId), (op) => (op.won ? op.net : -op.amount));
  const fight = (date, number, amount, current = false) => ({ date, number, createdMs: number, amount, currency: 'USD', contrarios: ['Raidkel'], current });
  // Antes de esta, el lunes una ganada y hoy una ganada y una perdida
  const fights = [fight(SAMPLE_MONDAY, 7, 20), fight(SAMPLE_DATE, 23, 19), fight(SAMPLE_DATE, 24, -19), fight(SAMPLE_DATE, 25, net, true)];
  const round = { region, currency: 'USD', exchangeRate: 400, winner: 'AZUL', fightNumber: 25, fightDate: SAMPLE_DATE, operations };
  const balances = new Map([['osnel', { currency: 'USD', fights }]]);
  return buildMessages(round, { balances, templates: { [kind]: template } })[0].text;
}

/** Cómo se verían los tres textos con los datos de ejemplo: { captions, errors }, uno por texto. */
export function previewTemplates(region, texts) {
  const errors = Object.fromEntries(KINDS.map((kind) => [kind, templateError(kind, texts?.[kind])]));
  const captions = Object.fromEntries(
    KINDS.map((kind) => [kind, errors[kind] ? null : sampleCaption(region, kind, normalizeTemplate(texts[kind]))]),
  );
  return { captions, errors };
}
