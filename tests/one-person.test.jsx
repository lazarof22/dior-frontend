import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { normalizeRound, normalizeSettlement } from '@/api/normalizers';
import PhoneMessages from '@/components/rounds/PhoneMessages';
import RoundEntries from '@/components/rounds/RoundEntries';
import RoundForm from '@/components/rounds/RoundForm';
import WhatsAppPreview from '@/components/rounds/WhatsAppPreview';
import { REGIONS } from '@/utils/regions';
import { VIRADO_LABEL } from '@/utils/virado';
import { renderWithTheme } from './helpers';

/** Quién es «una persona» en el panel (S19, regla S7): en lo cargado a mano, mismo teléfono y mismo nombre. */

describe('«Se vira» al cargar', () => {
  const load = async (first, second) => {
    const user = userEvent.setup();
    renderWithTheme(<RoundForm region={REGIONS.CUBA} onSubmit={vi.fn()} />);
    for (const [index, name] of [first, second].entries()) {
      const row = within(screen.getByRole('group', { name: `Apostador ${index + 1}` }));
      await user.type(row.getByLabelText(`${index + 1}. Nombre`), name);
      await user.type(row.getByLabelText('Teléfono WhatsApp'), '53512345');
    }
    return screen.queryAllByText(VIRADO_LABEL).length;
  };

  it('marca a la misma persona en los dos lados, aunque escriba el nombre distinto', async () => {
    expect(await load('Kóki', 'koki.')).toBe(2);
  });

  it('no junta a dos personas que comparten teléfono', async () => {
    expect(await load('Ana', 'Beto')).toBe(0);
  });
});

describe('reenviar los fallidos de una pelea', () => {
  const entry = (id, bettorName, selectedColor = 'AZUL') => ({
    id, bettorName, phone: '53512345', phoneE164: '+5353512345', selectedColor, amountBet: 20, netProfit: 19,
    status: selectedColor === 'AZUL' ? 'WON' : 'LOST', whatsappType: selectedColor === 'AZUL' ? 'SINGLE_WIN' : 'SINGLE_LOSS',
    whatsappStatus: 'FAILED', whatsappError: 'delivery_failed',
  });
  const show = (entries, extra = {}) =>
    renderWithTheme(
      <MemoryRouter>
        <RoundEntries round={normalizeRound({ id: 'r1', region: 'CUBA', winnerColor: 'AZUL', fightDate: '2026-12-25', entries, ...extra })} region={REGIONS.CUBA} onResend={vi.fn()} />
      </MemoryRouter>,
    );

  it('cuenta un mensaje por persona: mismo teléfono y mismo nombre', () => {
    show([entry('a', 'Koki'), entry('b', 'koki.'), entry('c', 'Beto', 'BLANCO')]);
    expect(screen.getByRole('button', { name: 'Reenviar fallidos (2)' })).toBeTruthy();
  });

  it('en una pelea anterior a la agenda cuenta como se envió: uno por apuesta', () => {
    show([entry('a', 'Koki'), entry('b', 'Koki')], { fightDate: null });
    expect(screen.getByRole('button', { name: 'Reenviar fallidos (2)' })).toBeTruthy();
  });
});

describe('la lista de mensajes por enviar', () => {
  const op = (id, bettorName, selectedColor, amountBet, pair) => ({
    id, bettorId: id.startsWith('k') ? 'k' : 'm', bettorName, phone: id.startsWith('k') ? '+5353510001' : '+5353510002', selectedColor, amountBet, pair,
    netProfit: selectedColor === 'AZUL' ? amountBet : 0, status: selectedColor === 'AZUL' ? 'WON' : 'LOST',
  });
  const calculation = normalizeSettlement({ region: 'CUBA', winnerColor: 'AZUL', entries: [op('k1', 'Koki', 'AZUL', 20, 1), op('m1', 'Mario', 'BLANCO', 20, 1), op('k2', 'Koki', 'AZUL', 10, 2), op('m2', 'Mario', 'BLANCO', 10, 2)] });
  const messages = [
    { key: 'k', type: 'SINGLE_WIN', phone: '+5353510001', names: ['Koki'], text: 'KOKI\nGANAS $20\nGANAS $10' },
    { key: 'm', type: 'SINGLE_LOSS', phone: '+5353510002', names: ['Mario'], text: 'MARIO\nPIERDES $20\nPIERDES $10' },
  ];

  it('quien tiene varias apuestas sale una sola vez, con el total', () => {
    renderWithTheme(<PhoneMessages result={{ messages, calculation, request: { currency: 'USD', bettors: [] } }} onChooseCurrency={vi.fn()} onEditRate={vi.fn()} />);
    const rows = within(screen.getByRole('list', { name: 'Mensajes' })).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual(['KokiContra Mario+$30.00', 'MarioContra Koki-$30.00']);
  });

  it('en computadora dice que es uno por persona con todas sus apuestas', () => {
    renderWithTheme(<WhatsAppPreview messages={messages} settlement={calculation} />);
    expect(screen.getByTestId('whatsapp-count').textContent).toBe('Se enviarán 2 mensajes · uno por persona, con todas sus apuestas.');
  });
});
