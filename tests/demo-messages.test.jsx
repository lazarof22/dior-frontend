import { describe, expect, it, vi } from 'vitest';
import { mockAdapter } from '@/api/mock/mockAdapter';
import { havanaDate } from '@/api/mock/mockDb';
import { buildMessages, previewTemplates } from '@/api/mock/mockMessages';
import { normalizeRound } from '@/api/normalizers';
import { STORAGE_KEYS } from '@/config/app';

/** El modo demo hace lo mismo que el servidor (S24): textos exactos, copia por pelea, correcciones y vincular con código. */

const call = async (method, url, data, headers = {}) =>
  (await mockAdapter({ method, url, data: data instanceof FormData || data === undefined ? data : JSON.stringify(data), headers: { Authorization: 'Bearer x', ...headers } })).data;
const fails = (promise) =>
  promise.then(
    () => null,
    (error) => ({ status: error.response.status, ...error.response.data.error }),
  );

const lines = (...rows) => rows.join('\n');
const CUBA = {
  win: lines('{NOMBRE} GANAS {monto} contra {CONTRARIO} ✅', '📊 Hoy vas {hoy}'),
  loss: lines('{NOMBRE} PIERDES {monto} contra {CONTRARIO} ❌', '📊 Hoy vas {hoy}'),
  many: lines('{NOMBRE}', '{detalle}', '📊 Hoy vas {hoy}'),
  lineWin: '🟢 GANAS {monto} contra {CONTRARIO}',
  lineLoss: '🔴 PIERDES {monto} contra {CONTRARIO}',
};
const RD = { ...CUBA, win: `PELEA {pelea}\n${CUBA.win}`, loss: `PELEA {pelea}\n${CUBA.loss}`, many: `PELEA {pelea}\n${CUBA.many}` };
/** Los textos de una pelea guardada antes de las varias apuestas. */
const oldTexts = (text) => ({ win: text, loss: text, both: text });

let seq = 0;
async function person(name, extra = {}) {
  seq += 1;
  const { bettor } = await call('post', '/api/bettors', { name, phone: `+53530${String(seq).padStart(5, '0')}`, ...extra });
  return bettor;
}
const bet = (bettor, selectedColor, amountBet, pair, extra = {}) => ({
  bettorId: bettor.id, bettorName: bettor.name, phone: bettor.phone, selectedColor, amountBet, amountCurrency: 'USD', pair, ...extra,
});
const fight = (entries, extra = {}) => ({ region: 'CUBA', currency: 'USD', winnerColor: 'AZUL', entries, ...extra });
const preview = (body) => call('post', '/api/rounds/preview', body);
const captions = (data) => data.messages.map((message) => message.caption);
async function distribute(body, previewToken) {
  const form = new FormData();
  form.append('photo', new File(['x'], 'pelea.jpg', { type: 'image/jpeg' }));
  for (const [key, value] of Object.entries(body)) form.append(key, key === 'entries' ? JSON.stringify(value) : String(value));
  if (previewToken) form.append('previewToken', previewToken);
  seq += 1;
  return (await call('post', '/api/rounds/distribute', form, { 'Idempotency-Key': `clave-${seq}` })).round;
}
const editPreview = (round, body) => call('post', `/api/rounds/${round.id}/edit/preview`, body);
const save = (round, body) => call('put', `/api/rounds/${round.id}`, { ...body, expectedRevision: round.revision });
const templates = () => call('get', '/api/message-templates');
const put = (region, texts) => call('put', `/api/message-templates/${region}`, texts);

const day = () => {
  const date = havanaDate();
  const at = new Date(`${date}T00:00:00Z`);
  const weekday = at.toLocaleDateString('es', { weekday: 'long', timeZone: 'UTC' });
  const [year, month, number] = date.split('-');
  return { fecha: `${number}/${month}/${year}`, dia: weekday, renglon: `${weekday[0].toUpperCase()}${weekday.slice(1)} ${Number(number)}` };
};

