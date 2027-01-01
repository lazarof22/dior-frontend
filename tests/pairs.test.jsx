import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import axiosClient from '@/api/axiosClient';
import { mockAdapter } from '@/api/mock/mockAdapter';
import { parseList } from '@/api/mock/mockBettors';
import { getRounds, summarizeBank } from '@/api/mock/mockDb';
import { settle, validateRoundBody } from '@/api/mock/mockEngine';
import { buildMessages, describeMessages } from '@/api/mock/mockMessages';
import { normalizeRound } from '@/api/normalizers';
import CreateRoundDialog from '@/components/rounds/CreateRoundDialog';
import CreateRoundPanel from '@/components/rounds/CreateRoundPanel';
import HistoryTable from '@/components/rounds/HistoryTable';
import ResultsPreview from '@/components/rounds/ResultsPreview';
import RoundForm from '@/components/rounds/RoundForm';
import { BankProvider } from '@/context/BankContext';
import { NotificationsProvider } from '@/context/NotificationsContext';
import EditRoundPage from '@/pages/EditRoundPage';
import { saveDraft } from '@/utils/fightDraft';
import { REGIONS } from '@/utils/regions';
import { phoneScreen, renderWithTheme } from './helpers';

/** Las apuestas van de a dos y el ganador gana el 95 % de lo que apostó su contrario (S1-S5, S8-S10). */

/** Segunda lista real del cliente (2026-12-28). */
const CLIENT_LIST_ROOSTERS = `Tecate.       Carpintero
Raidkel 18 a 20 Osnel Matatán
Nene 18 a 20 Chino
Nene 18 a 20 Chino
Erik Janoy 18 a 20 Yordano
Nene 18 a 20 Víctor Elío
Nalsori 18 a 20 Víctor Elío
Jorge L Herradura 45 a 50 Yeniel
Kit 10 Osmani Cuba
Ediosvel 8 a 10 Yordan Peraza
Raidel JC 10 Chino
Nene 18 a 20 Yordan Peraza
Stailer 20 Chino
Erik Janoy 40 a 50 Yordan Peraza
Kit 16 a 20 Yordan Peraza
Stailer 18 a 20 Jorge Luis
Raidel JC 10 Luis A Cuba
Luisito 9 a 10 Yordano
G`;

const people = ['Koki', 'Mario', 'Bao', 'Yuli'].map((name, i) => ({ id: name.toLowerCase(), name, phone: `+535351000${i}`, active: true }));
const [koki, mario, bao, yuli] = people;
const side = (person, amount) => ({ name: person.name, amount, bettor: person, suggestions: [] });
const pair = (line, up, down) => ({ line, raw: `${up.name} ${up.amount} a ${down.amount} ${down.name}`, up, down });
const LIST = { winnerColor: 'AZUL', pairs: [pair(1, side(koki, 18), side(mario, 20)), pair(2, side(bao, 50), side(yuli, 40))], issues: [] };

const bet = (name, selectedColor, amountBet, pairNumber, extra = {}) => ({
  bettorName: name,
  phone: '53510000',
  selectedColor,
  amountBet,
  ...(pairNumber === undefined ? {} : { pair: pairNumber }),
  ...extra,
});
const body = (entries, winnerColor = 'AZUL') => ({ region: 'CUBA', currency: 'USD', winnerColor, entries });
const liquidate = (entries, winnerColor) => settle(validateRoundBody(body(entries, winnerColor)));

let list;
let post;
let user;
beforeEach(() => {
  list = LIST;
  user = userEvent.setup();
  Element.prototype.scrollIntoView = vi.fn(); // jsdom no lo tiene
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:foto');
  globalThis.URL.revokeObjectURL = vi.fn();
  vi.spyOn(axiosClient, 'get').mockImplementation(async () => ({ data: { bettors: people } }));
  post = vi.spyOn(axiosClient, 'post').mockImplementation(async (url, sent) => {
    if (url.endsWith('/parse-list')) return { data: list };
    const settlement = settle(validateRoundBody(sent));
    const messages = describeMessages(buildMessages(normalizeRound({ ...settlement, fightNumber: 1 })));
    return { data: { settlement, fightNumber: 1, fightDate: '2026-12-25', previewToken: 'token', messages } };
  });
});

