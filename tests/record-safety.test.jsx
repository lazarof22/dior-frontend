import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material/styles';
import { AxiosError } from 'axios';
import { MemoryRouter } from 'react-router-dom';
import { useState } from 'react';
import axiosClient from '@/api/axiosClient';
import { mockAdapter } from '@/api/mock/mockAdapter';
import { normalizeRound } from '@/api/normalizers';
import { getHistory, updateRound } from '@/api/rounds.api';
import CreateRoundDialog from '@/components/rounds/CreateRoundDialog';
import HistoryTable from '@/components/rounds/HistoryTable';
import RoundEntries from '@/components/rounds/RoundEntries';
import RoundForm from '@/components/rounds/RoundForm';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { BankProvider } from '@/context/BankContext';
import { NotificationsProvider } from '@/context/NotificationsContext';
import EditRoundPage from '@/pages/EditRoundPage';
import diorTheme from '@/theme/diorTheme';
import { amountText, parseAmount, parseRate, readLastRate, saveLastRate } from '@/utils/exchange';
import { readDraft } from '@/utils/fightDraft';
import { REGIONS } from '@/utils/regions';
import { UNAUTHORIZED_EVENT } from '@/utils/session';
import { renderWithTheme } from './helpers';

/** Lo que podía ensuciar el registro de una pelea sin que el operador se diera cuenta (auditoría del 2026-12-25). */

const koki = { id: 'k', name: 'Koki', phone: '+5353510001', active: true };
const mario = { id: 'm', name: 'Mario', phone: '+5353510002', active: true };
const side = (person, amount) => ({ name: person.name, amount, bettor: person, suggestions: [] });
const pair = (line, up, down) => ({ line, raw: `${up.name} ${up.amount}/${down.amount} ${down.name}`, up, down });

const noResponse = () => new AxiosError('Network Error', AxiosError.ERR_NETWORK);
const rejected = (status, code, message) => new AxiosError(message, 'ERR_BAD_REQUEST', {}, {}, { status, data: { error: { code, message } } });
const savedRound = (fightNumber) => ({ id: `r-${fightNumber}`, fightNumber, region: 'CUBA', currency: lastPreview?.currency ?? 'USD', winnerColor: 'AZUL', totalMoved: 36, entries: lastPreview?.entries ?? [], createdAt: '2026-12-25T12:00:00Z' });

let list;
let previewReply;
let lastPreview; // lo último que se calculó: lo que guarda el servidor
let distribute; // respuestas de distribute, en orden: una función por llamada
let post;
let user;
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn(); // jsdom no lo tiene
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:foto');
  globalThis.URL.revokeObjectURL = vi.fn();
  user = userEvent.setup();
  list = { winnerColor: 'AZUL', pairs: [pair(1, side(koki, 20), side(mario, 16))], issues: [] };
  previewReply = (body) => ({
    settlement: { ...body },
    fightNumber: 8,
    fightNumberTaken: false,
    fightDate: '2026-12-25',
    previewToken: 'token-1',
    messages: [{ phone: koki.phone, bettorNames: ['Koki'], type: 'SINGLE_WIN', caption: 'KOKI PELEA 8' }],
  });
  distribute = [];
  vi.spyOn(axiosClient, 'get').mockResolvedValue({ data: { bettors: [koki, mario] } });
  post = vi.spyOn(axiosClient, 'post').mockImplementation(async (url, body) => {
    if (url.endsWith('/parse-list')) return { data: list };
    if (url.endsWith('/distribute')) return { data: await distribute.shift()() };
    lastPreview = body;
    return { data: await previewReply(body) };
  });
});

const button = (name) => screen.getByRole('button', { name });
const row = (index) => within(screen.getByRole('group', { name: `Apostador ${index}` }));
const amountOf = (index) => row(index).getByRole('textbox', { name: 'Monto' });
const sent = () => post.mock.calls.filter(([url]) => url.endsWith('/distribute')).map(([, form, config]) => ({ form, key: config.headers['Idempotency-Key'] }));
const pickPhoto = (name = 'pelea.jpg') =>
  fireEvent.change(screen.getByLabelText('Archivo de la foto de arriba'), { target: { files: [new File(['x'], name, { type: 'image/jpeg', lastModified: 1 })] } });
const discard = () => screen.findByRole('dialog', { name: '¿Cerrar y descartar la pelea?' });