describe('modo demo: textos', () => {
  it('da los originales exactos, los campos por grupo y el máximo', async () => {
    const data = await templates();
    expect(data.defaults).toEqual({ CUBA, RD });
    expect(data.templates).toEqual(data.defaults);
    expect(data.maxLength).toBe(600);
    expect(data.lineMaxLength).toBe(200);
    expect(data.fields.every((field) => typeof field.common === 'boolean')).toBe(true);
    expect(data.fields.filter((field) => field.common).map((field) => field.key).sort()).toEqual(
      ['CONTRARIO', 'NOMBRE', 'detalle', 'hoy', 'lista_hoy', 'monto', 'pelea'],
    );
    const kinds = Object.fromEntries(data.fields.map((field) => [field.key, field.kinds.join()]));
    const every = 'win,loss,many,lineWin,lineLoss';
    const message = 'win,loss,many';
    expect(kinds).toEqual({
      NOMBRE: every, nombre: every, CONTRARIO: every, contrario: every,
      pelea: message, fecha: message, dia: message, region: message, lado_ganador: message, moneda: message, cambio: message,
      su_lado: 'win,loss,lineWin,lineLoss', apostado: every, apostado_contrario: every,
      monto: 'win,loss,lineWin,lineLoss', cobra: 'win,lineWin', detalle: 'many', apuestas: 'many', gana: 'many', pierde: 'many', resultado: 'many',
      hoy: message, semana: message, lista_hoy: message, lista_semana: message, peleas_hoy: message, ganadas_hoy: message, perdidas_hoy: message,
    });
    expect(data.fields.every((field) => field.label && field.example)).toBe(true);
  });

  it('arma los mensajes de cada región tal cual, con contra quién', async () => {
    const osnel = await person('Osnel');
    const raidkel = await person('Raidkel');
    const cuba = await preview(fight([bet(osnel, 'AZUL', 20, 1), bet(raidkel, 'BLANCO', 20, 1)]));
    expect(captions(cuba)).toEqual([
      'OSNEL GANAS $19 USD contra RAIDKEL ✅\n📊 Hoy vas $19 USD arriba 🟢',
      'RAIDKEL PIERDES $20 USD contra OSNEL ❌\n📊 Hoy vas $20 USD abajo 🔴',
    ]);
    const rd = await preview(fight([bet(osnel, 'BLANCO', 20, 1), bet(raidkel, 'AZUL', 20, 1)], { region: 'RD' }));
    expect(captions(rd)[0]).toBe(`PELEA ${rd.fightNumber}\nOSNEL PIERDES $20 USD contra RAIDKEL ❌\n📊 Hoy vas $20 USD abajo 🔴`);
  });

  it('varias apuestas: un solo mensaje con un renglón por apuesta, en el orden de la pelea', async () => {
    const [raidkel, osnel, mario, koki] = [await person('Raidkel'), await person('Osnel'), await person('Mario'), await person('Koki')];
    const data = await preview(
      fight([bet(osnel, 'AZUL', 18, 1), bet(raidkel, 'BLANCO', 18, 1), bet(raidkel, 'AZUL', 20, 2), bet(mario, 'BLANCO', 20, 2), bet(raidkel, 'AZUL', 10, 3), bet(koki, 'BLANCO', 10, 3)]),
    );
    const mine = data.messages.find((message) => message.bettorNames.includes('Raidkel'));
    expect(mine.caption).toBe(
      lines('RAIDKEL', '🔴 PIERDES $18 USD contra OSNEL', '🟢 GANAS $19 USD contra MARIO', '🟢 GANAS $9.5 USD contra KOKI', '📊 Hoy vas $10.5 USD arriba 🟢'),
    );
    expect(mine.type).toBe('SWITCHED_BOTH');
    expect(data.messages).toHaveLength(4);
    // Quien tiene una sola apuesta recibe el de siempre
    expect(data.messages.find((message) => message.bettorNames.includes('Mario')).caption).toBe('MARIO PIERDES $20 USD contra RAIDKEL ❌\n📊 Hoy vas $20 USD abajo 🔴');
  });

  it('dos del mismo lado también van juntas, aunque sean contra la misma persona; el renglón y el total usan sus datos', async () => {
    const [osnel, raidkel] = [await person('Osnel'), await person('Raidkel')];
    await put('CUBA', {
      ...CUBA,
      many: lines('{nombre}: {apuestas} apuestas', '{detalle}', '{gana}|{pierde}|{resultado}|{apostado}|{apostado_contrario}'),
      lineWin: '{NOMBRE} {monto} {cobra} {apostado} {apostado_contrario} {su_lado} {contrario}',
    });
    const data = await preview(fight([bet(osnel, 'AZUL', 20, 1), bet(raidkel, 'BLANCO', 20, 1), bet(osnel, 'AZUL', 10, 2), bet(raidkel, 'BLANCO', 10, 2)]));
    expect(captions(data)[0]).toBe(
      lines('Osnel: 2 apuestas', 'OSNEL $19 USD $39 USD $20 USD $20 USD Azul Arriba Raidkel', 'OSNEL $9.5 USD $19.5 USD $10 USD $10 USD Azul Arriba Raidkel', '$28.5 USD|$0 USD|$28.5 USD arriba 🟢|$30 USD|$30 USD'),
    );
    expect(data.messages[0].type).toBe('SINGLE_WIN');
  });

  it('las jugadas a mano usan los mismos textos y pierden la línea de lo que no se sabe', async () => {
    const manual = (bettorName, selectedColor, phone) => ({ bettorName, phone, selectedColor, amountBet: 20, amountCurrency: 'USD', pair: 1 });
    const data = await preview(fight([manual('Ana', 'AZUL', '53511111'), manual('Beto', 'BLANCO', '53522222')]));
    expect(captions(data)).toEqual(['ANA GANAS $19 USD contra BETO ✅', 'BETO PIERDES $20 USD contra ANA ❌']);
    await put('CUBA', { ...CUBA, win: lines('{NOMBRE} hoy {hoy}', 'Cambio {cambio}', 'Semana {semana}', '{monto} ({cambio})') });
    const changed = await preview(fight([manual('Ana', 'AZUL', '53511111'), manual('Beto', 'BLANCO', '53522222')]));
    expect(captions(changed)[0]).toBe('ANA hoy —\n$19 USD (—)');
  });

  it('llena todos los campos, con las listas del día y de la semana', async () => {
    const [osnel, raidkel] = [await person('Osnel'), await person('Raidkel')];
    const first = await distribute(fight([bet(osnel, 'BLANCO', 20, 1), bet(raidkel, 'AZUL', 20, 1)]));
    await put('CUBA', {
      ...CUBA,
      win: lines(
        '{NOMBRE}|{nombre}|{CONTRARIO}|{contrario}',
        '{pelea}|{fecha}|{dia}|{region}|{lado_ganador}|{su_lado}|{moneda}',
        'Cambio {cambio}',
        '{apostado}|{apostado_contrario}|{monto}|{cobra}',
        '{peleas_hoy}|{ganadas_hoy}|{perdidas_hoy}',
        '{hoy}|{semana}',
        '{lista_hoy}',
        '{lista_semana}',
      ),
    });
    const data = await preview(fight([bet(osnel, 'AZUL', 20, 1), bet(raidkel, 'BLANCO', 20, 1)]));
    const { fecha, dia, renglon } = day();
    expect(captions(data)[0]).toBe(
      lines(
        'OSNEL|Osnel|RAIDKEL|Raidkel',
        `${data.fightNumber}|${fecha}|${dia}|Cuba|Azul Arriba|Azul Arriba|USD`,
        '$20 USD|$20 USD|$19 USD|$39 USD',
        '2|1|1',
        '$1 USD abajo 🔴|$1 USD abajo 🔴',
        `PELEA ${first.fightNumber} 🔴 $20 USD contra RAIDKEL`,
        `PELEA ${data.fightNumber} 🟢 $19 USD contra RAIDKEL`,
        `${renglon}: $1 USD abajo 🔴`,
      ),
    );
  });

  it('el reemplazo es de una pasada y el mensaje no pasa de 1024: la lista conserva las peleas más nuevas', () => {
    const round = normalizeRound({
      region: 'CUBA', currency: 'USD', winnerColor: 'AZUL', fightNumber: 60, fightDate: '2026-12-25',
      entries: [
        { id: 'a', bettorId: 'k', bettorName: '{monto}', phone: '53510001', selectedColor: 'AZUL', amountBet: 20, netProfit: 19, status: 'WON', pair: 1 },
        { id: 'b', bettorName: 'Rival', phone: '5550000', selectedColor: 'BLANCO', amountBet: 20, status: 'LOST', pair: 1, sendable: false },
      ],
    });
    const fights = Array.from({ length: 60 }, (_, i) => ({ number: i + 1, date: '2026-12-25', amount: 19, currency: 'USD', contrarios: ['Rival'], current: i === 59 }));
    const balances = new Map([['k', { today: [{ amount: 19, currency: 'USD' }], week: [{ amount: 19, currency: 'USD' }], fights }]]);
    const templatesOf = { win: '{nombre} {monto}\n{lista_hoy}', loss: '', both: '' }; // pelea de antes
    const [{ text }] = buildMessages(round, { balances, templates: templatesOf });
    const rows = text.split('\n');
    expect(text.length).toBeLessThanOrEqual(1024);
    expect(rows[0]).toBe('{monto} $19 USD');
    const dropped = Number(/^… y (\d+) peleas más$/.exec(rows[1])[1]);
    expect(rows).toHaveLength(2 + 60 - dropped);
    expect(rows[2]).toBe(`PELEA ${dropped + 1} 🟢 $19 USD contra RIVAL`);
    expect(rows.at(-1)).toBe('PELEA 60 🟢 $19 USD contra RIVAL');
  });

  it('más de 10 contrarios se resumen; una pelea sin parejas dice «otro apostador»', () => {
    const op = (id, name, selectedColor, pair) => ({ id, bettorId: name === 'Koki' ? 'k' : id, bettorName: name, phone: name, selectedColor, amountBet: 1, status: 'LOST', pair });
    const many = Array.from({ length: 12 }, (_, i) => [op(`k${i}`, 'Koki', 'AZUL', i + 1), op(`r${i}`, `R${i + 1}`, 'BLANCO', i + 1)]).flat();
    const text = (entries, texts) => buildMessages(normalizeRound({ region: 'CUBA', currency: 'USD', winnerColor: 'BLANCO', entries }), texts)[0].text;
    expect(text(many, { templates: { ...CUBA, many: '{NOMBRE} {resultado} contra {CONTRARIO}' } })).toBe(
      'KOKI $12 USD abajo 🔴 contra R1, R2, R3, R4, R5, R6, R7, R8, R9, R10 y 2 más',
    );
    expect(text([op('k', 'Koki', 'AZUL', null)])).toBe('KOKI PIERDES $1 USD contra OTRO APOSTADOR ❌');
  });
});

