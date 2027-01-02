import { describe, expect, it, vi } from 'vitest';
import { mockAdapter } from '@/api/mock/mockAdapter';
import { havanaDate } from '@/api/mock/mockDb';
import { buildMessages, previewTemplates } from '@/api/mock/mockMessages';
import { normalizeRound } from '@/api/normalizers';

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
  both: lines('{NOMBRE} apostaste a los dos lados contra {CONTRARIO}', '🟢 Ganas {gana}', '🔴 Pierdes {pierde}', '📊 Hoy vas {hoy}'),
};
const RD = Object.fromEntries(Object.entries(CUBA).map(([kind, text]) => [kind, `PELEA {pelea}\n${text}`]));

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
    const keys = (group) => data.fields.filter((field) => field.group === group).map((field) => field.key);
    expect(keys('Quién')).toEqual(['NOMBRE', 'nombre', 'CONTRARIO', 'contrario']);
    expect(keys('Esta pelea')).toEqual(['pelea', 'fecha', 'dia', 'region', 'lado_ganador', 'su_lado', 'moneda', 'cambio']);
    expect(keys('Dinero')).toEqual(['apostado', 'apostado_contrario', 'monto', 'cobra', 'gana', 'pierde', 'resultado']);
    expect(keys('Acumulados')).toEqual(['hoy', 'semana', 'lista_hoy', 'lista_semana', 'peleas_hoy', 'ganadas_hoy', 'perdidas_hoy']);
    const kinds = Object.fromEntries(data.fields.map((field) => [field.key, field.kinds.join()]));
    expect([kinds.NOMBRE, kinds.su_lado, kinds.monto, kinds.cobra, kinds.resultado]).toEqual(['win,loss,both', 'win,loss', 'win,loss', 'win', 'both']);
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

  it('a los dos lados: un solo mensaje, con los contrarios en el orden de sus parejas', async () => {
    const [osnel, raidkel, zoe] = [await person('Osnel'), await person('Raidkel'), await person('Zoe')];
    const data = await preview(fight([bet(osnel, 'BLANCO', 10, 2), bet(zoe, 'AZUL', 10, 2), bet(osnel, 'AZUL', 20, 1), bet(raidkel, 'BLANCO', 20, 1)]));
    expect(captions(data)[0]).toBe('OSNEL apostaste a los dos lados contra RAIDKEL y ZOE\n🟢 Ganas $19 USD\n🔴 Pierdes $10 USD\n📊 Hoy vas $9 USD arriba 🟢');
    expect(data.messages[0].type).toBe('SWITCHED_BOTH');
    expect(data.messages).toHaveLength(3);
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
    const templatesOf = { win: '{nombre} {monto}\n{lista_hoy}', loss: '', both: '' };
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
    const text = (entries) => buildMessages(normalizeRound({ region: 'CUBA', currency: 'USD', winnerColor: 'BLANCO', entries }))[0].text;
    expect(text(many)).toBe('KOKI PIERDES $12 USD contra R1, R2, R3, R4, R5, R6, R7, R8, R9, R10 y 2 más ❌');
    expect(text([op('k', 'Koki', 'AZUL', null)])).toBe('KOKI PIERDES $1 USD contra OTRO APOSTADOR ❌');
  });
});

