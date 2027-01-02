import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import { MemoryRouter } from 'react-router-dom';
import axiosClient from '@/api/axiosClient';
import { settle, validateRoundBody } from '@/api/mock/mockEngine';
import { buildMessages, describeMessages } from '@/api/mock/mockMessages';
import { normalizeRound } from '@/api/normalizers';
import CreateRoundDialog from '@/components/rounds/CreateRoundDialog';
import { WhatsappProvider } from '@/context/WhatsappContext';
import { betLines } from '@/components/rounds/roundRows';
import { REGIONS } from '@/utils/regions';
import { phoneScreen, renderWithTheme, turningScreen } from './helpers';

/** «Nueva pelea» en el teléfono: tres pasos (Lista, Revisar, Enviar). Una prueba por regla (S3-S10). */

const people = ['Koki', 'Mario', 'Bao', 'Yuli', 'Nene', 'Chino', 'Kit', 'Leo'].map((name, i) => ({ id: name.toLowerCase(), name, phone: `+535351000${i}`, active: true }));
const [koki, mario, bao, yuli, nene, chino, kit, leo] = people;

const side = (person, amount) => ({ name: person.name, amount, bettor: person, suggestions: [] });
const stranger = (name, amount, suggestions = []) => ({ name, amount, bettor: null, suggestions });
const pair = (line, up, down) => ({ line, raw: `${up.name} ${up.amount} a ${down.amount} ${down.name}`, up, down });

const LIST = {
  winnerColor: 'AZUL',
  roosters: { up: 'Tecate', down: 'Carpintero' },
  pairs: [pair(2, side(koki, 20), side(mario, 16)), pair(3, side(bao, 50), side(yuli, 40))],
  issues: [],
};

let list;
let agenda;
let post;
let user;
let distribute;
let adjust; // cambia la liquidación del servidor simulado

const restoreScreen = [];
beforeEach(() => {
  restoreScreen.push(phoneScreen());
  Element.prototype.scrollIntoView = vi.fn(); // jsdom no lo tiene
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:foto');
  globalThis.URL.revokeObjectURL = vi.fn();
  user = userEvent.setup();
  list = LIST;
  agenda = [...people];
  distribute = [];
  adjust = (settlement) => settlement;
  vi.spyOn(axiosClient, 'get').mockImplementation(async () => ({ data: { bettors: agenda } }));
  post = vi.spyOn(axiosClient, 'post').mockImplementation(async (url, body) => {
    if (url.endsWith('/parse-list')) return { data: list };
    if (url.endsWith('/bettors')) return { data: { bettor: { id: 'nuevo', name: body.name, phone: body.phone, active: true } } };
    if (url.endsWith('/distribute')) return { data: await distribute.shift()() };
    const settlement = adjust(settle(validateRoundBody(body)));
    const messages = describeMessages(buildMessages(normalizeRound({ ...settlement, fightNumber: 1 })));
    return { data: { settlement, fightNumber: body.fightNumber ?? 1, fightDate: '2026-12-25', previewToken: 'token', messages } };
  });
});
afterEach(() => restoreScreen.pop()());

const open = (props) =>
  renderWithTheme(
    <MemoryRouter>
      <CreateRoundDialog open region={REGIONS.CUBA} onClose={() => {}} {...props} />
    </MemoryRouter>,
  );

const button = (name) => screen.getByRole('button', { name });
const queryButton = (name) => screen.queryByRole('button', { name });
const heading = (name) => screen.getByRole('heading', { name });
const winners = () => within(screen.getByRole('radiogroup', { name: 'Quién ganó' })).getAllByRole('radio');
const winner = (name) => within(screen.getByRole('radiogroup', { name: 'Quién ganó' })).getByRole('radio', { name });
const sheet = (name) => within(screen.getByRole('dialog', { name }));
const previews = () => post.mock.calls.filter(([url]) => url.endsWith('/preview')).map(([, body]) => body);
const sent = () => post.mock.calls.filter(([url]) => url.endsWith('/distribute')).map(([, form, config]) => ({ form, key: config.headers['Idempotency-Key'] }));
const pickPhoto = () =>
  fireEvent.change(screen.getByLabelText('Archivo de la foto de arriba'), { target: { files: [new File(['x'], 'pelea.jpg', { type: 'image/jpeg', lastModified: 1 })] } });
const currency = (name) => within(screen.getByRole('group', { name: 'Moneda de la lista' })).getByRole('button', { name });
const pairButtons = () => screen.queryAllByRole('button', { name: /^Editar / });

async function readList(code = 'Pesos (CUP)') {
  await user.type(screen.getByRole('textbox', { name: /Pega el mensaje completo/ }), 'lista');
  await user.click(currency(code));
  await user.click(button('Leer la lista'));
  await screen.findByRole('heading', { name: '¿Quién ganó?' });
}
/** En pesos no hay pregunta de la moneda de los mensajes. */
async function calculate() {
  await readList();
  await user.click(button('Calcular'));
  await screen.findByRole('heading', { name: /Ganó/ });
}
const saved = (fightNumber = 1) => ({ replayed: false, queued: 4, round: { id: 'r1', fightNumber, region: 'CUBA', currency: 'CUP', winnerColor: 'AZUL', entries: [] } });

