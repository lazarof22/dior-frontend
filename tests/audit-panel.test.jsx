import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import axiosClient, { getErrorMessage } from '@/api/axiosClient';
import { normalizeRound } from '@/api/normalizers';
import BettorDialog from '@/components/bettors/BettorDialog';
import BetSummaryCard from '@/components/dashboard/BetSummaryCard';
import TotalAssetCard from '@/components/dashboard/TotalAssetCard';
import ProtectedRoute from '@/components/layout/ProtectedRoute';
import TopbarDIOR from '@/components/layout/TopbarDIOR';
import CorrectPhoneDialog from '@/components/rounds/CorrectPhoneDialog';
import ExpiredPhotoDialog from '@/components/rounds/ExpiredPhotoDialog';
import VoidRoundDialog from '@/components/rounds/VoidRoundDialog';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { BankProvider } from '@/context/BankContext';
import { NotificationsProvider } from '@/context/NotificationsContext';
import { WhatsappProvider } from '@/context/WhatsappContext';
import DashboardPage from '@/pages/DashboardPage';
import EditRoundPage from '@/pages/EditRoundPage';
import OperatorLoginPage from '@/pages/OperatorLoginPage';
import WhatsappPage from '@/pages/WhatsappPage';
import { saveSession } from '@/utils/session';
import { REGIONS } from '@/utils/regions';
import { renderWithTheme } from './helpers';

/** Hallazgos del panel en la auditoría 7. */

const entry = (id, name, side, amount) => ({
  id, bettorName: name, phone: '+5353510001', phoneE164: '+5353510001', selectedColor: side, rawAmount: amount, amountCurrency: 'USD', amountBet: amount,
  status: side === 'AZUL' ? 'WON' : 'LOST', whatsappStatus: 'FAILED', whatsappError: 'delivery_failed',
});
const roundData = (amount = 20, extra = {}) => ({
  id: 'r1', region: 'CUBA', currency: 'USD', winnerColor: 'AZUL', fightNumber: 8, fightDate: '2026-12-25', revision: 1, photoUrl: 'https://x/foto.jpg',
  totalBet: amount * 2, bankProfit: 1, createdAt: '2026-12-25T12:00:00Z', entries: [entry('e1', 'Koki', 'AZUL', amount), entry('e2', 'Mario', 'BLANCO', amount)], ...extra,
});
const history = (...rounds) => ({ data: { rounds, pagination: { total: rounds.length } } });

const lost = () => new AxiosError('Network Error', AxiosError.ERR_NETWORK);
const rejected = (status, code, message) =>
  new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', {}, {}, { status, data: code ? { error: { code, message } } : message });
const pending = () => {
  const call = {};
  call.promise = new Promise((resolve, reject) => Object.assign(call, { resolve, reject }));
  return call;
};
const button = (name) => screen.getByRole('button', { name });

let user;
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:foto');
  globalThis.URL.revokeObjectURL = vi.fn();
  user = userEvent.setup();
});

