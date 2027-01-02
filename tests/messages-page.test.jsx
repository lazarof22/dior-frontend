import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material/styles';
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom';
import App from '@/App';
import axiosClient from '@/api/axiosClient';
import MessagesPage from '@/pages/MessagesPage';
import diorTheme from '@/theme/diorTheme';
import { saveSession } from '@/utils/session';
import { phoneScreen } from './helpers';

/** Pantalla «Mensajes» (S22): los textos de cada región, con los campos y los ejemplos que da el servidor. */

const ALL = ['win', 'loss', 'both'];
const field = (key, label, group, example, kinds = ALL) => ({ key, label, group, example, kinds });
const FIELDS = [
  field('NOMBRE', 'Nombre en mayúsculas', 'Quién', 'OSNEL'),
  field('CONTRARIO', 'Contra quién', 'Quién', 'RAIDKEL'),
  field('pelea', 'Número de pelea', 'Esta pelea', '25'),
  field('monto', 'Lo que gana o pierde', 'Dinero', '$19 USD', ['win', 'loss']),
  field('resultado', 'Cómo quedó', 'Dinero', '$9 USD arriba 🟢', ['both']),
  field('hoy', 'Cómo va hoy', 'Acumulados', '$20 USD abajo 🔴'),
  field('nuevo_del_servidor', 'Un campo que el panel no conoce', 'Acumulados', 'X'),
];
const texts = (prefix) => ({ win: `${prefix} {NOMBRE} GANAS {monto}`, loss: `${prefix} {NOMBRE} PIERDES {monto}`, both: `${prefix} {NOMBRE} {resultado}` });
const payload = () => ({
  templates: { CUBA: texts('cuba'), RD: texts('rd') },
  defaults: { CUBA: texts('original cuba'), RD: texts('original rd') },
  fields: FIELDS,
  maxLength: 600,
});
const captionOf = (body, kind) => `vista: ${body[kind]}`;

let server;
let get;
let post;
let put;
let user;
const restoreScreen = [];

beforeEach(() => {
  user = userEvent.setup();
  server = payload();
  get = vi.spyOn(axiosClient, 'get').mockImplementation(async () => ({ data: server }));
  post = vi.spyOn(axiosClient, 'post').mockImplementation(async (_url, body) => ({
    data: { captions: Object.fromEntries(ALL.map((kind) => [kind, captionOf(body, kind)])), errors: { win: null, loss: null, both: null } },
  }));
  put = vi.spyOn(axiosClient, 'put').mockImplementation(async (url, body) => ({ data: { region: url.split('/').pop(), templates: body } }));
});
afterEach(() => restoreScreen.splice(0).forEach((restore) => restore()));