describe('modo demo: a mano y de antes', () => {
  const op = (id, name, selectedColor, pair, phone = '53511111') => ({
    id, bettorName: name, phone, phoneE164: `+53${phone}`, selectedColor, amountBet: 20, netProfit: 19, status: selectedColor === 'AZUL' ? 'WON' : 'LOST', pair,
  });
  const manual = (bettorName, selectedColor, amountBet, pair, phone = '53511111') => ({ bettorName, phone, selectedColor, amountBet, amountCurrency: 'USD', pair });

  it('una persona es el mismo teléfono y el mismo nombre: recibe un solo mensaje', async () => {
    const data = await preview(fight([manual('Kóki', 'AZUL', 20, 1), manual('Rival', 'BLANCO', 20, 1, '53522222'), manual('koki.', 'BLANCO', 10, 2), manual('Rival', 'AZUL', 10, 2, '53522222')]));
    expect(captions(data)).toEqual([
      lines('KÓKI', '🟢 GANAS $19 USD contra RIVAL', '🔴 PIERDES $10 USD contra RIVAL'),
      lines('RIVAL', '🔴 PIERDES $20 USD contra KÓKI', '🟢 GANAS $9.5 USD contra KOKI.'),
    ]);
    expect(data.settlement.entries.map((entry) => entry.whatsappType)).toEqual(['SWITCHED_BOTH', 'SWITCHED_BOTH', 'SWITCHED_BOTH', 'SWITCHED_BOTH']);
  });

  it('dos nombres en un teléfono nunca se juntan, tampoco en lados contrarios', async () => {
    const data = await preview(fight([manual('Ana', 'AZUL', 20, 1), manual('Beto', 'BLANCO', 20, 1)]));
    expect(captions(data)).toEqual(['ANA GANAS $19 USD contra BETO ✅', 'BETO PIERDES $20 USD contra ANA ❌']);
    expect(data.settlement.entries.map((entry) => entry.whatsappType)).toEqual(['SINGLE_WIN', 'SINGLE_LOSS']);
  });

  it('una pelea guardada antes conserva su forma de agrupar', () => {
    const round = normalizeRound({
      region: 'CUBA', currency: 'USD', winnerColor: 'AZUL',
      entries: [op('a', 'Koki', 'AZUL', 1), op('r', 'Rival', 'BLANCO', 1, '53522222'), op('b', 'Koki', 'AZUL', 2), op('s', 'Rival', 'BLANCO', 2, '53522222')],
    });
    expect(buildMessages(round, { templates: oldTexts('{NOMBRE} {monto}') }).map((message) => message.text)).toEqual(['KOKI $19 USD', 'RIVAL $20 USD', 'KOKI $19 USD', 'RIVAL $20 USD']);
    expect(buildMessages(round).map((message) => message.names)).toEqual([['Koki'], ['Rival']]); // una nueva, una por persona
  });

  it('corregir una de varias escribe a quien le cambia algún renglón', async () => {
    const [osnel, raidkel, zoe] = [await person('Osnel'), await person('Raidkel'), await person('Zoe')];
    const entries = [bet(osnel, 'AZUL', 20, 1), bet(raidkel, 'BLANCO', 20, 1), bet(osnel, 'AZUL', 10, 2), bet(zoe, 'BLANCO', 10, 2)];
    const round = await distribute(fight(entries));
    const edit = await editPreview(round, fight([entries[0], entries[1], { ...entries[2], amountBet: 30 }, { ...entries[3], amountBet: 30 }]));
    expect(edit.messages.resend.map((item) => item.phone).sort()).toEqual([osnel.phone, zoe.phone].sort());
    expect(edit.messages.unchanged).toBe(1);
    expect(edit.previews[0].caption).toBe(
      lines('⚠️ CORRECCIÓN', 'OSNEL', '🟢 GANAS $19 USD contra RAIDKEL', '🟢 GANAS $28.5 USD contra ZOE', '📊 Hoy vas $47.5 USD arriba 🟢'),
    );
  });

  it('con dos personas en un teléfono corrige solo a la que le cambia', async () => {
    const entries = [manual('Ana', 'AZUL', 20, 1), manual('Rival', 'BLANCO', 20, 1, '53522222'), manual('Beto', 'AZUL', 10, 2), manual('Rival', 'AZUL', 5, 3, '53522222'), manual('Tito', 'BLANCO', 10, 2, '53533333'), manual('Tito', 'BLANCO', 5, 3, '53533333')];
    const round = await distribute(fight(entries));
    const changed = entries.map((entry) => (entry.pair === 2 ? { ...entry, amountBet: 30 } : entry));
    const edit = await editPreview(round, fight(changed));
    expect(edit.previews.map((message) => message.bettorNames)).toEqual([['Beto'], ['Tito']]);
    expect(edit.messages.resend.map((item) => item.phone).sort()).toEqual(['+5353511111', '+5353533333']);
    expect(edit.messages.unchanged).toBe(1); // los teléfonos sin ningún cambio
    expect((await save(round, fight(changed))).queued).toBe(2);

    const fewer = await editPreview((await call('get', '/api/rounds/history?limit=1')).rounds[0], fight(changed.filter((entry) => entry.pair !== 1)));
    expect(fewer.messages.removed).toEqual([{ phone: '+5353511111', bettorNames: ['Ana'] }]);
  });

  it('los textos guardados antes en el demo ganan los tres nuevos sin perder los propios', async () => {
    const stored = { CUBA: { win: 'MIO {NOMBRE} {monto}', loss: 'MIO {NOMBRE} {monto}', both: 'MIO {NOMBRE} {resultado}' } };
    localStorage.setItem(STORAGE_KEYS.mockDb, JSON.stringify({ templates: stored }));
    const data = await templates();
    expect(data.templates.CUBA).toEqual({ ...CUBA, win: stored.CUBA.win, loss: stored.CUBA.loss });
  });
});

