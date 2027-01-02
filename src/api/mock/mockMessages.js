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
  field('Quién', 'nombre', 'Nombre como en la agenda', 'Osnel'),
  field('Quién', 'CONTRARIO', 'Contra quién, en mayúsculas', 'RAIDKEL'),
  field('Quién', 'contrario', 'Contra quién, como en la agenda', 'Raidkel'),
  field('Esta pelea', 'pelea', 'Número de pelea', '25'),
  field('Esta pelea', 'fecha', 'Fecha', '01/01/2027'),
  field('Esta pelea', 'dia', 'Día de la semana', 'viernes'),
  field('Esta pelea', 'region', 'Región', 'Cuba'),
  field('Esta pelea', 'lado_ganador', 'Lado que ganó', 'Azul Arriba'),
  field('Esta pelea', 'su_lado', 'Lado al que apostó', 'Azul Arriba', ['win', 'loss']),
  field('Esta pelea', 'moneda', 'Moneda', 'USD'),
  field('Esta pelea', 'cambio', 'Tipo de cambio', '400'),
  field('Dinero', 'apostado', 'Lo que apostó', '$20 USD'),
  field('Dinero', 'apostado_contrario', 'Lo que apostó su contrario', '$20 USD'),
  field('Dinero', 'monto', 'Lo que gana o pierde', '$19 USD', ['win', 'loss']),
  field('Dinero', 'cobra', 'Lo que cobra en total', '$39 USD', ['win']),
  field('Dinero', 'gana', 'Lo que gana', '$19 USD', ['both']),
  field('Dinero', 'pierde', 'Lo que pierde', '$10 USD', ['both']),
  field('Dinero', 'resultado', 'Cómo quedó en la pelea', '$9 USD arriba 🟢', ['both']),
  field('Acumulados', 'hoy', 'Cómo va hoy', '$20 USD abajo 🔴'),
  field('Acumulados', 'semana', 'Cómo va en la semana', '$45 USD arriba 🟢'),
  field('Acumulados', 'lista_hoy', 'Las peleas del día', 'PELEA 3 🟢 $19 USD contra RAIDKEL'),
  field('Acumulados', 'lista_semana', 'La semana día por día', 'Lunes 28: $20 USD arriba 🟢'),
  field('Acumulados', 'peleas_hoy', 'Peleas de hoy', '3'),
  field('Acumulados', 'ganadas_hoy', 'Ganadas hoy', '2'),
  field('Acumulados', 'perdidas_hoy', 'Perdidas hoy', '1'),
];
const ACCUMULATED = FIELDS.filter((item) => item.group === 'Acumulados').map((item) => item.key);
/** Una línea con alguno de estos no se quita: lo que falte sale «—». */
const ESSENTIAL = ['NOMBRE', 'nombre', 'monto', 'gana', 'pierde', 'resultado'];
const PLACEHOLDER = /\{([^{}\n]*)\}/g;

/* ───────────────────────── Validación ───────────────────────── */

export const normalizeTemplate = (text) => String(text ?? '').replace(/\r\n/g, '\n');

/** Por qué ese texto no se puede guardar, o null. */
export function templateError(kind, text) {
  const value = typeof text === 'string' ? normalizeTemplate(text) : '';
  if (!value) return 'Escribe el texto.';
  if (value.length > TEMPLATE_MAX) return `El texto no puede pasar de ${TEMPLATE_MAX} caracteres.`;
  if (/[\u0000-\u0009\u000B-\u001F\u007F]/.test(value)) return 'Hay un carácter que WhatsApp no admite: bórralo.';
  for (const [, key] of value.matchAll(PLACEHOLDER)) {
    const known = FIELDS.find((item) => item.key === key);
    if (!known) return `El campo {${key}} no existe.`;
    if (!known.kinds.includes(kind)) return `El campo {${key}} no se puede usar en este texto.`;
  }
  const has = (key) => value.includes(`{${key}}`);
  if (!has('NOMBRE') && !has('nombre')) return 'Falta {NOMBRE} o {nombre}.';
  if (kind !== 'both' && !has('monto')) return 'Falta {monto}.';
  if (kind === 'both' && !has('resultado') && !(has('gana') && has('pierde'))) return 'Falta {resultado}, o {gana} y {pierde}.';
  return null;
}