const open = () => {
  const router = createMemoryRouter(
    [
      {
        path: '/mensajes',
        element: (
          <>
            <Link to="/otra">Ir a otra pantalla</Link>
            <MessagesPage />
          </>
        ),
      },
      { path: '/otra', element: <p>Otra pantalla</p> },
    ],
    { initialEntries: ['/mensajes'] },
  );
  render(
    <ThemeProvider theme={diorTheme}>
      <RouterProvider router={router} />
    </ThemeProvider>,
  );
};
const box = (name = 'Cuando gana') => screen.getByRole('textbox', { name });
const ready = () => screen.findByRole('textbox', { name: 'Cuando gana' });
const button = (name) => screen.getByRole('button', { name });
const bubble = () => within(screen.getByRole('region', { name: 'Vista previa de WhatsApp' })).getByTestId('message-preview');
const shows = (text) => waitFor(() => expect(bubble().textContent).toBe(text));
const previews = () => post.mock.calls.filter(([url]) => url === '/api/message-templates/preview').map(([, body]) => body);
const leavePage = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe('los textos y sus campos', () => {
  it('abre en Cuba con «Cuando gana»; cada región y cada texto trae lo suyo', async () => {
    open();
    expect((await ready()).value).toBe('cuba {NOMBRE} GANAS {monto}');
    expect(get).toHaveBeenCalledWith('/api/message-templates');
    await user.click(button('Cuando pierde'));
    expect(box('Cuando pierde').value).toBe('cuba {NOMBRE} PIERDES {monto}');
    await user.click(button('Cuando apostó a los dos lados'));
    expect(box('Cuando apostó a los dos lados').value).toBe('cuba {NOMBRE} {resultado}');
    await user.click(screen.getByRole('tab', { name: 'República Dominicana' }));
    expect(box('Cuando apostó a los dos lados').value).toBe('rd {NOMBRE} {resultado}');
  });

  it('en computadora ofrece, por grupo, todos los campos que da el servidor para ese texto', async () => {
    open();
    await ready();
    const group = (name) => within(screen.getByRole('group', { name }));
    expect(group('Quién').getByRole('button', { name: 'Insertar Contra quién' }).textContent).toContain('RAIDKEL');
    expect(group('Dinero').getByRole('button', { name: 'Insertar Lo que gana o pierde' })).toBeTruthy();
    expect(group('Acumulados').getByRole('button', { name: 'Insertar Un campo que el panel no conoce' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Insertar Cómo quedó' })).toBeNull();
    await user.click(button('Cuando apostó a los dos lados'));
    expect(button('Insertar Cómo quedó')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Insertar Lo que gana o pierde' })).toBeNull();
  });

  it('en el teléfono se ve un grupo de campos a la vez', async () => {
    restoreScreen.push(phoneScreen());
    open();
    await ready();
    expect(button('Insertar Contra quién')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Insertar Cómo va hoy' })).toBeNull();
    await user.click(within(screen.getByRole('group', { name: 'Grupo de campos' })).getByRole('button', { name: 'Acumulados' }));
    expect(button('Insertar Cómo va hoy')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Insertar Contra quién' })).toBeNull();
    await user.click(button('Insertar Cómo va hoy'));
    expect(box().value).toBe('cuba {NOMBRE} GANAS {monto}{hoy}'); // sin haber tocado el texto, va al final
  });

  it('inserta donde está el cursor y reemplaza lo seleccionado', async () => {
    open();
    const input = await ready();
    input.focus();
    input.setSelectionRange(5, 5); // después de «cuba »
    await user.click(button('Insertar Número de pelea'));
    expect(input.value).toBe('cuba {pelea}{NOMBRE} GANAS {monto}');
    expect(input.selectionStart).toBe(12); // sigue escribiendo detrás del campo
    input.setSelectionRange(0, 4);
    await user.click(button('Insertar Cómo va hoy'));
    expect(input.value).toBe('{hoy} {pelea}{NOMBRE} GANAS {monto}');
  });
});

describe('vista previa', () => {
  it('sale del servidor al momento, esperando a que se deje de escribir', async () => {
    open();
    await ready();
    await shows('vista: cuba {NOMBRE} GANAS {monto}');
    post.mockClear();
    await user.type(box(), ' ya');
    await shows('vista: cuba {NOMBRE} GANAS {monto} ya');
    expect(previews()).toEqual([{ region: 'CUBA', ...texts('cuba'), win: 'cuba {NOMBRE} GANAS {monto} ya' }]);
  });

  it('una respuesta vieja no pisa a una más nueva', async () => {
    const answers = [];
    post.mockImplementation((_url, body) => new Promise((resolve) => answers.push({ body, resolve })));
    const answer = (index) => act(async () => answers[index].resolve({ data: { captions: { win: captionOf(answers[index].body, 'win') }, errors: {} } }));
    open();
    await ready();
    await waitFor(() => expect(answers).toHaveLength(1));
    await user.type(box(), '!');
    await waitFor(() => expect(answers).toHaveLength(2));
    await answer(1);
    await shows('vista: cuba {NOMBRE} GANAS {monto}!');
    await answer(0);
    expect(bubble().textContent).toBe('vista: cuba {NOMBRE} GANAS {monto}!');
  });

  it('el error va junto al texto que falla', async () => {
    post.mockImplementation(async () => ({ data: { captions: { win: 'v', loss: null, both: 'b' }, errors: { win: null, loss: 'Falta {monto}.', both: null } } }));
    open();
    await ready();
    await user.click(await screen.findByRole('button', { name: 'Cuando pierde (con error)' }));
    expect(box('Cuando pierde').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Falta {monto}.')).toBeTruthy();
    expect(screen.queryByTestId('message-preview')).toBeNull();
    await user.click(button('Cuando gana'));
    expect(box().getAttribute('aria-invalid')).toBe('false');
    expect(screen.queryByText('Falta {monto}.')).toBeNull();
  });
});

describe('guardar', () => {
  it('«Volver al original» cambia el texto pero no guarda hasta tocar «Guardar»', async () => {
    open();
    await ready();
    expect(button('Guardar').disabled).toBe(true);
    await user.click(button('Volver al original'));
    expect(box().value).toBe('original cuba {NOMBRE} GANAS {monto}');
    expect(screen.getByText('Tienes cambios sin guardar.')).toBeTruthy();
    expect(put).not.toHaveBeenCalled();

    await user.click(button('Guardar'));
    expect(put).toHaveBeenCalledWith('/api/message-templates/CUBA', { ...texts('cuba'), win: 'original cuba {NOMBRE} GANAS {monto}' });
    expect(await screen.findByText(/Cambios guardados/)).toBeTruthy();
    expect(button('Guardar').disabled).toBe(true);
    expect(leavePage()).toBe(false);
  });

  it('mientras guarda no se puede tocar; si el servidor lo rechaza, dice por qué y no pierde lo escrito', async () => {
    let reject;
    put.mockImplementation(() => new Promise((_resolve, fail) => (reject = fail)));
    open();
    await ready();
    await user.type(box(), ' x');
    await user.click(button('Guardar'));
    expect(box().readOnly).toBe(true);
    const message = 'Cuando gana: el campo {xYz} no existe.';
    await act(async () => reject({ response: { status: 400, data: { error: { code: 'VALIDATION_ERROR', message } } } }));
    expect(screen.getByRole('alert').textContent).toContain(message);
    expect(box().value).toBe('cuba {NOMBRE} GANAS {monto} x');
    expect(screen.queryByText(/Cambios guardados/)).toBeNull();
  });

  it('avisa si no se pudo cargar y deja reintentar', async () => {
    get.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'ERR_NETWORK' }));
    open();
    expect(await screen.findByText(/No se pudo conectar con el servidor/)).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    await user.click(button('Reintentar'));
    expect(await ready()).toBeTruthy();
  });
});

describe('cambios sin guardar', () => {
  const dialog = () => within(screen.getByRole('dialog', { name: '¿Salir sin guardar los cambios?' }));
  /** Al responder, la pregunta se cierra con su animación. */
  const answer = async (name) => {
    await user.click(dialog().getByRole('button', { name }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  };

  it('al cambiar de región pregunta antes de descartarlos', async () => {
    open();
    await ready();
    await user.type(box(), ' x');
    await user.click(screen.getByRole('tab', { name: 'República Dominicana' }));
    await answer('Seguir editando');
    expect(box().value).toBe('cuba {NOMBRE} GANAS {monto} x');
    await user.click(screen.getByRole('tab', { name: 'República Dominicana' }));
    await answer('Salir sin guardar');
    await waitFor(() => expect(box().value).toBe('rd {NOMBRE} GANAS {monto}'));
    await user.click(screen.getByRole('tab', { name: 'Cuba' }));
    expect(box().value).toBe('cuba {NOMBRE} GANAS {monto}'); // lo descartado no vuelve
  });

  it('al ir a otra pantalla pregunta, y sin cambios no', async () => {
    open();
    await ready();
    await user.type(box(), ' x');
    await user.click(screen.getByRole('link', { name: 'Ir a otra pantalla' }));
    await answer('Seguir editando');
    expect(box().value).toBe('cuba {NOMBRE} GANAS {monto} x');
    await user.click(screen.getByRole('link', { name: 'Ir a otra pantalla' }));
    await user.click(dialog().getByRole('button', { name: 'Salir sin guardar' }));
    expect(await screen.findByText('Otra pantalla')).toBeTruthy();
    expect(leavePage()).toBe(false);
  });

  it('al cerrar o recargar la página el navegador avisa solo si hay cambios', async () => {
    open();
    await ready();
    expect(leavePage()).toBe(false);
    await user.type(box(), ' x');
    expect(leavePage()).toBe(true);
  });
});

describe('en la aplicación', () => {
  it('se llega desde el menú del teléfono, y el menú pregunta antes de salir con cambios', async () => {
    restoreScreen.push(phoneScreen());
    get.mockImplementation(async (url) => {
      if (url === '/api/message-templates') return { data: server };
      if (url.endsWith('/outbox')) return { data: {} };
      if (url.endsWith('/status')) return { data: { provider: 'baileys', status: 'connected' } };
      if (url.includes('bettors')) return { data: { bettors: [] } };
      return { data: { rounds: [], pagination: { total: 0 } } };
    });
    saveSession({ token: 't', operator: { name: 'Op', username: 'op' } });
    window.history.pushState({}, '', '/apostadores');
    render(<App />);

    const menu = async () => {
      await user.click(button('Abrir menú'));
      return within(await screen.findByRole('navigation', { name: 'Navegación principal' }));
    };
    await user.click((await menu()).getByRole('button', { name: 'Mensajes' }));
    await ready();
    expect(window.location.pathname).toBe('/mensajes');

    await user.type(box(), ' x');
    await user.click((await menu()).getByRole('button', { name: 'Apostadores' }));
    const question = await screen.findByRole('dialog', { name: '¿Salir sin guardar los cambios?' });
    expect(window.location.pathname).toBe('/mensajes');
    await user.click(within(question).getByRole('button', { name: 'Salir sin guardar' }));
    await waitFor(() => expect(window.location.pathname).toBe('/apostadores'));
    window.history.pushState({}, '', '/');
  });
});