describe('modo demo: el tope de 1024 con muchas apuestas', () => {
  const ops = Array.from({ length: 12 }, (_, i) => [
    { id: `k${i}`, bettorId: 'k', bettorName: 'Koki', phone: '53511111', selectedColor: 'AZUL', amountBet: 20, netProfit: 19, status: 'WON', pair: i + 1 },
    { id: `r${i}`, bettorName: `R${i + 1}`, phone: `5550${i}`, selectedColor: 'BLANCO', amountBet: 20, status: 'LOST', pair: i + 1, sendable: false },
  ]).flat();
  const round = normalizeRound({ region: 'CUBA', currency: 'USD', winnerColor: 'AZUL', fightNumber: 60, fightDate: '2026-12-25', entries: ops });
  const text = (templates, balances) => buildMessages(round, { templates: { ...CUBA, ...templates }, balances })[0].text;

  it('conserva las primeras apuestas que entran y dice cuántas faltan', () => {
    const rows = text({ many: '{NOMBRE}\n{detalle}', lineWin: `{monto} {CONTRARIO} ${'z'.repeat(150)}` }).split('\n');
    expect(rows.join('\n').length).toBeLessThanOrEqual(1024);
    const dropped = Number(/^… y (\d+) apuestas más$/.exec(rows.at(-1))[1]);
    expect(rows).toHaveLength(2 + 12 - dropped);
    expect(rows.slice(1, -1).map((row) => row.split(' ')[2])).toEqual(Array.from({ length: 12 - dropped }, (_, i) => `R${i + 1}`));
  });

  it('con una sola apuesta fuera lo dice en singular', () => {
    const many = (padding) => ({ many: `${'y'.repeat(padding)}{NOMBRE}\n{detalle}`, lineWin: '{monto} contra {CONTRARIO}' });
    const rows = text(many(1025 - text(many(0)).length)).split('\n');
    expect(rows.at(-1)).toBe('… y 1 apuesta más');
    expect(rows.at(-2)).toBe('$19 USD contra R11');
  });

  it('primero recorta la lista del día y solo si no alcanza el detalle', () => {
    const fights = Array.from({ length: 30 }, (_, i) => ({ number: i + 31, date: '2026-12-25', amount: 19, currency: 'USD', contrarios: ['R1'], current: i === 29 }));
    const balances = new Map([['k', { currency: 'USD', fights }]]);
    const message = text({ many: '{NOMBRE}\n{detalle}\n{lista_hoy}', lineWin: '{monto} contra {CONTRARIO}' }, balances);
    expect(message.length).toBeLessThanOrEqual(1024);
    expect(message).toContain('$19 USD contra R12\n… y');
    expect(message).not.toMatch(/apuestas? más/);
    const both = text({ many: '{NOMBRE}\n{detalle}\n{lista_hoy}', lineWin: `{monto} ${'z'.repeat(150)}` }, balances);
    expect(both).toMatch(/… y \d+ apuestas más\n… y 29 peleas más\nPELEA 60/);
  });
});