const button = (name) => screen.getByRole('button', { name });
const queryButton = (name) => screen.queryByRole('button', { name });
const row = (index) => within(screen.getByRole('group', { name: `Apostador ${index}` }));
const rowCount = () => screen.queryAllByRole('group', { name: /^Apostador \d+$/ }).length;
const pairGroup = (index) => within(screen.getByRole('group', { name: `Pareja ${index}` }));
const amountOf = (index) => row(index).getByRole('textbox', { name: 'Monto' });
const sideOf = (index) => row(index).getByRole('button', { pressed: true, name: /Arriba|Abajo/ }).getAttribute('value');
const pick = (index, name) => user.click(row(index).getByRole('button', { name }));
const previews = () => post.mock.calls.filter(([url]) => url.endsWith('/preview')).map(([, sent]) => sent);
const calculate = () => user.click(button('Realizar Cálculos'));

const saved = (name, sideKey, amount, extra = {}) => ({ name, phone: '53512345', amount, side: sideKey, currency: 'USD', ...extra });
const form = (rows, props = {}) => {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  renderWithTheme(<RoundForm region={REGIONS.CUBA} onSubmit={onSubmit} initial={{ winner: 'AZUL', rows }} {...props} />);
  return onSubmit;
};
const pairsSent = (onSubmit) => onSubmit.mock.calls.at(-1)[0].bettors.map((item) => [item.name, item.side, item.pair]);

async function paste() {
  const view = renderWithTheme(<CreateRoundPanel region={REGIONS.CUBA} />);
  await user.type(screen.getByLabelText('Lista de WhatsApp'), 'lista');
  await user.click(within(screen.getByRole('group', { name: 'Moneda de la lista' })).getByRole('button', { name: 'CUP' }));
  await user.click(button('Leer lista'));
  await screen.findByText(/^Línea 1:/);
  return view;
}

