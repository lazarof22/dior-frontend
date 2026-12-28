import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import { MemoryRouter } from 'react-router-dom';
import axiosClient from '@/api/axiosClient';
import { mockAdapter } from '@/api/mock/mockAdapter';
import { normalizeRound } from '@/api/normalizers';
import CorrectPhoneDialog from '@/components/rounds/CorrectPhoneDialog';
import HistoryTable from '@/components/rounds/HistoryTable';
import RoundEntries from '@/components/rounds/RoundEntries';
import { BankProvider } from '@/context/BankContext';
import { NotificationsProvider } from '@/context/NotificationsContext';
import EditRoundPage from '@/pages/EditRoundPage';
import { joinPhotos } from '@/utils/photoPair';
import { REGIONS } from '@/utils/regions';
import { renderWithTheme } from './helpers';

vi.mock('@/utils/photoPair', async (original) => ({ ...(await original()), joinPhotos: vi.fn() }));

/** La foto de una pelea vence a las 24 h: antes de reenviar o corregir se vuelve a pedir, o sale solo el texto. */

const HOUR = 3_600_000;
const entry = (id, name, side, extra = {}) => ({ id, bettorName: name, phone: '+5353510001', phoneE164: '+5353510001', selectedColor: side, rawAmount: 20, amountCurrency: 'USD', amountBet: 20, status: side === 'AZUL' ? 'WON' : 'LOST', whatsappStatus: 'FAILED', whatsappError: 'delivery_failed', ...extra });
const roundData = (extra = {}) => ({ id: 'r1', region: 'CUBA', currency: 'USD', winnerColor: 'AZUL', fightNumber: 8, fightDate: '2026-12-25', revision: 1, photoUrl: null, createdAt: new Date(Date.now() - 30 * HOUR).toISOString(), entries: [entry('e1', 'Koki', 'AZUL'), entry('e2', 'Mario', 'BLANCO', { phone: '+5353510002', phoneE164: '+5353510002' })], ...extra });
const makeRound = (extra) => normalizeRound(roundData(extra));

const photo = (name = 'pelea.jpg') => new File(['x'], name, { type: 'image/jpeg', lastModified: 1 });
const pick = (file, place = 'arriba') => fireEvent.change(screen.getByLabelText(`Archivo de la foto de ${place}`), { target: { files: [file] } });
const rejected = (status, code, message) => new AxiosError(message, 'ERR_BAD_REQUEST', {}, {}, { status, data: { error: { code, message } } });
const TITLE = 'La foto de esta pelea ya no se guarda';
const dialog = () => screen.findByRole('dialog', { name: TITLE });
const noDialog = () => expect(screen.queryByRole('dialog', { name: TITLE })).toBeNull();
const closed = () => waitFor(noDialog);

let user;
let post;
let get;
let order;
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:foto');
  globalThis.URL.revokeObjectURL = vi.fn();
  user = userEvent.setup();
  order = [];
  post = vi.spyOn(axiosClient, 'post').mockImplementation(async (url) => {
    order.push(url);
    return { data: { round: roundData({ photoUrl: 'https://x/nueva.jpg' }) } };
  });
  get = vi.spyOn(axiosClient, 'get').mockResolvedValue({ data: { rounds: [], pagination: { total: 0 } } });
});

const button = (name) => screen.getByRole('button', { name });
const uploadButton = () => button('Subir foto y enviar');
const withoutPhoto = () => button('Seguir sin foto');

