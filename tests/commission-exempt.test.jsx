import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import axiosClient from '@/api/axiosClient';
import { normalizeBettor, normalizeRound, normalizeSettlement } from '@/api/normalizers';
import BettorDialog from '@/components/bettors/BettorDialog';
import PhoneMessages from '@/components/rounds/PhoneMessages';
import RoundEntries from '@/components/rounds/RoundEntries';
import RoundForm from '@/components/rounds/RoundForm';
import SettlementView from '@/components/rounds/SettlementView';
import { newPair } from '@/components/rounds/roundRows';
import { BankProvider } from '@/context/BankContext';
import { NotificationsProvider } from '@/context/NotificationsContext';
import BettorPage from '@/pages/BettorPage';
import BettorsPage from '@/pages/BettorsPage';
import EditRoundPage from '@/pages/EditRoundPage';
import { REGIONS } from '@/utils/regions';
import { phoneScreen, renderWithTheme } from './helpers';

/** Apostadores que cobran el 100 % (S1-S4 vistos desde el panel: S21) y el número de pelea del formulario (S25). */

const SWITCH = 'Gana el 100% (no se le quita el 5%)';
const koki = { id: 'koki', name: 'Koki', phone: '+5353510001', active: true, commissionExempt: true };
const mario = { id: 'mario', name: 'Mario', phone: '+5353510002', active: true, commissionExempt: false };

const restoreScreen = [];
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn(); // jsdom no lo tiene
});
afterEach(() => restoreScreen.splice(0).forEach((restore) => restore()));
const onPhone = () => restoreScreen.push(phoneScreen());

describe('la ficha del apostador', () => {
  const open = (props = {}) => {
    const onSaved = vi.fn();
    renderWithTheme(<BettorDialog open regionCode="CUBA" onClose={() => {}} onSaved={onSaved} {...props} />);
    return { user: userEvent.setup(), onSaved };
  };

  it('el interruptor arranca apagado y se guarda con el apostador nuevo', async () => {
    const post = vi.spyOn(axiosClient, 'post').mockResolvedValue({ data: { bettor: koki } });
    const { user, onSaved } = open();
    expect(screen.getByLabelText(SWITCH).checked).toBe(false);
    await user.type(screen.getByLabelText('Nombre'), 'Koki');
    await user.type(screen.getByLabelText('Teléfono WhatsApp'), '53510001');
    await user.click(screen.getByLabelText(SWITCH));
    await user.click(screen.getByRole('button', { name: 'Agregar' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ commissionExempt: true })));
    expect(post).toHaveBeenCalledWith('/api/bettors', { name: 'Koki', phone: '+5353510001', commissionExempt: true });
  });

  it('al editar muestra lo guardado y se puede apagar', async () => {
    const patch = vi.spyOn(axiosClient, 'patch').mockResolvedValue({ data: { bettor: { ...koki, commissionExempt: false } } });
    const { user } = open({ bettor: normalizeBettor(koki) });
    expect(screen.getByLabelText(SWITCH).checked).toBe(true);
    await user.click(screen.getByLabelText(SWITCH));
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith('/api/bettors/koki', { name: 'Koki', phone: '+5353510001', commissionExempt: false }));
  });
});

describe('la marca «Sin 5%» en la agenda', () => {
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

  it.each([['computadora'], ['teléfono']])('en la lista, solo en quien la tiene (%s)', async (screenKind) => {
    if (screenKind === 'teléfono') onPhone();
    vi.spyOn(axiosClient, 'get').mockResolvedValue({ data: { bettors: [koki, mario] } });
    renderPage(<BettorsPage />);
    const [first, second] = await screen.findAllByTestId('bettor-row');
    expect(within(first).getByText('Sin 5%')).toBeTruthy();
    expect(within(second).queryByText('Sin 5%')).toBeNull();
  });

  it('junto al nombre en su historial', async () => {
    vi.spyOn(axiosClient, 'get').mockResolvedValue({ data: { bettor: koki, balances: {}, fights: [], pagination: { total: 0 } } });
    renderPage(<BettorPage id="koki" />);
    expect(await screen.findByRole('heading', { name: 'Koki' })).toBeTruthy();
    expect(screen.getByText('Sin 5%')).toBeTruthy();
  });
});