describe('S8 · las apuestas van de a dos', () => {
  it('el formulario empieza con una pareja, una de cada lado', () => {
    renderWithTheme(<RoundForm region={REGIONS.CUBA} onSubmit={vi.fn()} />);
    expect(rowCount()).toBe(2);
    expect(pairGroup(1).getAllByRole('group', { name: /^Apostador \d+$/ })).toHaveLength(2);
    expect([sideOf(1), sideOf(2)]).toEqual(['AZUL', 'BLANCO']);
    expect(screen.queryByRole('group', { name: 'Pareja 2' })).toBeNull();
    expect(screen.queryByText('Falta su contrario')).toBeNull();
    // Con una sola pareja no hay qué quitar
    expect(button('Quitar apostador 1 y su contrario').disabled).toBe(true);
    expect(button('Quitar apostador 2 y su contrario').disabled).toBe(true);
  });

  it('«Agregar apuesta» agrega una pareja y quitar saca la pareja entera', async () => {
    renderWithTheme(<RoundForm region={REGIONS.CUBA} onSubmit={vi.fn()} />);
    await user.type(amountOf(1), '18');
    await user.click(button('Agregar apuesta'));
    expect(rowCount()).toBe(4);
    expect(pairGroup(2).getAllByRole('group', { name: /^Apostador \d+$/ })).toHaveLength(2);
    expect([sideOf(3), sideOf(4)]).toEqual(['AZUL', 'BLANCO']);

    await user.click(button('Quitar apostador 4 y su contrario'));
    expect(rowCount()).toBe(2);
    expect(amountOf(1).value).toBe('18');
  });

  it('cambiar de lado a uno cambia al otro', async () => {
    renderWithTheme(<RoundForm region={REGIONS.CUBA} onSubmit={vi.fn()} />);
    await pick(1, 'Blanco Abajo');
    expect([sideOf(1), sideOf(2)]).toEqual(['BLANCO', 'AZUL']);
    await pick(2, 'Blanco Abajo');
    expect([sideOf(1), sideOf(2)]).toEqual(['AZUL', 'BLANCO']);
  });

  it('a quien quedó solo le falta su contrario: no se calcula hasta agregarlo', async () => {
    const onSubmit = form([saved('Ana', 'AZUL', '20', { pair: 1 }), saved('Beto', 'BLANCO', '10', { pair: 1 }), saved('Carla', 'AZUL', '5', { pair: 2 })]);
    expect(row(3).getByText('Falta su contrario')).toBeTruthy();
    await calculate();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(document.activeElement.textContent).toContain('Falta su contrario');

    await user.click(row(3).getByRole('button', { name: 'Agregar su contrario' }));
    expect(screen.queryByText('Falta su contrario')).toBeNull();
    expect(sideOf(4)).toBe('BLANCO');
    await user.type(row(4).getByLabelText(/Nombre/), 'Dani');
    await user.type(row(4).getByLabelText('Teléfono WhatsApp'), '53512346');
    await user.type(amountOf(4), '4');
    await calculate();
    expect(pairsSent(onSubmit)).toEqual([['Ana', 'AZUL', 1], ['Beto', 'BLANCO', 1], ['Carla', 'AZUL', 2], ['Dani', 'BLANCO', 2]]);
  });

  it('cada línea de la lista es una pareja; dos líneas iguales son dos, y editar no las desarma', async () => {
    list = { ...LIST, pairs: [LIST.pairs[0], { ...LIST.pairs[0], line: 2 }] };
    await paste();
    await user.clear(amountOf(3));
    await user.type(amountOf(3), '30');
    await user.clear(row(4).getByRole('combobox', { name: /Apostador/ }));
    await user.type(row(4).getByRole('combobox', { name: /Apostador/ }), 'bao');
    await pick(1, 'Blanco Abajo');
    await user.click(row(2).getByRole('combobox', { name: /Moneda del monto/ }));
    await user.click(await screen.findByRole('option', { name: 'USD' }));
    await user.type(screen.getByLabelText(/Cambio \(CUP por 1 USD\)/), '400');

    cleanup(); // Atrás, F5 o sesión vencida: el borrador conserva las parejas
    renderWithTheme(<CreateRoundPanel region={REGIONS.CUBA} />);
    expect(pairGroup(2).getAllByRole('group', { name: /^Apostador \d+$/ })).toHaveLength(2);
    await waitFor(() => expect(row(4).getByRole('combobox', { name: /Apostador/ }).value).toBe('Bao'));
    await calculate();
    await waitFor(() => expect(previews()).toHaveLength(1));
    expect(previews()[0].entries.map((e) => [e.bettorName, e.selectedColor, e.pair])).toEqual([
      ['Koki', 'BLANCO', 1],
      ['Mario', 'AZUL', 1],
      ['Koki', 'AZUL', 2],
      ['Bao', 'BLANCO', 2],
    ]);
  });

  it('un borrador de la versión anterior no se pierde: junta por línea y, sin línea, las vecinas', async () => {
    const old = (id, bettor, sideKey, amount, source) => ({ id, name: bettor.name, bettor, amount, currency: 'CUP', side: sideKey, manual: false, phone: { country: null, number: '' }, ...(source ? { source } : {}) });
    saveDraft('CUBA', {
      rows: [old(1, koki, 'AZUL', '1', 'Línea 1: a'), old(2, mario, 'BLANCO', '2', 'Línea 1: a'), old(3, bao, 'AZUL', '3'), old(4, yuli, 'BLANCO', '4'), old(5, koki, 'BLANCO', '5')],
      winner: 'AZUL',
      chosenCurrency: 'CUP',
      rate: '',
      fightNumber: '',
      issues: [],
      winnerFromList: false,
      listBox: { text: '', currency: null, read: null, open: false },
      listCorrected: false,
    });
    renderWithTheme(<CreateRoundPanel region={REGIONS.CUBA} />);
    expect([1, 2, 3, 4, 5].map((index) => amountOf(index).value)).toEqual(['1', '2', '3', '4', '5']);
    expect(screen.getByText('Línea 1: a')).toBeTruthy();
    expect(screen.getAllByRole('group', { name: /^Pareja \d+$/ })).toHaveLength(3);
    expect(row(5).getByText('Falta su contrario')).toBeTruthy();
    expect(screen.getAllByText('Falta su contrario')).toHaveLength(1);
  });

  it('«Cargar a mano» una línea sin entender crea una pareja', async () => {
    list = { ...LIST, pairs: [LIST.pairs[0]], issues: [{ line: 5, raw: 'Bao veinte Yuli', reason: 'unreadable' }] };
    await paste();
    await user.click(button('Cargar a mano'));
    expect(pairGroup(2).getAllByRole('group', { name: /^Apostador \d+$/ })).toHaveLength(2);
    for (const [index, name, amount] of [[3, 'bao', '20'], [4, 'yuli', '18']]) {
      await user.type(row(index).getByRole('combobox', { name: /Apostador/ }), name);
      await user.type(amountOf(index), amount);
    }
    await calculate();
    await waitFor(() => expect(previews()).toHaveLength(1));
    expect(previews()[0].entries.map((e) => e.pair)).toEqual([1, 1, 2, 2]);
  });
});