describe('reenviar una pelea cuya foto venció', () => {
  let onResend;
  const open = (round = makeRound()) => {
    onResend = vi.fn(async () => order.push('resend'));
    renderWithTheme(
      <MemoryRouter>
        <RoundEntries round={round} region={REGIONS.CUBA} onResend={onResend} />
      </MemoryRouter>,
    );
    return round;
  };
  const resendAll = () => user.click(button('Reenviar fallidos (2)'));

  it('pide la foto y no envía nada hasta que termina de subirse', async () => {
    const round = open();
    await resendAll();
    const question = await dialog();
    expect(question.textContent).toContain('Suba la foto otra vez para enviarla con el mensaje, o siga sin foto: se enviará solo el texto.');
    expect(uploadButton().disabled).toBe(true);
    expect(onResend).not.toHaveBeenCalled();

    let finish;
    post.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const file = photo();
    pick(file);
    await user.click(uploadButton());
    expect(post.mock.calls[0][0]).toBe('/api/rounds/r1/photo');
    expect(post.mock.calls[0][1].get('photo')).toBe(file);
    expect(onResend).not.toHaveBeenCalled();
    expect(withoutPhoto().disabled).toBe(true);
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: TITLE })).toBeTruthy();

    await act(async () => finish({ data: { round: roundData({ photoUrl: 'https://x/nueva.jpg' }) } }));
    await closed();
    expect(onResend).toHaveBeenCalledExactlyOnceWith(round);
  });

  it('une las dos fotos en una antes de subirla', async () => {
    const joined = photo('unida.jpg');
    joinPhotos.mockResolvedValue(joined);
    open();
    await resendAll();
    await dialog();
    pick(photo('a.jpg'));
    pick(photo('b.jpg'), 'abajo');
    await waitFor(() => expect(uploadButton().disabled).toBe(false));
    await user.click(uploadButton());
    await closed();
    expect(post.mock.calls[0][1].get('photo')).toBe(joined);
  });

  it('también al reenviar un solo mensaje', async () => {
    const round = open();
    await user.click(button('Reenviar mensaje de Koki'));
    await dialog();
    await user.click(withoutPhoto());
    await closed();
    expect(onResend).toHaveBeenCalledExactlyOnceWith(round, ['e1']);
    expect(post).not.toHaveBeenCalled();
  });

  it('«Cancelar» no sube ni envía nada', async () => {
    open();
    await resendAll();
    await dialog();
    await user.click(button('Cancelar'));
    await closed();
    expect(post).not.toHaveBeenCalled();
    expect(onResend).not.toHaveBeenCalled();
    expect(button('Reenviar fallidos (2)').disabled).toBe(false);
  });

  it('si la subida falla no envía nada: se puede reintentar o seguir sin foto', async () => {
    open();
    post.mockRejectedValueOnce(rejected(502, 'STORAGE_UNAVAILABLE', 'No se pudo guardar la imagen'));
    await resendAll();
    await dialog();
    pick(photo());
    await user.click(uploadButton());
    expect((await screen.findByRole('alert')).textContent).toBe('No se pudo subir la foto y no se envió nada. No se pudo guardar la imagen. Puede reintentar o seguir sin foto.');
    expect(onResend).not.toHaveBeenCalled();
    expect(withoutPhoto().disabled).toBe(false);

    await user.click(uploadButton());
    await closed();
    expect(post).toHaveBeenCalledTimes(2);
    expect(onResend).toHaveBeenCalledTimes(1);
  });

  it('si ya hay una foto (409 PHOTO_NOT_EXPIRED) sigue con el envío', async () => {
    open();
    post.mockRejectedValueOnce(rejected(409, 'PHOTO_NOT_EXPIRED', 'La ronda todavía tiene su foto'));
    await resendAll();
    await dialog();
    pick(photo());
    await user.click(uploadButton());
    await closed();
    expect(onResend).toHaveBeenCalledTimes(1);
  });

  it('después de subirla, reintentar el reenvío no la pide ni la sube otra vez', async () => {
    open();
    await resendAll();
    await dialog();
    pick(photo());
    await user.click(uploadButton());
    await closed();
    await resendAll();
    await waitFor(() => expect(onResend).toHaveBeenCalledTimes(2));
    noDialog();
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('con una pantalla abierta desde antes, mira si la foto venció mientras tanto', async () => {
    get.mockResolvedValue({ data: { rounds: [roundData()], pagination: { total: 1 } } });
    open(makeRound({ photoUrl: 'https://x/vieja.jpg' }));
    await resendAll();
    expect(await dialog()).toBeTruthy();
    expect(onResend).not.toHaveBeenCalled();
  });

  it.each([
    ['tiene su foto', { photoUrl: 'https://x/foto.jpg' }],
    ['no informa la foto', { photoUrl: undefined }],
    ['es de hace poco', { photoUrl: 'https://x/foto.jpg', createdAt: new Date().toISOString() }],
  ])('si la ronda %s, reenvía sin preguntar', async (_name, extra) => {
    const round = open(makeRound(extra));
    await resendAll();
    await waitFor(() => expect(onResend).toHaveBeenCalledExactlyOnceWith(round));
    noDialog();
    expect(post).not.toHaveBeenCalled();
  });
});