describe('la marca al cargar, revisar y calcular', () => {
  const agenda = (bettors) => ({ bettors: bettors.map(normalizeBettor), error: null, reload: vi.fn(), upsert: vi.fn() });
  /** Un borrador con una pareja; lo que guardó de cada apostador puede estar viejo. */
  const draftOf = (first, second) => {
    const [a, b] = newPair();
    const rows = [first, second].map((bettor, i) => ({ ...[a, b][i], name: bettor.name, bettor, amount: '20' }));
    return { rows, winner: 'AZUL' };
  };
  const draft = () => draftOf(normalizeBettor({ ...koki, commissionExempt: false }), normalizeBettor(mario));

  it('en computadora, cada fila dice lo que dice la agenda hoy', () => {
    renderWithTheme(<RoundForm region={REGIONS.CUBA} agenda={agenda([koki, mario])} draft={draft()} onSubmit={vi.fn()} />);
    expect(within(screen.getByRole('group', { name: 'Apostador 1' })).getByText('Sin 5%')).toBeTruthy();
    expect(within(screen.getByRole('group', { name: 'Apostador 2' })).queryByText('Sin 5%')).toBeNull();
  });

  it('en el teléfono, en el renglón de la pareja y al corregirla', async () => {
    onPhone();
    const user = userEvent.setup();
    const footer = document.body.appendChild(document.createElement('div'));
    const phone = { step: 'review', go: vi.fn(), moved: false, stale: false, footer };
    renderWithTheme(<RoundForm region={REGIONS.CUBA} agenda={agenda([koki, mario])} draft={draft()} phone={phone} onSubmit={vi.fn()} />);
    const line = screen.getByRole('button', { name: 'Editar Koki 20 contra Mario 20' });
    expect(within(line).getAllByText('Sin 5%')).toHaveLength(1);
    await user.click(line);
    const sheet = within(screen.getByRole('dialog', { name: 'Corregir apuesta' }));
    expect(within(sheet.getByRole('group', { name: 'Apostador 1' })).getByText('Sin 5%')).toBeTruthy();
    expect(within(sheet.getByRole('group', { name: 'Apostador 2' })).queryByText('Sin 5%')).toBeNull();
    footer.remove();
  });

  const entry = (id, name, selectedColor, commissionExempt) => ({
    id, bettorId: id, bettorName: name, phone: '+5353510001', selectedColor, amountBet: 20, rawAmount: 20, pair: 1,
    status: selectedColor === 'AZUL' ? 'WON' : 'LOST', netProfit: selectedColor === 'AZUL' ? 20 : 0, commissionExempt, whatsappStatus: 'SENT',
  });
  const entries = [entry('koki', 'Koki', 'AZUL', true), entry('mario', 'Mario', 'BLANCO', false)];
  const items = (label) => within(screen.getByRole('list', { name: label })).getAllByRole('listitem');

  it('en el cálculo, junto al nombre, y la regla lo explica', () => {
    const settlement = normalizeSettlement({ region: 'CUBA', winnerColor: 'AZUL', entries, totalMoved: 40 });
    renderWithTheme(<SettlementView settlement={settlement} region={REGIONS.CUBA} title="Pelea 1" />);
    const [first, second] = items('Operaciones calculadas');
    expect(within(first).getByText('Sin 5%')).toBeTruthy();
    expect(within(second).queryByText('Sin 5%')).toBeNull();
    expect(screen.getByText(/Quien tiene «Sin 5%» gana el 100%/)).toBeTruthy();
    expect(screen.getByText('Ganancias netas')).toBeTruthy(); // ya no todo es el 95 %
  });

  it('sin marcados, el cálculo dice lo de siempre', () => {
    const settlement = normalizeSettlement({ region: 'CUBA', winnerColor: 'AZUL', entries: [entry('a', 'Ana', 'AZUL', false), entry('b', 'Beto', 'BLANCO', false)] });
    renderWithTheme(<SettlementView settlement={settlement} region={REGIONS.CUBA} title="Pelea 1" />);
    expect(screen.getByText('Ganancias netas (95%)')).toBeTruthy();
    expect(screen.queryByText(/Sin 5%/)).toBeNull();
  });

  it('en el teléfono, en la lista de mensajes por enviar', () => {
    const calculation = normalizeSettlement({ region: 'CUBA', winnerColor: 'AZUL', entries });
    const messages = [{ key: 'k', type: 'SINGLE_WIN', phone: '+5353510001', names: ['Koki'], text: 'KOKI GANAS' }];
    renderWithTheme(<PhoneMessages result={{ messages, calculation, request: { currency: 'USD', bettors: [] } }} onChooseCurrency={vi.fn()} onEditRate={vi.fn()} />);
    const row = within(screen.getByRole('list', { name: 'Mensajes' })).getByRole('button', { name: /Koki/ });
    expect(within(row).getByText('Sin 5%')).toBeTruthy();
  });

  it('en el teléfono, en las correcciones de una edición', async () => {
    onPhone();
    const user = userEvent.setup();
    const saved = [entry('koki', 'Koki', 'AZUL', true), { ...entry('mario', 'Mario', 'BLANCO', false), phone: mario.phone }];
    const round = { id: 'r1', region: 'CUBA', currency: 'USD', winnerColor: 'AZUL', revision: 1, fightDate: '2026-12-25', fightNumber: 8, createdAt: '2026-12-25T12:00:00Z', entries: saved };
    vi.spyOn(axiosClient, 'get').mockImplementation(async (url) =>
      url.includes('history') ? { data: { rounds: [round], pagination: { total: 1 } } } : { data: { bettors: [koki, mario] } },
    );
    vi.spyOn(axiosClient, 'post').mockResolvedValue({
      data: { revision: 1, settlement: round, bank: {}, messages: { resend: [{ phone: koki.phone, reasons: ['text_changed'] }], unchanged: 1, removed: [] }, previews: [] },
    });
    renderWithTheme(
      <MemoryRouter>
        <BankProvider>
          <NotificationsProvider>
            <EditRoundPage id="r1" />
          </NotificationsProvider>
        </BankProvider>
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('button', { name: 'Vista previa' }));
    const item = await screen.findByTestId('resend-item');
    expect(within(item).getByText('Sin 5%')).toBeTruthy();
    expect(screen.getByText(/Quien tiene «Sin 5%» gana el 100%/)).toBeTruthy();
  });

  it('en una pelea guardada vale la copia de la jugada', () => {
    const round = normalizeRound({ id: 'r1', region: 'CUBA', currency: 'USD', winnerColor: 'AZUL', entries });
    renderWithTheme(
      <MemoryRouter>
        <RoundEntries round={round} region={REGIONS.CUBA} />
      </MemoryRouter>,
    );
    const [first, second] = screen.getAllByTestId('round-entry');
    expect(within(first).getByText('Sin 5%')).toBeTruthy();
    expect(within(second).queryByText('Sin 5%')).toBeNull();
  });

  it('al editar, quien ya estaba conserva su copia aunque la agenda diga otra cosa', async () => {
    const saved = [entry('koki', 'Koki', 'AZUL', false), { ...entry('mario', 'Mario', 'BLANCO', true), phone: mario.phone }];
    vi.spyOn(axiosClient, 'get').mockImplementation(async (url) => {
      if (url.includes('history')) {
        return { data: { rounds: [{ id: 'r1', region: 'CUBA', currency: 'USD', winnerColor: 'AZUL', revision: 1, fightDate: '2026-12-25', fightNumber: 8, createdAt: '2026-12-25T12:00:00Z', entries: saved }], pagination: { total: 1 } } };
      }
      return { data: { bettors: [koki, mario] } }; // hoy la agenda dice lo contrario
    });
    renderWithTheme(
      <MemoryRouter>
        <BankProvider>
          <NotificationsProvider>
            <EditRoundPage id="r1" />
          </NotificationsProvider>
        </BankProvider>
      </MemoryRouter>,
    );
    const first = await screen.findByRole('group', { name: 'Apostador 1' });
    await waitFor(() => expect(within(screen.getByRole('group', { name: 'Apostador 2' })).getByText('Sin 5%')).toBeTruthy());
    expect(within(first).queryByText('Sin 5%')).toBeNull();
  });
});

describe('número de pelea', () => {
  it.each([['CUBA'], ['RD']])('el formulario lo muestra en %s', (code) => {
    renderWithTheme(<RoundForm region={REGIONS[code]} agenda={{ bettors: [], upsert: vi.fn() }} onSubmit={vi.fn()} />);
    expect(screen.getByLabelText('Pelea n.º')).toBeTruthy();
  });
});
