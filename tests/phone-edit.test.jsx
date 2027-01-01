import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import axiosClient from '@/api/axiosClient';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import { BankProvider } from '@/context/BankContext';
import { NotificationsProvider } from '@/context/NotificationsContext';
import EditRoundPage from '@/pages/EditRoundPage';
import { phoneScreen, renderWithTheme, turningScreen } from './helpers';

/** «Editar pelea» en el teléfono: dos pasos (Revisar, Confirmar). Una prueba por regla (S11-S13). */

const koki = { id: 'k', name: 'Koki', phone: '+5353510001', active: true };
const mario = { id: 'm', name: 'Mario', phone: '+5353510002', active: true };

const entry = (bettor, selectedColor, rawAmount) => ({
  id: `e-${bettor.id}`,
  bettorId: bettor.id,
  bettorName: bettor.name,
  phone: bettor.phone,
  selectedColor,
  rawAmount,
  amountBet: rawAmount,
  amountCurrency: 'USD',
  status: selectedColor === 'AZUL' ? 'WON' : 'LOST',
});
const roundData = (extra = {}) => ({
  id: 'r1',
  fightNumber: 8,
  fightDate: '2026-12-25',
  region: 'CUBA',
  currency: 'USD',
  winnerColor: 'AZUL',
  revision: 1,
  createdAt: '2026-12-25T12:00:00Z',
  photoUrl: 'https://x/foto.jpg',
  entries: [entry(koki, 'AZUL', 20), entry(mario, 'BLANCO', 16)],
  ...extra,
});

const lost = () => new AxiosError('Network Error', AxiosError.ERR_NETWORK);
const rejected = (status, code, message) => new AxiosError(message, 'ERR_BAD_REQUEST', {}, {}, { status, data: { error: { code, message } } });

let current; // la ronda como está hoy en el servidor
let server; // lo que contesta la vista previa además de la liquidación
let post;
let put;
let user;

const previewOf = (body) => ({
  settlement: {
    region: body.region,
    currency: body.currency,
    winnerColor: body.winnerColor,
    exchangeRate: body.exchangeRate,
    totalMoved: body.entries.reduce((total, item) => total + item.amountBet, 0),
    bankProfit: 1,
    netMargin: 3,
    entries: body.entries.map((item, i) => ({ ...item, id: `n${i}`, rawAmount: item.amountBet, status: item.selectedColor === body.winnerColor ? 'WON' : 'LOST' })),
  },
  revision: server.revision,
  bank: { before: { totalBalanceUSD: 100, totalBalanceCUP: 5000 }, after: { totalBalanceUSD: 101, totalBalanceCUP: 5000 } },
  messages: { resend: [{ phone: koki.phone, reasons: ['amounts_changed'] }], unchanged: server.unchanged, removed: server.removed },
  previews: [{ phone: koki.phone, bettorNames: ['Koki'], type: 'SINGLE_WIN', caption: server.caption }],
  previewToken: server.token,
  fightNumberTaken: server.taken,
});

const restoreScreen = [];
beforeEach(() => {
  restoreScreen.push(phoneScreen());
  Element.prototype.scrollIntoView = vi.fn(); // jsdom no lo tiene
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:foto');
  globalThis.URL.revokeObjectURL = vi.fn();
  user = userEvent.setup();
  current = roundData();
  server = { revision: 1, token: 'huella', caption: 'KOKI PELEA 8 CORREGIDA', unchanged: 1, removed: [], taken: false };
  vi.spyOn(axiosClient, 'get').mockImplementation(async (url) => {
    if (url.includes('history')) return { data: { rounds: [current], pagination: { total: 1 } } };
    if (url.includes('bank')) return { data: { totalBalanceUSD: 100, totalBalanceCUP: 5000 } };
    return { data: { bettors: [koki, mario] } };
  });
  post = vi.spyOn(axiosClient, 'post').mockImplementation(async (url, body) => ({ data: previewOf(body) }));
  put = vi.spyOn(axiosClient, 'put').mockImplementation(async () => ({
    data: { round: roundData({ revision: 2 }), queued: 1, messages: { resend: [{ phone: koki.phone, reasons: [] }], unchanged: 1, removed: [] } },
  }));
});
afterEach(() => restoreScreen.pop()());