describe('S3 · paso 1, Lista', () => {
  it('ofrece la moneda, el texto, leer la lista y cargar a mano; no lee sin moneda', async () => {
    open();
    expect(screen.getByRole('list', { name: 'Pasos' }).querySelector('[aria-current="step"]').textContent).toBe('Lista');
    expect(currency('Dólares (USD)')).toBeTruthy();
    expect(button('Cargar las apuestas a mano')).toBeTruthy();
    expect(screen.queryByRole('radiogroup')).toBeNull();

    await user.type(screen.getByRole('textbox', { name: /Pega el mensaje completo/ }), 'lista');
    await user.click(button('Leer la lista'));
    expect(screen.getByText('Elige la moneda')).toBeTruthy();
    expect(post).not.toHaveBeenCalled();

    await user.click(currency('Dólares (USD)'));
    await user.click(button('Leer la lista'));
    await waitFor(() => expect(document.activeElement).toBe(heading('¿Quién ganó?')));
  });

  it('volver de Revisar no pierde la lista ni vuelve a leerla sin pedirlo', async () => {
    open();
    await readList();
    await user.click(winner(/Carpintero/));
    await user.click(button('Volver al paso anterior'));
    expect(screen.getByRole('textbox', { name: /Pega el mensaje completo/ }).value).toBe('lista');
    await user.click(button('Revisar'));
    expect(winner(/Carpintero/).getAttribute('aria-checked')).toBe('true');
    expect(post.mock.calls.filter(([url]) => url.endsWith('/parse-list'))).toHaveLength(1);
  });
});