/** El diálogo con quien lo abre y lo cierra, como en el dashboard. */
/** Botón de cerrar la sesión a mano. */
function Session() {
  const { logout } = useAuth();
  return (
    <button type="button" onClick={logout}>
      salir
    </button>
  );
}

function Host({ onDistributed, onLateAnswer }) {
  const [open, setOpen] = useState(true);
  return (
    <ThemeProvider theme={diorTheme}>
      <button type="button" onClick={() => setOpen(true)}>
        abrir
      </button>
      <CreateRoundDialog
        open={open}
        region={REGIONS.CUBA}
        onClose={() => setOpen(false)}
        onDistributed={(result) => {
          setOpen(false);
          onDistributed?.(result);
        }}
        onLateAnswer={onLateAnswer}
      />
    </ThemeProvider>
  );
}
const openDialog = (props) => renderWithTheme(<Host {...props} />);
const openButton = () => screen.getByRole('button', { name: 'abrir', hidden: true });
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

async function readList(currency = 'CUP') {
  await user.type(screen.getByLabelText('Lista de WhatsApp'), 'lista');
  await user.click(within(screen.getByRole('group', { name: 'Moneda de la lista' })).getByRole('button', { name: currency }));
  await user.click(button('Leer lista'));
  await screen.findByText(/^Línea 1:/);
}
async function calculate() {
  await readList();
  await user.click(button('Realizar Cálculos'));
  await screen.findByText('KOKI PELEA 8');
  pickPhoto();
}
const distributeNow = () => user.click(button('Distribuir'));

describe('un cálculo que llega tarde', () => {
  it('no aparece sobre el formulario vacío al volver a abrir', async () => {
    let finish;
    previewReply = () => new Promise((resolve) => (finish = resolve));
    openDialog();
    await readList();
    await user.click(button('Realizar Cálculos'));
    await user.click(button('Cerrar'));
    await user.click(within(await discard()).getByRole('button', { name: 'Descartar' }));
    await closed();

    await user.click(openButton());
    await act(async () => finish({ settlement: { entries: [{ amountCurrency: 'CUP' }, { amountCurrency: 'CUP' }] }, fightNumber: 8, messages: [] }));
    expect(screen.queryByRole('button', { name: 'Distribuir' })).toBeNull();
    expect(screen.queryByText('Pelea 8')).toBeNull();
  });
});