function Home() {
  const location = useLocation();
  return <p data-testid="home">{location.state?.flash?.message ?? `${location.search}${location.hash}`}</p>;
}
const open = () =>
  renderWithTheme(
    <MemoryRouter initialEntries={['/rondas/r1/editar']}>
      <BankProvider>
        <NotificationsProvider>
          <Routes>
            <Route path="/rondas/:id/editar" element={<EditRoundPage id="r1" />} />
            <Route path="/" element={<Home />} />
          </Routes>
        </NotificationsProvider>
      </BankProvider>
    </MemoryRouter>,
  );

const button = (name) => screen.getByRole('button', { name });
const queryButton = (name) => screen.queryByRole('button', { name });
const heading = (name) => screen.getByRole('heading', { name });
const winner = (name) => within(screen.getByRole('radiogroup', { name: 'Quién ganó' })).getByRole('radio', { name });
const sheet = (name) => within(screen.getByRole('dialog', { name }));
const closed = (name) => waitFor(() => expect(screen.queryByRole('dialog', { name })).toBeNull());
/** La pareja de la ronda guardada (sin `pair`: las dos vecinas se juntan), con el monto de Koki. */
const bets = (amount = 20) => `Editar Koki ${amount} contra Mario 16`;
const previews = () => post.mock.calls.filter(([url]) => url.endsWith('/preview')).map(([, body]) => body);
const step = () => screen.getByRole('list', { name: 'Pasos' }).querySelector('[aria-current="step"]').textContent;
const checkbox = () => screen.getByRole('checkbox');
const reason = () => screen.getByRole('textbox', { name: /Motivo de la edición/ });
const confirmButton = () => button('Confirmar edición');
const height = (element) => getComputedStyle(element).minHeight;

/** Abre la pelea y espera el paso «Revisar». */
async function review() {
  open();
  await screen.findAllByRole('button', { name: /^Editar Koki/ });
}
async function toConfirm() {
  await user.click(button('Vista previa'));
  await screen.findByRole('button', { name: 'Confirmar edición' });
}
async function confirm() {
  await user.click(checkbox());
  await user.click(confirmButton());
}
/** Cambia el monto de la primera apuesta del renglón. */
async function changeAmount(row, amount) {
  await user.click(button(row));
  const [field] = sheet('Corregir apuesta').getAllByRole('textbox', { name: 'Monto' });
  await user.clear(field);
  await user.type(field, amount);
  await user.click(sheet('Corregir apuesta').getByRole('button', { name: 'Listo' }));
  await closed('Corregir apuesta');
}