describe('S9 · rondas guardadas antes de las parejas', () => {
  it('junta de a dos las vecinas de lados opuestos y señala lo que queda suelto', async () => {
    const onSubmit = form([saved('Ana', 'AZUL', '20'), saved('Beto', 'BLANCO', '10'), saved('Carla', 'AZUL', '5'), saved('Dani', 'AZUL', '6'), saved('Eva', 'BLANCO', '7')]);
    expect(screen.getAllByRole('group', { name: /^Pareja \d+$/ })).toHaveLength(3);
    expect(row(3).getByText('Falta su contrario')).toBeTruthy();
    expect(screen.getAllByText('Falta su contrario')).toHaveLength(1);
    await calculate();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(button('Quitar apostador 3'));
    await calculate();
    expect(pairsSent(onSubmit)).toEqual([['Ana', 'AZUL', 1], ['Beto', 'BLANCO', 1], ['Dani', 'AZUL', 2], ['Eva', 'BLANCO', 2]]);
  });

  it('las parejas guardadas se respetan, aunque no vengan seguidas', async () => {
    const onSubmit = form([
      saved('Ana', 'AZUL', '20', { pair: 2 }),
      saved('Beto', 'AZUL', '10', { pair: 1 }),
      saved('Carla', 'BLANCO', '5', { pair: 1 }),
      saved('Dani', 'BLANCO', '6', { pair: 2 }),
    ]);
    await calculate();
    expect(pairsSent(onSubmit)).toEqual([['Ana', 'AZUL', 1], ['Dani', 'BLANCO', 1], ['Beto', 'AZUL', 2], ['Carla', 'BLANCO', 2]]);
  });

  const NOTICE = 'Esta pelea se guardó sin parejas: revisa contra quién va cada apuesta antes de guardar.';
  /** La pantalla «Editar» con una ronda guardada de esas jugadas ([apostador, lado, pareja]). */
  function edit(bets) {
    const entry = ([bettor, selectedColor, pairNumber]) => ({ id: bettor.id, bettorId: bettor.id, bettorName: bettor.name, phone: bettor.phone, selectedColor, rawAmount: 20, amountBet: 20, amountCurrency: 'USD', ...(pairNumber ? { pair: pairNumber } : {}), status: selectedColor === 'AZUL' ? 'WON' : 'LOST' });
    const round = { id: 'r1', region: 'CUBA', currency: 'USD', winnerColor: 'AZUL', fightNumber: 8, fightDate: '2026-12-25', revision: 1, photoUrl: 'https://x/f.jpg', entries: bets.map(entry) };
    axiosClient.get.mockImplementation(async (url) => ({ data: url.includes('history') ? { rounds: [round], pagination: { total: 1 } } : { bettors: people } }));
    post.mockImplementation(async (_url, sent) => ({ data: { settlement: settle(validateRoundBody(sent)), revision: 1, bank: {}, messages: { resend: [], unchanged: 4, removed: [] }, previews: [], previewToken: 't' } }));
    renderWithTheme(
      <MemoryRouter initialEntries={['/rondas/r1/editar']}>
        <BankProvider>
          <NotificationsProvider>
            <Routes>
              <Route path="/rondas/:id/editar" element={<EditRoundPage id="r1" />} />
            </Routes>
          </NotificationsProvider>
        </BankProvider>
      </MemoryRouter>,
    );
  }

  it('avisa que las parejas de una ronda vieja se armaron aquí y hay que revisarlas', async () => {
    edit([[koki, 'AZUL'], [mario, 'BLANCO']]);
    expect(await screen.findByText(NOTICE)).toBeTruthy();
  });

  it('al editar una ronda con `pair` la ventana de edición manda las mismas parejas', async () => {
    edit([[koki, 'AZUL', 1], [mario, 'BLANCO', 2], [bao, 'AZUL', 2], [yuli, 'BLANCO', 1]]);
    await user.click(await screen.findByRole('button', { name: 'Vista previa' }));
    await screen.findByTestId('edit-preview');
    expect(screen.queryByText(NOTICE)).toBeNull();
    expect(previews()[0].entries.map((e) => [e.bettorName, e.pair])).toEqual([['Koki', 1], ['Yuli', 1], ['Mario', 2], ['Bao', 2]]);
  });
});