describe('reintentar una distribución sin respuesta', () => {
  const fail = () => {
    throw noResponse();
  };
  const replay = () => ({ replayed: true, queued: 0, round: savedRound(8) });

  it('conserva la clave aunque cambie la foto, y no da por guardado lo que cambió', async () => {
    const onDistributed = vi.fn();
    distribute = [fail, replay, () => ({ replayed: false, queued: 2, round: savedRound(9) })];
    openDialog({ onDistributed });
    await calculate();
    await distributeNow();
    await screen.findByTestId('distribute-error');

    pickPhoto('otra.jpg');
    await distributeNow();
    const notice = within(await screen.findByTestId('already-saved'));
    expect(notice.getByText(/Pelea 8/)).toBeTruthy();
    expect(sent()[1].key).toBe(sent()[0].key);
    expect(onDistributed).not.toHaveBeenCalled();
    expect(button('Distribuir').disabled).toBe(true);

    await user.click(notice.getByRole('button', { name: 'Es otra pelea' }));
    await waitFor(() => expect(button('Distribuir').disabled).toBe(false));
    await distributeNow();
    await waitFor(() => expect(onDistributed).toHaveBeenCalledTimes(1));
    expect(sent()[2].key).not.toBe(sent()[0].key);
  });

  it('«Es la misma» cierra y no guarda nada más', async () => {
    const onDistributed = vi.fn();
    distribute = [fail, replay];
    openDialog({ onDistributed });
    await calculate();
    await distributeNow();
    await screen.findByTestId('distribute-error');
    pickPhoto('otra.jpg');
    await distributeNow();
    await user.click(within(await screen.findByTestId('already-saved')).getByRole('button', { name: 'Es la misma' }));
    await closed();
    expect(onDistributed.mock.calls[0][0].response.replayed).toBe(true);
    expect(sent()).toHaveLength(2);

    await user.click(openButton());
    expect(screen.queryByText(/^Línea 1:/)).toBeNull();
  });

  it('mientras no se sepa si se guardó, ningún aviso dice que no se guardó', async () => {
    distribute = [fail];
    openDialog();
    await calculate();
    await distributeNow();
    await screen.findByTestId('distribute-error');
    await user.click(button('Cerrar'));
    expect((await discard()).textContent).toMatch(/puede que ya esté guardada/);

    cleanup();
    openDialog();
    expect(screen.getByTestId('draft-restored').textContent).toMatch(/puede que ya esté guardada/);
  });

  /** Una respuesta que se entrega cuando el test quiere. */
  const later = () => {
    const reply = {};
    reply.promise = new Promise((resolve) => (reply.arrive = (data) => act(async () => resolve(data))));
    return reply;
  };
  const cutAndLeave = async (onLateAnswer) => {
    const first = later();
    distribute = [() => first.promise];
    openDialog({ onLateAnswer });
    await calculate();
    const original = lastPreview;
    await distributeNow();
    cleanup(); // Atrás: el diálogo se desmonta con el envío en camino
    const onDistributed = vi.fn();
    openDialog({ onDistributed });
    await user.click(button('Empezar de cero'));
    return { onDistributed, arrive: (answer) => first.arrive(answer ?? { replayed: false, queued: 1, round: { ...savedRound(8), entries: original.entries } }) };
  };

  it('una respuesta que llega tarde no hace pasar por guardada a otra pelea', async () => {
    const { onDistributed, arrive } = await cutAndLeave();
    list = { ...list, pairs: [pair(1, side(koki, 50), side(mario, 40))] };
    await calculate();
    const second = later();
    distribute = [() => second.promise];
    await distributeNow();
    await arrive();
    await second.arrive({ ...replay(), round: { ...savedRound(8), entries: [] } });
    expect(await screen.findByTestId('already-saved')).toBeTruthy();
    expect(onDistributed).not.toHaveBeenCalled();
  });

  it('una respuesta que llega tarde no cierra ni borra lo que se está cargando', async () => {
    const { onDistributed, arrive } = await cutAndLeave();
    await user.type(amountOf(1), '77');
    await arrive();
    expect(onDistributed).not.toHaveBeenCalled();
    expect(amountOf(1).value).toBe('77');
    cleanup();
    openDialog();
    expect(amountOf(1).value).toBe('77');
  });

  it('al salir con un envío en camino se avisa cómo terminó, sobre todo si no se guardó', async () => {
    const onLateAnswer = vi.fn();
    await (await cutAndLeave(onLateAnswer)).arrive();
    expect(onLateAnswer).toHaveBeenLastCalledWith({ saved: true, message: expect.stringMatching(/Pelea 8.*se guardó/) });

    cleanup();
    sessionStorage.clear();
    // Otra pelea usó la clave antes: el servidor devuelve esa y esta queda sin guardar
    await (await cutAndLeave(onLateAnswer)).arrive({ ...replay(), round: { ...savedRound(9), entries: [] } });
    expect(onLateAnswer).toHaveBeenLastCalledWith({ saved: false, message: expect.stringMatching(/no se guardó.*Koki.*Mario/) });
  });

  it('otra pelea idéntica, cargada después de descartar, empezar de cero o cerrar la sesión, no pasa por la que se cortó', async () => {
    for (const abandon of [
      async () => {
        await user.click(button('Cerrar'));
        await user.click(within(await discard()).getByRole('button', { name: 'Descartar' }));
        await closed();
        await user.click(openButton());
      },
      async () => {
        cleanup();
        openDialog();
        await user.click(button('Empezar de cero'));
      },
      async () => {
        cleanup();
        renderWithTheme(<AuthProvider><Session /></AuthProvider>);
        await user.click(button('salir'));
        cleanup();
        openDialog();
      },
    ]) {
      distribute = [fail, replay];
      openDialog();
      await calculate();
      await distributeNow();
      await screen.findByTestId('distribute-error');
      await abandon();
      await calculate();
      await distributeNow();
      expect((await screen.findByTestId('already-saved')).textContent).toMatch(/Koki, Mario/);
      cleanup();
      sessionStorage.clear();
    }
  }, 30_000); // son tres recorridos enteros: con todos los archivos a la vez pasa de los 15 s

  it('si se sale y el envío queda sin respuesta, dice que no se sabe', async () => {
    const onLateAnswer = vi.fn();
    const first = later();
    distribute = [() => first.promise.then(fail)];
    openDialog({ onLateAnswer });
    await calculate();
    await distributeNow();
    cleanup();
    await first.arrive();
    expect(onLateAnswer).toHaveBeenLastCalledWith({ saved: null, message: expect.stringMatching(/No sabemos si.*Koki, Mario.*historial/) });
  });

  it('un rechazo suelta la clave: una pestaña duplicada no la comparte', async () => {
    distribute = [
      () => {
        throw rejected(400, 'VALIDATION', 'no');
      },
    ];
    openDialog();
    await calculate();
    await distributeNow();
    await screen.findByTestId('distribute-error');
    expect(sessionStorage.getItem('dior.distributeAttempt')).toBeNull();
  });

  it('si el servidor devuelve una pelea distinta de la que se ve, pregunta siempre', async () => {
    const onDistributed = vi.fn();
    distribute = [fail, () => ({ ...replay(), round: { ...savedRound(8), entries: [] } })];
    openDialog({ onDistributed });
    await calculate();
    await distributeNow();
    await screen.findByTestId('distribute-error');
    await distributeNow();
    expect(await screen.findByTestId('already-saved')).toBeTruthy();
    expect(onDistributed).not.toHaveBeenCalled();
  });

  it('con el almacenamiento lleno conserva igual la clave', async () => {
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('lleno', 'QuotaExceededError');
    });
    distribute = [fail, replay];
    openDialog();
    await calculate();
    await distributeNow();
    await screen.findByTestId('distribute-error');
    await distributeNow();
    await closed();
    full.mockRestore();
    expect(sent()[1].key).toBe(sent()[0].key);
  });

  it('un 408 no dice que no se guardó, y un doble clic manda un solo pedido', async () => {
    distribute = [
      () => {
        throw rejected(408, 'TIMEOUT', 'tiempo agotado');
      },
      replay,
    ];
    openDialog();
    await calculate();
    const go = button('Distribuir');
    act(() => {
      go.click();
      go.click();
    });
    await screen.findByTestId('distribute-error');
    expect(sent()).toHaveLength(1);
    await distributeNow();
    await closed();
    expect(sent()[1].key).toBe(sent()[0].key);
  });

  it('un reintento idéntico se acepta sin preguntar', async () => {
    const onDistributed = vi.fn();
    distribute = [fail, replay];
    openDialog({ onDistributed });
    await calculate();
    await distributeNow();
    await screen.findByTestId('distribute-error');
    await distributeNow();
    await waitFor(() => expect(onDistributed).toHaveBeenCalled());
    expect(screen.queryByTestId('already-saved')).toBeNull();
  });

  it('la clave sobrevive a recargar la página y a un rechazo posterior', async () => {
    distribute = [fail, () => { throw rejected(400, 'VALIDATION_ERROR', 'No'); }, replay];
    openDialog();
    await calculate();
    await distributeNow();
    await screen.findByTestId('distribute-error');

    cleanup(); // F5
    openDialog();
    await user.click(button('Realizar Cálculos'));
    await screen.findByText('KOKI PELEA 8');
    pickPhoto('otra.jpg');
    await distributeNow();
    await screen.findByText('No');
    await distributeNow();
    await screen.findByTestId('already-saved');
    expect(new Set(sent().map(({ key }) => key)).size).toBe(1);
  });

  it('si la del intento anterior se anuló, la siguiente lleva otra clave', async () => {
    distribute = [fail, () => { throw rejected(409, 'ROUND_VOIDED', 'La ronda está anulada'); }, () => ({ replayed: false, queued: 2, round: savedRound(9) })];
    openDialog();
    await calculate();
    await distributeNow();
    await screen.findByTestId('distribute-error');
    await distributeNow();
    await screen.findByText(/se guardó y después se anuló/);
    await distributeNow();
    await waitFor(() => expect(sent()).toHaveLength(3));
    expect(sent()[2].key).not.toBe(sent()[1].key);
  });

  it('después de guardar bien, la pelea siguiente lleva otra clave', async () => {
    const saved = () => ({ replayed: false, queued: 2, round: savedRound(8) });
    distribute = [saved, saved];
    openDialog();
    await calculate();
    await distributeNow();
    await closed();
    await user.click(openButton());
    await calculate();
    await distributeNow();
    await closed();
    expect(sent()[1].key).not.toBe(sent()[0].key);
  });
});