describe('modo demo: guardar y probar textos', () => {
  const EMPTY = 'El texto está vacío.';
  const CONTROL = 'El texto tiene caracteres que no se pueden enviar, como tabulaciones. Bórralos.';

  it('no guarda ninguno si alguno no vale, y dice cuáles y por qué', async () => {
    const detail = 'Falta el detalle: agrega {detalle}, o {resultado}, o {gana} y {pierde}.';
    const bad = [
      [{ win: '{NOMBRE} ganas' }, 'Cuando gana: Falta {monto}: es lo que gana o pierde.'],
      [{ loss: '{monto}' }, 'Cuando pierde: Falta el nombre: agrega {NOMBRE} o {nombre}.'],
      [{ many: '{detalle}' }, 'Varias apuestas: Falta el nombre: agrega {NOMBRE} o {nombre}.'],
      [{ many: '{NOMBRE} {gana}' }, `Varias apuestas: ${detail}`],
      [{ lineWin: 'GANAS' }, 'Renglón si ganó: Falta {monto}: es lo que gana o pierde.'],
      [{ lineLoss: '{monto}\nmás' }, 'Renglón si perdió: El renglón no puede tener saltos de línea.'],
      [{ lineWin: `{monto}${'x'.repeat(200)}` }, 'Renglón si ganó: El renglón pasa de 200 caracteres: acórtalo.'],
      [{ lineLoss: '{monto} {cobra}' }, 'Renglón si perdió: El campo {cobra} no se puede usar en este texto.'],
      [{ lineWin: '{monto} {hoy}' }, 'Renglón si ganó: El campo {hoy} no se puede usar en este texto.'],
      [{ win: `${CUBA.win} {Monto}` }, 'Cuando gana: El campo {Monto} no existe. Fíjate en las mayúsculas y minúsculas.'],
      [{ win: '' }, `Cuando gana: ${EMPTY}`],
      [{ win: `{NOMBRE} {monto} ${'x'.repeat(600)}` }, 'Cuando gana: El texto pasa de 600 caracteres: acórtalo.'],
      [{ win: '{NOMBRE}\t{monto}' }, `Cuando gana: ${CONTROL}`],
      [{ win: '{NOMBRE}\u0085{monto}' }, `Cuando gana: ${CONTROL}`],
      [{ win: '', lineLoss: '' }, `Cuando gana: ${EMPTY} Renglón si perdió: ${EMPTY}`],
    ];
    for (const [change, message] of bad) {
      const error = await fails(put('CUBA', { ...CUBA, loss: '{nombre} cambiado {monto}', ...change }));
      expect(error).toEqual({ status: 400, code: 'VALIDATION_ERROR', message });
    }
    expect((await templates()).templates.CUBA).toEqual(CUBA);
    expect(await fails(put('MARTE', CUBA))).toMatchObject({ status: 400, message: 'region inválida: MARTE (esperado RD o CUBA)' });
    expect(await fails(put('CUBA', { ...CUBA, lineWin: 5 }))).toMatchObject({
      status: 400,
      message: 'Cuerpo inválido: lineWin: lineWin es obligatorio y debe ser un texto',
    });
    expect(await fails(call('post', '/api/message-templates/preview', { region: 'MARTE', ...CUBA }))).toMatchObject({
      status: 400,
      message: 'Cuerpo inválido: region: region inválida (esperado RD o CUBA)',
    });
  });

  it('guarda los saltos de Windows como saltos simples, cada región aparte', async () => {
    const saved = await put('RD', { ...RD, win: '{nombre}\r\n{monto}' });
    expect(saved).toEqual({ region: 'RD', templates: { ...RD, win: '{nombre}\n{monto}' } });
    const data = await templates();
    expect(data.templates).toEqual({ CUBA, RD: saved.templates });
  });

  it('la vista previa usa el ejemplo y el mismo armado, con el error de cada texto', async () => {
    const data = await call('post', '/api/message-templates/preview', { region: 'RD', ...RD });
    expect(data.captions.loss).toBe('PELEA 25\nOSNEL PIERDES $20 USD contra RAIDKEL ❌\n📊 Hoy vas $20 USD abajo 🔴');
    expect(data.captions.win).toBe('PELEA 25\nOSNEL GANAS $19 USD contra RAIDKEL ✅\n📊 Hoy vas $19 USD arriba 🟢');
    expect(data.captions.many).toBe(
      lines('PELEA 25', 'OSNEL', '🔴 PIERDES $18 USD contra RAIDKEL', '🟢 GANAS $19 USD contra MARIO', '🟢 GANAS $9.5 USD contra KOKI', '📊 Hoy vas $10.5 USD arriba 🟢'),
    );
    expect(Object.keys(data.captions)).toEqual(['win', 'loss', 'many']);
    expect(data.errors).toEqual({ win: null, loss: null, many: null, lineWin: null, lineLoss: null });
    const bad = await call('post', '/api/message-templates/preview', { region: 'CUBA', ...CUBA, lineLoss: 'PIERDES' });
    expect(bad.captions.many).toBeNull();
    expect(bad.errors.lineLoss).toContain('{monto}');
    expect(bad.captions.loss).toContain('OSNEL PIERDES');
  });
});

