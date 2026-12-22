import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HistoryTable from '@/components/rounds/HistoryTable';
import RoundEntries from '@/components/rounds/RoundEntries';
import RoundForm from '@/components/rounds/RoundForm';
import { REGIONS } from '@/utils/regions';
import { renderWithTheme } from './helpers';

const row = (index) => within(screen.getByRole('group', { name: `Apostador ${index}` }));
const nameField = (index) => row(index).getByLabelText(`${index}. Nombre`);

describe('formulario de apostadores', () => {
  const setup = () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    renderWithTheme(<RoundForm region={REGIONS.CUBA} onSubmit={onSubmit} />);
    return { user: userEvent.setup(), onSubmit };
  };

  it('al agregar un apostador deja el cursor en su nombre', async () => {
    const { user } = setup();
    expect(document.activeElement).toBe(document.body); // al abrir no se roba el foco
    await user.click(screen.getByRole('button', { name: 'Agregar apostador' }));
    expect(document.activeElement).toBe(nameField(3));
  });

  it('si falta un dato no envía y lleva al primer campo con error, también al reintentar', async () => {
    const { user, onSubmit } = setup();
    await user.type(nameField(1), 'Ana');
    await user.click(screen.getByRole('button', { name: 'Realizar Cálculos' }));
    expect(document.activeElement).toBe(row(1).getByLabelText('Teléfono WhatsApp'));

    await user.type(row(1).getByLabelText('Teléfono WhatsApp'), '53512345');
    await user.type(row(1).getByLabelText('Monto'), '20');
    await user.click(screen.getByRole('button', { name: 'Realizar Cálculos' }));
    expect(document.activeElement).toBe(nameField(2));
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('jugadas de una ronda', () => {
  const entry = (id, patch) => ({
    id, name: `Jugador ${id}`, phone: '1234567', side: 'AZUL', won: true, amount: 10, net: 9.5, loss: 0,
    rawAmount: 10, rawCurrency: 'USD', whatsappType: 'WIN', whatsappStatus: 'FAILED', whatsappError: 'invalid_phone', ...patch,
  });
  const show = (operations, extra = {}) =>
    renderWithTheme(
      <RoundEntries round={{ id: 'r1', currency: 'USD', voided: false, operations, ...extra }} region={REGIONS.CUBA} onResend={vi.fn()} onFixPhone={vi.fn()} />,
    );

  it('avisa una sola vez cuántos teléfonos hay que corregir', () => {
    show([entry('a'), entry('b'), entry('c', { phone: '+5353512345', whatsappStatus: 'SENT', whatsappError: null })]);
    expect(screen.getByTestId('invalid-phones').textContent).toMatch(/^2 jugadas con teléfono inválido/);
    expect(screen.queryByText(/no es válido para la región/)).toBeNull();
    expect(screen.getAllByRole('button', { name: /Corregir teléfono/ })).toHaveLength(2);
  });

  it('mantiene en su fila el motivo de un envío fallido y no lo cuenta como teléfono inválido', () => {
    show([entry('a', { phone: '+5353512345', whatsappError: 'timeout' })]);
    expect(screen.queryByTestId('invalid-phones')).toBeNull();
    expect(screen.getByRole('button', { name: 'Reenviar mensaje de Jugador a' })).toBeTruthy();
  });

  it('no pide corregir teléfonos en una ronda anulada', () => {
    show([entry('a')], { voided: true });
    expect(screen.queryByTestId('invalid-phones')).toBeNull();
  });
});

describe('historial', () => {
  beforeEach(() => vi.clearAllMocks());

  it('tiene el buscador junto al título y avisa lo que se escribe', async () => {
    const onQueryChange = vi.fn();
    renderWithTheme(
      <HistoryTable rounds={[]} total={0} loading={false} region={REGIONS.CUBA} filters={{ region: 'CUBA', currency: 'ALL', voided: false }} onFiltersChange={vi.fn()} page={0} pageSize={5} onPageChange={vi.fn()} onPageSizeChange={vi.fn()} query="" onQueryChange={onQueryChange} />,
    );
    await userEvent.setup().type(screen.getByRole('textbox', { name: 'Buscar en el historial' }), 'A');
    expect(onQueryChange).toHaveBeenCalledWith('A');
  });
});
