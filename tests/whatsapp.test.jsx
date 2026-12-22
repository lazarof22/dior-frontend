import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import axiosClient from '@/api/axiosClient';
import RoundEntries, { whatsappState, whatsappSummary } from '@/components/rounds/RoundEntries';
import CorrectPhoneDialog from '@/components/rounds/CorrectPhoneDialog';
import { WhatsappProvider } from '@/context/WhatsappContext';
import WhatsappPage from '@/pages/WhatsappPage';
import { describeWhatsappError } from '@/utils/whatsappErrors';
import { normalizeRound } from '@/api/normalizers';
import { REGIONS } from '@/utils/regions';
import { renderWithTheme } from './helpers';

const OUTBOX = { pending: 2, sent: 40, failed: 1, oldestPendingAt: '2026-12-08T03:04:05.000Z', nextAttemptAt: null };
const STATUS = { provider: 'baileys', status: 'connected', qr: null, phone: '18095551234', connectedSince: '2026-12-08T01:00:00.000Z' };

const entry = (id, name, whatsappStatus, whatsappError = null) => ({
  id, bettorName: name, phone: '53512345', phoneE164: whatsappError === 'invalid_phone' ? null : '+5353512345', selectedColor: 'AZUL',
  rawAmount: 20, amountCurrency: 'USD', amountBet: 20, netProfit: 19, status: 'WON', whatsappType: 'SINGLE_WIN', whatsappStatus, whatsappError,
});
const round = (extra = {}) =>
  normalizeRound({
    id: 'r1', region: 'CUBA', currency: 'USD', winnerColor: 'AZUL', revision: 0,
    entries: [entry('a', 'Ana', 'SENT'), entry('b', 'Beto', 'FAILED', 'whatsapp_rejected_463'), entry('c', 'Carla', 'FAILED', 'invalid_phone')],
    ...extra,
  });

describe('textos de los errores de WhatsApp', () => {
  it('traduce los códigos del backend y conserva los detalles que no conoce', () => {
    expect(describeWhatsappError('whatsapp_rejected_463')).toMatch(/restringi/);
    expect(describeWhatsappError('whatsapp_rejected_500')).toBe('WhatsApp rechazó el mensaje (código 500).');
    expect(describeWhatsappError('whatsapp_rejected')).toBe('WhatsApp rechazó el mensaje.');
    expect(describeWhatsappError('max_attempts_exceeded')).toMatch(/pudo haber llegado/);
    expect(describeWhatsappError('Twilio respondió 500')).toBe('No se pudo enviar: Twilio respondió 500');
    expect(describeWhatsappError(null)).toBeNull();
  });

  it('muestra como cancelado, y no como fallido, lo que frenó una anulación', () => {
    const op = { whatsappStatus: 'FAILED', whatsappError: 'round_voided' };
    expect(whatsappState(op).label).toBe('Cancelado');
    expect(whatsappSummary([op])).toBe('1 cancelado');
  });
});

describe('acciones sobre los mensajes de una ronda', () => {
  const renderEntries = (props = {}) => {
    const onResend = vi.fn().mockResolvedValue(undefined);
    const onFixPhone = vi.fn();
    renderWithTheme(<RoundEntries round={round()} region={REGIONS.CUBA} onResend={onResend} onFixPhone={onFixPhone} {...props} />);
    return { user: userEvent.setup(), onResend, onFixPhone };
  };

  it('reenvía uno o todos los fallidos, y solo ofrece corregir lo que no salió', async () => {
    const { user, onResend, onFixPhone } = renderEntries();
    await user.click(screen.getByRole('button', { name: 'Reenviar mensaje de Beto' }));
    expect(onResend).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'r1' }), ['b']);
    await user.click(screen.getByRole('button', { name: 'Reenviar fallidos (1)' }));
    expect(onResend).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'r1' }));

    expect(screen.queryByRole('button', { name: 'Reenviar mensaje de Carla' })).toBeNull(); // sin teléfono válido no hay a quién
    expect(screen.queryByRole('button', { name: 'Corregir teléfono de Ana' })).toBeNull(); // ya se envió
    await user.click(screen.getByRole('button', { name: 'Corregir teléfono de Carla' }));
    expect(onFixPhone).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }), expect.objectContaining({ id: 'c' }));
  });

  it('no ofrece acciones en una ronda anulada', () => {
    renderEntries({ round: round({ voidedAt: '2026-12-08T01:00:00.000Z' }) });
    expect(screen.queryByRole('button', { name: /Reenviar|Corregir/ })).toBeNull();
  });
});