describe('se guarda lo que se aprobó', () => {
  it('manda la huella de la vista previa y, si cambió, muestra la nueva sin guardar', async () => {
    const onDistributed = vi.fn();
    distribute = [() => { throw rejected(409, 'PREVIEW_CHANGED', 'Los mensajes cambiaron'); }, () => ({ replayed: false, queued: 2, round: savedRound(9) })];
    openDialog({ onDistributed });
    await calculate();
    const first = previewReply;
    previewReply = (body) => ({ ...first(body), fightNumber: 9, previewToken: 'token-2', messages: [{ phone: koki.phone, bettorNames: ['Koki'], type: 'SINGLE_WIN', caption: 'KOKI PELEA 9' }] });
    await distributeNow();

    expect(await screen.findByText('KOKI PELEA 9')).toBeTruthy();
    expect((await screen.findByTestId('distribute-error')).textContent).toMatch(/No se guardó nada/);
    expect(onDistributed).not.toHaveBeenCalled();
    await distributeNow();
    await waitFor(() => expect(onDistributed).toHaveBeenCalled());
    expect(sent().map(({ form }) => form.get('previewToken'))).toEqual(['token-1', 'token-2']);
  });

  it('si tampoco se pueden traer los mensajes nuevos, dice que no se guardó y se puede cerrar', async () => {
    distribute = [
      () => {
        throw rejected(409, 'PREVIEW_CHANGED', 'cambió');
      },
    ];
    openDialog();
    await calculate();
    previewReply = () => {
      throw noResponse();
    };
    await distributeNow();
    expect((await screen.findByTestId('distribute-error')).textContent).toMatch(/No se guardó/);
    expect(screen.queryByRole('button', { name: 'Distribuir' })).toBeNull();
    expect(button('Cerrar').disabled).toBe(false);
  });

  it('la pantalla de editar manda la huella y, si cambió, muestra lo nuevo y pide confirmar otra vez', async () => {
    const entries = [koki, mario].map((person, i) => ({ id: `e${i}`, bettorId: person.id, bettorName: person.name, phone: person.phone, phoneE164: person.phone, selectedColor: i ? 'BLANCO' : 'AZUL', rawAmount: 20, amountCurrency: 'USD', amountBet: 20 }));
    const round = normalizeRound({ ...savedRound(8), currency: 'USD', fightDate: '2026-12-25', revision: 1, entries });
    let current = { revision: 1, token: 'viejo', caption: 'KOKI ANTES' };
    post.mockImplementation(async () => ({
      data: { settlement: { ...savedRound(8), currency: 'USD', entries }, revision: current.revision, bank: {}, messages: { resend: [{ phone: koki.phone, reasons: ['AMOUNT'] }], unchanged: 1, removed: [] }, previews: [{ phone: koki.phone, bettorNames: ['Koki'], type: 'SINGLE_WIN', caption: current.caption }], previewToken: current.token, fightNumberTaken: false },
    }));
    const put = vi.spyOn(axiosClient, 'put').mockImplementation(async () => {
      throw rejected(409, 'PREVIEW_CHANGED', 'cambió');
    });
    const saved = { ...savedRound(8), currency: 'USD', fightDate: '2026-12-25', revision: 1, entries };
    axiosClient.get.mockImplementation(async (url) => ({ data: url.includes('history') ? { rounds: [saved] } : { bettors: [koki, mario] } }));
    renderWithTheme(
      <MemoryRouter initialEntries={[{ pathname: '/rondas/r-8/editar', state: { round } }]}>
        <BankProvider>
          <NotificationsProvider>
            <EditRoundPage id="r-8" />
          </NotificationsProvider>
        </BankProvider>
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('button', { name: 'Vista previa' }));
    await screen.findByText('KOKI ANTES');
    await user.click(screen.getByRole('checkbox'));
    current = { revision: 1, token: 'nuevo', caption: 'KOKI AHORA' };
    await user.click(button(/Confirmar edición/));
    await screen.findByText('KOKI AHORA');
    expect(put.mock.calls[0][1].previewToken).toBe('viejo');
    expect(screen.getByText(/No se guardó nada/)).toBeTruthy();
    expect(screen.getByRole('checkbox').checked).toBe(false);

    // Otra pestaña editó esta misma ronda: hay que recargarla, no volver a confirmar
    await user.click(screen.getByRole('checkbox'));
    current = { revision: 2, token: 'otro', caption: 'KOKI DESPUÉS' };
    await user.click(button(/Confirmar edición/));
    expect(await screen.findByTestId('revision-mismatch')).toBeTruthy();
    expect(put.mock.calls[1][1].previewToken).toBe('nuevo');
  });

  it('también al confirmar una edición', async () => {
    const put = vi.spyOn(axiosClient, 'put').mockResolvedValue({ data: {} });
    await updateRound('r', { expectedRevision: 1, previewToken: 'abc', region: 'CUBA', winner: 'AZUL', currency: 'USD', bettors: [] });
    expect(put.mock.calls[0][1].previewToken).toBe('abc');
  });
});