/** El mismo error, diciendo en cuál de los tres textos está. */
export const namedTemplateError = (kind, text) => {
  const error = templateError(kind, text);
  return error && `${KIND_NAMES[kind]}: ${error[0].toLocaleLowerCase('es')}${error.slice(1)}`;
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

/** Los contrarios de esas jugadas: sin repetir y en el orden de sus parejas. */
export function opponentNames(own, operations) {
  const opponents = opponentsOf(operations);
  const paired = own.filter((op) => opponents.has(op.id)).sort((a, b) => a.pair - b.pair);
  return [...new Set(paired.map((op) => opponents.get(op.id).name))];
}

/** «A, B y C»; con más de 10, los 10 primeros «y N más». */
function joinNames(names) {
  if (names.length === 0) return NO_OPPONENT;
  if (names.length > MAX_NAMES) return `${names.slice(0, MAX_NAMES).join(', ')} y ${names.length - MAX_NAMES} más`;
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;
}

const upper = (name) => name.toLocaleUpperCase('es');
/** Los dos campos del contrario, en mayúsculas y como está en la agenda. */
const opponentValues = (names) => ({ CONTRARIO: joinNames(names.length ? names.map(upper) : [upper(NO_OPPONENT)]), contrario: joinNames(names) });

const calendar = (date, options) => new Date(`${date}T00:00:00Z`).toLocaleDateString('es', { ...options, timeZone: 'UTC' });

/* ───────────────────────── Armado ───────────────────────── */

/** Una sola pasada: lo que traiga un valor (un nombre con `{monto}`) sale tal cual. */
function render(template, values) {
  return template
    .split('\n')
    .flatMap((line) => {
      const keys = [...line.matchAll(PLACEHOLDER)].map((match) => match[1]);
      if (keys.some((key) => values[key] == null) && !keys.some((key) => ESSENTIAL.includes(key))) return [];
      return [line.replace(PLACEHOLDER, (_, key) => values[key] ?? '—')];
    })
    .join('\n');
}

/** Con muchas peleas, la lista del día se acorta por las más viejas; la de esta pelea queda siempre. */
function renderWithin(template, values, today, max) {
  let kept = today;
  let dropped = 0;
  const build = () => {
    const list = kept && [...(dropped ? [`… y ${dropped} peleas más`] : []), ...kept.map((item) => item.text)].join('\n');
    return render(template, { ...values, ...(kept ? { lista_hoy: list } : {}) });
  };
  let text = build();
  while (text.length > max && kept) {
    const oldest = kept.findIndex((item) => !item.current);
    if (oldest < 0) break;
    kept = kept.filter((_, index) => index !== oldest);
    dropped += 1;
    text = build();
  }
  return text.length > max ? text.slice(0, max) : text;
}

const byOrder = (a, b) => a.date.localeCompare(b.date) || a.number - b.number;

/** Los acumulados; sin ellos (una jugada a mano) cada campo queda sin dato. */
function accumulated(data) {
  if (!data) return { values: {}, today: null };
  const fights = [...data.fights].sort(byOrder);
  const date = fights.find((fight) => fight.current)?.date;
  const today = fights.filter((fight) => fight.date === date);
  const week = new Map();
  fights.forEach((fight) => week.set(fight.date, [...(week.get(fight.date) ?? []), fight]));
  const dayTotals = (list) => {
    const totals = new Map();
    list.forEach(({ currency, amount }) => totals.set(currency, round2((totals.get(currency) ?? 0) + amount)));
    return [...totals].map(([currency, amount]) => ({ currency, amount }));
  };
  return {
    values: {
      hoy: balanceText(data.today),
      semana: balanceText(data.week),
      lista_semana: [...week]
        .map(([day, list]) => {
          const name = calendar(day, { weekday: 'long' });
          return `${name[0].toLocaleUpperCase('es')}${name.slice(1)} ${Number(day.slice(8))}: ${balanceText(dayTotals(list))}`;
        })
        .join('\n'),
      peleas_hoy: String(today.length),
      ganadas_hoy: String(today.filter((fight) => fight.amount > 0).length),
      perdidas_hoy: String(today.filter((fight) => fight.amount < 0).length),
    },
    today: today.map((fight) => ({
      current: fight.current,
      text: `PELEA ${fight.number ?? '—'} ${mark(fight.amount)} ${fightMoney(fight.amount, fight.currency)} contra ${opponentValues(fight.contrarios).CONTRARIO}`,
    })),
  };
}

/** Los campos de un mensaje. `compare`: para saber si a alguien le cambió su resultado, sin acumulados. */
function valuesOf(ops, kind, round, data, compare) {
  const { operations = [], currency: own = 'USD', exchangeRate = null, fightNumber = null, fightDate = null, winner = '' } = round;
  const region = REGIONS[round.region] ?? REGIONS.CUBA;
  const currency = ops[0].messageCurrency ?? own;
  const told = (value) => (currency === own ? value : exchange(value, currency, exchangeRate));
  const money = (value) => fightMoney(told(value), currency);
  const won = ops.filter((op) => op.won);
  const lost = ops.filter((op) => !op.won);
  const opponents = opponentsOf(operations);
  const faced = ops.filter((op) => opponents.has(op.id));
  let names = opponentNames(ops, operations);
  if (compare) names = [...names].sort((a, b) => a.localeCompare(b, 'es')); // renumerar parejas no cambia nada
  const win = sum(won, (op) => op.net);
  const loss = sum(lost, (op) => op.amount);
  const net = round2(told(win) - told(loss));
  const [year, month, date] = String(fightDate ?? '').split('-');

  return {
    NOMBRE: upper(ops[0].name),
    nombre: ops[0].name,
    ...opponentValues(names),
    pelea: fightNumber == null ? null : String(fightNumber),
    fecha: fightDate ? `${date}/${month}/${year}` : null,
    dia: fightDate ? calendar(fightDate, { weekday: 'long' }) : null,
    region: region.label,
    lado_ganador: region.sideLabels[winner] ?? null,
    su_lado: kind === 'both' ? null : region.sideLabels[ops[0].side],
    moneda: currency,
    cambio: exchangeRate ? formatRate(exchangeRate) : null,
    apostado: money(sum(ops, (op) => op.amount)),
    apostado_contrario: faced.length ? money(sum(faced, (op) => opponents.get(op.id).amount)) : null,
    monto: money(kind === 'win' ? win : loss),
    cobra: money(round2(sum(won, (op) => op.amount) + win)),
    gana: money(win),
    pierde: money(loss),
    resultado: `${fightMoney(net, currency)} ${way(net)}`,
    ...(compare ? Object.fromEntries(ACCUMULATED.map((key) => [key, '·'])) : data.values),
  };
}

const KIND_OF = { SINGLE_WIN: 'win', SINGLE_LOSS: 'loss', SWITCHED_BOTH: 'both' };
const singleType = (op) =>
  op.whatsappType === 'SINGLE_WIN' || op.whatsappType === 'SINGLE_LOSS' ? op.whatsappType : op.won ? 'SINGLE_WIN' : 'SINGLE_LOSS';

/**
 * Los mensajes de una ronda normalizada, en el orden de las jugadas: [{ type, phone, phoneE164, names, ops, text }].
 * `templates` = { win, loss, both } de la pelea (sin ellos, los originales de su región). `balances` =
 * Map(bettorId → { today, week, fights }): `today` y `week` son listas [{ currency, amount }] y `fights`,
 * [{ number, date, amount, currency, contrarios, current }], todo en la moneda del mensaje.
 */
export function buildMessages(settlement, { correction = false, balances, templates, compare = false } = {}) {
  const round = settlement ?? {};
  const texts = templates ?? DEFAULT_TEMPLATES[round.region] ?? DEFAULT_TEMPLATES.CUBA;
  const header = correction ? `${CORRECTION_HEADER}\n` : '';

  // Quien está en la agenda es una persona, aunque comparta teléfono; lo cargado a mano se junta por teléfono
  const groups = new Map();
  for (const op of round.operations ?? []) {
    if (op.sendable === false) continue; // sin WhatsApp: no recibe mensaje
    const key = op.bettorId ? `agenda ${op.bettorId}` : phoneKey(op) || `jugada ${op.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(op);
  }

  const make = (type, ops) => {
    const kind = KIND_OF[type];
    const data = accumulated(ops[0].bettorId ? balances?.get(ops[0].bettorId) : null);
    const values = valuesOf(ops, kind, round, data, compare);
    return {
      type,
      phone: ops[0].phone,
      phoneE164: ops[0].phoneE164 ?? null,
      names: [...new Set(ops.map((op) => op.name).filter(Boolean))],
      ops,
      text: header + renderWithin(texts[kind], values, compare ? null : data.today, MESSAGE_MAX - header.length),
    };
  };

  return [...groups.values()].flatMap((ops) => {
    if (ops[0].bettorId) return [make(new Set(ops.map((op) => op.side)).size > 1 ? 'SWITCHED_BOTH' : singleType(ops[0]), ops)];
    return ops.some((op) => op.whatsappType === 'SWITCHED_BOTH') ? [make('SWITCHED_BOTH', ops)] : ops.map((op) => make(singleType(op), [op]));
  });
}

/** Los mensajes como los responde la API: { phone, bettorNames, type, caption }. */
export const describeMessages = (messages) =>
  messages.map((message) => ({ phone: message.phoneE164 ?? message.phone, bettorNames: message.names, type: message.type, caption: message.text }));

/* ───────────────────────── Vista previa de los textos ───────────────────────── */

const SAMPLE_DATE = '2027-01-01';
/** OSNEL contra RAIDKEL en la pelea 25: gana, pierde, o juega a los dos lados. */
const SAMPLE_BETS = { win: [['AZUL', 20]], loss: [['BLANCO', 20]], both: [['AZUL', 20], ['BLANCO', 10]] };

function sampleCaption(region, kind, template) {
  const operations = SAMPLE_BETS[kind].flatMap(([side, amount], index) => {
    const won = side === 'AZUL';
    const op = { side, amount, won, net: won ? round2(amount * 0.95) : 0, pair: index + 1 };
    return [
      { ...op, id: `o${index}`, bettorId: 'osnel', name: 'Osnel', phone: '1' },
      { ...op, id: `r${index}`, name: 'Raidkel', side: won ? 'BLANCO' : 'AZUL', sendable: false },
    ];
  });
  const net = sum(operations.filter((op) => op.bettorId), (op) => (op.won ? op.net : -op.amount));
  const total = [{ amount: net, currency: 'USD' }];
  const fights = [{ number: 25, date: SAMPLE_DATE, amount: net, currency: 'USD', contrarios: ['Raidkel'], current: true }];
  const round = { region, currency: 'USD', exchangeRate: 400, winner: 'AZUL', fightNumber: 25, fightDate: SAMPLE_DATE, operations };
  const balances = new Map([['osnel', { today: total, week: total, fights }]]);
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
