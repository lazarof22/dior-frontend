import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import axiosClient from '@/api/axiosClient';
import BettorDialog from '@/components/bettors/BettorDialog';
import RoundEntries from '@/components/rounds/RoundEntries';
import BettorPage from '@/pages/BettorPage';
import BettorsPage from '@/pages/BettorsPage';
import { formatDay } from '@/utils/format';
import { REGIONS } from '@/utils/regions';
import { renderWithTheme } from './helpers';

const ana = { id: 'b1', name: 'Ana', phone: '+5353510001', active: true };
const beto = { id: 'b2', name: 'Beto', phone: '+5353510002', active: false };

const layout = { openBettor: vi.fn(), notifyBettor: vi.fn(), agendaVersion: 0 };
const renderPage = (element) =>
  renderWithTheme(
    <MemoryRouter>
      <Routes>
        <Route element={<Outlet context={layout} />}>
          <Route path="*" element={element} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
beforeEach(() => Object.values(layout).forEach((fn) => fn.mockReset?.()));

describe('agregar o editar un apostador', () => {
  const open = (props = {}) => {
    const onSaved = vi.fn();
    renderWithTheme(<BettorDialog open regionCode="CUBA" onClose={() => {}} onSaved={onSaved} {...props} />);
    return { user: userEvent.setup(), onSaved };
  };

  it('guarda el nombre y el teléfono con el código del país', async () => {
    const post = vi.spyOn(axiosClient, 'post').mockResolvedValue({ data: { bettor: ana } });
    const { user, onSaved } = open();
    await user.type(screen.getByLabelText('Nombre'), ' Ana ');
    await user.type(screen.getByLabelText('Teléfono WhatsApp'), '53510001');
    await user.click(screen.getByRole('button', { name: 'Agregar' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 'b1', name: 'Ana' })));
    expect(post).toHaveBeenCalledWith('/api/bettors', expect.objectContaining({ name: 'Ana', phone: '+5353510001' }));
  });

  it('no envía nada sin nombre o con un teléfono imposible', async () => {
    const post = vi.spyOn(axiosClient, 'post');
    const { user } = open();
    await user.type(screen.getByLabelText('Teléfono WhatsApp'), '5351');
    await user.click(screen.getByRole('button', { name: 'Agregar' }));

    expect(post).not.toHaveBeenCalled();
    expect(screen.getByText('Escribe el nombre')).toBeTruthy();
  });

  it('muestra el aviso del backend si el nombre ya existe y no pierde lo escrito', async () => {
    const message = 'Ya hay un apostador con ese nombre: Koki';
    vi.spyOn(axiosClient, 'post').mockRejectedValue({ response: { status: 409, data: { error: { code: 'BETTOR_NAME_TAKEN', message } } } });
    const { user, onSaved } = open({ initialName: 'koki' });
    await user.type(screen.getByLabelText('Teléfono WhatsApp'), '53510001');
    await user.click(screen.getByRole('button', { name: 'Agregar' }));

    expect(await screen.findByText(message)).toBeTruthy();
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Nombre').value).toBe('koki');
  });
});

describe('pantalla Apostadores', () => {
  it('lista la agenda, busca en el backend y desactiva sin borrar', async () => {
    const get = vi.spyOn(axiosClient, 'get').mockResolvedValue({ data: { bettors: [ana, beto] } });
    const patch = vi.spyOn(axiosClient, 'patch').mockResolvedValue({ data: { bettor: { ...ana, active: false } } });
    renderPage(<BettorsPage />);
    const user = userEvent.setup();

    expect(await screen.findAllByTestId('bettor-row')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Ana' }).getAttribute('href')).toBe('/apostadores/b1');
    expect(screen.getByText('Desactivado')).toBeTruthy();

    await user.type(screen.getByRole('searchbox', { name: 'Buscar apostador' }), 'ana');
    await waitFor(() => expect(get.mock.lastCall[1].params).toMatchObject({ search: 'ana' }));

    await user.click(screen.getByRole('button', { name: 'Desactivar a Ana' }));
    expect(patch).toHaveBeenCalledWith('/api/bettors/b1', { active: false });
    await waitFor(() => expect(layout.notifyBettor).toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: 'Editar a Ana' }));
    expect(layout.openBettor).toHaveBeenCalledWith(expect.objectContaining({ id: 'b1' }));
  });
});