describe('modo demo: guardar y probar textos', () => {
  const EMPTY = 'El texto está vacío.';
  const CONTROL = 'El texto tiene caracteres que no se pueden enviar, como tabulaciones. Bórralos.';

  it('no guarda ninguno si alguno no vale, y dice cuáles y por qué con las palabras del servidor', async () => {
    const bad = [
      [{ win: '{NOMBRE} ganas' }, 'Cuando gana: Falta {monto}: es lo que gana o pierde.'],
      [{ loss: '{monto}' }, 'Cuando pierde: Falta el nombre: agrega {NOMBRE} o {nombre}.'],
      [{ both: '{NOMBRE} {gana}' }, 'Cuando apostó a los dos lados: Falta el resultado: agrega {resultado}, o {gana} y {pierde}.'],
      [{ win: `${CUBA.win} {Monto}` }, 'Cuando gana: El campo {Monto} no existe. Fíjate en las mayúsculas y minúsculas.'],
      [{ both: `${CUBA.both} {su_lado}` }, 'Cuando apostó a los dos lados: El campo {su_lado} no se puede usar en este texto.'],
      [{ win: '' }, `Cuando gana: ${EMPTY}`],
      [{ win: `{NOMBRE} {monto} ${'x'.repeat(600)}` }, 'Cuando gana: El texto pasa de 600 caracteres: acórtalo.'],
      [{ win: '{NOMBRE}\t{monto}' }, `Cuando gana: ${CONTROL}`],
      [{ win: '{NOMBRE}\u0085{monto}' }, `Cuando gana: ${CONTROL}`],
      [{ win: '{NOMBRE}\u009F{monto}' }, `Cuando gana: ${CONTROL}`],
      [{ win: '', both: '' }, `Cuando gana: ${EMPTY} Cuando apostó a los dos lados: ${EMPTY}`],
    ];
    for (const [change, message] of bad) {
      const error = await fails(put('CUBA', { ...CUBA, loss: '{nombre} cambiado {monto}', ...change }));
      expect(error).toEqual({ status: 400, code: 'VALIDATION_ERROR', message });
    }
    expect((await templates()).templates.CUBA).toEqual(CUBA);
    expect(await fails(put('MARTE', CUBA))).toMatchObject({ status: 400, message: 'region inválida: MARTE (esperado RD o CUBA)' });
    expect(await fails(put('CUBA', { ...CUBA, win: 5 }))).toMatchObject({
      status: 400,
      message: 'Cuerpo inválido: win: win es obligatorio y debe ser un texto',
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
    expect(data.errors).toEqual({ win: null, loss: null, both: null });
    const bad = await call('post', '/api/message-templates/preview', { region: 'CUBA', ...CUBA, win: '{NOMBRE}' });
    expect(bad.captions.win).toBeNull();
    expect(bad.errors.win).toContain('{monto}');
    expect(bad.captions.loss).toContain('OSNEL PIERDES');
  });
});

describe('modo demo: igual que el servidor', () => {
  it('ofrece los mismos campos, en el mismo orden y con los mismos nombres y ejemplos', async () => {
    const { fields } = await templates();
    const all = 'win,loss,both';
    expect(fields.map((item) => [item.key, item.group, item.label, item.example, item.kinds.join()])).toEqual([
      ['NOMBRE', 'Quién', 'Nombre en mayúsculas', 'OSNEL', all],
      ['nombre', 'Quién', 'Nombre', 'Osnel', all],
      ['CONTRARIO', 'Quién', 'Contrario en mayúsculas', 'RAIDKEL', all],
      ['contrario', 'Quién', 'Contrario', 'Raidkel', all],
      ['pelea', 'Esta pelea', 'Número de pelea', '25', all],
      ['fecha', 'Esta pelea', 'Fecha', '02/01/2027', all],
      ['dia', 'Esta pelea', 'Día de la semana', 'viernes', all],
      ['region', 'Esta pelea', 'Región', 'Cuba', all],
      ['lado_ganador', 'Esta pelea', 'Lado que ganó', 'Azul', all],
      ['su_lado', 'Esta pelea', 'Su lado', 'Azul', 'win,loss'],
      ['moneda', 'Esta pelea', 'Moneda', 'USD', all],
      ['cambio', 'Esta pelea', 'Tipo de cambio', '400', all],
      ['apostado', 'Dinero', 'Lo que apostó', '$20 USD', all],
      ['apostado_contrario', 'Dinero', 'Lo que apostó su contrario', '$20 USD', all],
      ['monto', 'Dinero', 'Lo que gana o pierde', '$19 USD', 'win,loss'],
      ['cobra', 'Dinero', 'Lo que cobra (su apuesta y la ganancia)', '$39 USD', 'win'],
      ['gana', 'Dinero', 'Lo que gana', '$19 USD', 'both'],
      ['pierde', 'Dinero', 'Lo que pierde', '$10 USD', 'both'],
      ['resultado', 'Dinero', 'Resultado de la pelea', '$9 USD arriba 🟢', 'both'],
      ['hoy', 'Acumulados', 'Acumulado de hoy', '$20 USD abajo 🔴', all],
      ['semana', 'Acumulados', 'Acumulado de la semana', '$20 USD arriba 🟢', all],
      ['lista_hoy', 'Acumulados', 'Lista de las peleas de hoy', 'PELEA 3 🟢 $19 USD contra RAIDKEL', all],
      ['lista_semana', 'Acumulados', 'Lista de los días de la semana', 'Lunes 28: $20 USD arriba 🟢', all],
      ['peleas_hoy', 'Acumulados', 'Cantidad de peleas de hoy', '3', all],
      ['ganadas_hoy', 'Acumulados', 'Peleas ganadas hoy', '2', all],
      ['perdidas_hoy', 'Acumulados', 'Peleas perdidas hoy', '1', all],
    ]);
  });

  it('la vista previa usa tres peleas del viernes y una del lunes', () => {
    const short = previewTemplates('CUBA', { win: '{NOMBRE} {monto} {peleas_hoy} {semana}', loss: '{NOMBRE}{monto}', both: '{NOMBRE}{resultado}' });
    expect(short.captions.win).toBe('OSNEL $19 USD 3 $39 USD arriba 🟢');

    const { captions: texts } = previewTemplates('CUBA', {
      win: '{NOMBRE}|{monto}|{cobra}|{hoy}\n{lista_hoy}\n{lista_semana}\n{peleas_hoy}/{ganadas_hoy}/{perdidas_hoy}',
      loss: '{NOMBRE}|{monto}|{hoy}|{semana}|{ganadas_hoy}/{perdidas_hoy}|{su_lado}',
      both: '{NOMBRE}|{resultado}|{hoy}|{semana}|{apostado}|{apostado_contrario}|{CONTRARIO}|{fecha}|{dia}|{cambio}',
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
    expect(texts.both).toBe('OSNEL|$9 USD arriba 🟢|$9 USD arriba 🟢|$29 USD arriba 🟢|$30 USD|$30 USD|RAIDKEL|01/01/2027|viernes|400');
  });

  it('una pelea en pesos contada en dólares convierte el neto, no cada parte', async () => {
    const [osnel, raidkel] = [await person('Osnel'), await person('Raidkel')];
    await put('CUBA', { ...CUBA, both: '{NOMBRE} {resultado} | {hoy}' });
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
    await put('CUBA', { ...CUBA, both: '{NOMBRE} otro {resultado}' }); // nadie apostó a los dos lados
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
    const region = await editPreview(round, { ...body, region: 'RD' });
    expect(region.previews[0].caption).toContain('RD NUEVO OSNEL $19 USD');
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