describe('S10 · las pantallas dicen la regla nueva', () => {
  const RULE = 'El ganador cobra lo suyo y gana el 95% de lo que apostó su contrario.';

  it('la vista previa dice contra quién va cada uno y cuánto había apostado', () => {
    const calculation = normalizeRound(liquidate([bet('Raidkel', 'AZUL', 18, 1), bet('Osnel', 'BLANCO', 20, 1)]));
    renderWithTheme(<ResultsPreview calculation={calculation} messages={[]} region={REGIONS.CUBA} />);
    const [winner, loser] = within(screen.getByRole('list', { name: 'Operaciones calculadas' })).getAllByRole('listitem');
    expect(winner.textContent).toContain('Contra Osnel · apostó $20.00');
    expect(winner.textContent).toContain('GANÓ +$19.00');
    expect(loser.textContent).toContain('Contra Raidkel · apostó $18.00');
    expect(screen.getByText(RULE)).toBeTruthy();
    expect(screen.queryByTestId('solvency-warning')).toBeNull();
  });

  it('ya no avisa que nadie apostó por un lado', () => {
    form([saved('Ana', 'AZUL', '20')]);
    expect(screen.queryByText(/Nadie apostó por/)).toBeNull();
    expect(screen.getByText('Falta su contrario')).toBeTruthy();
  });

  it('el historial dice contra quién fue; una ronda vieja muestra lo guardado', async () => {
    const entries = [bet('Ana', 'AZUL', 18, 1), bet('Beto', 'BLANCO', 20, 1)];
    const fresh = normalizeRound({ ...liquidate(entries), id: 'nueva', createdAt: '2026-12-25T12:00:00Z' });
    const old = normalizeRound({ id: 'vieja', region: 'CUBA', currency: 'USD', winnerColor: 'AZUL', createdAt: '2026-12-24T12:00:00Z', totalMoved: 30, totalPaid: 39, bankProfit: 1, netMargin: -9, entries: [{ id: 'v1', bettorName: 'Vera', phone: '53510000', selectedColor: 'AZUL', amountBet: 20, status: 'WON', netProfit: 19, payout: 39 }] });
    renderWithTheme(
      <MemoryRouter>
        <HistoryTable rounds={[fresh, old]} total={2} loading={false} region={REGIONS.CUBA} filters={{ region: 'CUBA', currency: 'ALL', voided: false }} onFiltersChange={vi.fn()} page={0} pageSize={5} onPageChange={vi.fn()} onPageSizeChange={vi.fn()} />
      </MemoryRouter>,
    );
    await user.click(button('Ver las jugadas de la ronda nueva'));
    const first = within(screen.getByTestId('round-details'));
    expect(first.getAllByTestId('round-entry')[0].textContent).toContain('Contra Beto');
    expect(screen.getByTestId('round-details').textContent).not.toContain('Margen neto');

    await user.click(button('Ver las jugadas de la ronda vieja'));
    const details = screen.getAllByTestId('round-details')[1];
    expect(details.textContent).toContain('Margen neto: -$9.00');
    expect(details.textContent).toContain('GANÓ +$19.00');
    expect(details.textContent).not.toContain('Contra ');
  });
});