describe('cambio y montos escritos', () => {
  it.each(['1.250', '1,250', '1,250.50', '1.250,50'])('el cambio %s no se lee como 1.25', (text) => {
    expect(parseRate(text)).toMatchObject({ ok: false, error: `Para miles escribe ${{ '1.250': '1250', '1,250': '1250' }[text] ?? '1250.50'}` });
  });

  it('los decimales de siempre siguen valiendo, y uno guardado con tres se vuelve a leer igual', () => {
    expect(['400', '1250.5', '1250,5', '0.125', '1.25', '333.3330'].map((text) => parseRate(text).value)).toEqual([400, 1250.5, 1250.5, 0.125, 1.25, 333.333]);
    saveLastRate(parseRate('333.3330').text);
    expect(parseRate(readLastRate()).value).toBe(333.333);
    expect(parseAmount(amountText(1234, 'CUP'), 'CUP').value).toBe(1234);
    expect(parseAmount(amountText(12_345, 'CUP'), 'CUP').value).toBe(12_345);
  });

  it('«0,500» son cincuenta centavos, y lo que se sugiere escribir vale', () => {
    expect(parseAmount('0,500', 'USD').value).toBe(0.5);
    expect(parseAmount('1,250', 'USD').value).toBe(1250);
    expect(parseAmount('01,250', 'USD').value).toBe(1250);
    for (const text of ['12.345', '12,345', '5.000']) {
      const suggested = parseAmount(text, 'CUP').error.split('escribe ')[1];
      expect(parseAmount(suggested, 'CUP').value).toBe(Number(text.replace(/\D/g, '')));
    }
  });

  it.each(['20/16', '1e5', '2O', '-20', '1234567890123456'])('el monto %s no se convierte en otro', async (text) => {
    const onSubmit = vi.fn();
    renderWithTheme(<RoundForm region={REGIONS.CUBA} onSubmit={onSubmit} />);
    await user.click(amountOf(1));
    await user.paste(text);
    expect(amountOf(1).value).toBe(text);
    if (!/^\d+$/.test(text)) expect(row(1).getByText('Escribe solo el número')).toBeTruthy();
  });

  it('el cambio tampoco descarta lo que no entiende', async () => {
    renderWithTheme(<RoundForm region={REGIONS.CUBA} onSubmit={vi.fn()} initial={{ currency: 'CUP', rate: '', winner: '', rows: [{ name: 'Ana', phone: '53512345', amount: '20', side: 'AZUL', currency: 'USD' }] }} />);
    const rate = screen.getByLabelText(/Cambio \(CUP por 1 USD\)/);
    await user.click(rate);
    await user.paste('400/450');
    expect(rate.value).toBe('400/450');
    expect(rate.getAttribute('aria-invalid')).toBe('true');
  });
});