describe('modo demo: igual que el servidor', () => {
  it('ofrece cada campo con su grupo, nombre y ejemplo', async () => {
    const { fields } = await templates();
    expect(fields.map((item) => [item.group, item.key, item.label, item.example])).toEqual([
      ['Quién', 'NOMBRE', 'Nombre en mayúsculas', 'OSNEL'],
      ['Quién', 'nombre', 'Nombre', 'Osnel'],
      ['Quién', 'CONTRARIO', 'Contrario en mayúsculas', 'RAIDKEL'],
      ['Quién', 'contrario', 'Contrario', 'Raidkel'],
      ['Esta pelea', 'pelea', 'Número de pelea', '25'],
      ['Esta pelea', 'fecha', 'Fecha', '01/01/2027'],
      ['Esta pelea', 'dia', 'Día de la semana', 'viernes'],
      ['Esta pelea', 'region', 'Región', 'Cuba'],
      ['Esta pelea', 'lado_ganador', 'Lado que ganó', 'Azul'],
      ['Esta pelea', 'su_lado', 'Su lado', 'Azul'],
      ['Esta pelea', 'moneda', 'Moneda', 'USD'],
      ['Esta pelea', 'cambio', 'Tipo de cambio', '400'],
      ['Esta pelea', 'detalle', 'Un renglón por cada apuesta', '🟢 GANAS $19 USD contra MARIO'],
      ['Esta pelea', 'apuestas', 'Cantidad de apuestas', '3'],
      ['Dinero', 'apostado', 'Lo que apostó', '$20 USD'],
      ['Dinero', 'apostado_contrario', 'Lo que apostó su contrario', '$20 USD'],
      ['Dinero', 'monto', 'Lo que gana o pierde', '$19 USD'],
      ['Dinero', 'cobra', 'Lo que cobra (su apuesta y la ganancia)', '$39 USD'],
      ['Dinero', 'gana', 'Lo que gana', '$19 USD'],
      ['Dinero', 'pierde', 'Lo que pierde', '$10 USD'],
      ['Dinero', 'resultado', 'Resultado de la pelea', '$9 USD arriba 🟢'],
      ['Acumulados', 'hoy', 'Acumulado de hoy', '$20 USD abajo 🔴'],
      ['Acumulados', 'semana', 'Acumulado de la semana', '$20 USD arriba 🟢'],
      ['Acumulados', 'lista_hoy', 'Lista de las peleas de hoy', 'PELEA 3 🟢 $19 USD contra RAIDKEL'],
      ['Acumulados', 'lista_semana', 'Lista de los días de la semana', 'Lunes 28: $20 USD arriba 🟢'],
      ['Acumulados', 'peleas_hoy', 'Cantidad de peleas de hoy', '3'],
      ['Acumulados', 'ganadas_hoy', 'Peleas ganadas hoy', '2'],
      ['Acumulados', 'perdidas_hoy', 'Peleas perdidas hoy', '1'],
    ]);
  });

  it('la vista previa usa tres peleas del viernes y una del lunes', () => {
    const short = previewTemplates('CUBA', { ...CUBA, win: '{NOMBRE} {monto} {peleas_hoy} {semana}' });
    expect(short.captions.win).toBe('OSNEL $19 USD 3 $39 USD arriba 🟢');

    const { captions: texts } = previewTemplates('CUBA', {
      ...CUBA,
      win: '{NOMBRE}|{monto}|{cobra}|{hoy}\n{lista_hoy}\n{lista_semana}\n{peleas_hoy}/{ganadas_hoy}/{perdidas_hoy}',
      loss: '{NOMBRE}|{monto}|{hoy}|{semana}|{ganadas_hoy}/{perdidas_hoy}|{su_lado}',
      many: '{NOMBRE}|{apuestas}|{resultado}|{hoy}|{semana}|{apostado}|{apostado_contrario}|{CONTRARIO}|{fecha}|{dia}|{cambio}',
    });
    expect(texts.win).toBe(
      lines(
        'OSNEL|$19 USD|$39 USD|$19 USD arriba 🟢',
        'PELEA 23 🟢 $19 USD contra RAIDKEL',
        'PELEA 24 🔴 $19 USD contra RAIDKEL',
        'PELEA 25 🟢 $19 USD contra RAIDKEL',
        'Lunes 28: $20 USD arriba 🟢',
        'Viernes 1: $19 USD arriba 🟢',
        '3/2/1',
      ),
    );
    expect(texts.loss).toBe('OSNEL|$20 USD|$20 USD abajo 🔴|$0 USD ⚪|1/2|Blanco Abajo');
    expect(texts.many).toBe('OSNEL|3|$10.5 USD arriba 🟢|$10.5 USD arriba 🟢|$30.5 USD arriba 🟢|$48 USD|$48 USD|RAIDKEL, MARIO y KOKI|01/01/2027|viernes|400');
  });

  it('en pesos con el mensaje en dólares, los renglones suman lo mismo que los totales', () => {
    const pesos = (id, name, side, amount, won, extra = {}) => ({
      id, name, bettorId: name, phone: name, phoneE164: name, side, amount, won, net: won ? amount * 0.95 : 0, payout: won ? amount * 1.95 : 0, ...extra,
    });
    const usd = { messageCurrency: 'USD' };
    const [message] = buildMessages(
      {
        region: 'CUBA', currency: 'CUP', exchangeRate: 400, winner: 'azul',
        operations: [
          pesos('1', 'Raidkel', 'azul', 2000, true, { ...usd, pair: 1 }),
          pesos('2', 'Mario', 'blanco', 2000, false, { pair: 1 }),
          pesos('3', 'Raidkel', 'azul', 1500, true, { ...usd, pair: 2 }),
          pesos('4', 'Koki', 'blanco', 1500, false, { pair: 2 }),
          pesos('5', 'Raidkel', 'blanco', 1050, false, { ...usd, pair: 3 }),
          pesos('6', 'Osnel', 'azul', 1050, true, { pair: 3 }),
        ],
      },
      { templates: { ...CUBA, many: '{NOMBRE}\n{detalle}\n{gana} - {pierde} = {resultado}' } },
    );

    expect(message.text).toBe(
      lines(
        'RAIDKEL',
        '🟢 GANAS $4.76 USD contra MARIO',
        '🟢 GANAS $3.56 USD contra KOKI',
        '🔴 PIERDES $2.63 USD contra OSNEL',
        '$8.32 USD - $2.63 USD = $5.69 USD arriba 🟢',
      ),
    );
  });

  it('una pelea en pesos contada en dólares convierte el neto, no cada parte', async () => {
    const [osnel, raidkel] = [await person('Osnel'), await person('Raidkel')];
    await put('CUBA', { ...CUBA, many: '{NOMBRE} {resultado} | {hoy}' });
    const pesos = (bettor, side, amountBet, pair) => bet(bettor, side, amountBet, pair, { amountCurrency: 'CUP', ...(bettor === osnel ? { messageCurrency: 'USD' } : {}) });
    // Gana 9 CUP y pierde 7: 2 CUP son 0.01 USD, aunque 0.02 − 0.02 daría 0
    const data = await preview(
      fight([pesos(osnel, 'AZUL', 9.47, 1), pesos(raidkel, 'BLANCO', 9.47, 1), pesos(osnel, 'BLANCO', 7, 2), pesos(raidkel, 'AZUL', 7, 2)], { currency: 'CUP', exchangeRate: 400 }),
    );
    expect(captions(data)[0]).toBe('OSNEL $0.01 USD arriba 🟢 | $0.01 USD arriba 🟢');
  });

  const op = (id, name, selectedColor, pair, extra = {}) => ({
    id, bettorId: name === 'Koki' ? 'k' : id, bettorName: name, phone: name === 'Koki' ? '53510001' : id,
    selectedColor, amountBet: 20, netProfit: 19, payout: 39, status: selectedColor === 'AZUL' ? 'WON' : 'LOST', pair, ...extra,
  });
  const caption = (entries, win) =>
    buildMessages(normalizeRound({ region: 'CUBA', currency: 'USD', winnerColor: 'AZUL', entries }), { templates: { win, loss: win, both: win } })[0].text;

  it('el recorte final pone puntos suspensivos y no parte un emoji', () => {
    const one = [op('k', 'Koki', 'AZUL', 1), op('r', 'Rival', 'BLANCO', 1)];
    expect(caption(one, `${'x'.repeat(1030)}{nombre}{monto}`)).toBe(`${'x'.repeat(1023)}…`);
    expect(caption(one, `${'x'.repeat(1022)}🟢🟢{nombre}{monto}`)).toBe(`${'x'.repeat(1022)}…`);
  });

  it('con una sola pelea fuera de la lista lo dice en singular', () => {
    const round = normalizeRound({ region: 'CUBA', currency: 'USD', winnerColor: 'AZUL', fightNumber: 3, fightDate: '2026-12-25', entries: [op('k', 'Koki', 'AZUL', 1), op('r', 'Rival', 'BLANCO', 1, { sendable: false })] });
    const fights = [1, 2, 3].map((number) => ({ number, date: '2026-12-25', amount: 19, currency: 'USD', contrarios: ['Rival'], current: number === 3 }));
    const balances = new Map([['k', { currency: 'USD', fights }]]);
    const text = (padding) => {
      const win = `${'y'.repeat(padding)}{nombre}{monto}\n{lista_hoy}`;
      return buildMessages(round, { balances, templates: { win, loss: win, both: win } })[0].text;
    };
    const rows = text(1025 - text(0).length).split('\n'); // uno más de lo que entra
    expect(rows.slice(1)).toEqual(['… y 1 pelea más', 'PELEA 2 🟢 $19 USD contra RIVAL', 'PELEA 3 🟢 $19 USD contra RIVAL']);
  });

  it('quien tiene apuestas con y sin pareja nombra «otro apostador» y no inventa lo apostado en contra', () => {
    const entries = [op('a', 'Koki', 'AZUL', 1), op('r', 'Rival', 'BLANCO', 1), op('b', 'Koki', 'AZUL', null)];
    expect(caption(entries, lines('{NOMBRE} {monto} contra {CONTRARIO} / {contrario}', 'En contra {apostado_contrario}'))).toBe(
      'KOKI $38 USD contra OTRO APOSTADOR y RIVAL / otro apostador y Rival',
    );
  });

  it('la huella de la vista previa incluye los textos, aunque ningún mensaje cambie', async () => {
    const [osnel, raidkel] = [await person('Osnel'), await person('Raidkel')];
    const body = fight([bet(osnel, 'AZUL', 20, 1), bet(raidkel, 'BLANCO', 20, 1)]);
    const { previewToken } = await preview(body);
    await put('CUBA', { ...CUBA, many: '{NOMBRE} otro {resultado}' }); // nadie tiene varias
    expect(await fails(distribute(body, previewToken))).toMatchObject({ status: 409, code: 'PREVIEW_CHANGED' });
  });
});