describe('S8-S10 en el teléfono', () => {
  let restore;
  beforeEach(() => {
    restore = phoneScreen();
  });
  afterEach(() => restore());

  const open = () =>
    renderWithTheme(
      <MemoryRouter>
        <CreateRoundDialog open region={REGIONS.CUBA} onClose={() => {}} />
      </MemoryRouter>,
    );
  const sheet = (name) => within(screen.getByRole('dialog', { name }));
  const closed = (name) => waitFor(() => expect(screen.queryByRole('dialog', { name })).toBeNull());
  async function readList() {
    await user.type(screen.getByRole('textbox', { name: /Pega el mensaje completo/ }), 'lista');
    await user.click(within(screen.getByRole('group', { name: 'Moneda de la lista' })).getByRole('button', { name: 'Pesos (CUP)' }));
    await user.click(button('Leer la lista'));
    await screen.findByRole('heading', { name: '¿Quién ganó?' });
  }

  it('se carga de a dos: agregar abre la pareja, cambiar un lado cambia el otro y cerrarla vacía la saca', async () => {
    open();
    await user.click(button('Cargar las apuestas a mano'));
    expect(screen.getByRole('heading', { name: /^1 pareja/ })).toBeTruthy();

    await user.click(button('Agregar apuesta'));
    const dialog = sheet('Corregir apuesta');
    expect(dialog.getAllByRole('group', { name: /^Apostador \d+$/ })).toHaveLength(2);
    await user.click(row(3).getByRole('button', { name: 'Blanco Abajo' }));
    expect([sideOf(3), sideOf(4)]).toEqual(['BLANCO', 'AZUL']);
    await user.click(dialog.getByRole('button', { name: 'Listo' }));
    await closed('Corregir apuesta');
    expect(screen.getByRole('heading', { name: /^1 pareja/ })).toBeTruthy();
  });

  it('una pareja con un solo lado escrito se conserva entera', async () => {
    open();
    await user.click(button('Cargar las apuestas a mano'));
    await user.click(button('Agregar apuesta'));
    await user.type(amountOf(3), '5');
    await user.click(sheet('Corregir apuesta').getByRole('button', { name: 'Listo' }));
    await closed('Corregir apuesta');
    expect(screen.getByRole('heading', { name: /^2 parejas/ })).toBeTruthy();
  });

  it('a quien quedó solo se lo cuenta como pendiente: «Falta su contrario»', async () => {
    saveDraft('CUBA', {
      rows: [{ id: 1, name: 'Koki', bettor: koki, amount: '5', currency: 'CUP', side: 'AZUL', manual: false, phone: { country: null, number: '' } }],
      winner: 'AZUL',
      chosenCurrency: 'CUP',
      rate: '',
      fightNumber: '',
      issues: [],
      winnerFromList: false,
      listBox: { text: '', currency: null, read: null, open: false },
      listCorrected: false,
    });
    open();
    expect(screen.getByRole('heading', { name: 'Falta resolver 1 cosa' })).toBeTruthy();
    expect(within(screen.getByTestId('pending-list')).getByText('Falta su contrario')).toBeTruthy();
    await user.click(button('Resolver 1 pendiente'));
    expect(previews()).toHaveLength(0);

    await user.click(button('Completar: Apuesta 1'));
    await user.click(sheet('Corregir apuesta').getByRole('button', { name: 'Agregar su contrario' }));
    expect(sheet('Corregir apuesta').getAllByRole('group', { name: /^Apostador \d+$/ })).toHaveLength(2);
    await user.type(row(2).getByRole('combobox', { name: /Apostador/ }), 'mario');
    await user.type(amountOf(2), '4');
    await user.click(sheet('Corregir apuesta').getByRole('button', { name: 'Listo' }));
    await closed('Corregir apuesta');
    await user.click(button('Calcular'));
    await screen.findByRole('heading', { name: /Ganó/ });
    expect(previews()[0].entries.map((e) => e.pair)).toEqual([1, 1]);
  });

  it('«Corregir» una línea sin entender abre su pareja', async () => {
    list = { ...LIST, issues: [{ line: 9, raw: 'Kit 10 16 Osmani', reason: 'unreadable' }] };
    open();
    await readList();
    await user.click(button('Corregir la línea 9'));
    expect(sheet('Corregir apuesta').getByRole('button', { name: 'Quitar esta pareja' })).toBeTruthy();
    expect(sheet('Corregir apuesta').queryByText('Falta su contrario')).toBeNull();
  });

  it('Enviar dice lo que ganan los ganadores, la regla y contra quién va cada uno, sin «Queda»', async () => {
    open();
    await readList();
    await user.click(button('Calcular'));
    await screen.findByRole('heading', { name: /Ganó/ });
    const figure = screen.getByText('Ganan los ganadores').parentElement;
    expect(figure.textContent).toContain('57,000.00 CUP'); // 95 % de 20,000 + 40,000
    expect(screen.queryByText('Queda')).toBeNull();
    expect(screen.getByText('El ganador cobra lo suyo y gana el 95% de lo que apostó su contrario.')).toBeTruthy();
    const [first, second] = within(screen.getByRole('list', { name: 'Mensajes' })).getAllByRole('button');
    expect(first.textContent).toContain('Contra Mario');
    expect(first.textContent).toContain('+19,000.00 CUP');
    expect(second.textContent).toContain('Contra Koki');
    expect(queryButton(/Nadie apostó/)).toBeNull();
    expect(screen.queryByText(/Nadie apostó por/)).toBeNull();
  });
});

