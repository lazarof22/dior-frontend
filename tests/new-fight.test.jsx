import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axiosClient from '@/api/axiosClient';
import { mockAdapter } from '@/api/mock/mockAdapter';
import CreateRoundPanel from '@/components/rounds/CreateRoundPanel';
import RoundForm from '@/components/rounds/RoundForm';
import WhatsAppPreview from '@/components/rounds/WhatsAppPreview';
import { REGIONS } from '@/utils/regions';
import { renderWithTheme } from './helpers';

const koki = { id: 'k', name: 'Koki', phone: '+5353510001', active: true };
const mario = { id: 'm', name: 'Mario', phone: '+5353510002', active: true };
const raul = { id: 'r', name: 'Raúl', phone: '+5353510003', active: false };

const side = (name, amount, bettor = null, suggestions = []) => ({ name, amount, bettor, suggestions });
const pair = (line, up, down) => ({ line, raw: `${up.name} ${up.amount}/${down.amount} ${down.name}`, up, down });
const LIST = {
  winnerColor: 'AZUL',
  pairs: [pair(3, side('Koki', 20, koki), side('Mario', 16, mario)), pair(4, side('Koki', 50, koki), side('Yulixan', 40))],
  issues: [],
};

let list;
let post;
let user;
beforeEach(() => {
  list = LIST;
  user = userEvent.setup();
  vi.spyOn(axiosClient, 'get').mockResolvedValue({ data: { bettors: [koki, mario] } });
  post = vi.spyOn(axiosClient, 'post').mockImplementation(async (url, body) => {
    if (url.endsWith('/parse-list')) return { data: list };
    if (url.endsWith('/bettors')) return { data: { bettor: { id: 'nuevo', name: body.name, phone: body.phone, active: true } } };
    return { data: { settlement: { ...body, entries: body.entries }, fightNumber: body.fightNumber ?? 8, fightDate: '2026-12-25', messages: [] } };
  });
});

const row = (index) => within(screen.getByRole('group', { name: `Apostador ${index}` }));
const rowCount = () => screen.getAllByRole('group', { name: /^Apostador \d+$/ }).length;
const button = (name) => screen.getByRole('button', { name });
const previews = () => post.mock.calls.filter(([url]) => url.endsWith('/preview')).map(([, body]) => body);

async function paste({ currency = 'USD' } = {}) {
  const onCalculated = vi.fn();
  renderWithTheme(<CreateRoundPanel region={REGIONS.CUBA} onCalculated={onCalculated} />);
  await user.type(screen.getByLabelText('Lista de WhatsApp'), 'lista');
  if (currency) await user.click(within(screen.getByRole('group', { name: 'Moneda de la lista' })).getByRole('button', { name: currency }));
  await user.click(button('Leer lista'));
  return onCalculated;
}