describe('la foto en el historial', () => {
  const open = async (round) => {
    renderWithTheme(
      <MemoryRouter>
        <HistoryTable rounds={[round]} total={1} loading={false} region={REGIONS.CUBA} filters={{ region: 'CUBA', currency: 'ALL', voided: false }} onFiltersChange={vi.fn()} page={0} pageSize={5} onPageChange={vi.fn()} onPageSizeChange={vi.fn()} />
      </MemoryRouter>,
    );
    await user.click(button(/Ver las jugadas/));
    return within(screen.getByTestId('round-details'));
  };

  it('vencida: lo dice sin enlace, sin imagen y sin pedir nada', async () => {
    const details = await open(makeRound());
    expect(details.getByText('La foto ya no se guarda')).toBeTruthy();
    expect(details.queryByRole('link', { name: /foto/ })).toBeNull();
    expect(details.queryByRole('img', { name: /foto/i })).toBeNull();
    noDialog();
  });

  it('vigente: conserva el enlace', async () => {
    const details = await open(makeRound({ photoUrl: 'https://x/foto.jpg' }));
    expect(details.getByRole('link', { name: 'Ver foto de la apuesta' }).getAttribute('href')).toBe('https://x/foto.jpg');
    expect(details.queryByText('La foto ya no se guarda')).toBeNull();
  });
});

describe('corregir el teléfono de una pelea cuya foto venció', () => {
  let patch;
  let onFixed;
  const open = async (round = makeRound()) => {
    patch = vi.spyOn(axiosClient, 'patch').mockImplementation(async () => {
      order.push('patch');
      return { data: { sendable: true, revision: 2 } };
    });
    onFixed = vi.fn();
    renderWithTheme(<CorrectPhoneDialog open round={round} entry={round.operations[0]} onClose={vi.fn()} onFixed={onFixed} />);
    const field = screen.getByRole('textbox', { name: /Teléfono/ });
    await user.clear(field);
    await user.type(field, '53510009');
    await user.click(button('Guardar y enviar'));
  };

  it('pide la foto y guarda el número solo después de subirla', async () => {
    await open();
    await dialog();
    expect(patch).not.toHaveBeenCalled();
    pick(photo());
    await user.click(uploadButton());
    await waitFor(() => expect(onFixed).toHaveBeenCalled());
    expect(order).toEqual(['/api/rounds/r1/photo', 'patch']);
  });

  it('se puede seguir sin foto', async () => {
    await open();
    await dialog();
    await user.click(withoutPhoto());
    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(post).not.toHaveBeenCalled();
  });

  it('cancelar no guarda nada y deja corregir de nuevo', async () => {
    await open();
    await dialog();
    await user.click(button('Cancelar'));
    await closed();
    expect(patch).not.toHaveBeenCalled();
    expect(button('Guardar y enviar').disabled).toBe(false);
  });

  it('con la foto vigente guarda sin preguntar', async () => {
    await open(makeRound({ photoUrl: 'https://x/foto.jpg' }));
    await waitFor(() => expect(patch).toHaveBeenCalled());
    noDialog();
    expect(post).not.toHaveBeenCalled();
  });
});