describe('avisos antes de guardar', () => {
  it('dice si ese número de pelea ya existe', async () => {
    const reply = previewReply;
    previewReply = (body) => ({ ...reply(body), fightNumberTaken: true });
    openDialog();
    await calculate();
    expect(screen.getByTestId('fight-number-taken').textContent).toMatch(/Ya hay otra Pelea 8/);
    expect(button('Distribuir').disabled).toBe(false);
  });

  it('señala las líneas repetidas y a quien juega contra sí mismo, hasta que se corrigen', async () => {
    list = { ...list, pairs: [pair(1, side(koki, 20), side(mario, 16)), pair(2, side(koki, 20), side(mario, 16)), pair(3, side(koki, 10), side(koki, 8))] };
    openDialog();
    await readList();
    const warning = screen.getByTestId('list-warnings');
    expect(warning.textContent).toMatch(/Línea 2.*igual a la línea 1/);
    expect(warning.textContent).toMatch(/Línea 3.*misma persona/);

    await user.clear(amountOf(3));
    await user.type(amountOf(3), '21');
    await user.click(button('Quitar apostador 6 y su contrario'));
    expect(screen.queryByTestId('list-warnings')).toBeNull();
  });
});

describe('no perder lo cargado', () => {
  it('Escape pregunta antes de descartar, y con el formulario vacío cierra directo', async () => {
    openDialog();
    await readList();
    await user.keyboard('{Escape}');
    await user.click(within(await discard()).getByRole('button', { name: 'Seguir cargando' }));
    await screen.findByRole('group', { name: 'Apostador 1' }); // la pregunta terminó de cerrarse
    expect(amountOf(1).value).toBe('20');

    await user.keyboard('{Escape}');
    await user.click(within(await discard()).getByRole('button', { name: 'Descartar' }));
    await closed();
    await user.click(openButton());
    expect(amountOf(1).value).toBe('');
    await user.keyboard('{Escape}');
    await closed();
  });

  it('lo recupera al volver, y permite empezar de cero', async () => {
    openDialog();
    await readList();
    await user.clear(amountOf(2));
    await user.type(amountOf(2), '17');
    cleanup(); // Atrás, F5 o sesión vencida

    openDialog();
    expect(amountOf(2).value).toBe('17');
    expect(screen.getByText('Línea 1: Koki 20/16 Mario')).toBeTruthy();
    expect(screen.getByText(/1 línea cargada en CUP/)).toBeTruthy();
    await user.click(within(screen.getByTestId('draft-restored')).getByRole('button', { name: 'Empezar de cero' }));
    expect(amountOf(1).value).toBe('');
    expect(screen.queryByTestId('draft-restored')).toBeNull();

    cleanup();
    openDialog();
    expect(amountOf(1).value).toBe('');
  });

  it('cerrar la sesión a mano borra el borrador; que venza, no', async () => {
    openDialog();
    await readList();
    cleanup();
    renderWithTheme(<AuthProvider><Session /></AuthProvider>);
    act(() => window.dispatchEvent(new Event(UNAUTHORIZED_EVENT)));
    expect(readDraft('CUBA')).not.toBeNull();
    await user.click(button('salir'));
    cleanup();
    openDialog();
    expect(amountOf(1).value).toBe('');
  });

  it('volver a leer la lista pregunta si ya se corrigieron filas', async () => {
    openDialog();
    await readList();
    await user.clear(amountOf(2));
    await user.type(amountOf(2), '17');
    const again = async () => {
      await user.click(button('Cambiar la lista'));
      await user.click(button('Leer lista'));
      return within(await screen.findByRole('dialog', { name: '¿Reemplazar las filas de la lista?' }));
    };
    await user.click((await again()).getByRole('button', { name: 'Conservar mis filas' }));
    await screen.findByRole('group', { name: 'Apostador 1' });
    expect(amountOf(2).value).toBe('17');
    await user.click((await again()).getByRole('button', { name: 'Reemplazar' }));
    await waitFor(() => expect(amountOf(2).value).toBe('16'));
  });
});