describe('m1: un diálogo que está guardando no se cierra', () => {
  it('agregar apostador: ni Escape ni un clic fuera esconden el error del servidor', async () => {
    const call = pending();
    vi.spyOn(axiosClient, 'post').mockReturnValue(call.promise);
    const onClose = vi.fn();
    renderWithTheme(<BettorDialog open onClose={onClose} onSaved={vi.fn()} />);
    await user.type(screen.getByLabelText('Nombre'), 'Koki');
    await user.type(screen.getByRole('textbox', { name: /Teléfono/ }), '53512345');
    await user.click(button('Agregar'));
    await user.keyboard('{Escape}');
    await user.click(document.querySelector('.MuiBackdrop-root'));
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => call.reject(rejected(409, 'BETTOR_NAME_TAKEN', 'Ya existe un apostador con ese nombre')));
    expect(screen.getByText('Ya existe un apostador con ese nombre')).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('corregir teléfono: tampoco', async () => {
    const call = pending();
    vi.spyOn(axiosClient, 'patch').mockReturnValue(call.promise);
    const onClose = vi.fn();
    const round = normalizeRound(roundData());
    renderWithTheme(<CorrectPhoneDialog open round={round} entry={round.operations[0]} onClose={onClose} />);
    const phone = screen.getByRole('textbox', { name: /Teléfono/ });
    await user.clear(phone);
    await user.type(phone, '53599999');
    await user.click(button('Guardar y enviar'));
    await user.keyboard('{Escape}');
    await user.click(document.querySelector('.MuiBackdrop-root'));
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => call.reject(rejected(409, 'ALREADY_SENT', 'x')));
    await user.click(document.querySelector('.MuiBackdrop-root'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('anular', () => {
  const open = (props = {}) => {
    const onVoided = vi.fn();
    const onUncertain = vi.fn();
    renderWithTheme(<VoidRoundDialog open round={normalizeRound(roundData())} onClose={vi.fn()} onVoided={onVoided} onUncertain={onUncertain} {...props} />);
    return { onVoided, onUncertain };
  };

  it('m12: dice que la foto se borra al día', () => {
    vi.spyOn(axiosClient, 'get').mockResolvedValue(history());
    open();
    expect(screen.getByText('La foto de la apuesta se guarda solo por un tiempo.')).toBeTruthy();
  });

  it.each([
    ['sin respuesta', lost],
    ['con un error del servidor', () => rejected(500, 'INTERNAL_ERROR', 'Error interno')],
  ])('m2: %s, avisa que puede estar anulada y manda actualizar historial y banco', async (_, error) => {
    vi.spyOn(axiosClient, 'get').mockResolvedValue(history());
    vi.spyOn(axiosClient, 'delete').mockRejectedValue(error());
    const { onVoided, onUncertain } = open();
    await user.click(button('Anular ronda'));
    expect(await screen.findByText(/puede que la ronda ya esté anulada/)).toBeTruthy();
    expect(onUncertain).toHaveBeenCalledTimes(1);
    expect(onVoided).not.toHaveBeenCalled();
  });

  it('m2: un rechazo sigue sin recargar nada', async () => {
    vi.spyOn(axiosClient, 'get').mockResolvedValue(history());
    vi.spyOn(axiosClient, 'delete').mockRejectedValue(rejected(409, 'BANK_REVERSAL_NEGATIVE', 'x'));
    const { onUncertain } = open();
    await user.click(button('Anular ronda'));
    expect(await screen.findByText(/dejaría el banco/)).toBeTruthy();
    expect(onUncertain).not.toHaveBeenCalled();
  });

  /** El panel entero con una ronda en el historial; `voided` = lo que responde la lista de anuladas. */
  const dashboard = async (voided) => {
    vi.spyOn(axiosClient, 'get').mockImplementation(async (url, config) => {
      if (url.includes('bank')) return { data: { totalBalanceUSD: 5, roundsCount: 1 } };
      return config?.params?.voided ? history(...voided) : history(roundData());
    });
    const remove = vi.spyOn(axiosClient, 'delete').mockResolvedValue({ data: { round: roundData(20, { voidedAt: '2026-12-25T13:00:00Z' }), bank: {} } });
    const context = { search: '', onSearch: vi.fn(), createOpen: false, openCreate: vi.fn(), closeCreate: vi.fn(), notifyLateRound: vi.fn(), roundsVersion: 0 };
    renderWithTheme(
      <MemoryRouter>
        <BankProvider>
          <NotificationsProvider>
            <Routes>
              <Route element={<Outlet context={context} />}>
                <Route path="/" element={<DashboardPage />} />
              </Route>
            </Routes>
          </NotificationsProvider>
        </BankProvider>
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Anular ronda r1', hidden: true }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Anular ronda' }));
    return remove;
  };

  it('m5: si otra pestaña ya la anuló, lo dice y no habla de dinero revertido ahora', async () => {
    const remove = await dashboard([roundData(20, { voidedAt: '2026-12-25T13:00:00Z' })]);
    expect(await screen.findByText('La ronda #r1 ya estaba anulada: ahora no se revirtió nada.')).toBeTruthy();
    expect(screen.queryByText(/Se revirtieron/)).toBeNull();
    expect(remove).not.toHaveBeenCalled();
  });

  it('m5: anular una vigente sigue igual', async () => {
    const remove = await dashboard([]);
    expect(await screen.findByText('Ronda #r1 anulada. Se revirtieron $1.00 del banco en USD.')).toBeTruthy();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});

describe('editar', () => {
  let current; // la ronda como está hoy en el servidor
  let get;
  beforeEach(() => {
    current = roundData(20);
    get = vi.spyOn(axiosClient, 'get').mockImplementation(async (url) => (url.includes('history') ? history(current) : { data: { bettors: [] } }));
    vi.spyOn(axiosClient, 'post').mockImplementation(async () => ({
      data: { settlement: current, revision: current.revision, bank: {}, messages: { resend: [], unchanged: 2, removed: [] }, previews: [], previewToken: 'huella' },
    }));
  });
  const open = () =>
    renderWithTheme(
      <MemoryRouter initialEntries={[{ pathname: '/rondas/r1/editar', state: { round: normalizeRound(roundData(20)) } }]}>
        <BankProvider>
          <NotificationsProvider>
            <EditRoundPage id="r1" />
          </NotificationsProvider>
        </BankProvider>
      </MemoryRouter>,
    );
  const amounts = () => screen.getAllByRole('textbox', { name: 'Monto' }).map((input) => input.value);

  it('m4: vuelve a pedir la ronda y muestra lo último guardado', async () => {
    current = roundData(50, { revision: 2 });
    open();
    await screen.findAllByRole('textbox', { name: 'Monto' });
    expect(amounts()).toEqual(['50', '50']);
  });

  it('m4: si no se puede pedir, deja editar la copia y lo dice', async () => {
    get.mockRejectedValue(lost());
    open();
    expect(await screen.findByText(/No se pudo comprobar si la ronda cambió/)).toBeTruthy();
    expect(amounts()).toEqual(['20', '20']);
    expect(button('Vista previa')).toBeTruthy();
  });

  const loseAnswer = async () => {
    vi.spyOn(axiosClient, 'put')
      .mockRejectedValueOnce(lost())
      .mockRejectedValue(rejected(409, 'REVISION_MISMATCH', 'La ronda cambió desde la última lectura'));
    open();
    await user.click(await screen.findByRole('button', { name: 'Vista previa' }));
    await user.click(await screen.findByRole('checkbox'));
    await user.click(button(/Confirmar edición/));
    await screen.findByText(/No se pudo conectar con el servidor/);
    current = roundData(50, { revision: 2 }); // sí se había guardado
  };
  const savedShown = async () => {
    expect((await screen.findByTestId('maybe-saved')).textContent).toMatch(/puede que tu corrección ya esté guardada/);
    await waitFor(() => expect(amounts()).toEqual(['50', '50']));
  };

  it('m3: tras una respuesta perdida, el reintento dice que puede estar guardada y muestra lo actual', async () => {
    await loseAnswer();
    await user.click(button(/Confirmar edición/));
    await savedShown();
  });

  it('m3: también si antes de reintentar vuelve a pedir la vista previa', async () => {
    await loseAnswer();
    await user.click(button('Volver a editar'));
    await user.click(button('Vista previa'));
    await savedShown();
  });

  it('m3: sin respuesta perdida, un conflicto de revisión sigue pidiendo recargar', async () => {
    vi.spyOn(axiosClient, 'put').mockRejectedValue(rejected(409, 'REVISION_MISMATCH', 'La ronda cambió'));
    open();
    await user.click(await screen.findByRole('button', { name: 'Vista previa' }));
    await user.click(await screen.findByRole('checkbox'));
    await user.click(button(/Confirmar edición/));
    expect(await screen.findByTestId('revision-mismatch')).toBeTruthy();
    expect(screen.queryByTestId('maybe-saved')).toBeNull();
  });
});

describe('m6: sin datos del servidor no se muestra cero', () => {
  const open = (node) =>
    renderWithTheme(
      <AuthProvider>
        <BankProvider>
          <NotificationsProvider>{node}</NotificationsProvider>
        </BankProvider>
      </AuthProvider>,
    );

  it('arriba van rayas y, sin barra lateral, el aviso de que no hay conexión', async () => {
    vi.spyOn(axiosClient, 'get').mockRejectedValue(lost());
    open(<TopbarDIOR showMenuButton />);
    expect(await screen.findByText('Sin conexión con el servidor')).toBeTruthy();
    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(document.body.textContent).not.toContain('0.00');
  });

  it('en las tarjetas también', async () => {
    vi.spyOn(axiosClient, 'get').mockRejectedValue(lost());
    open(
      <>
        <TotalAssetCard region={REGIONS.CUBA} />
        <BetSummaryCard region={REGIONS.CUBA} moved={null} loading={false} />
      </>,
    );
    await waitFor(() => expect(screen.getByTestId('bank-card-USD').textContent).toBe('—'));
    expect(screen.getByTestId('bank-card-CUP').textContent).toBe('—');
    expect(screen.getAllByText('—')).toHaveLength(4);
  });

  it('un cero que sí vino del servidor se muestra', async () => {
    vi.spyOn(axiosClient, 'get').mockResolvedValue({ data: { totalBalanceUSD: 0, rounds: [] } });
    open(<TotalAssetCard region={REGIONS.CUBA} />);
    await waitFor(() => expect(screen.getByTestId('bank-card-USD').textContent).toBe('$0.00'));
  });
});

describe('m8: al operador no le llega texto técnico', () => {
  const FALLBACK = 'No se pudo guardar.';

  it.each([
    ['sin conexión', lost(), 'No se pudo conectar con el servidor. Revisa tu conexión a internet e inténtalo de nuevo.'],
    ['un estado sin mensaje', rejected(503, null, ''), FALLBACK],
    ['una página de error', rejected(502, null, '<html><body>Bad Gateway</body></html>'), FALLBACK],
    ['un texto suelto de un intermediario', rejected(502, null, 'Internal Server Error'), FALLBACK],
    ['una ruta que no existe', rejected(404, 'NOT_FOUND', 'Ruta no encontrada: POST /api/rounds/r1/photo'), FALLBACK],
    ['un campo de la validación', rejected(400, 'VALIDATION_ERROR', 'amountBet debe ser un monto positivo'), 'El monto debe ser un monto positivo'],
    ['el campo de una jugada', rejected(400, 'VALIDATION_ERROR', 'entries[1]: el apostador no existe en la agenda'), 'Apuesta 2: el apostador no existe en la agenda'],
    ['un cambio que falta', rejected(400, 'VALIDATION_ERROR', 'exchangeRate es obligatorio para currency CUP'), 'El tipo de cambio es obligatorio para una ronda en CUP'],
    ['un detalle en inglés', rejected(400, 'VALIDATION_ERROR', 'Cuerpo inválido: entries.0.phone: Invalid input'), FALLBACK],
    ['el almacenamiento de fotos', rejected(502, 'STORAGE_UNAVAILABLE', 'Revisá SUPABASE_URL y el bucket'), 'No se pudo subir la foto: el almacenamiento de fotos no está disponible. Inténtalo de nuevo en unos minutos.'],
    ['un fallo del propio panel', new TypeError("Cannot read properties of undefined (reading 'id')"), FALLBACK],
  ])('%s', (_, error, shown) => {
    expect(getErrorMessage(error, FALLBACK)).toBe(shown);
  });

  it.each([
    'Ya existe un apostador con ese nombre',
    'El apostador «McGregor» está desactivado',
    'phone no es un número de WhatsApp válido'.replace('phone', 'El teléfono'),
    'La ronda cambió desde la última lectura: recargala y volvé a intentar',
  ])('conserva «%s»', (message) => {
    expect(getErrorMessage(rejected(409, 'X', message), FALLBACK)).toBe(message);
  });

  it('conserva los avisos que escribe el propio panel', () => {
    expect(getErrorMessage(new Error('Falta el tipo de cambio (CUP por 1 USD).'), FALLBACK)).toBe('Falta el tipo de cambio (CUP por 1 USD).');
  });
});

describe('m9: un doble clic desvincula una sola vez', () => {
  it('manda un solo pedido', async () => {
    vi.spyOn(axiosClient, 'get').mockImplementation(async (url) => ({
      data: url.endsWith('status') ? { provider: 'baileys', status: 'connected', phone: '18095551234' } : {},
    }));
    const post = vi.spyOn(axiosClient, 'post').mockReturnValue(new Promise(() => {}));
    renderWithTheme(
      <MemoryRouter initialEntries={['/whatsapp']}>
        <WhatsappProvider>
          <WhatsappPage />
        </WhatsappProvider>
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('button', { name: 'Desvincular' }));
    const confirm = within(screen.getByRole('dialog')).getByRole('button', { name: 'Desvincular teléfono' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(post).toHaveBeenCalledTimes(1);
  });
});

describe('m10: al vencer la sesión se dice en el ingreso', () => {
  const original = axiosClient.defaults.adapter;
  afterEach(() => {
    axiosClient.defaults.adapter = original;
  });
  const NOTICE = 'Tu sesión terminó. Vuelve a entrar para seguir.';

  function Home() {
    const { logout } = useAuth();
    return (
      <button type="button" onClick={logout}>
        salir
      </button>
    );
  }
  const open = () => {
    saveSession({ token: 't', operator: { name: 'op', username: 'op' } });
    axiosClient.defaults.adapter = async (config) => {
      throw new AxiosError('401', 'ERR_BAD_REQUEST', config, {}, { status: 401, data: {}, headers: {}, config });
    };
    renderWithTheme(
      <MemoryRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<OperatorLoginPage />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<Home />} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );
  };

  it('muestra un aviso corto', async () => {
    open();
    await act(async () => axiosClient.get('/api/bank/summary').catch(() => null));
    expect(await screen.findByText(NOTICE)).toBeTruthy();
  });

  it('salir a propósito no muestra nada', async () => {
    open();
    await user.click(button('salir'));
    await screen.findByRole('button', { name: 'Ingresar' });
    await act(async () => axiosClient.get('/api/bank/summary').catch(() => null)); // una respuesta rezagada
    expect(screen.queryByText(NOTICE)).toBeNull();
  });
});

describe('m13: una subida sin respuesta no se da por fallida', () => {
  const upload = async (error) => {
    vi.spyOn(axiosClient, 'post').mockRejectedValue(error);
    renderWithTheme(<ExpiredPhotoDialog question={{ key: 1, roundId: 'r1', answer: vi.fn() }} />);
    fireEvent.change(screen.getByLabelText('Archivo de la foto de arriba'), { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } });
    await waitFor(() => expect(button('Subir foto y enviar').disabled).toBe(false));
    await user.click(button('Subir foto y enviar'));
    return (await screen.findByRole('alert')).textContent;
  };

  it('dice que no se pudo confirmar', async () => {
    expect(await upload(lost())).toBe('No se pudo confirmar que la foto subiera, y no se envió nada. Puede reintentar o seguir sin foto.');
    expect(button('Subir foto y enviar').disabled).toBe(false);
  });

  it('un rechazo sigue diciendo que no subió', async () => {
    expect(await upload(rejected(400, 'INVALID_UPLOAD', 'La foto está dañada.'))).toBe(
      'No se pudo subir la foto y no se envió nada. La foto está dañada. Puede reintentar o seguir sin foto.',
    );
  });
});
