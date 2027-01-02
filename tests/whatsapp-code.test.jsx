import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import axiosClient from '@/api/axiosClient';
import { WhatsappProvider } from '@/context/WhatsappContext';
import WhatsappPage from '@/pages/WhatsappPage';
import { phoneScreen, renderWithTheme } from './helpers';

/** Vincular con código (S23). */

const OUTBOX = { pending: 0, sent: 0, failed: 0 };
const waiting = (extra = {}) => ({ provider: 'baileys', status: 'qr', qr: '2@abc', phone: null, connectedSince: null, pairing: null, ...extra });
const pairingIn = (ms) => ({ code: 'AB12CD34', phone: '+5353512345', expiresAt: new Date(Date.now() + ms).toISOString() });

let status;
let post;
let remove;
let user;
const restoreScreen = [];

beforeEach(() => {
  user = userEvent.setup();
  status = waiting();
  vi.spyOn(axiosClient, 'get').mockImplementation(async (url) => ({ data: url.endsWith('/outbox') ? OUTBOX : status }));
  post = vi.spyOn(axiosClient, 'post').mockImplementation(async () => {
    const pairing = pairingIn(180_000);
    status = waiting({ qr: null, pairing });
    return { data: pairing };
  });
  remove = vi.spyOn(axiosClient, 'delete').mockImplementation(async () => {
    status = waiting();
    return { data: { status: 'connecting' } };
  });
});
afterEach(() => {
  restoreScreen.splice(0).forEach((restore) => restore());
  delete document.execCommand;
  vi.useRealTimers();
});

const open = () =>
  renderWithTheme(
    <MemoryRouter initialEntries={['/whatsapp']}>
      <WhatsappProvider>
        <WhatsappPage />
      </WhatsappProvider>
    </MemoryRouter>,
  );
const button = (name) => screen.getByRole('button', { name });
const mode = (name) => within(screen.getByRole('group', { name: 'Cómo vincular' })).getByRole('button', { name });
const number = () => screen.getByLabelText('Teléfono WhatsApp');
const code = () => screen.getByTestId('pairing-code');
const phoneMode = () => restoreScreen.push(phoneScreen());

describe('cómo vincular', () => {
  it('en el teléfono abre en «Con código»', async () => {
    phoneMode();
    open();
    await waitFor(() => expect(mode('Con código').getAttribute('aria-pressed')).toBe('true'));
    expect(number()).toBeTruthy();
    expect(screen.queryByTestId('whatsapp-qr')).toBeNull();
    await user.click(mode('Con QR'));
    expect(screen.getByTestId('whatsapp-qr')).toBeTruthy();
  });

  it('en computadora abre en «Con QR»', async () => {
    open();
    expect(await screen.findByTestId('whatsapp-qr')).toBeTruthy();
    expect(mode('Con QR').getAttribute('aria-pressed')).toBe('true');
    await user.click(mode('Con código'));
    expect(number()).toBeTruthy();
    expect(screen.queryByTestId('whatsapp-qr')).toBeNull();
  });

  it('pide el código con el país elegido y lo muestra en dos grupos, con pasos y tiempo', async () => {
    phoneMode();
    open();
    await screen.findByRole('button', { name: 'Pedir código' });
    await user.type(number(), '5351');
    await user.click(button('Pedir código'));
    expect(post).not.toHaveBeenCalled(); // un número imposible ni se manda
    await user.type(number(), '2345');
    await user.click(button('Pedir código'));

    expect(post).toHaveBeenCalledWith('/api/whatsapp/pairing-code', { phone: '+5353512345' }, expect.anything());
    await waitFor(() => expect(code().textContent).toBe('AB12CD34'));
    expect([...code().children].map((group) => group.textContent)).toEqual(['AB12', 'CD34']);
    expect(screen.getByText(/Dispositivos vinculados/)).toBeTruthy();
    expect(screen.getByText(/Vincular con el número de teléfono/)).toBeTruthy();
    expect(screen.getByText(/Vence en (3:00|2:5\d)/)).toBeTruthy();
    expect(screen.getByText(/\+5353512345/)).toBeTruthy();
  });

  it('al volver a la página sigue el código vigente, también en computadora', async () => {
    status = waiting({ qr: null, pairing: pairingIn(100_000) });
    open();
    await waitFor(() => expect(code().textContent).toBe('AB12CD34'));
    expect(mode('Con código').getAttribute('aria-pressed')).toBe('true');
    expect(post).not.toHaveBeenCalled();
    await user.click(mode('Con QR'));
    expect(screen.queryByTestId('whatsapp-qr')).toBeNull(); // con un código pedido no hay QR
    await user.click(button('Cancelar el código y ver el QR'));
    expect(remove).toHaveBeenCalledWith('/api/whatsapp/pairing-code', expect.anything());
    expect(await screen.findByTestId('whatsapp-qr')).toBeTruthy();
  });

  it('«Pedir otro código» lo pide para el mismo número y «Cancelar» vuelve al formulario', async () => {
    phoneMode();
    status = waiting({ qr: null, pairing: pairingIn(100_000) });
    open();
    await waitFor(() => expect(code()).toBeTruthy());
    await user.click(button('Pedir otro código'));
    expect(post).toHaveBeenCalledWith('/api/whatsapp/pairing-code', { phone: '+5353512345' }, expect.anything());
    await user.click(button('Cancelar código'));
    expect(remove).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('pairing-code')).toBeNull());
    expect(button('Pedir código')).toBeTruthy();
  });

  it('dice cuando el código venció, y cuando el servidor lo quitó vuelve a pedirlo', async () => {
    phoneMode();
    vi.useFakeTimers();
    status = waiting({ qr: null, pairing: pairingIn(2_000) });
    open();
    await act(() => vi.advanceTimersByTimeAsync(10));
    expect(screen.getByText(/Vence en 0:0/)).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(2_500));
    expect(screen.getByText('El código venció. Pide otro.')).toBeTruthy();
    status = waiting();
    await act(() => vi.advanceTimersByTimeAsync(4_000));
    expect(screen.queryByTestId('pairing-code')).toBeNull();
    expect(screen.getByText(/El código ya no sirve/)).toBeTruthy();
    expect(number().value).toBe('53512345'); // no hay que escribirlo otra vez
  });
});

