import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import axiosClient from '@/api/axiosClient';
import { mockAdapter } from '@/api/mock/mockAdapter';
import BettorPage from '@/pages/BettorPage';
import { describeWhatsappError } from '@/utils/whatsappErrors';
import { renderWithTheme } from './helpers';

/** Lo que cambia en el panel cuando el backend limpia fotos, mensajes trabados y peleas viejas. */

describe('un mensaje que esperó demasiado', () => {
  it('dice que pasaron 7 días sin enviarse y que se puede reenviar', () => {
    expect(describeWhatsappError('pending_expired')).toBe('Esperó 7 días sin poder enviarse: no se envió. Se puede reenviar.');
  });
});

const mockCall = async (method, url, data, headers = {}) => (await mockAdapter({ method, url, data, headers: { Authorization: 'Bearer x', ...headers } })).data;

describe('historial de un apostador con semanas ya resumidas', () => {
  const zero = { today: 0, week: 0, total: 0 };
  const ana = { id: 'b1', name: 'Ana', phone: '+5353510001', active: true };
  const weeks = [
    { weekStart: '2026-11-16', weekEnd: '2026-11-22', USD: 65, CUP: -500 },
    { weekStart: '2026-11-09', weekEnd: '2026-11-15', USD: -20, CUP: 0 },
    { weekStart: '2026-11-02', weekEnd: '2026-11-08', USD: 0, CUP: 0 },
  ];
  const history = (extra = {}) => ({
    data: { bettor: ana, balances: { USD: { today: 55, week: -40, total: 1005 }, CUP: zero }, fights: [], pagination: { total: 0, limit: 20, offset: 0 }, ...extra },
  });
  const open = (reply) => {
    vi.spyOn(axiosClient, 'get').mockResolvedValue(reply);
    renderWithTheme(
      <MemoryRouter>
        <Routes>
          <Route element={<Outlet context={{ openBettor: vi.fn(), agendaVersion: 0 }} />}>
            <Route path="*" element={<BettorPage id="b1" />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    return screen.findByTestId('balance-USD');
  };

  it('pone la semana en curso primero y destacada, con hoy y el total como respaldo', async () => {
    const card = await open(history());
    expect(within(card).getByTestId('balance-main').textContent).toBe('Esta semana-$40.00');
    expect(card.textContent).toBe('Saldo en USDEsta semana-$40.00Hoy+$55.00Total+$1,005.00');
  });

  it('las muestra plegadas, una línea por semana, sin sumarlas al total', async () => {
    await open(history({ summarizedWeeks: weeks }));
    const user = userEvent.setup();
    const toggle = screen.getByRole('button', { name: 'Semanas anteriores (3)' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryAllByTestId('week-row')).toHaveLength(0);
    expect(screen.getByTestId('balance-USD').textContent).toContain('Total+$1,005.00');
    expect(screen.getByText('No tiene peleas de las últimas semanas.')).toBeTruthy();

    await user.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByTestId('week-row').map((row) => row.textContent)).toEqual([
      '16/11/26 al 22/11/26+$65.00-500.00 CUP',
      '09/11/26 al 15/11/26-$20.00',
      '02/11/26 al 08/11/26$0.00',
    ]);
    expect(screen.getByText('Ya están incluidas en el total.')).toBeTruthy();
  });

  it.each([
    ['no hay', { summarizedWeeks: [] }],
    ['el servidor publicado todavía no las manda', {}],
  ])('no muestra la sección cuando %s', async (_name, extra) => {
    await open(history(extra));
    expect(screen.queryByRole('button', { name: /Semanas anteriores/ })).toBeNull();
    expect(screen.getByText('Todavía no tiene peleas.')).toBeTruthy();
  });

  it('el modo demo trae semanas resumidas y el total ya las incluye', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0); // sin esperas de más
    const { balances, fights, summarizedWeeks } = await mockCall('get', '/api/bettors/b-1/history?limit=100');
    expect(summarizedWeeks.length).toBeGreaterThan(0);
    for (const currency of ['USD', 'CUP']) {
      const kept = fights.filter((fight) => fight.currency === currency).reduce((total, fight) => total + fight.net, 0);
      const summed = summarizedWeeks.reduce((total, week) => total + week[currency], 0);
      expect(balances[currency].total).toBeCloseTo(kept + summed, 2);
    }
    const listed = (await mockCall('get', '/api/bettors')).bettors.find((bettor) => bettor.id === 'b-1');
    expect(listed.balances).toEqual(balances);
    expect((await mockCall('get', '/api/bettors/b-3/history')).summarizedWeeks).toEqual([]);
  });
});