describe('modo demo: sin el 5 %', () => {
  it('lo pone el servidor desde la agenda, se copia en la pelea y marcar después no la cambia', async () => {
    const [osnel, raidkel] = [await person('Osnel', { commissionExempt: true }), await person('Raidkel')];
    expect([osnel.commissionExempt, raidkel.commissionExempt]).toEqual([true, false]);
    const body = fight([bet(osnel, 'AZUL', 20, 1, { commissionExempt: false }), bet(raidkel, 'BLANCO', 20, 1, { commissionExempt: true })]);
    const expected = [
      expect.objectContaining({ commissionExempt: true, netProfit: 20, bankCut: 0, payout: 40 }),
      expect.objectContaining({ commissionExempt: false, loss: 20 }),
    ];
    expect((await call('post', '/api/rounds/calculate', body)).entries).toEqual(expected);
    const data = await preview(body);
    expect(data.settlement.entries).toEqual(expected);
    expect(captions(data)[0]).toBe('OSNEL GANAS $20 USD contra RAIDKEL ✅\n📊 Hoy vas $20 USD arriba 🟢');
    const round = await distribute(body, data.previewToken);
    expect(round.entries).toEqual(expected);

    await call('patch', `/api/bettors/${osnel.id}`, { commissionExempt: false });
    await call('patch', `/api/bettors/${raidkel.id}`, { commissionExempt: true });
    await call('patch', `/api/bettors/${raidkel.id}`, { name: 'Raidkel' }); // sin el dato no lo cambia
    const history = await call('get', `/api/rounds/history?search=${raidkel.name}`);
    expect(history.rounds[0].entries.map((entry) => entry.commissionExempt)).toEqual([true, false]);
    expect((await editPreview(round, body)).settlement.entries).toEqual(expected);

    const [other] = [await person('Zoe', { commissionExempt: true })];
    const added = fight([...body.entries, bet(other, 'AZUL', 10, 2), bet(raidkel, 'BLANCO', 10, 2)]);
    const edited = await editPreview(round, added);
    expect(edited.settlement.entries.map((entry) => entry.commissionExempt)).toEqual([true, false, true, false]);
  });

  it('el dato tiene que ser verdadero o falso', async () => {
    const error = await fails(call('post', '/api/bettors', { name: 'Yuli', phone: '+5353599999', commissionExempt: 'si' }));
    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });
});