describe('un borrador viejo', () => {
  it('muestra el nombre y el teléfono actuales de la agenda', async () => {
    openDialog();
    await readList();
    cleanup();
    vi.spyOn(axiosClient, 'get').mockResolvedValue({ data: { bettors: [{ ...koki, name: 'Koki Nuevo', phone: '+5353519999' }, mario] } });
    openDialog();
    expect(await screen.findByText('+5353519999')).toBeTruthy();
    expect(row(1).getByRole('combobox', { name: '1. Apostador' }).value).toBe('Koki Nuevo');
  });
});

describe('historial', () => {
  it('la búsqueda viaja al servidor y la tabla no vuelve a filtrar', async () => {
    axiosClient.get.mockResolvedValue({ data: { rounds: [], pagination: { total: 0, limit: 20, offset: 0 } } });
    await getHistory({ region: 'CUBA', search: ' koki ' });
    expect(axiosClient.get.mock.calls[0][1].params).toMatchObject({ search: 'koki' });
    await getHistory({ region: 'CUBA', search: '  ' });
    expect(axiosClient.get.mock.calls[1][1].params).not.toHaveProperty('search');

    const round = { id: 'r1', region: 'CUBA', currency: 'USD', winner: 'AZUL', totalBet: 10, bankProfit: 1, date: '2026-12-25T12:00:00Z', operations: [], voided: false };
    renderWithTheme(
      <HistoryTable rounds={[round]} total={1} loading={false} region={REGIONS.CUBA} filters={{ region: 'CUBA', currency: 'ALL', voided: false }} onFiltersChange={vi.fn()} page={0} pageSize={5} onPageChange={vi.fn()} onPageSizeChange={vi.fn()} query="koki" onQueryChange={vi.fn()} />,
    );
    expect(screen.getAllByTestId('history-row')).toHaveLength(1);
  });

  it('«Reenviar fallidos» cuenta mensajes, no apuestas', () => {
    const bet = (id, bettorId, extra = {}) => ({ id, bettorId, name: id, phone: '+5353510001', side: 'AZUL', won: true, net: 1, amount: 1, whatsappStatus: 'FAILED', whatsappError: 'x', ...extra });
    const legacy = (id, sideOf) => bet(id, null, { side: sideOf, virado: true, phoneE164: '+5353510009', phone: '+5353510009' });
    const round = { id: 'r1', currency: 'USD', operations: [bet('a', 'k'), bet('b', 'k'), bet('c', 'm'), legacy('d', 'AZUL'), legacy('e', 'BLANCO'), bet('f', null)] };
    renderWithTheme(
      <MemoryRouter>
        <RoundEntries round={round} region={REGIONS.CUBA} onResend={vi.fn()} onFixPhone={vi.fn()} />
      </MemoryRouter>,
    );
    expect(button('Reenviar fallidos (4)')).toBeTruthy();
  });
});