describe('llegar al historial', () => {
  const zero = { today: 0, week: 0, total: 0 };

  it('cada fila muestra cómo va hoy y en la semana, y lleva al historial', async () => {
    const balances = { USD: { today: 55, week: -40, total: 900 }, CUP: zero };
    vi.spyOn(axiosClient, 'get').mockResolvedValue({ data: { bettors: [{ ...ana, balances }, { ...beto, balances: { USD: zero, CUP: { today: 0, week: 4750, total: 4750 } } }] } });
    renderPage(<BettorsPage />);

    const [first, second] = await screen.findAllByTestId('bettor-row');
    expect(first.textContent).toContain('Hoy +$55.00');
    expect(first.textContent).toContain('Semana -$40.00');
    expect(first.textContent).not.toContain('CUP'); // sin movimiento en pesos esta semana
    expect(second.textContent).toContain('Hoy 0.00 CUP');
    expect(second.textContent).toContain('Semana +4,750.00 CUP');
    expect(second.textContent).not.toContain('$');
    expect(within(first).getByRole('link', { name: 'Ver historial de Ana' }).getAttribute('href')).toBe('/apostadores/b1');
  });

  it('dice cuando alguien no tuvo peleas en la semana', async () => {
    vi.spyOn(axiosClient, 'get').mockResolvedValue({ data: { bettors: [{ ...ana, balances: { USD: { ...zero, total: 10 }, CUP: zero } }] } });
    renderPage(<BettorsPage />);
    expect((await screen.findByTestId('bettor-row')).textContent).toContain('Sin saldo esta semana');
  });

  it('desde una pelea, el nombre lleva al historial solo si es de la agenda', () => {
    const op = { id: 'e1', name: 'Ana', phone: ana.phone, side: 'AZUL', amount: 20, net: 19, won: true, whatsappStatus: 'SENT' };
    const operations = [{ ...op, bettorId: 'b1' }, { ...op, id: 'e2', name: 'Antigua', bettorId: null }];
    renderPage(<RoundEntries round={{ id: 'r1', currency: 'USD', voided: false, operations }} region={REGIONS.CUBA} />);
    expect(screen.getByRole('link', { name: 'Ana' }).getAttribute('href')).toBe('/apostadores/b1');
    expect(screen.getByText('Antigua')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Antigua' })).toBeNull();
  });
});

describe('historial de un apostador', () => {
  const zero = { today: 0, week: 0, total: 0 };
  const fight = (n, net) => ({
    roundId: `r${n}`,
    fightNumber: n,
    fightDate: '2026-12-25',
    region: 'CUBA',
    currency: 'USD',
    winnerColor: 'AZUL',
    net,
    bets: [{ entryId: `e${n}`, selectedColor: net > 0 ? 'AZUL' : 'BLANCO', amountBet: 100, status: net > 0 ? 'WON' : 'LOST', net }],
  });

  it('muestra los saldos por moneda y las peleas, y trae las que faltan', async () => {
    const page = (fights) => ({
      data: { bettor: ana, balances: { USD: { today: 55, week: -40, total: 1005 }, CUP: zero }, fights, pagination: { total: 2, limit: 20, offset: 0 } },
    });
    const get = vi.spyOn(axiosClient, 'get').mockImplementation(async (_url, { params }) => page(params.offset ? [fight(1, -100)] : [fight(2, 95)]));
    renderPage(<BettorPage id="b1" />);

    const usd = within(await screen.findByTestId('balance-USD'));
    expect(['+$55.00', '-$40.00', '+$1,005.00'].map((text) => usd.queryByText(text) !== null)).toEqual([true, true, true]);
    expect(within(screen.getByTestId('balance-CUP')).getAllByText('0.00 CUP')).toHaveLength(3);

    await userEvent.setup().click(screen.getByRole('button', { name: /Ver más peleas/ }));
    await waitFor(() => expect(screen.getAllByTestId('fight-row')).toHaveLength(2));
    expect(get.mock.lastCall[1].params.offset).toBe(1);
    const rows = screen.getAllByTestId('fight-row').map((row) => row.textContent);
    expect(rows[0]).toContain('Pelea 2');
    expect(rows[0]).toContain('25/12/26');
    expect(rows[1]).toContain('-$100.00');
    expect(screen.queryByRole('button', { name: /Ver más peleas/ })).toBeNull();
  });

  it('el día de la pelea no se corre por la zona horaria', () => {
    expect(formatDay('2026-01-01')).toBe('01/01/26');
  });
});