describe('modo demo: cada pelea guarda sus textos', () => {
  const pairOf = async () => [await person('Osnel'), await person('Raidkel')];

  it('las correcciones usan los de la pelea; una nueva, los vigentes; al cambiar de región, los de la nueva', async () => {
    const [osnel, raidkel] = await pairOf();
    const body = fight([bet(osnel, 'AZUL', 20, 1), bet(raidkel, 'BLANCO', 20, 1)]);
    const round = await distribute(body);
    await put('CUBA', { ...CUBA, win: 'NUEVO {NOMBRE} {monto}' });
    await put('RD', { ...RD, win: 'RD NUEVO {NOMBRE} {monto}' });

    const edit = await editPreview(round, { ...body, entries: [bet(osnel, 'AZUL', 30, 1), bet(raidkel, 'BLANCO', 30, 1)] });
    expect(edit.previews[0].caption).toBe('⚠️ CORRECCIÓN\nOSNEL GANAS $28.5 USD contra RAIDKEL ✅\n📊 Hoy vas $28.5 USD arriba 🟢');
    // Solo cambiar de región no le cambia el resultado a nadie; si además cambia algo, sale con los textos de la nueva
    expect((await editPreview(round, { ...body, region: 'RD' })).previews).toEqual([]);
    const region = await editPreview(round, { ...body, region: 'RD', entries: [bet(osnel, 'AZUL', 30, 1), bet(raidkel, 'BLANCO', 30, 1)] });
    expect(region.previews[0].caption).toContain('RD NUEVO OSNEL $28.5 USD');
    expect(captions(await preview(body))[0]).toBe('NUEVO OSNEL $19 USD');
  });

  it('si los textos cambian entre la vista previa y el guardado, no se guarda', async () => {
    const [osnel, raidkel] = await pairOf();
    const body = fight([bet(osnel, 'AZUL', 20, 1), bet(raidkel, 'BLANCO', 20, 1)]);
    const { previewToken } = await preview(body);
    await put('CUBA', { ...CUBA, loss: 'OTRO {NOMBRE} {monto}' });
    expect(await fails(distribute(body, previewToken))).toMatchObject({ status: 409, code: 'PREVIEW_CHANGED' });
  });

  it('se corrige solo a quien le cambia lo que lee: contra quién sí, renumerar parejas no', async () => {
    const people = [await person('Amelia'), await person('Bruno'), await person('Celia'), await person('Dario')];
    const [ana, beto, carla, dario] = people; // Amelia, Bruno, Celia y Dario
    await distribute(fight([bet(ana, 'AZUL', 10, 1), bet(beto, 'BLANCO', 10, 1)])); // acumulados de antes
    const entries = [bet(ana, 'AZUL', 20, 1), bet(beto, 'BLANCO', 20, 1), bet(carla, 'AZUL', 20, 2), bet(dario, 'BLANCO', 20, 2), bet(ana, 'AZUL', 20, 3), bet(dario, 'BLANCO', 20, 3)];
    const round = await distribute(fight(entries));

    const renumbered = entries.map((entry) => ({ ...entry, pair: 4 - entry.pair }));
    expect((await editPreview(round, fight(renumbered))).messages).toMatchObject({ resend: [], unchanged: 4 });

    const swapped = [entries[0], { ...entries[3], pair: 1 }, entries[2], { ...entries[1], pair: 2 }, entries[4], entries[5]];
    const edit = await editPreview(round, fight(swapped));
    expect(edit.messages.resend.map((item) => item.phone).sort()).toEqual([ana, beto, carla, dario].map((item) => item.phone).sort());
    expect(edit.previews.find((message) => message.bettorNames.includes('Bruno')).caption).toContain('contra CELIA');
    const saved = await save(round, fight(swapped));
    expect(saved.queued).toBe(4);
  });
});

describe('modo demo: vincular con código', () => {
  it('da un código, lo recuerda, se puede cancelar y no deja pedirlo si ya está vinculado', async () => {
    const ask = (phone) => call('post', '/api/whatsapp/pairing-code', { phone });
    const status = () => call('get', '/api/whatsapp/status');
    expect(await status()).toMatchObject({ status: 'connected', pairing: null });
    expect(await fails(ask('+18095551234'))).toMatchObject({ status: 409, code: 'ALREADY_CONNECTED' });

    await call('post', '/api/whatsapp/unlink');
    expect(await fails(ask('123'))).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
    const pairing = await ask('+18095551234');
    expect(pairing.code).toMatch(/^[A-Z0-9]{8}$/);
    expect(pairing.phone).toBe('+18095551234');
    expect(Date.parse(pairing.expiresAt)).toBeGreaterThan(Date.now());
    expect(await status()).toMatchObject({ status: 'qr', qr: null, pairing });

    expect(await call('delete', '/api/whatsapp/pairing-code')).toEqual({ status: 'qr' });
    expect(await status()).toMatchObject({ pairing: null, qr: expect.any(String) });

    await ask('+18095551234');
    await call('post', '/api/whatsapp/reconnect');
    expect(await status()).toMatchObject({ pairing: null });
  });

  it('el código vale 150 s; reconectar con él pendiente acaba en el QR y cancelar sin código no hace nada', async () => {
    const real = Date.now.bind(Date);
    let later = 86_400_000; // pasado todo lo anterior: vinculado
    vi.spyOn(Date, 'now').mockImplementation(() => real() + later);
    const status = () => call('get', '/api/whatsapp/status');
    expect(await call('delete', '/api/whatsapp/pairing-code')).toEqual({ status: 'connected' });

    await call('post', '/api/whatsapp/unlink');
    const { expiresAt } = await call('post', '/api/whatsapp/pairing-code', { phone: '+18095551234' });
    const life = Date.parse(expiresAt) - new Date(Date.now()).getTime();
    expect(life).toBeGreaterThan(148_000);
    expect(life).toBeLessThanOrEqual(150_000);

    await call('post', '/api/whatsapp/reconnect');
    later += 5_000;
    expect(await status()).toMatchObject({ status: 'qr', pairing: null, qr: expect.any(String) });
  });
});