describe('S4 · quién ganó', () => {
  it('son dos tarjetas con lado, gallo, apuestas y total; tocar la otra no mueve a nadie', async () => {
    open();
    await readList('Pesos (CUP)');
    expect(winners()).toHaveLength(2);
    const up = winner(/Tecate/);
    expect(up.textContent).toContain('Azul Arriba');
    expect(up.textContent).toContain('2 apuestas');
    expect(up.textContent).toContain('70,000.00 CUP');
    expect(up.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('La lista dice que ganó Tecate. Si está mal, toca el otro.')).toBeTruthy();

    await user.click(button('Calcular'));
    await screen.findByRole('heading', { name: /Ganó/ });
    await user.click(button('Volver al paso anterior'));
    await user.click(winner(/Carpintero/));
    expect(screen.getByText('Lo elegiste tú. Vale para todas las apuestas.')).toBeTruthy();
    await user.click(button('Calcular'));
    await waitFor(() => expect(previews()).toHaveLength(2));
    const [before, after] = previews();
    expect([before.winnerColor, after.winnerColor]).toEqual(['AZUL', 'BLANCO']);
    expect(after.entries).toEqual(before.entries);
  });

  it('las flechas mueven la elección, como en un grupo de opciones', async () => {
    open();
    await readList();
    winner(/Tecate/).focus();
    await user.keyboard('{ArrowRight}');
    expect(winner(/Carpintero/).getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(winner(/Carpintero/));
  });

  it('si la lista no dice quién ganó, no marca ninguno', async () => {
    list = { ...LIST, winnerColor: null };
    open();
    await readList();
    expect(winners().map((radio) => radio.getAttribute('aria-checked'))).toEqual(['false', 'false']);
    expect(screen.getByText('La lista no dice quién ganó.')).toBeTruthy();
    expect(screen.getByText('Falta elegir quién ganó')).toBeTruthy();
  });
});

describe('S5 · un renglón por pareja', () => {
  it('se toca para corregirla en una hoja con todo lo de la fila', async () => {
    open();
    await readList('Dólares (USD)');
    expect(pairButtons()).toHaveLength(2);
    await user.click(button('Editar Koki 20 contra Mario 16'));
    const dialog = sheet('Corregir apuesta');
    const first = within(dialog.getByRole('group', { name: 'Apostador 1' }));
    expect(dialog.getByRole('group', { name: 'Apostador 2' })).toBeTruthy();
    expect(first.getByRole('combobox', { name: /Apostador/ }).value).toBe('Koki');
    expect(first.getByRole('group', { name: 'Lado apostado' })).toBeTruthy();
    expect(first.getByRole('combobox', { name: /Moneda del monto/ })).toBeTruthy();
    expect(first.getByRole('button', { name: 'Quitar apostador 1 y su contrario' })).toBeTruthy();
    await user.clear(first.getByRole('textbox', { name: 'Monto' }));
    await user.type(first.getByRole('textbox', { name: 'Monto' }), '25');
    await user.click(dialog.getByRole('button', { name: 'Listo' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Corregir apuesta' })).toBeNull());
    expect(button('Editar Koki 25 contra Mario 16')).toBeTruthy();

    await user.click(button('Editar Bao 50 contra Yuli 40'));
    await user.click(sheet('Corregir apuesta').getByRole('button', { name: 'Quitar esta pareja' }));
    await waitFor(() => expect(pairButtons()).toHaveLength(1));
  });

  it('las filas cargadas a mano van de a dos, y también se ven y se editan', async () => {
    open();
    await user.click(button('Cargar las apuestas a mano'));
    expect(pairButtons()).toHaveLength(1);
    await user.click(pairButtons()[0]);
    const dialog = sheet('Corregir apuesta');
    const first = within(dialog.getByRole('group', { name: 'Apostador 1' }));
    await user.type(first.getByRole('combobox', { name: /Apostador/ }), 'koki');
    await user.type(first.getByRole('textbox', { name: 'Monto' }), '10');
    await user.click(dialog.getByRole('button', { name: 'Listo' }));
    await waitFor(() => expect(button('Editar Koki 10 contra apuesta 2, sin datos')).toBeTruthy());

    await user.click(button('Agregar apuesta'));
    expect(sheet('Corregir apuesta').getByRole('group', { name: 'Apostador 3' })).toBeTruthy();
    expect(sheet('Corregir apuesta').getByRole('group', { name: 'Apostador 4' })).toBeTruthy();
  });
});

describe('S6 · lo que falta resolver', () => {
  it('un contacto que no está se resuelve una vez, ofreciendo primero los parecidos', async () => {
    const typo = () => stranger('Coki', 10, [koki]);
    list = { winnerColor: 'AZUL', issues: [], pairs: [pair(1, typo(), side(mario, 5)), pair(2, typo(), side(bao, 5))] };
    open();
    await readList();
    expect(heading('Falta resolver 1 cosa')).toBeTruthy();
    expect(screen.getByText('En 2 apuestas')).toBeTruthy();
    expect(screen.getAllByText('No está en la agenda').length).toBeGreaterThan(0);

    await user.click(button('Agregar a Coki'));
    const dialog = sheet('Coki');
    const buttons = dialog.getAllByRole('button').map((item) => item.textContent);
    expect(buttons.findIndex((text) => text.includes('Koki'))).toBeLessThan(buttons.findIndex((text) => text.includes('Agregar a «Coki»')));
    await user.click(dialog.getByRole('button', { name: /^Koki/ }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: /Falta resolver/ })).toBeNull());
    expect(button('Editar Koki 10 contra Bao 5')).toBeTruthy();
  });

  it('sin parecidos, se agrega a la agenda y queda resuelto en todas sus apuestas', async () => {
    list = { winnerColor: 'AZUL', issues: [], pairs: [pair(1, stranger('Yordan', 10), side(mario, 5)), pair(2, stranger('Yordan', 10), side(bao, 5))] };
    open();
    await readList();
    await user.click(button('Agregar a Yordan'));
    await user.click(sheet('Yordan').getByRole('button', { name: 'Agregar a «Yordan»' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Agregar apostador' }));
    await user.type(dialog.getByLabelText('Teléfono WhatsApp'), '53510009');
    await user.click(dialog.getByRole('button', { name: 'Agregar' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: /Falta resolver/ })).toBeNull());
    await user.click(await screen.findByRole('button', { name: 'Calcular' }));
    await waitFor(() => expect(previews()).toHaveLength(1));
    expect(previews()[0].entries.map((entry) => entry.bettorId)).toEqual(['nuevo', 'mario', 'nuevo', 'bao']);
  });

  it('una línea sin entender se descarta con confirmación', async () => {
    list = { ...LIST, issues: [{ line: 9, raw: 'Kit 10 16 Osmani', reason: 'unreadable' }] };
    open();
    await readList();
    expect(heading('Falta resolver 1 cosa')).toBeTruthy();
    expect(screen.getByText('Línea 9: no se entendió')).toBeTruthy();
    await user.click(button('Descartar la línea 9'));
    await user.click(sheet('¿Descartar la línea 9?').getByRole('button', { name: 'No, volver' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '¿Descartar la línea 9?' })).toBeNull());
    expect(heading('Falta resolver 1 cosa')).toBeTruthy();
    await user.click(button('Descartar la línea 9'));
    await user.click(sheet('¿Descartar la línea 9?').getByRole('button', { name: 'Sí, descartar' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: /Falta resolver/ })).toBeNull());
  });

  it('o se corrige: queda como pareja en blanco, con lo que decía a la vista', async () => {
    list = { ...LIST, issues: [{ line: 9, raw: 'Kit 10 16 Osmani', reason: 'unreadable' }] };
    open();
    await readList();
    await user.click(button('Corregir la línea 9'));
    const dialog = sheet('Corregir apuesta');
    expect(dialog.getByText('Decía: «Kit 10 16 Osmani»')).toBeTruthy();
    expect(dialog.getAllByRole('group', { name: /^Apostador \d+$/ })).toHaveLength(2);
  });
});

describe('S7 · el pie dice lo que falta', () => {
  it('pendientes, luego ganador, luego calcular', async () => {
    list = { winnerColor: null, issues: [], pairs: [pair(1, stranger('Coki', 10, [koki]), side(mario, 5))] };
    open();
    await readList();
    await user.click(button('Resolver 1 pendiente'));
    expect(document.activeElement.textContent).toContain('Falta resolver 1 cosa');
    expect(previews()).toHaveLength(0);

    await user.click(button('Agregar a Coki'));
    await user.click(sheet('Coki').getByRole('button', { name: /^Koki/ }));
    await user.click(await screen.findByRole('button', { name: 'Elegir quién ganó' }));
    await user.click(sheet('¿Quién ganó?').getByRole('radio', { name: /Azul Arriba/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '¿Quién ganó?' })).toBeNull());
    expect(screen.getByText('Ganó Azul Arriba', { selector: 'p' })).toBeTruthy();
    expect(button('Cambiar')).toBeTruthy();
    expect(button('Calcular')).toBeTruthy();
  });

  it('el cambio que falta cuenta como pendiente y lo sugiere', async () => {
    localStorage.setItem('dior.lastExchangeRate', '500');
    open();
    await readList('Dólares (USD)');
    await user.click(screen.getByRole('button', { name: /Editar Koki/ }));
    await user.click(sheet('Corregir apuesta').getAllByRole('combobox', { name: /Moneda del monto/ })[0]);
    await user.click(screen.getByRole('option', { name: 'CUP' }));
    await user.click(sheet('Corregir apuesta').getByRole('button', { name: 'Listo' }));
    const rate = await screen.findByRole('textbox', { name: /Cambio \(CUP por 1 USD\)/ });
    expect(rate.value).toBe('500');
    await user.clear(rate);
    expect(button('Resolver 1 pendiente')).toBeTruthy();
  });
});

describe('S8 · paso 3, Enviar', () => {
  const big = {
    winnerColor: 'AZUL',
    issues: [],
    pairs: [pair(1, side(koki, 20), side(mario, 16)), pair(2, side(bao, 50), side(yuli, 40)), pair(3, side(nene, 20), side(chino, 16)), pair(4, side(kit, 10), side(leo, 10))],
  };

  it('muestra el resultado y una persona por renglón, seis a la vista', async () => {
    list = big;
    open();
    await calculate();
    await waitFor(() => expect(document.activeElement).toBe(heading(/Ganó/)));
    for (const label of ['Apostado', 'Banco 5%', 'Ganan los ganadores']) expect(screen.getByText(label)).toBeTruthy();
    const rows = () => within(screen.getByRole('list', { name: 'Mensajes' })).getAllByRole('button');
    expect(rows()).toHaveLength(6);
    expect(heading('8 mensajes')).toBeTruthy();
    expect(rows()[0].textContent).toContain('Koki');
    expect(rows()[0].textContent).toContain('+15,200.00 CUP'); // 95 % de los 16,000 de Mario
    await user.click(button('Ver los 8'));
    expect(rows()).toHaveLength(8);

    await user.click(rows()[0]);
    const dialog = sheet('Mensaje para Koki');
    expect(dialog.getByTestId('whatsapp-bubble').textContent).toContain('KOKI GANAS 15,200 CUP contra MARIO ✅');
    await user.click(dialog.getByRole('button', { name: 'Listo' }));
  });

  it('avisa si se paga más de lo que entra, sin bloquear', async () => {
    adjust = (settlement) => ({ ...settlement, solvencyWarning: true, netMargin: -500 });
    open();
    await calculate();
    expect(screen.getByTestId('solvency-warning').textContent).toContain('500.00 CUP');
    pickPhoto();
    expect(button('Distribuir · 4 mensajes').disabled).toBe(false);
  });

  it('«N mensajes» no cuenta a quien no tiene un teléfono que sirva', async () => {
    agenda = [koki, { ...mario, phone: '123456789' }, bao, yuli];
    list = { ...LIST, pairs: [pair(2, side(koki, 20), side({ ...mario, phone: '123456789' }, 16)), LIST.pairs[1]] };
    open();
    await calculate();
    expect(heading('3 mensajes')).toBeTruthy();
    expect(screen.getByText('Su teléfono no sirve: no le llega')).toBeTruthy();
    expect(button('Agregar la foto')).toBeTruthy();
    pickPhoto();
    expect(button('Distribuir · 3 mensajes')).toBeTruthy();
  });

  it('volver a Revisar y calcular otra vez no pierde la foto', async () => {
    open();
    await calculate();
    pickPhoto();
    await user.click(button('Volver al paso anterior'));
    await user.click(button('Calcular'));
    await screen.findByRole('heading', { name: /Ganó/ });
    expect(button('Distribuir · 4 mensajes')).toBeTruthy();
    expect(screen.getByAltText('Foto de arriba')).toBeTruthy();
  });
});

describe('S9 · cambiar el ganador en Enviar', () => {
  it('vuelve a pedir el cálculo: no se puede distribuir con el resultado viejo', async () => {
    open();
    await calculate();
    pickPhoto();
    await user.click(button('Cambiar'));
    await user.click(sheet('¿Quién ganó?').getByRole('radio', { name: /Carpintero/ }));

    await waitFor(() => expect(heading('¿Quién ganó?')).toBeTruthy());
    expect(queryButton(/Distribuir/)).toBeNull();
    expect(screen.getByText('Cambiaste la pelea: vuelve a calcular.')).toBeTruthy();
    await user.click(button('Calcular'));
    await screen.findByRole('heading', { name: /Ganó Carpintero/ });
    expect(previews()[1].winnerColor).toBe('BLANCO');
    expect(screen.getByAltText('Foto de arriba')).toBeTruthy();
    expect(sent()).toHaveLength(0);
  });
});

describe('S10 · distribuir', () => {
  const distributeNow = async () => {
    open();
    await calculate();
    pickPhoto();
    await user.click(button('Distribuir · 4 mensajes'));
  };

  it('confirma, y sin saber de WhatsApp no afirma nada', async () => {
    const onDistributed = vi.fn();
    const onClose = vi.fn();
    distribute = [() => saved(7)];
    open({ onDistributed, onClose });
    await calculate();
    pickPhoto();
    await user.click(button('Distribuir · 4 mensajes'));
    await waitFor(() => expect(document.activeElement.textContent).toBe('Pelea 7 distribuida'));
    expect(screen.getByText(/Ganó Tecate · el banco suma/)).toBeTruthy();
    expect(screen.queryByText(/WhatsApp no está/)).toBeNull();

    await user.click(button('Cargar otra pelea'));
    expect(onDistributed).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('textbox', { name: /Pega el mensaje completo/ }).value).toBe('');
  });

  it('avisa al distribuir, sin esperar a que se salga de la confirmación, y esta sigue aunque el padre cierre', async () => {
    const onDistributed = vi.fn();
    distribute = [() => saved(7)];
    function Parent() {
      const [shown, setShown] = useState(true);
      const report = (outcome) => {
        onDistributed(outcome);
        setShown(false);
      };
      return <CreateRoundDialog open={shown} region={REGIONS.CUBA} onClose={() => setShown(false)} onDistributed={report} />;
    }
    renderWithTheme(
      <MemoryRouter>
        <Parent />
      </MemoryRouter>,
    );
    await calculate();
    pickPhoto();
    await user.click(button('Distribuir · 4 mensajes'));
    await screen.findByRole('heading', { name: 'Pelea 7 distribuida' });
    expect(onDistributed).toHaveBeenCalledTimes(1);
    expect(onDistributed.mock.calls[0][0].confirmed).toBe(true);

    await user.click(button('Cerrar'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onDistributed).toHaveBeenCalledTimes(1);
  });

  it('girar el teléfono después de distribuir no vuelve a ofrecer «Distribuir»', async () => {
    restoreScreen.pop()();
    const screenSize = turningScreen();
    restoreScreen.push(screenSize.restore);
    distribute = [() => saved(7), () => saved(8)];
    await distributeNow();
    await screen.findByRole('heading', { name: 'Pelea 7 distribuida' });

    screenSize.turn(false);
    expect(screen.getByRole('heading', { name: 'Pelea 7 distribuida' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Distribuir/ })).toBeNull();
    expect(screen.queryByTestId('results-preview')).toBeNull();
    expect(sent()).toHaveLength(1);
  });

  it('avisa si WhatsApp no está vinculado', async () => {
    const answer = axiosClient.get.getMockImplementation();
    axiosClient.get.mockImplementation(async (url) => (url.includes('/whatsapp/status') ? { data: { status: 'qr' } } : answer(url)));
    distribute = [() => saved()];
    renderWithTheme(
      <MemoryRouter>
        <WhatsappProvider>
          <CreateRoundDialog open region={REGIONS.CUBA} onClose={() => {}} />
        </WhatsappProvider>
      </MemoryRouter>,
    );
    await calculate();
    pickPhoto();
    await user.click(button('Distribuir · 4 mensajes'));
    expect(await screen.findByText('WhatsApp no está vinculado.')).toBeTruthy();
    expect(screen.getByText(/Los 4 mensajes esperan y salen solos cuando lo vincules/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Vincular WhatsApp' }).getAttribute('href')).toBe('/whatsapp');
  });

  it('un error del servidor no se cuenta como falta de respuesta', async () => {
    distribute = [
      () => {
        throw new AxiosError('boom', 'ERR_BAD_RESPONSE', {}, {}, { status: 500, data: { error: { code: 'INTERNAL', message: 'Falló el servidor.' } } });
      },
    ];
    await distributeNow();
    const alert = await screen.findByTestId('distribute-error');
    expect(alert.textContent).toContain('Toca «Reintentar»');
    expect(alert.textContent).not.toContain('No llegó respuesta');
    expect(button('Reintentar')).toBeTruthy();
  });

  it('si los mensajes cambiaron, no guarda nada y muestra los nuevos en Enviar', async () => {
    distribute = [
      () => {
        throw new AxiosError('cambió', 'ERR_BAD_REQUEST', {}, {}, { status: 409, data: { error: { code: 'PREVIEW_CHANGED', message: 'cambió' } } });
      },
    ];
    await distributeNow();
    await waitFor(() => expect(previews()).toHaveLength(2));
    expect((await screen.findByTestId('distribute-error')).textContent).toContain('No se guardó nada');
    expect(screen.getByAltText('Foto de arriba')).toBeTruthy();
    expect(button('Distribuir · 4 mensajes')).toBeTruthy();
  });

  it('reintentar usa la misma clave y no duplica', async () => {
    distribute = [
      () => {
        throw new AxiosError('Network Error', AxiosError.ERR_NETWORK);
      },
      () => saved(),
    ];
    await distributeNow();
    expect((await screen.findByTestId('distribute-error')).textContent).toContain('No se pudo confirmar la pelea');
    await user.click(button('Reintentar'));
    await screen.findByRole('heading', { name: 'Pelea 1 distribuida' });
    expect(sent()).toHaveLength(2);
    expect(sent()[1].key).toBe(sent()[0].key);
  });
});

describe('S11 · nada se pierde en el teléfono', () => {
  it('quitar un lado saca la pareja entera y no deja a nadie solo', async () => {
    open();
    await readList();
    expect(screen.getByRole('heading', { name: /^2 parejas/ })).toBeTruthy();
    await user.click(button('Editar Koki 20 contra Mario 16'));
    await user.click(sheet('Corregir apuesta').getByRole('button', { name: 'Quitar apostador 2 y su contrario' }));
    expect(await screen.findByRole('heading', { name: /^1 pareja/ })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Falta resolver/ })).toBeNull();
    expect(button('Editar Bao 50 contra Yuli 40')).toBeTruthy();
  });

  it('corregir un teléfono que no sirve pide calcular otra vez', async () => {
    agenda = [koki, { ...mario, phone: '123456789' }, bao, yuli];
    list = { ...LIST, pairs: [pair(2, side(koki, 20), side({ ...mario, phone: '123456789' }, 16)), LIST.pairs[1]] };
    vi.spyOn(axiosClient, 'patch').mockResolvedValue({ data: { bettor: mario } });
    open();
    await calculate();
    await user.click(button('Corregir teléfono de Mario'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Editar apostador' }));
    await user.clear(dialog.getByLabelText('Teléfono WhatsApp'));
    await user.type(dialog.getByLabelText('Teléfono WhatsApp'), '53510001');
    await user.click(dialog.getByRole('button', { name: 'Guardar cambios' }));
    await user.click(await screen.findByRole('button', { name: 'Calcular' }));
    await screen.findByRole('heading', { name: /Ganó/ });
    expect(previews()[1].entries[1].phone).toBe(mario.phone);
    expect(heading('4 mensajes')).toBeTruthy();
  });

  it('el número de pelea viaja y el borrador vuelve en Revisar', async () => {
    const view = open();
    await readList();
    await user.type(screen.getByLabelText('Pelea n.º'), '25');
    view.unmount();

    open();
    expect(screen.getByTestId('draft-restored')).toBeTruthy();
    expect(screen.getByLabelText('Pelea n.º').value).toBe('25');
    await user.click(button('Empezar de cero'));
    expect(screen.getByRole('textbox', { name: /Pega el mensaje completo/ }).value).toBe('');
  });

  it('las líneas repetidas avisan sin impedir calcular', async () => {
    const again = pair(5, side(koki, 20), side(mario, 16));
    list = { ...LIST, pairs: [LIST.pairs[0], again] };
    open();
    await readList();
    expect(screen.getByTestId('list-warnings').textContent).toContain('es igual a la línea 2');
    expect(button('Calcular')).toBeTruthy();
  });

  it('la moneda del mensaje de cada uno se cambia en Enviar', async () => {
    open();
    await readList('Dólares (USD)');
    await user.click(button('Calcular'));
    await user.click(within(await screen.findByRole('dialog', { name: '¿En qué moneda va el mensaje?' })).getByRole('button', { name: /En dólares/ }));
    await screen.findByRole('heading', { name: /Ganó/ });
    await user.click(button('En USD · Cambiar'));
    expect(sheet('Moneda de los mensajes').getByRole('group', { name: 'Moneda del mensaje de Koki' })).toBeTruthy();
  });

  it('las dos fotos se pueden invertir y quitar', async () => {
    globalThis.createImageBitmap = vi.fn(async () => ({ width: 10, height: 10, close: () => {} }));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect: () => {}, drawImage: () => {} });
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(new Blob(['x'])));
    URL.createObjectURL = vi.fn((file) => `blob:${file.name}`);
    open();
    await calculate();
    pickPhoto();
    fireEvent.change(screen.getByLabelText('Archivo de la foto de abajo'), { target: { files: [new File(['y'], 'otra.jpg', { type: 'image/jpeg', lastModified: 2 })] } });
    const joined = () => screen.getByAltText('Las dos fotos unidas').getAttribute('src');
    await waitFor(() => expect(joined()).toBe('blob:pelea.jpg+otra.jpg.jpg'));
    await user.click(button('Invertir'));
    await waitFor(() => expect(joined()).toBe('blob:otra.jpg+pelea.jpg.jpg'));
    await user.click(button('Quitar foto de arriba'));
    expect(screen.queryByAltText('Las dos fotos unidas')).toBeNull();
    expect(screen.getByAltText('Foto de abajo')).toBeTruthy();
    expect(button('Distribuir · 4 mensajes')).toBeTruthy();
    delete globalThis.createImageBitmap;
  });

  it('el número de pelea repetido se avisa en Enviar', async () => {
    const answer = post.getMockImplementation();
    post.mockImplementation(async (url, body) => {
      const reply = await answer(url, body);
      return url.endsWith('/preview') ? { data: { ...reply.data, fightNumberTaken: true } } : reply;
    });
    open();
    await calculate();
    expect(screen.getByTestId('fight-number-taken')).toBeTruthy();
  });

  it('la única pareja no se puede quitar: siempre hay alguien de cada lado', async () => {
    open();
    await user.click(button('Cargar las apuestas a mano'));
    await user.click(pairButtons()[0]);
    const dialog = sheet('Corregir apuesta');
    expect(dialog.getByRole('button', { name: 'Quitar apostador 2 y su contrario' }).disabled).toBe(true);
    expect(dialog.getByRole('button', { name: 'Quitar esta pareja' }).disabled).toBe(true);
    expect(screen.queryByText(/Nadie apostó por/)).toBeNull();
  });

  it('en la hoja del contacto se puede buscar en la agenda', async () => {
    list = { winnerColor: 'AZUL', issues: [], pairs: [pair(1, stranger('Yordan', 10), side(mario, 5))] };
    open();
    await readList();
    await user.click(button('Agregar a Yordan'));
    await user.type(sheet('Yordan').getByRole('combobox', { name: 'Buscar en la agenda' }), 'Ko');
    await user.click(await screen.findByRole('option', { name: /Koki/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Yordan' })).toBeNull());
    expect(button('Editar Koki 10 contra Mario 5')).toBeTruthy();
  });

  it('«Pegar» trae lo copiado', async () => {
    open();
    await navigator.clipboard.writeText('lo copiado');
    await user.click(button('Pegar'));
    await waitFor(() => expect(screen.getByRole('textbox', { name: /Pega el mensaje completo/ }).value).toBe('lo copiado'));
  });

  it('si el navegador no deja pegar, dice cómo hacerlo', async () => {
    open();
    vi.spyOn(navigator.clipboard, 'readText').mockRejectedValue(new Error('denied'));
    await user.click(button('Pegar'));
    expect((await screen.findByRole('alert')).textContent).toContain('mantén pulsado');
    expect(screen.getByRole('textbox', { name: /Pega el mensaje completo/ }).value).toBe('');
  });
});

describe('S13 · botones de 44 px en las preguntas', () => {
  const height = (element) => getComputedStyle(element).minHeight;
  const tall = (dialog, ...names) => {
    for (const name of names) expect(height(dialog.getByRole('button', { name }))).toBe('44px');
  };

  it('al descartar la pelea', async () => {
    open();
    await readList();
    await user.click(button('Volver al paso anterior'));
    await user.click(button('Cerrar'));
    tall(sheet('¿Cerrar y descartar la pelea?'), 'Descartar', 'Seguir cargando');
  });

  it('al agregar un apostador', async () => {
    list = { winnerColor: 'AZUL', issues: [], pairs: [pair(1, stranger('Yordan', 10), side(mario, 5))] };
    open();
    await readList();
    await user.click(button('Agregar a Yordan'));
    await user.click(sheet('Yordan').getByRole('button', { name: 'Agregar a «Yordan»' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Agregar apostador' }));
    tall(dialog, 'Cancelar', 'Agregar');
    expect(height(dialog.getByRole('combobox', { name: /País del teléfono/ }))).toBe('44px');
  });

  it('al preguntar la moneda de los mensajes', async () => {
    open();
    await readList('Dólares (USD)');
    await user.click(button('Calcular'));
    const question = within(await screen.findByRole('dialog', { name: '¿En qué moneda va el mensaje?' }));
    tall(question, 'Cancelar');
    await user.click(question.getByRole('button', { name: /En moneda nacional/ }));
    tall(question, 'Cancelar', 'Continuar');
    await user.type(question.getByRole('textbox', { name: /Cambio/ }), '400');
    await user.click(question.getByRole('button', { name: 'Continuar' }));
    await screen.findByRole('heading', { name: /Ganó/ });
    await user.click(button('En CUP · Cambiar'));
    tall(sheet('Moneda de los mensajes'), 'Cambiar');
  });
});

describe('S6 · alta desde la hoja del contacto', () => {
  it('«Agregar «nombre escrito»» abre el alta con ese nombre', async () => {
    list = { winnerColor: 'AZUL', issues: [], pairs: [pair(1, stranger('Yordan', 10), side(mario, 5))] };
    open();
    await readList();
    await user.click(button('Agregar a Yordan'));
    await user.type(sheet('Yordan').getByRole('combobox', { name: 'Buscar en la agenda' }), 'Yordan Perez');
    await user.click(await screen.findByRole('option', { name: 'Agregar «Yordan Perez»' }));
    expect(within(screen.getByRole('dialog', { name: 'Agregar apostador' })).getByRole('textbox', { name: /Nombre/ }).value).toBe('Yordan Perez');
  });
});

describe('S13 · lectores de pantalla', () => {
  it('cada apuesta dice de qué lado está cada persona', async () => {
    open();
    await readList();
    const [first] = pairButtons();
    expect(document.getElementById(first.getAttribute('aria-describedby')).textContent).toMatch(/: Azul Arriba\. .*: Blanco Abajo/);
  });
});

describe('S7 · fotos que no se pudieron unir', () => {
  it('no pide una foto que ya está ni abre el selector: dice que hay que cambiar o quitar una', async () => {
    open();
    await calculate();
    pickPhoto(); // en las pruebas no hay cómo leer la imagen: unir dos falla
    fireEvent.change(screen.getByLabelText('Archivo de la foto de abajo'), { target: { files: [new File(['y'], 'abajo.jpg', { type: 'image/jpeg' })] } });
    const review = await screen.findByRole('button', { name: 'Revisar las fotos' });
    expect(screen.getByText('No se pudieron unir las fotos: cambia o quita una')).toBeTruthy();

    const picker = vi.spyOn(screen.getByLabelText('Archivo de la foto de arriba'), 'click');
    await user.click(review);
    expect(picker).not.toHaveBeenCalled();
    expect(sent()).toHaveLength(0);
  });
});

describe('S5 · renglones', () => {
  it('ninguna apuesta se pierde ni se repite, aunque la pareja quede del mismo lado, sola o mezclada', () => {
    const row = (id, sideKey, pairId) => ({ id, side: sideKey, pair: pairId });
    const rows = [row(1, 'AZUL', 1), row(2, 'BLANCO', 1), row(3, 'AZUL', 2), row(4, 'AZUL', 2), row(5, 'BLANCO', 3), row(6, 'BLANCO', 5), row(7, 'BLANCO', 4), row(8, 'AZUL', 4)];
    expect(betLines(rows).map((line) => line.rows.map((item) => item?.id ?? null))).toEqual([[1, 2], [3, null], [4, null], [null, 5], [null, 6], [8, 7]]);
  });
});

describe('S10 · reintento de una pelea que ya se había guardado', () => {
  it('pregunta si es la misma y confirma con lo que quedó guardado, no con lo de la pantalla', async () => {
    const stored = { id: 'r1', fightNumber: 7, region: 'CUBA', currency: 'CUP', winnerColor: 'BLANCO', bankProfit: 1234, totalMoved: 5000, entries: [{ id: 'e1', bettorId: 'kit', bettorName: 'Kit', phone: kit.phone, selectedColor: 'BLANCO', amountBet: 5000, status: 'WON' }] };
    distribute = [() => ({ replayed: true, queued: 0, round: stored })];
    open();
    await calculate();
    pickPhoto();
    await user.click(button('Distribuir · 4 mensajes'));
    await screen.findByTestId('already-saved');
    await user.click(button('Es la misma'));
    await screen.findByRole('heading', { name: 'Pelea 7 distribuida' });
    expect(screen.getByText(/Ganó Carpintero · el banco suma 1,234\.00 CUP/)).toBeTruthy();
  });
});

describe('S2 · el teléfono acostado', () => {
  it('usa la vista del teléfono: de ancho pasa, pero no tiene alto para la de computadora', () => {
    restoreScreen.pop()();
    const before = window.matchMedia;
    const matches = (query) => query.split(',').some((part) => [...part.matchAll(/(max|min)-(width|height):\s*([\d.]+)px/g)].every(([, limit, axis, px]) => (limit === 'max' ? { width: 844, height: 390 }[axis] <= Number(px) : { width: 844, height: 390 }[axis] >= Number(px))));
    window.matchMedia = (query) => ({ matches: matches(query), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} });
    restoreScreen.push(() => {
      window.matchMedia = before;
    });
    open();
    expect(screen.getByRole('list', { name: 'Pasos' })).toBeTruthy();
    expect(button('Leer la lista')).toBeTruthy();
  });
});