describe('pegar la lista de WhatsApp', () => {
  it('no lee la lista hasta que se elige la moneda', async () => {
    await paste({ currency: null });
    expect(screen.getByText('Elige la moneda')).toBeTruthy();
    expect(post).not.toHaveBeenCalled();
  });

  it('carga cada línea en dos filas, con la línea original y el ganador por confirmar', async () => {
    await paste();
    await waitFor(() => expect(rowCount()).toBe(4)); // las dos filas vacías desaparecen
    expect(row(1).getByRole('combobox', { name: /Apostador/ }).value).toBe('Koki');
    expect(row(1).getByText(koki.phone)).toBeTruthy();
    expect(row(2).getByLabelText('Monto').value).toBe('16');
    expect(screen.getByText('Línea 3: Koki 20/16 Mario')).toBeTruthy();
    expect(screen.getByText(/Según la lista. Si está mal, cámbialo aquí/)).toBeTruthy();
  });

  it('dice qué gallo es cada lado cuando la lista los nombra', async () => {
    list = { ...LIST, roosters: { up: 'Tecate', down: 'Carpintero' } };
    await paste();
    expect(await screen.findByText('Gallos: Tecate arriba y Carpintero abajo.')).toBeTruthy();
  });

  it('si la lista dice mal quién ganó, se cambia una vez para toda la pelea', async () => {
    const pair = (line) => ({ ...LIST.pairs[0], line });
    list = { ...LIST, winnerColor: 'AZUL', roosters: { up: 'Tecate', down: 'Carpintero' }, pairs: [pair(2), pair(3), pair(4)] };
    await paste();
    await screen.findByText(/Ganó Tecate\. Según la lista/);
    await user.click(button('Realizar Cálculos'));
    await waitFor(() => expect(previews()).toHaveLength(1));

    await user.click(screen.getByRole('combobox', { name: /Color ganador/ }));
    await user.click(screen.getByRole('option', { name: /Carpintero/ }));
    expect(screen.getByText('Ganó Carpintero.')).toBeTruthy();
    expect(screen.queryByText(/Según la lista/)).toBeNull();
    await user.click(button('Realizar Cálculos'));
    await waitFor(() => expect(previews()).toHaveLength(2));

    const [before, after] = previews();
    expect([before.winnerColor, after.winnerColor]).toEqual(['AZUL', 'BLANCO']);
    expect(after.entries).toHaveLength(6);
    expect(after.entries).toEqual(before.entries); // nadie cambia de lado ni de monto
  });

  it('sin gallos en la lista no habla de ellos', async () => {
    await paste();
    await screen.findByText(/cargadas? en USD/);
    expect(screen.queryByText(/Gallos:/)).toBeNull();
  });

  it('un nombre que no está en la agenda impide calcular hasta que se agrega', async () => {
    const onCalculated = await paste();
    await screen.findByText('No está en la agenda');
    await user.click(button('Realizar Cálculos'));
    expect(previews()).toHaveLength(0);

    await user.click(button('Agregar a «Yulixan»'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Agregar apostador' }));
    expect(dialog.getByLabelText('Nombre').value).toBe('Yulixan');
    await user.type(dialog.getByLabelText('Teléfono WhatsApp'), '53510009');
    await user.click(dialog.getByRole('button', { name: 'Agregar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText('No está en la agenda')).toBeNull();

    await user.click(button('Realizar Cálculos'));
    await waitFor(() => expect(onCalculated).toHaveBeenCalled());
    expect(previews()[0]).toMatchObject({ winnerColor: 'AZUL', currency: 'USD' });
    expect(previews()[0].entries.map((e) => [e.bettorId, e.selectedColor, e.amountBet])).toEqual([
      ['k', 'AZUL', 20],
      ['m', 'BLANCO', 16],
      ['k', 'AZUL', 50],
      ['nuevo', 'BLANCO', 40],
    ]);
    expect(onCalculated.mock.calls[0][0].fightNumber).toBe(8);
  });

  it('elegir un parecido resuelve todas las filas con ese nombre', async () => {
    const typo = () => side('Coki', 10, null, [koki]);
    list = { winnerColor: null, issues: [], pairs: [pair(1, typo(), side('Mario', 5, mario)), pair(2, side('Mario', 5, mario), typo())] };
    await paste();
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Es Koki' })).toHaveLength(2));
    await user.click(screen.getAllByRole('button', { name: 'Es Koki' })[0]);
    expect(screen.queryByText('No está en la agenda')).toBeNull();
    expect(row(4).getByRole('combobox', { name: /Apostador/ }).value).toBe('Koki');
  });

  it('a un desactivado hay que reactivarlo', async () => {
    const patch = vi.spyOn(axiosClient, 'patch').mockResolvedValue({ data: { bettor: { ...raul, active: true } } });
    list = { winnerColor: null, issues: [], pairs: [pair(1, side('Raúl', 10, null, [raul]), side('Mario', 5, mario))] };
    await paste();
    await user.click(await screen.findByRole('button', { name: 'Reactivar a Raúl' }));
    expect(patch).toHaveBeenCalledWith('/api/bettors/r', { active: true });
    await waitFor(() => expect(screen.queryByText('No está en la agenda')).toBeNull());
  });

  it('las líneas que no se entienden quedan a la vista y bloquean el cálculo', async () => {
    list = { ...LIST, pairs: [LIST.pairs[0]], issues: [{ line: 5, raw: 'Pepe veinte', reason: 'unreadable' }, { line: 6, raw: 'ok', reason: 'unreadable' }] };
    await paste();
    expect(await screen.findByText('«Pepe veinte»')).toBeTruthy();
    await user.click(button('Realizar Cálculos'));
    expect(previews()).toHaveLength(0);

    await user.click(button('Descartar la línea 6'));
    await user.click(button('Cargar a mano'));
    expect(screen.queryByTestId('list-issues')).toBeNull();
    expect(rowCount()).toBe(4);
    expect(screen.getByText('Línea 5: Pepe veinte')).toBeTruthy();
  });

  it('en una lista en pesos cada monto vale mil veces lo escrito', async () => {
    list = { ...LIST, pairs: [LIST.pairs[0]], issues: [] };
    await paste({ currency: 'CUP' });
    const { up, down } = LIST.pairs[0];
    expect(await screen.findByText(`= ${(up.amount * 1000).toLocaleString('en-US')}.00 CUP`)).toBeTruthy();
    await user.click(button('Realizar Cálculos'));
    await waitFor(() => expect(previews()).toHaveLength(1));
    expect(previews()[0].entries.map((e) => [e.amountBet, e.amountCurrency])).toEqual([[up.amount * 1000, 'CUP'], [down.amount * 1000, 'CUP']]);
  });

  it('una línea cargada a mano toma la moneda de la lista, aunque no se haya leído ninguna otra', async () => {
    list = { winnerColor: 'AZUL', pairs: [], issues: [{ line: 3, raw: 'Koki 1.000/800 Mario', reason: 'ambiguous_amount' }] };
    await paste({ currency: 'CUP' });
    await user.click(await screen.findByRole('button', { name: 'Cargar a mano' }));
    for (const [index, name, amount] of [[1, 'koki', '1000'], [2, 'mario', '800']]) {
      await user.type(row(index).getByRole('combobox', { name: /Apostador/ }), name);
      await user.type(row(index).getByLabelText('Monto'), amount);
    }
    await user.click(button('Realizar Cálculos'));
    await waitFor(() => expect(previews()).toHaveLength(1));
    expect(previews()[0].currency).toBe('CUP');
    expect(previews()[0].entries.map((e) => [e.amountBet, e.amountCurrency])).toEqual([[1_000_000, 'CUP'], [800_000, 'CUP']]);
  });

  it('un ganador elegido a mano tampoco pasa a otra lista que no dice quién ganó', async () => {
    await paste();
    await screen.findByText(/Según la lista/);
    await user.click(screen.getByRole('combobox', { name: /Color ganador/ }));
    await user.click(screen.getByRole('option', { name: /BLANCO/ }));

    list = { ...LIST, winnerColor: null };
    await user.click(button('Cambiar la lista'));
    await user.click(button('Leer lista'));
    await waitFor(() => expect(screen.getByRole('combobox', { name: /Color ganador/ }).textContent).not.toMatch(/Blanco/));
    await user.click(button('Realizar Cálculos'));
    expect(screen.getByText('Elige el color ganador')).toBeTruthy();
    expect(previews()).toHaveLength(0);
  });

  it('una lista nueva sin «Ganó» no conserva el ganador de la anterior', async () => {
    list = { ...LIST, pairs: [LIST.pairs[0]] };
    await paste();
    await screen.findByText(/Según la lista. Si está mal, cámbialo aquí/);
    list = { ...list, winnerColor: null };
    await user.click(button('Cambiar la lista'));
    await user.click(button('Leer lista'));
    await waitFor(() => expect(screen.queryByText(/Según la lista. Si está mal, cámbialo aquí/)).toBeNull());
    await user.click(button('Realizar Cálculos'));
    expect(previews()).toHaveLength(0);
    expect(screen.getByText('Elige el color ganador')).toBeTruthy();
  });

  it('volver a pegar reemplaza la lista anterior y conserva lo cargado a mano', async () => {
    await paste();
    await waitFor(() => expect(rowCount()).toBe(4));
    await user.click(button('Agregar apuesta'));
    await user.type(row(5).getByLabelText('Monto'), '7');

    list = { ...LIST, pairs: [LIST.pairs[0]] };
    await user.click(button('Cambiar la lista'));
    await user.click(button('Leer lista'));
    await waitFor(() => expect(rowCount()).toBe(4)); // lo cargado a mano queda de a dos, con su contrario en blanco
    expect([1, 2, 3].map((index) => row(index).getByLabelText('Monto').value)).toEqual(['7', '', '20']);
  });
});

describe('cargar una pelea a mano', () => {
  it('elige de la agenda y manda el número de pelea escrito', async () => {
    renderWithTheme(<CreateRoundPanel region={REGIONS.CUBA} />);
    await user.type(row(1).getByRole('combobox', { name: /Apostador/ }), 'mar');
    await user.click(await screen.findByRole('option', { name: /Mario/ }));
    expect(row(1).getByText(mario.phone)).toBeTruthy();
    await user.type(row(1).getByLabelText('Monto'), '20');
    await user.type(row(2).getByRole('combobox', { name: /Apostador/ }), 'koki'); // escrito igual: vale sin elegirlo
    await user.type(row(2).getByLabelText('Monto'), '16');
    await user.type(screen.getByLabelText('Pelea n.º'), '25');
    await user.click(screen.getByRole('combobox', { name: /Color ganador/ }));
    await user.click(await screen.findByRole('option', { name: /AZUL/ }));
    await user.click(button('Realizar Cálculos'));

    await waitFor(() => expect(previews()).toHaveLength(1));
    expect(previews()[0].fightNumber).toBe(25);
    expect(previews()[0].entries.map((e) => e.bettorId)).toEqual(['m', 'k']);
  });
});

describe('editar y vista previa', () => {
  it('con apostador de la agenda manda el teléfono con que salió la pelea', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const rows = [
      { bettorId: 'k', name: 'Koki', phone: '+5353519999', amount: '20', side: 'AZUL', currency: 'USD' },
      { bettorId: 'm', name: 'Mario', phone: mario.phone, amount: '16', side: 'BLANCO', currency: 'USD' },
    ];
    const initial = { currency: 'USD', winner: 'AZUL', fightNumber: 7, rows };
    renderWithTheme(<RoundForm region={REGIONS.CUBA} agenda={{ bettors: [koki, mario], error: null }} initial={initial} onSubmit={onSubmit} />);
    await user.click(button('Realizar Cálculos'));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ fightNumber: 7, bettors: [{ bettorId: 'k', phone: '+5353519999' }, { bettorId: 'm', phone: mario.phone }] });
  });

  it('una ronda anterior a la agenda sigue con nombre y teléfono, sin número de pelea', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const rows = [['Ana', '53512345', 'AZUL'], ['Beto', '53512346', 'BLANCO']].map(([name, phone, side]) => ({ bettorId: null, name, phone, amount: '20', side, currency: 'USD' }));
    const initial = { currency: 'USD', winner: 'AZUL', rows };
    renderWithTheme(<RoundForm region={REGIONS.CUBA} initial={initial} onSubmit={onSubmit} />);
    expect(screen.queryByLabelText('Pelea n.º')).toBeNull();
    await user.click(button('Realizar Cálculos'));
    const request = onSubmit.mock.calls[0][0];
    expect(request).not.toHaveProperty('fightNumber');
    expect(request.bettors[0]).toMatchObject({ name: 'Ana', phone: '53512345' });
    expect(request.bettors[0]).not.toHaveProperty('bettorId');
  });

  it('muestra el texto que arma el backend, sin rehacerlo', () => {
    const text = 'KOKI PELEA 25 GANAS $19 USD ✅\n📊 Hoy vas $19 USD arriba 🟢';
    const messages = [{ key: 'k', type: 'SINGLE_WIN', phone: koki.phone, names: ['Koki'], text }];
    const { container } = renderWithTheme(<WhatsAppPreview messages={messages} settlement={{ operations: [] }} />);
    expect(container.textContent).toContain('KOKI PELEA 25 GANAS $19 USD ✅');
  });
});

describe('modo demo', () => {
  const call = async (method, url, data) => (await mockAdapter({ ...axiosClient.defaults, method, url, data: JSON.stringify(data), headers: { Authorization: 'Bearer x' } })).data;

  it('lee la lista con la misma forma que el backend', async () => {
    const result = await call('post', '/api/rounds/parse-list', { text: 'Arriba      Abajo\nGanó\nNadie 20/16 Ninguno\nhola' });
    expect(result.winnerColor).toBe('AZUL');
    expect(result.pairs[0]).toMatchObject({ line: 3, up: { name: 'Nadie', amount: 20, bettor: null }, down: { name: 'Ninguno', amount: 16 } });
    expect(result.issues).toEqual([{ line: 4, raw: 'hola', reason: 'unreadable' }]);
  });

  it('lee los formatos nuevos: gallos, «20 a 16», un solo monto y G', async () => {
    const result = await call('post', '/api/rounds/parse-list', { text: 'Tecate.      Carpintero\nNadie 20 a 16 Ninguno\nNadie 10 Ninguno\nG' });
    expect(result).toMatchObject({ winnerColor: 'AZUL', roosters: { up: 'Tecate', down: 'Carpintero' }, issues: [] });
    expect(result.pairs.map((pair) => [pair.up.amount, pair.down.amount])).toEqual([[20, 16], [10, 10]]);
  });
});