describe('corregir teléfono', () => {
  const open = (props = {}) => {
    const onFixed = vi.fn();
    const target = round();
    renderWithTheme(<CorrectPhoneDialog open round={target} entry={target.operations[2]} onClose={vi.fn()} onFixed={onFixed} {...props} />);
    return { user: userEvent.setup(), onFixed };
  };
  const save = () => screen.getByRole('button', { name: 'Guardar y enviar' });

  it('envía el número nuevo y avisa el resultado', async () => {
    const patch = vi.spyOn(axiosClient, 'patch').mockResolvedValue({ data: { entry: entry('c', 'Carla', 'PENDING'), sendable: true, revision: 1 } });
    const { user, onFixed } = open();
    expect(save().disabled).toBe(true); // todavía es el número guardado
    const field = screen.getByLabelText('Teléfono WhatsApp');
    await user.clear(field);
    await user.type(field, '53599999');
    await user.click(save());
    expect(patch).toHaveBeenCalledWith('/api/rounds/r1/entries/c/phone', { phone: '+5353599999' });
    expect(onFixed).toHaveBeenCalledWith(expect.objectContaining({ sendable: true }));
  });

  it('explica que el número se guardó pero no sirve, o que el mensaje ya salió', async () => {
    const patch = vi.spyOn(axiosClient, 'patch').mockResolvedValueOnce({ data: { entry: entry('c', 'Carla', 'FAILED', 'invalid_phone'), sendable: false, revision: 1 } });
    const { user } = open();
    const field = screen.getByLabelText('Teléfono WhatsApp');
    await user.clear(field);
    await user.type(field, '1234567');
    expect(save().disabled).toBe(true); // le falta un dígito: se avisa sin preguntarle al servidor
    expect(screen.getByText(/son 8 dígitos/)).toBeTruthy();
    await user.type(field, '1');
    await user.click(save());
    expect(await screen.findByText(/no es un número válido para Cuba/)).toBeTruthy();

    patch.mockRejectedValueOnce({ response: { status: 409, data: { error: { code: 'ALREADY_SENT', message: 'x' } } } });
    await user.type(field, '{Backspace}8');
    await user.click(save());
    expect(await screen.findByText(/ya se envió/)).toBeTruthy();
  });
});

describe('pantalla de WhatsApp', () => {
  let status;
  beforeEach(() => {
    status = { ...STATUS };
    vi.spyOn(axiosClient, 'get').mockImplementation(async (url) => ({ data: url.endsWith('/outbox') ? OUTBOX : status }));
  });
  afterEach(() => vi.useRealTimers());

  const renderPage = () =>
    renderWithTheme(
      <MemoryRouter initialEntries={['/whatsapp']}>
        <WhatsappProvider>
          <WhatsappPage />
        </WhatsappProvider>
      </MemoryRouter>,
    );

  it('muestra el número conectado y la cola de salida', async () => {
    renderPage();
    expect(await screen.findByText('Conectado')).toBeTruthy();
    expect(screen.getByText('+18095551234')).toBeTruthy();
    expect(within(screen.getByTestId('outbox-pending')).getByText('2')).toBeTruthy();
    expect(within(screen.getByTestId('outbox-failed')).getByText('1')).toBeTruthy();
    expect(screen.queryByTestId('whatsapp-qr')).toBeNull();
  });

  it('muestra el QR y pasa sola a conectado cuando se escanea', async () => {
    vi.useFakeTimers();
    status = { ...STATUS, status: 'qr', qr: '2@abc', phone: null, connectedSince: null };
    renderPage();
    await act(() => vi.advanceTimersByTimeAsync(10));
    expect(screen.getByTestId('whatsapp-qr')).toBeTruthy();
    status = { ...STATUS };
    await act(() => vi.advanceTimersByTimeAsync(4000));
    expect(screen.queryByTestId('whatsapp-qr')).toBeNull();
    expect(screen.getByText('Conectado')).toBeTruthy();
  });

  it('desvincula solo después de confirmar', async () => {
    const post = vi.spyOn(axiosClient, 'post').mockResolvedValue({ data: { status: 'connecting' } });
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Desvincular' }));
    expect(post).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desvincular teléfono' }));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/whatsapp/unlink', undefined, expect.anything()));
  });

  it('no ofrece vincular cuando el servidor no usa un teléfono, y avisa si no responde', async () => {
    status = { provider: 'console', status: 'not_applicable', qr: null, phone: null, connectedSince: null };
    const { unmount } = renderPage();
    expect(await screen.findByText('Sin teléfono vinculado')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reconectar' })).toBeNull();
    unmount();

    axiosClient.get.mockRejectedValue(Object.assign(new Error('x'), { code: 'ERR_NETWORK' }));
    renderPage();
    expect(await screen.findByText(/No se pudo conectar con el servidor/)).toBeTruthy();
  });
});