describe('el modo demo sigue las mismas reglas', () => {
  const call = async (method, url, data, headers = {}) => (await mockAdapter({ method, url, data, headers: { Authorization: 'Bearer x', ...headers } })).data;
  const bettor = async (name, phone) => (await call('post', '/api/bettors', { name, phone, region: 'CUBA' })).bettor;
  const bet = (who, color, amountBet, amountCurrency = 'USD') => ({ bettorId: who.id, bettorName: who.name, phone: who.phone, selectedColor: color, amountBet, amountCurrency, pair: 1 });
  const preview = (body) => call('post', '/api/rounds/preview', { region: 'CUBA', ...body });
  const save = (body, previewToken, key) => {
    const form = new FormData();
    Object.entries({ region: 'CUBA', ...body, previewToken }).forEach(([name, value]) => form.append(name, typeof value === 'object' ? JSON.stringify(value) : value));
    form.append('photo', new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    return call('post', '/api/rounds/distribute', form, { 'Idempotency-Key': key });
  };

  it('suma el saldo de las dos monedas, no guarda una vista previa vencida y busca en todo el historial', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0); // sin esperas de más
    const ana = await bettor('Zeta Ana', '53519991');
    const beto = await bettor('Zeta Beto', '53519992');
    const usd = { currency: 'USD', winnerColor: 'AZUL', entries: [bet(ana, 'AZUL', 100), bet(beto, 'BLANCO', 50)] };
    const cup = { currency: 'CUP', exchangeRate: 400, winnerColor: 'BLANCO', entries: [{ ...bet(ana, 'AZUL', 50), messageCurrency: 'USD' }, bet(beto, 'BLANCO', 5000, 'CUP')] };
    const [first, stale] = [await preview(usd), await preview(cup)];
    await save(usd, first.previewToken, 'k1');
    await expect(save(cup, stale.previewToken, 'k2')).rejects.toMatchObject({ response: { status: 409, data: { error: { code: 'PREVIEW_CHANGED' } } } });

    const fresh = await preview(cup);
    // Gana 95 % de los 50 de Beto (+47.5) y después pierde sus 50 (−50)
    expect(fresh.messages[0].caption).toContain('📊 Hoy vas $2.5 USD abajo 🔴');
    const { round } = await save(cup, fresh.previewToken, 'k2');
    expect((await preview({ ...usd, fightNumber: round.fightNumber })).fightNumberTaken).toBe(true);
    expect((await preview(usd)).fightNumberTaken).toBe(false);

    const search = async (text) => (await call('get', `/api/rounds/history?limit=100&search=${encodeURIComponent(text)}`)).pagination.total;
    expect([await search('zeta ana'), await search('5351 9992'), await search('nadie así')]).toEqual([2, 2, 0]);
  }, 15_000);
});
