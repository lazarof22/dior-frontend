import { describe, expect, it } from 'vitest';
import { mockAdapter } from '@/api/mock/mockAdapter';
import { havanaDate } from '@/api/mock/mockDb';
import { buildMessages } from '@/api/mock/mockMessages';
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
  it('no guarda ninguno si alguno no vale, y dice cuál y por qué', async () => {
    const bad = [
      [{ ...CUBA, win: '{NOMBRE} ganas' }, /Cuando gana: .*\{monto\}/],
      [{ ...CUBA, loss: '{monto}' }, /Cuando pierde: .*\{NOMBRE\}/],
      [{ ...CUBA, both: '{NOMBRE} {gana}' }, /dos lados: .*\{resultado\}/],
      [{ ...CUBA, win: `${CUBA.win} {Monto}` }, /\{Monto\}/],
      [{ ...CUBA, both: `${CUBA.both} {su_lado}` }, /\{su_lado\}/],
      [{ ...CUBA, win: '' }, /Cuando gana/],
      [{ ...CUBA, win: `{NOMBRE} {monto} ${'x'.repeat(600)}` }, /600/],
      [{ ...CUBA, win: '{NOMBRE}\t{monto}' }, /Cuando gana/],
    ];
    for (const [texts, message] of bad) {
      const error = await fails(put('CUBA', { ...texts, loss: texts.loss === CUBA.loss ? '{nombre} cambiado {monto}' : texts.loss }));
      expect(error).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
      expect(error.message).toMatch(message);
    }
    expect((await templates()).templates.CUBA).toEqual(CUBA);
    expect(await fails(put('MARTE', CUBA))).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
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
});