describe('modo demo · la misma regla que el backend', () => {
  const figures = (result) => result.entries.map((e) => [e.bettorName, e.netProfit, e.loss, e.bankCut, e.payout]);

  it('S2: cada uno gana el 95 % de lo que apostó su contrario', () => {
    const entries = [bet('Raidkel', 'AZUL', 18, 1), bet('Osnel', 'BLANCO', 20, 1)];
    const up = liquidate(entries, 'AZUL');
    expect(figures(up)).toEqual([['Raidkel', 19, 0, 1, 37], ['Osnel', 0, 20, 0, 0]]);
    expect([up.bankProfit, up.netMargin, up.solvencyWarning]).toEqual([1, 1, false]);
    const down = liquidate(entries, 'BLANCO');
    expect(figures(down)).toEqual([['Raidkel', 0, 18, 0, 0], ['Osnel', 17.1, 0, 0.9, 37.1]]);
    expect([down.bankProfit, down.netMargin]).toEqual([0.9, 0.9]);
    expect(up.entries.map((e) => e.pair)).toEqual([1, 1]);
  });

  it('S3: la lista de 17 líneas', () => {
    const { pairs, issues } = parseList(CLIENT_LIST_ROOSTERS);
    expect([pairs.length, issues.length]).toEqual([17, 0]);
    const entries = pairs.flatMap((line, i) => [bet(line.up.name, 'AZUL', line.up.amount, i + 1), bet(line.down.name, 'BLANCO', line.down.amount, i + 1)]);
    const sum = (values) => Math.round(values.reduce((total, value) => total + value, 0) * 100) / 100;
    const of = (result, name) => sum(result.entries.filter((e) => e.bettorName === name).map((e) => e.netProfit - e.loss));
    for (const [winner, won, lost, bank] of [['AZUL', 332.5, 350, 17.5], ['BLANCO', 296.4, 312, 15.6]]) {
      const result = liquidate(entries, winner);
      expect([sum(result.entries.map((e) => e.netProfit)), sum(result.entries.map((e) => e.loss)), result.bankProfit, result.netMargin]).toEqual([won, lost, bank, bank]);
    }
    expect([of(liquidate(entries, 'AZUL'), 'Nene'), of(liquidate(entries, 'BLANCO'), 'Nene')]).toEqual([76, -72]);
    expect([of(liquidate(entries, 'AZUL'), 'Chino'), of(liquidate(entries, 'BLANCO'), 'Chino')]).toEqual([-70, 62.7]);
  });

  it('S4: con monedas mezcladas gana sobre el monto del contrario ya convertido, redondeado una vez', () => {
    const result = settle(
      validateRoundBody({
        region: 'CUBA',
        currency: 'CUP',
        exchangeRate: 400,
        winnerColor: 'AZUL',
        entries: [bet('Ana', 'AZUL', 100, 7, { amountCurrency: 'CUP' }), bet('Beto', 'BLANCO', 0.33, 7, { amountCurrency: 'USD' })],
      }),
    );
    expect(figures(result)).toEqual([['Ana', 125.4, 0, 6.6, 225.4], ['Beto', 0, 132, 0, 0]]);
  });

  it('S5: sin pareja, o con una mal armada, responde 400 con el mensaje del backend', () => {
    const missing = 'Cada apuesta necesita su contrario. Si no ves las parejas, recarga la página.';
    expect(() => liquidate([bet('Ana', 'AZUL', 10), bet('Beto', 'BLANCO', 10)])).toThrow(missing);
    expect(() => liquidate([bet('Ana', 'AZUL', 10, 1), bet('Beto', 'BLANCO', 10, null)])).toThrow(missing);
    for (const wrong of [0, 501, 1.5, '1']) {
      expect(() => liquidate([bet('Ana', 'AZUL', 10, wrong), bet('Beto', 'BLANCO', 10, wrong)])).toThrow('entries[0].pair debe ser un entero de 1 a 500');
    }
    for (const entries of [
      [bet('Ana', 'AZUL', 10, 1)],
      [bet('Ana', 'AZUL', 10, 1), bet('Beto', 'AZUL', 10, 1)],
      [bet('Ana', 'AZUL', 10, 1), bet('Beto', 'BLANCO', 10, 1), bet('Carla', 'AZUL', 10, 1)],
    ]) {
      expect(() => liquidate(entries)).toThrow('La pareja 1 tiene que tener una apuesta en AZUL y otra en BLANCO');
    }
  });

  const call = async (method, url, data, headers = {}) => (await mockAdapter({ method, url, data, headers: { Authorization: 'Bearer x', ...headers } })).data;
  const person = (who, color, amountBet, pairNumber) => ({ bettorId: who.id, bettorName: who.name, phone: who.phone, selectedColor: color, amountBet, amountCurrency: 'USD', pair: pairNumber });
  const distribute = (entries, key) => {
    const data = new FormData();
    Object.entries({ region: 'CUBA', currency: 'USD', winnerColor: 'AZUL', entries: JSON.stringify(entries) }).forEach(([name, value]) => data.append(name, value));
    data.append('photo', new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    return call('post', '/api/rounds/distribute', data, { 'Idempotency-Key': key });
  };

  it('S5-S7: guarda las parejas, rechaza sin ellas y corrige a los dos de la pareja editada y a nadie más', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0); // sin esperas de más
    const agenda = [];
    for (let i = 0; i < 4; i += 1) {
      agenda.push((await call('post', '/api/bettors', { name: `Par ${i}`, phone: `5351888${i}`, region: 'CUBA' })).bettor);
    }
    const [a, b, c, d] = agenda;
    const entries = [person(a, 'AZUL', 18, 1), person(b, 'BLANCO', 20, 1), person(c, 'AZUL', 30, 2), person(d, 'BLANCO', 30, 2)];
    const before = getRounds().length;
    await expect(distribute(entries.map((entry) => ({ ...entry, pair: undefined })), 'k0')).rejects.toMatchObject({
      response: { status: 400, data: { error: { code: 'VALIDATION_ERROR' } } },
    });
    expect(getRounds()).toHaveLength(before);

    const { round } = await distribute(entries, 'k1');
    expect(round.entries.map((e) => [e.pair, e.netProfit, e.bankCut])).toEqual([[1, 19, 1], [1, 0, 0], [2, 28.5, 1.5], [2, 0, 0]]);

    const edit = { region: 'CUBA', currency: 'USD', winnerColor: 'AZUL', entries: [entries[0], { ...entries[1], amountBet: 40 }, entries[2], entries[3]] };
    const { messages } = await call('post', `/api/rounds/${round.id}/edit/preview`, edit);
    expect(messages.resend.map((item) => [item.phone, item.reasons])).toEqual([[a.phone, ['amounts_changed']], [b.phone, ['amounts_changed']]]);
    expect(messages.unchanged).toBe(2);
  }, 15_000);

  it('S6: corregir el teléfono de una ronda guardada sin parejas no recalcula su plata', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const old = getRounds().find((round) => round.id === 'R-1059');
    // Una ronda de antes: sin parejas y con la ganancia calculada sobre lo propio
    const [first, ...rest] = old.entries;
    const legacy = { ...old, entries: [{ ...first, pair: null, status: 'WON', netProfit: 12.34, bankCut: 3.21, payout: 99.99, whatsappStatus: 'FAILED' }, ...rest.map((e) => ({ ...e, pair: null }))] };
    localStorage.setItem('dior.mock.db.v3', JSON.stringify({ overrides: { 'R-1059': legacy } }));

    await call('patch', `/api/rounds/R-1059/entries/${first.id}/phone`, { phone: '+5353511111' });
    const updated = getRounds().find((round) => round.id === 'R-1059').entries[0];
    expect([updated.phone, updated.netProfit, updated.bankCut, updated.payout, updated.pair]).toEqual(['+5353511111', 12.34, 3.21, 99.99, null]);
  }, 15_000);

  it('las rondas de ejemplo van de a dos y el banco nunca pierde', () => {
    for (const round of getRounds()) {
      expect(() => validateRoundBody({ ...round, entries: round.entries.map((e) => ({ ...e, amountBet: e.rawAmount, messageCurrency: null })) })).not.toThrow();
      expect(round.netMargin).toBe(round.bankProfit);
      expect(round.bankProfit).toBeGreaterThan(0);
    }
    const bank = summarizeBank();
    expect(Math.min(bank.totalBalanceUSD, bank.totalBalanceCUP)).toBeGreaterThan(0);
    const biggest = getRounds().find((round) => round.id === 'R-1051');
    expect(bank.totalBalanceCUP).toBeLessThan(biggest.bankProfit); // anularla sigue dando BANK_REVERSAL_NEGATIVE
  });
});