describe('copiar el código', () => {
  beforeEach(() => {
    phoneMode();
    status = waiting({ qr: null, pairing: pairingIn(100_000) });
  });

  it('copia el código sin guion', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: write } });
    open();
    await waitFor(() => expect(code()).toBeTruthy());
    fireEvent.click(button('Copiar'));
    expect(await screen.findByText('Código copiado.')).toBeTruthy();
    expect(write).toHaveBeenCalledWith('AB12CD34');
  });

  it('sin portapapeles usa la copia antigua, y si tampoco, lo dice', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    let copied;
    document.execCommand = vi.fn(() => {
      copied = document.activeElement.value;
      return true;
    });
    open();
    await waitFor(() => expect(code()).toBeTruthy());
    fireEvent.click(button('Copiar'));
    expect(await screen.findByText('Código copiado.')).toBeTruthy();
    expect(copied).toBe('AB12CD34');

    document.execCommand = vi.fn(() => false);
    fireEvent.click(button('Copiar'));
    expect(await screen.findByText('No se pudo copiar: escríbelo a mano.')).toBeTruthy();
  });
});

describe('cuando no se puede', () => {
  it.each([
    [503, 'PAIRING_UNAVAILABLE', 'No se pudo pedir el código. Espera un momento e inténtalo de nuevo.'],
    [409, 'ALREADY_CONNECTED', 'Ese WhatsApp ya está vinculado.'],
    [409, 'NOT_APPLICABLE', 'El servidor no envía desde un teléfono propio: no hace falta vincular ninguno.'],
    [400, 'VALIDATION_ERROR', 'Ese número no es válido. Revisa el país y el número.'],
  ])('%i %s se explica en palabras', async (httpStatus, errorCode, text) => {
    phoneMode();
    post.mockRejectedValue({ response: { status: httpStatus, data: { error: { code: errorCode, message: 'phone no es válido' } } } });
    open();
    await screen.findByRole('button', { name: 'Pedir código' });
    await user.type(number(), '53512345');
    await user.click(button('Pedir código'));
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.queryByTestId('pairing-code')).toBeNull();
  });

  it('un servidor anterior, sin `pairing`, muestra solo el QR', async () => {
    phoneMode();
    status = waiting();
    delete status.pairing;
    open();
    expect(await screen.findByTestId('whatsapp-qr')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Cómo vincular' })).toBeNull();
  });

  it('ya vinculado no ofrece vincular', async () => {
    status = waiting({ status: 'connected', qr: null, phone: '18095551234' });
    open();
    expect(await screen.findByText('Conectado')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Cómo vincular' })).toBeNull();
  });
});