describe('S12 · paso 1, Revisar', () => {
  it('son dos pasos, con el ganador guardado primero y el botón «Vista previa»', async () => {
    await review();
    expect(within(screen.getByRole('list', { name: 'Pasos' })).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Revisar', 'Confirmar']);
    expect(step()).toBe('Revisar');
    expect(screen.getByRole('heading', { level: 1, name: 'Editar pelea 8' })).toBeTruthy();
    expect(winner(/Azul Arriba/).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Se guardó que ganó Azul Arriba. Si está mal, toca el otro.')).toBeTruthy();
    expect(within(screen.getByTestId('phone-footer')).getByRole('button', { name: 'Vista previa' })).toBeTruthy();
    expect(queryButton(/Realizar Cálculos|Calcular/)).toBeNull();
    expect(screen.queryByTestId('form-footer')).toBeNull();
  });

  it('las apuestas guardadas, sin `pair`, se ven de a dos; se editan una por una y se quitan de a dos', async () => {
    const more = (bettor, selectedColor, amount) => ({ ...entry(bettor, selectedColor, amount), id: `e2-${bettor.id}` });
    current = roundData({ entries: [entry(koki, 'AZUL', 20), entry(mario, 'BLANCO', 16), more(koki, 'AZUL', 5), more(mario, 'BLANCO', 4)] });
    await review();
    expect(screen.getByRole('heading', { name: /^2 parejas/ })).toBeTruthy();
    await changeAmount(bets(), '25');
    expect(button(bets(25))).toBeTruthy();
    await user.click(button('Editar Koki 5 contra Mario 4'));
    await user.click(sheet('Corregir apuesta').getByRole('button', { name: 'Quitar esta pareja' }));
    await waitFor(() => expect(queryButton('Editar Koki 5 contra Mario 4')).toBeNull());
    await toConfirm();
    expect(previews()[0].entries).toEqual([
      expect.objectContaining({ bettorId: 'k', amountBet: 25, phone: koki.phone, pair: 1 }),
      expect.objectContaining({ bettorId: 'm', amountBet: 16, phone: mario.phone, pair: 1 }),
    ]);
  });

  it('se cambian la región, el número de pelea, la moneda y el cambio', async () => {
    await review();
    await user.click(within(screen.getByRole('group', { name: 'Región de la ronda' })).getByRole('button', { name: 'Rep. Dominicana' }));
    await user.clear(screen.getByLabelText('Pelea n.º'));
    await user.type(screen.getByLabelText('Pelea n.º'), '9');
    await user.click(within(screen.getByRole('group', { name: 'Moneda de la apuesta' })).getByRole('button', { name: 'CUP' }));
    await user.type(screen.getByRole('textbox', { name: /Cambio \(CUP por 1 USD\)/ }), '400');
    // La moneda de cada mensaje ya se eligió al guardar la pelea: no se pregunta otra vez
    await toConfirm();
    expect(previews()[0]).toMatchObject({ region: 'RD', fightNumber: 9, currency: 'CUP', exchangeRate: 400 });
  });

  it('el botón dice lo que falta antes de la vista previa', async () => {
    await review();
    await changeAmount(bets(), '{Backspace}');
    expect(queryButton('Vista previa')).toBeNull();
    await user.click(button('Resolver 1 pendiente'));
    expect(document.activeElement.textContent).toContain('Falta resolver 1 cosa');
    expect(previews()).toHaveLength(0);
  });
});

describe('S12 · paso 2, Confirmar', () => {
  it('muestra el resultado y el banco antes y después en las dos monedas', async () => {
    await review();
    await toConfirm();
    expect(step()).toContain('Confirmar');
    await waitFor(() => expect(document.activeElement).toBe(heading(/Ganó Azul Arriba/)));
    expect(screen.getByText('Así quedaría la pelea si confirmas. Todavía no se guardó nada.')).toBeTruthy();
    expect(heading('Banco: antes y después de la edición')).toBeTruthy();
    const bank = (code) => within(screen.getByTestId(`bank-impact-${code}`));
    expect(bank('USD').getByTestId('bank-before').textContent).toBe('$100.00');
    expect(bank('USD').getByTestId('bank-after').textContent).toBe('$101.00');
    expect(bank('CUP').getByTestId('bank-delta').textContent).toBe('Sin cambios');
    await user.click(button('Ver el detalle por apuesta'));
    expect(sheet('Detalle por apuesta').getByRole('list', { name: 'Operaciones calculadas' })).toBeTruthy();
  });

  it('dice quién recibe corrección, quién queda igual y quién sale, y el mensaje exacto se lee al tocar', async () => {
    server.removed = [{ phone: '+5353510009', bettorNames: ['Yuli'] }];
    await review();
    await toConfirm();
    expect(screen.getByTestId('edit-message-counts').textContent).toBe('1 teléfono recibe corrección (1 mensaje) · 1 teléfono queda igual · 1 teléfono sale de la ronda');
    const item = within(screen.getByTestId('resend-item'));
    expect(screen.queryByTestId('whatsapp-bubble')).toBeNull();
    await user.click(item.getByRole('button', { name: /Koki/ }));
    expect(sheet('Mensaje para Koki').getByTestId('whatsapp-bubble').textContent).toContain('KOKI PELEA 8 CORREGIDA');
    await user.click(sheet('Mensaje para Koki').getByRole('button', { name: 'Listo' }));
    await closed('Mensaje para Koki');
    expect(screen.getByTestId('unchanged-count').textContent).toContain('1 teléfono no cambia y no recibirá nada');
    expect(screen.getByTestId('unchanged-list').textContent).toContain('Mario');
    expect(screen.getByTestId('removed-list').textContent).toContain('Yuli');
  });

  it('si no se puede saber con seguridad quién queda igual, no nombra a nadie', async () => {
    server.unchanged = 3;
    await review();
    await toConfirm();
    expect(screen.getByTestId('unchanged-count').textContent).toContain('3 teléfonos no cambian');
    expect(screen.queryByTestId('unchanged-list')).toBeNull();
  });

  it('avisa el número de pelea repetido', async () => {
    server.taken = true;
    await review();
    await toConfirm();
    expect(screen.getByTestId('fight-number-taken')).toBeTruthy();
  });

  it('la moneda del mensaje de cada uno se cambia, y hay que volver a confirmar', async () => {
    await review();
    await toConfirm();
    await user.click(checkbox());
    await user.click(button('En USD · Cambiar'));
    await user.click(within(sheet('Moneda de los mensajes').getByRole('group', { name: 'Moneda del mensaje de Koki' })).getByRole('button', { name: 'CUP' }));
    const question = within(await screen.findByRole('dialog', { name: '¿En qué moneda va el mensaje?' }));
    await user.type(question.getByRole('textbox', { name: /Cambio/ }), '400');
    await user.click(question.getByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(previews()).toHaveLength(2));
    expect(previews()[1].entries[0].messageCurrency).toBe('CUP');
    await user.click(sheet('Moneda de los mensajes').getByRole('button', { name: 'Listo' }));
    await closed('Moneda de los mensajes');
    expect(checkbox().checked).toBe(false);
  });

  it('el botón fijo espera la casilla, dice lo que falta y guarda con el motivo', async () => {
    await review();
    await toConfirm();
    const footer = within(screen.getByTestId('phone-footer'));
    expect(footer.getByRole('button', { name: 'Confirmar edición' }).disabled).toBe(true);
    expect(footer.getByText('Marca la casilla para confirmar')).toBeTruthy();
    expect(screen.getByLabelText('Revisé los cambios y confirmo la edición: se reenviarán mensajes de corrección a 1 teléfono.')).toBe(checkbox());
    expect(screen.getByTestId('edit-reason-counter').textContent).toBe('0/200');
    await user.type(reason(), 'se corrigió');
    expect(screen.getByTestId('edit-reason-counter').textContent).toBe('11/200');
    await user.click(checkbox());
    expect(footer.queryByText('Marca la casilla para confirmar')).toBeNull();
    await user.click(confirmButton());
    expect((await screen.findByTestId('home')).textContent).toContain('editada (revisión 2)');
    expect(put.mock.calls[0][1]).toMatchObject({ reason: 'se corrigió', previewToken: 'huella', expectedRevision: 1 });
  });
});

describe('S12 · volver y cambiar', () => {
  it('volver a Revisar no pierde lo cambiado ni el motivo', async () => {
    await review();
    await changeAmount(bets(), '25');
    await toConfirm();
    await user.type(reason(), 'monto');
    await user.click(checkbox());
    await user.click(button('Volver al paso anterior'));
    expect(step()).toBe('Revisar');
    expect(queryButton('Confirmar edición')).toBeNull();
    expect(button(bets(25))).toBeTruthy();
    await toConfirm();
    expect(reason().value).toBe('monto');
    expect(checkbox().checked).toBe(false);
  });

  it('cambiar el ganador en Confirmar pide otra vista previa', async () => {
    await review();
    await toConfirm();
    await user.click(button('Cambiar'));
    await user.click(sheet('¿Quién ganó?').getByRole('radio', { name: /Blanco/ }));
    await waitFor(() => expect(heading('¿Quién ganó?')).toBeTruthy());
    expect(queryButton('Confirmar edición')).toBeNull();
    expect(screen.getByText('Cambiaste la pelea: vuelve a ver la vista previa.')).toBeTruthy();
    expect(screen.getByText('Lo elegiste tú. Vale para todas las apuestas.')).toBeTruthy();
    await toConfirm();
    expect(previews()[1].winnerColor).toBe('BLANCO');
    expect(put).not.toHaveBeenCalled();
  });

  it('girar el teléfono no pierde lo cambiado', async () => {
    restoreScreen.pop()();
    const screenSize = turningScreen();
    restoreScreen.push(screenSize.restore);
    await review();
    await changeAmount(bets(), '25');
    screenSize.turn(false);
    expect(screen.getAllByRole('textbox', { name: 'Monto' }).map((input) => input.value)).toEqual(['25', '16']);
    screenSize.turn(true);
    expect(button(bets(25))).toBeTruthy();
  });

  it('salir con cambios pregunta antes; sin cambios sale directo', async () => {
    await review();
    await changeAmount(bets(), '25');
    await user.click(button('Volver al historial'));
    const question = sheet('¿Salir sin guardar los cambios?');
    expect(height(question.getByRole('button', { name: 'Salir' }))).toBe('44px');
    await user.click(question.getByRole('button', { name: 'Seguir editando' }));
    await closed('¿Salir sin guardar los cambios?');
    await user.click(button('Volver al historial'));
    await user.click(sheet('¿Salir sin guardar los cambios?').getByRole('button', { name: 'Salir' }));
    expect((await screen.findByTestId('home')).textContent).toBe('?region=CUBA#historial');
  });

  it('sin cambios, cerrar vuelve al historial', async () => {
    await review();
    await user.click(button('Volver al historial'));
    expect((await screen.findByTestId('home')).textContent).toBe('?region=CUBA#historial');
  });
});

describe('S11/S12 · avisos al guardar', () => {
  it('si la vista previa venció, muestra lo nuevo en Confirmar y pide confirmar otra vez', async () => {
    put.mockRejectedValueOnce(rejected(409, 'PREVIEW_CHANGED', 'cambió'));
    await review();
    await toConfirm();
    server.caption = 'KOKI AHORA';
    server.token = 'nuevo';
    await confirm();
    expect(await screen.findByText(/No se guardó nada/)).toBeTruthy();
    expect(checkbox().checked).toBe(false);
    await user.click(within(screen.getByTestId('resend-item')).getByRole('button', { name: /Koki/ }));
    expect(sheet('Mensaje para Koki').getByTestId('whatsapp-bubble').textContent).toContain('KOKI AHORA');
  });

  it('si la pelea cambió en otro lado, pide recargar y vuelve a Revisar con lo nuevo', async () => {
    put.mockRejectedValue(rejected(409, 'REVISION_MISMATCH', 'La ronda cambió'));
    await review();
    await toConfirm();
    await confirm();
    const alert = within(await screen.findByTestId('revision-mismatch'));
    current = roundData({ revision: 2, entries: [entry(koki, 'AZUL', 50), entry(mario, 'BLANCO', 16)] });
    const reload = alert.getByRole('button', { name: 'Recargar ronda' });
    expect(height(reload)).toBe('44px');
    await user.click(reload);
    expect(await screen.findByRole('button', { name: bets(50) })).toBeTruthy();
    expect(step()).toBe('Revisar');
  });

  it('tras un guardado sin respuesta, avisa que puede estar guardada y muestra lo actual', async () => {
    put.mockRejectedValueOnce(lost()).mockRejectedValue(rejected(409, 'REVISION_MISMATCH', 'La ronda cambió'));
    await review();
    await toConfirm();
    await confirm();
    expect(await screen.findByText(/No se pudo conectar con el servidor/)).toBeTruthy();
    current = roundData({ revision: 2, entries: [entry(koki, 'AZUL', 50), entry(mario, 'BLANCO', 16)] });
    await user.click(confirmButton());
    expect((await screen.findByTestId('maybe-saved')).textContent).toMatch(/puede que tu corrección ya esté guardada/);
    expect(await screen.findByRole('button', { name: bets(50) })).toBeTruthy();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it('un error de la vista previa se ve junto al botón, sin perder nada', async () => {
    post.mockRejectedValueOnce(rejected(400, 'VALIDATION_ERROR', 'Monto inválido'));
    await review();
    await user.click(button('Vista previa'));
    expect((await within(screen.getByTestId('phone-footer')).findByRole('alert')).textContent).toContain('Monto inválido');
    expect(step()).toBe('Revisar');
  });

  it('con la foto vencida se puede seguir sin foto, con botones de 44 px', async () => {
    current = roundData({ photoUrl: null });
    await review();
    await toConfirm();
    await confirm();
    const dialog = within(await screen.findByRole('dialog', { name: 'La foto de esta pelea ya no se guarda' }));
    for (const name of ['Cancelar', 'Seguir sin foto', 'Subir foto y enviar']) expect(height(dialog.getByRole('button', { name }))).toBe('44px');
    fireEvent.click(dialog.getByRole('button', { name: 'Seguir sin foto' }));
    await waitFor(() => expect(put).toHaveBeenCalled());
  });

  it('una pelea anulada no se edita, y volver mide 44 px', async () => {
    current = roundData({ voidedAt: '2026-12-25T13:00:00Z' });
    open();
    expect(await screen.findByTestId('round-voided')).toBeTruthy();
    expect(height(screen.getByRole('link', { name: 'Volver al historial' }))).toBe('44px');
    expect(screen.queryByRole('list', { name: 'Pasos' })).toBeNull();
  });
});

describe('S13 · solo en el teléfono', () => {
  it('en computadora la pregunta de descartar queda como siempre', () => {
    restoreScreen.pop()();
    restoreScreen.push(() => {});
    renderWithTheme(<ConfirmDialog open title="¿Seguro?" confirmLabel="Sí" cancelLabel="No" onConfirm={() => {}} onCancel={() => {}} />);
    expect(height(button('Sí'))).not.toBe('44px');
    expect(height(button('No'))).not.toBe('44px');
  });
});

describe('S11/S12 · girar y teléfonos que no sirven', () => {
  it('girar el teléfono en Confirmar no pierde el motivo', async () => {
    restoreScreen.pop()();
    const screenSize = turningScreen();
    restoreScreen.push(screenSize.restore);
    await review();
    await changeAmount(bets(), '25');
    await toConfirm();
    await user.type(reason(), 'monto mal');
    screenSize.turn(false);
    expect(screen.getByRole('textbox', { name: /Motivo de la edición/ }).value).toBe('monto mal');
  });

  it('en Confirmar se ve, sin abrir el detalle, quién no recibirá la corrección por su teléfono', async () => {
    current = roundData({ entries: [entry(koki, 'AZUL', 20), { ...entry(mario, 'BLANCO', 16), bettorId: null, phone: '1234567', whatsappError: 'invalid_phone' }] });
    post.mockImplementation(async (url, body) => {
      const data = previewOf(body);
      data.settlement.entries = data.settlement.entries.map((item) => ({ ...item, sendable: item.phone !== '1234567' }));
      return { data };
    });
    await review();
    await toConfirm();
    expect(screen.getByText(/Su teléfono no sirve: Mario/)).toBeTruthy();
  });
});

describe('S12 · muchas correcciones', () => {
  it('muestra seis y «Ver los 8» las muestra todas; sin texto lo dice en vez de mostrar un chat vacío', async () => {
    const phones = Array.from({ length: 8 }, (_, i) => `+5353520${i}00`);
    post.mockImplementation(async (url, body) => {
      const data = previewOf(body);
      return { data: { ...data, previews: [], messages: { ...data.messages, resend: phones.map((phone) => ({ phone, reasons: ['amounts_changed'] })) } } };
    });
    await review();
    await toConfirm();
    expect(screen.getAllByTestId('resend-item')).toHaveLength(6);
    await user.click(screen.getByRole('button', { name: 'Ver los 8' }));
    expect(screen.getAllByTestId('resend-item')).toHaveLength(8);
    await user.click(screen.getByRole('button', { name: 'Ver menos' }));
    expect(screen.getAllByTestId('resend-item')).toHaveLength(6);

    await user.click(within(screen.getAllByTestId('resend-item')[0]).getByRole('button'));
    expect(screen.getByText('No llegó el texto de este mensaje.')).toBeTruthy();
  });
});