describe('corregir una pelea cuya foto venció', () => {
  let put;
  let resend;
  const open = async (round = makeRound()) => {
    post.mockImplementation(async (url) => {
      order.push(url);
      if (url.endsWith('/photo')) return { data: { round: roundData({ photoUrl: 'https://x/nueva.jpg' }) } };
      return { data: { settlement: roundData(), revision: 1, bank: {}, messages: { resend, unchanged: 1, removed: [] }, previews: [], previewToken: 'huella', fightNumberTaken: false } };
    });
    get.mockResolvedValue({ data: { rounds: [roundData()], pagination: { total: 1 } } });
    put = vi.spyOn(axiosClient, 'put').mockImplementation(async () => {
      order.push('put');
      return { data: { round: roundData({ revision: 2 }), queued: 1, messages: { resend, unchanged: 1, removed: [] } } };
    });
    renderWithTheme(
      <MemoryRouter initialEntries={[{ pathname: '/rondas/r1/editar', state: { round } }]}>
        <BankProvider>
          <NotificationsProvider>
            <EditRoundPage id="r1" />
          </NotificationsProvider>
        </BankProvider>
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('button', { name: 'Vista previa' }));
    await user.click(await screen.findByRole('checkbox'));
  };
  const confirm = () => user.click(button(/Confirmar edición/));
  const uploads = () => post.mock.calls.filter(([url]) => url.endsWith('/photo'));

  beforeEach(() => {
    resend = [{ phone: '+5353510001', reasons: [] }];
  });

  it('pide la foto, la sube y confirma con la misma revisión y la misma vista previa', async () => {
    await open();
    await confirm();
    await dialog();
    expect(put).not.toHaveBeenCalled();
    pick(photo());
    await user.click(uploadButton());
    await waitFor(() => expect(put).toHaveBeenCalled());
    expect(order.slice(1)).toEqual(['/api/rounds/r1/photo', 'put']);
    expect(put.mock.calls[0][1]).toMatchObject({ expectedRevision: 1, previewToken: 'huella' });
  });

  it('se puede seguir sin foto', async () => {
    await open();
    await confirm();
    await dialog();
    await user.click(withoutPhoto());
    await waitFor(() => expect(put).toHaveBeenCalled());
    expect(uploads()).toHaveLength(0);
  });

  it('cancelar o una subida fallida no guardan la corrección y la vista previa sigue confirmada', async () => {
    await open();
    await confirm();
    await dialog();
    post.mockRejectedValueOnce(rejected(400, 'INVALID_UPLOAD', 'La foto no es válida'));
    pick(photo());
    await user.click(uploadButton());
    await screen.findByText(/no se envió nada/);
    await user.click(button('Cancelar'));
    await closed();
    expect(put).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox').checked).toBe(true);
    expect(button(/Confirmar edición/).disabled).toBe(false);
  });

  it('si la corrección falla después de subirla, confirmar de nuevo no la sube otra vez', async () => {
    await open();
    put.mockRejectedValueOnce(rejected(500, 'INTERNAL_ERROR', 'Error interno'));
    await confirm();
    await dialog();
    pick(photo());
    await user.click(uploadButton());
    await screen.findByText('Error interno');
    await closed();
    await confirm();
    await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
    noDialog();
    expect(uploads()).toHaveLength(1);
  });

  it('si no se reenvía ningún mensaje, no pide la foto', async () => {
    resend = [];
    await open();
    await confirm();
    await waitFor(() => expect(put).toHaveBeenCalled());
    noDialog();
  });
});

describe('el modo demo sigue las mismas reglas', () => {
  const call = async (method, url, data) => (await mockAdapter({ method, url, data, headers: { Authorization: 'Bearer x' } })).data;
  const upload = (id, file = photo()) => {
    const form = new FormData();
    if (file) form.append('photo', file);
    return call('post', `/api/rounds/${id}/photo`, form);
  };
  const failure = (status, code) => ({ response: { status, data: { error: { code } } } });

  it('vence la foto a las 24 h sin mensajes en cola y la deja subir una vez', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0); // sin esperas de más
    const { rounds } = await call('get', '/api/rounds/history?limit=100');
    const [recent] = rounds; // la de hace un par de horas
    const old = rounds.find((round) => round.id === 'R-1050');
    expect(old.photoUrl).toBeNull();
    expect(recent.photoUrl).toBeTruthy();

    await expect(upload(old.id, null)).rejects.toMatchObject(failure(400, 'VALIDATION_ERROR'));
    await expect(upload(old.id, new File(['x'], 'a.gif', { type: 'image/gif' }))).rejects.toMatchObject(failure(400, 'INVALID_UPLOAD'));
    const { round } = await upload(old.id);
    expect(round.photoUrl).toBeTruthy();
    expect(round).toEqual({ ...old, photoUrl: round.photoUrl }); // ni revisión ni cola cambian

    await expect(upload(old.id)).rejects.toMatchObject(failure(409, 'PHOTO_NOT_EXPIRED'));
    await expect(upload('R-1054')).rejects.toMatchObject(failure(409, 'ROUND_VOIDED'));
    await expect(upload('R-0')).rejects.toMatchObject(failure(404, 'NOT_FOUND'));
  }, 15_000);
});
