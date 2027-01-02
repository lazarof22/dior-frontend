import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material/styles';
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom';
import App from '@/App';
import axiosClient from '@/api/axiosClient';
import MessagesPage from '@/pages/MessagesPage';
import diorTheme from '@/theme/diorTheme';
import { saveSession } from '@/utils/session';
import { desktopScreen, phoneScreen } from './helpers';

/** Pantalla «Mensajes» (S13-S18): primero los tres mensajes como se ven, después uno a la vez para cambiarlo. */

const ALL = ['win', 'loss', 'many', 'lineWin', 'lineLoss'];
const MESSAGE = ['win', 'loss', 'many'];
const field = (key, label, group, example, kinds, common = false) => ({ key, label, group, example, kinds, common });
const FIELDS = [
  field('NOMBRE', 'Nombre en mayúsculas', 'Quién', 'OSNEL', ALL, true),
  field('CONTRARIO', 'Contra quién', 'Quién', 'RAIDKEL', ALL, true),
  field('pelea', 'Número de pelea', 'Esta pelea', '25', MESSAGE, true),
  field('su_lado', 'Su lado', 'Esta pelea', 'Azul', ['win', 'loss', 'lineWin', 'lineLoss']),
  field('monto', 'Lo que gana o pierde', 'Dinero', '$19 USD', ['win', 'loss', 'lineWin', 'lineLoss'], true),
  field('detalle', 'Lista de sus apuestas', 'Dinero', 'GANAS $19 USD', ['many'], true),
  field('resultado', 'Cómo quedó', 'Dinero', '$9 USD arriba', ['many']),
  field('hoy', 'Cómo va hoy', 'Acumulados', '$20 USD abajo', MESSAGE, true),
  field('nuevo_del_servidor', 'Un campo que el panel no conoce', 'Acumulados', 'X', ALL),
];
const texts = (prefix) => ({
  win: `${prefix} {NOMBRE} GANAS {monto}`,
  loss: `${prefix} {NOMBRE} PIERDES {monto}`,
  many: `${prefix} {NOMBRE}\n{detalle}`,
  lineWin: `${prefix} gana {monto}`,
  lineLoss: `${prefix} pierde {monto}`,
});
const payload = () => ({
  templates: { CUBA: texts('cuba'), RD: texts('rd') },
  defaults: { CUBA: texts('original cuba'), RD: texts('original rd') },
  fields: FIELDS,
  maxLength: 600,
  lineMaxLength: 200,
});
/** Lo que contesta la vista previa: el texto con los ejemplos puestos, sin llaves. */
const filled = (text) => text.replace(/\{(\w+)\}/g, (_, key) => FIELDS.find((item) => item.key === key)?.example ?? key);
const captionsOf = (body) => ({
  win: filled(body.win),
  loss: filled(body.loss),
  many: filled(body.many.replace('{detalle}', `${body.lineWin}\n${body.lineLoss}`)),
});
const noErrors = () => Object.fromEntries(ALL.map((kind) => [kind, null]));

let server;
let get;
let post;
let put;
let user;
const restoreScreen = [];

beforeEach(() => {
  user = userEvent.setup();
  server = payload();
  Element.prototype.scrollIntoView = vi.fn(); // jsdom no lo tiene
  get = vi.spyOn(axiosClient, 'get').mockImplementation(async () => ({ data: server }));
  post = vi.spyOn(axiosClient, 'post').mockImplementation(async (_url, body) => ({ data: { captions: captionsOf(body), errors: noErrors() } }));
  put = vi.spyOn(axiosClient, 'put').mockImplementation(async (url, body) => ({ data: { region: url.split('/').pop(), templates: body } }));
});
afterEach(() => {
  restoreScreen.splice(0).forEach((restore) => restore());
  delete window.visualViewport;
});
const onPhone = () => restoreScreen.push(phoneScreen());
const onDesktop = () => restoreScreen.push(desktopScreen());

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
  return router;
};

const button = (name) => screen.getByRole('button', { name });
const queryButton = (name) => screen.queryByRole('button', { name });
const card = (title) => screen.getByRole('region', { name: title });
const cardBubble = (title) => within(card(title)).getByTestId('message-preview').textContent;
const ready = () => screen.findByRole('region', { name: 'Gana' });
const box = (name = 'El mensaje') => screen.getByRole('textbox', { name });
const editor = () => screen.getByRole('dialog', { name: /Gana|Pierde|Varias apuestas/ });
const bubble = () => within(screen.getByRole('region', { name: 'Así se verá' })).getByTestId('message-preview').textContent;
const shows = (text) => waitFor(() => expect(bubble()).toBe(text));
/** Toca «Cambiar» en una tarjeta y espera el campo; en «Varias apuestas» del teléfono, además elige la parte. */
const edit = async (title = 'Gana') => {
  await ready();
  await user.click(button(`Cambiar: ${title}`));
  if (title === 'Varias apuestas') await user.click(await screen.findByRole('button', { name: 'Editar «El mensaje»' }));
  return screen.findByRole('textbox', { name: 'El mensaje' });
};
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
const leavePage = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};
const common = () => within(screen.getByRole('group', { name: 'Datos frecuentes' }));
const caretAt = (input, start, end = start) => {
  input.focus();
  input.setSelectionRange(start, end);
};

describe('la entrada (S13)', () => {
  it('muestra los tres mensajes con cuándo se manda, su burbuja de ejemplo sin llaves y «Cambiar»', async () => {
    onPhone();
    open();
    await ready();
    await waitFor(() => expect(cardBubble('Gana')).toBe('cuba OSNEL GANAS $19 USD'));
    expect(cardBubble('Pierde')).toBe('cuba OSNEL PIERDES $19 USD');
    expect(cardBubble('Varias apuestas')).toBe('cuba OSNELcuba gana $19 USDcuba pierde $19 USD');
    expect(card('Gana').textContent).toContain('una sola apuesta en la pelea y la gana');
    expect(card('Varias apuestas').textContent).toContain('dos o más apuestas');
    ['Gana', 'Pierde', 'Varias apuestas'].forEach((title) => {
      expect(card(title).textContent).not.toMatch(/[{}]/);
      expect(within(card(title)).getByRole('button', { name: `Cambiar: ${title}` })).toBeTruthy();
    });
    expect(screen.queryByRole('textbox')).toBeNull();

    await user.click(screen.getByRole('tab', { name: 'República Dominicana' }));
    await waitFor(() => expect(cardBubble('Gana')).toBe('rd OSNEL GANAS $19 USD'));
  });
});

describe('editar (S14)', () => {
  it('en el teléfono «Cambiar» abre un solo mensaje a pantalla completa, y «Volver» regresa', async () => {
    onPhone();
    open();
    const input = await edit('Gana');
    const dialog = within(editor());
    expect(input.value).toBe('cuba {NOMBRE} GANAS {monto}');
    expect(dialog.getAllByRole('textbox')).toHaveLength(1);
    await shows('cuba OSNEL GANAS $19 USD');
    expect(dialog.getByRole('button', { name: 'Guardar' }).disabled).toBe(true);
    await user.click(dialog.getByRole('button', { name: 'Volver' }));
    await closed();
    expect(card('Gana')).toBeTruthy();
  });

  it('el botón «atrás» del teléfono vuelve a la entrada', async () => {
    onPhone();
    const router = open();
    await edit('Pierde');
    await act(() => router.navigate(-1));
    await closed();
    expect(router.state.location.pathname).toBe('/mensajes');
    expect(card('Pierde')).toBeTruthy();
  });

  it('la pantalla del teléfono ocupa lo que se ve, también con el teclado abierto', async () => {
    onPhone();
    const viewport = Object.assign(new EventTarget(), { height: 700, offsetTop: 0 });
    window.visualViewport = viewport;
    open();
    await edit('Gana');
    const paper = editor();
    expect(getComputedStyle(paper).height).toBe('700px');
    expect(getComputedStyle(screen.getByTestId('pinned-bubble')).maxHeight).toBe('266px'); // menos del 40 % de lo visible
    act(() => {
      Object.assign(viewport, { height: 420, offsetTop: 12 });
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(getComputedStyle(paper).height).toBe('420px');
    expect(getComputedStyle(paper).top).toBe('12px');
    expect(getComputedStyle(screen.getByTestId('pinned-bubble')).maxHeight).toBe('126px'); // con poco alto, la burbuja cede lugar al texto
  });

  it('en computadora las tarjetas quedan a un lado y el editor al otro', async () => {
    onDesktop();
    open();
    await ready();
    expect((await screen.findByRole('textbox', { name: 'El mensaje' })).value).toBe('cuba {NOMBRE} GANAS {monto}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(card('Gana')).getByRole('button', { name: 'Cambiar: Gana' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(button('Cambiar: Pierde'));
    expect(box().value).toBe('cuba {NOMBRE} PIERDES {monto}');
  });
});

describe('los datos del texto (S15)', () => {
  beforeEach(onPhone);

  it('se distinguen de lo escrito', async () => {
    open();
    await edit('Gana');
    const marks = [...screen.getByTestId('template-highlight').querySelectorAll('mark')].map((mark) => mark.textContent);
    expect(marks).toEqual(['{NOMBRE}', '{monto}']);
  });

  it('un nombre largo con aclaración se muestra corto, y entero para el lector de pantalla', async () => {
    server.fields = [...FIELDS.filter((item) => item.key !== 'detalle'), field('detalle', 'Lista de sus apuestas (un renglón por cada una)', 'Dinero', 'X', ['many'], true)];
    open();
    await edit('Varias apuestas');
    const add = common().getByRole('button', { name: 'Insertar Lista de sus apuestas (un renglón por cada una)' });
    expect(add.textContent).toBe('Lista de sus apuestas');
    expect(screen.queryByText(/letras/)).toBeNull(); // el contador solo aparece cerca del tope
    fireEvent.change(box(), { target: { value: `{NOMBRE}{detalle}${'x'.repeat(500)}` } });
    expect(screen.getByText('517 de 600 letras')).toBeTruthy();
  });

  it('los más usados están a un toque y entran donde está el cursor', async () => {
    open();
    const input = await edit('Gana');
    expect(common().getAllByRole('button').map((item) => item.getAttribute('aria-label') ?? item.textContent)).toEqual(
      ['Insertar Nombre en mayúsculas', 'Insertar Contra quién', 'Insertar Número de pelea', 'Insertar Lo que gana o pierde', 'Insertar Cómo va hoy', 'Más datos'],
    );
    caretAt(input, 5);
    await user.click(common().getByRole('button', { name: 'Insertar Número de pelea' }));
    expect(input.value).toBe('cuba {pelea}{NOMBRE} GANAS {monto}');
    expect(input.selectionStart).toBe(12);
    caretAt(input, 0, 4);
    await user.click(common().getByRole('button', { name: 'Insertar Cómo va hoy' }));
    expect(input.value).toBe('{hoy} {pelea}{NOMBRE} GANAS {monto}');
  });

  it('«Más datos» abre el resto por grupos, con nombre y ejemplo, y al elegir uno vuelve al cursor', async () => {
    open();
    const input = await edit('Gana');
    caretAt(input, 5);
    await user.click(button('Más datos'));
    const sheet = within(await screen.findByRole('dialog', { name: 'Más datos' }));
    const groups = sheet.getAllByRole('group').map((group) => group.getAttribute('aria-label'));
    expect(groups).toEqual(['Esta pelea', 'Acumulados']);
    expect(sheet.queryByRole('button', { name: /Nombre en mayúsculas/ })).toBeNull(); // ya está a la vista
    expect(sheet.queryByRole('button', { name: /Cómo quedó/ })).toBeNull(); // no vale en este mensaje
    const side = sheet.getByRole('button', { name: 'Insertar Su lado' });
    expect(side.textContent).toContain('Su lado');
    expect(side.textContent).toContain('Azul');
    await user.click(side);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Más datos' })).toBeNull());
    expect(input.value).toBe('cuba {su_lado}{NOMBRE} GANAS {monto}');
    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(input.selectionStart).toBe(14);
  });

  it('en computadora «Más datos» se abre junto al botón', async () => {
    restoreScreen.splice(0).forEach((restore) => restore());
    onDesktop();
    open();
    await ready();
    await user.click(await screen.findByRole('button', { name: 'Más datos' }));
    const panel = await screen.findByRole('dialog', { name: 'Más datos' });
    await user.click(within(panel).getByRole('button', { name: 'Insertar Su lado' }));
    await waitFor(() => expect(box().value).toBe('cuba {NOMBRE} GANAS {monto}{su_lado}'));
  });
});

describe('«Varias apuestas» en partes (S16)', () => {
  beforeEach(onPhone);

  it('abre con sus tres partes a la vista, dichas en palabras', async () => {
    open();
    await ready();
    await user.click(button('Cambiar: Varias apuestas'));
    const dialog = within(await screen.findByRole('dialog', { name: /Varias apuestas/ }));
    expect(dialog.getByText('El renglón se repite por cada apuesta.')).toBeTruthy();
    expect(dialog.getByText('Toca la parte que quieras cambiar.')).toBeTruthy();
    expect(dialog.queryByRole('textbox')).toBeNull();
    const parts = ['El mensaje', 'Renglón si ganó', 'Renglón si perdió'].map((title) => dialog.getByRole('button', { name: `Editar «${title}»` }));
    parts.forEach((part) => expect(part.textContent).not.toMatch(/[{}]/));
    expect(parts[0].textContent).toContain('Lista de sus apuestas');

    await user.click(parts[0]);
    expect(box().value).toBe('cuba {NOMBRE}\n{detalle}');
    expect(dialog.queryByText('Toca la parte que quieras cambiar.')).toBeNull();
    const winLine = dialog.getByRole('button', { name: 'Editar «Renglón si ganó»' });
    const lossLine = dialog.getByRole('button', { name: 'Editar «Renglón si perdió»' });
    expect(winLine.textContent).toContain('cuba gana Lo que gana o pierde');
    expect(lossLine.textContent).not.toMatch(/[{}]/);
    expect(common().queryByRole('button', { name: 'Insertar Lista de sus apuestas' })).toBeTruthy();

    await user.click(winLine);
    expect(box('Renglón si ganó').value).toBe('cuba gana {monto}');
    expect(dialog.getByRole('button', { name: 'Editar «El mensaje»' })).toBeTruthy();
    expect(dialog.getByRole('button', { name: 'Editar «Renglón si perdió»' })).toBeTruthy();
    expect(common().queryByRole('button', { name: 'Insertar Lista de sus apuestas' })).toBeNull();
    expect(common().queryByRole('button', { name: 'Insertar Cómo va hoy' })).toBeNull();
    await user.type(box('Renglón si ganó'), ' ya');
    await shows('cuba OSNELcuba gana $19 USD yacuba pierde $19 USD');
  });

  it('el renglón no admite saltos de línea', async () => {
    open();
    await edit('Varias apuestas');
    await user.click(button('Editar «Renglón si perdió»'));
    await user.type(box('Renglón si perdió'), '{Enter}x');
    expect(box('Renglón si perdió').value).toBe('cuba pierde {monto}x');
  });
});

describe('borrar, volver al original y errores (S17)', () => {
  beforeEach(onPhone);

  it('borrar un dato lo borra entero, hacia atrás, hacia delante o con una selección a medias', async () => {
    open();
    const input = await edit('Gana');
    caretAt(input, input.value.length);
    await user.keyboard('{Backspace}');
    expect(input.value).toBe('cuba {NOMBRE} GANAS ');
    caretAt(input, 5);
    await user.keyboard('{Delete}');
    expect(input.value).toBe('cuba  GANAS ');
    fireEvent.change(input, { target: { value: 'a {hoy} b' } });
    caretAt(input, 0, 4); // «a {h»
    await user.keyboard('{Backspace}');
    expect(input.value).toBe(' b');
    caretAt(input, 2);
    await user.keyboard('{Backspace}');
    expect(input.value).toBe(' '); // lo escrito a mano se borra letra a letra
  });

  it('si el teclado no avisa antes de borrar (Android), el dato se va entero igual', async () => {
    open();
    const input = await edit('Gana');
    fireEvent.change(input, { target: { value: 'cuba {NOMBRE} GANAS {monto' } });
    expect(input.value).toBe('cuba {NOMBRE} GANAS ');
  });

  it('«Volver al original» cambia al momento, se puede deshacer y no guarda', async () => {
    open();
    const input = await edit('Gana');
    await user.type(input, ' x');
    await user.click(button('Volver al original'));
    expect(input.value).toBe('original cuba {NOMBRE} GANAS {monto}');
    expect(screen.queryByRole('dialog', { name: /Salir/ })).toBeNull();
    await user.click(button('Deshacer'));
    expect(input.value).toBe('cuba {NOMBRE} GANAS {monto} x');
    expect(queryButton('Deshacer')).toBeNull();
    expect(put).not.toHaveBeenCalled();
  });

  it('en «Varias apuestas» vuelven al original las tres partes', async () => {
    open();
    await edit('Varias apuestas');
    await user.click(button('Volver al original'));
    expect(box().value).toBe('original cuba {NOMBRE}\n{detalle}');
    await user.click(button('Editar «Renglón si ganó»'));
    expect(box('Renglón si ganó').value).toBe('original cuba gana {monto}');
  });

  it('el error va junto a su parte y dicho en palabras', async () => {
    const errors = { ...noErrors(), lineWin: 'Falta {monto}: es lo que gana o pierde.' };
    post.mockImplementation(async (_url, body) => ({ data: { captions: { ...captionsOf(body), many: null }, errors } }));
    open();
    await edit('Varias apuestas');
    const said = 'Falta «Lo que gana o pierde».'; // sin decirlo dos veces
    const winLine = await waitFor(() => {
      const node = button('Editar «Renglón si ganó»');
      expect(node.textContent).toContain(`Renglón si ganó${said}`); // el error, antes que el texto
      return node;
    });
    expect(box().getAttribute('aria-invalid')).toBe('false');
    await user.click(winLine);
    const input = box('Renglón si ganó');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(input.getAttribute('aria-describedby').split(' ')[0]).textContent).toBe(said);
    expect(screen.getByText('Corrige «Renglón si ganó» para ver cómo queda.')).toBeTruthy();
  });
});

describe('guardar', () => {
  beforeEach(onPhone);

  it('manda los cinco textos de la región, los demás como estaban, y no toca la otra', async () => {
    open();
    await edit('Varias apuestas');
    await user.click(button('Editar «Renglón si perdió»'));
    await user.type(box('Renglón si perdió'), ' ya');
    expect(screen.getByText('Tienes cambios sin guardar.')).toBeTruthy();
    await user.click(button('Guardar'));
    expect(put).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith('/api/message-templates/CUBA', { ...texts('cuba'), lineLoss: 'cuba pierde {monto} ya' });
    expect(await screen.findByText(/Cambios guardados/)).toBeTruthy();
    expect(button('Guardar').disabled).toBe(true);
    expect(leavePage()).toBe(false);
    await user.click(button('Volver'));
    await closed();
    await waitFor(() => expect(cardBubble('Varias apuestas')).toContain('cuba pierde $19 USD ya'));
    await user.click(screen.getByRole('tab', { name: 'República Dominicana' }));
    await waitFor(() => expect(cardBubble('Varias apuestas')).toBe('rd OSNELrd gana $19 USDrd pierde $19 USD'));
  });

  it('mientras guarda no se puede tocar; si el servidor lo rechaza, dice por qué y no pierde lo escrito', async () => {
    let reject;
    put.mockImplementation(() => new Promise((_resolve, fail) => (reject = fail)));
    open();
    const input = await edit('Gana');
    await user.type(input, ' x');
    await user.click(button('Guardar'));
    expect(input.readOnly).toBe(true);
    const message = 'Cuando gana: Falta {monto}: es lo que gana o pierde.';
    await act(async () => reject({ response: { status: 400, data: { error: { code: 'VALIDATION_ERROR', message } } } }));
    expect(screen.getByRole('alert').textContent).toContain('Cuando gana: Falta «Lo que gana o pierde»');
    expect(input.value).toBe('cuba {NOMBRE} GANAS {monto} x');
    expect(screen.queryByText(/Cambios guardados/)).toBeNull();
  });

  it('avisa si no se pudo cargar y deja reintentar', async () => {
    get.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'ERR_NETWORK' }));
    open();
    expect(await screen.findByText(/No se pudo conectar con el servidor/)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Gana' })).toBeNull();
    await user.click(button('Reintentar'));
    expect(await ready()).toBeTruthy();
  });

  it('la vista previa espera a que se deje de escribir y una respuesta vieja no pisa a una nueva', async () => {
    const answers = [];
    open();
    const input = await edit('Gana');
    await shows('cuba OSNEL GANAS $19 USD');
    post.mockImplementation((_url, body) => new Promise((resolve) => answers.push({ body, resolve })));
    const answer = (index) => act(async () => answers[index].resolve({ data: { captions: captionsOf(answers[index].body), errors: noErrors() } }));
    await user.type(input, '!');
    await waitFor(() => expect(answers).toHaveLength(1));
    expect(answers[0].body).toEqual({ region: 'CUBA', ...texts('cuba'), win: 'cuba {NOMBRE} GANAS {monto}!' });
    await user.type(input, '?');
    await waitFor(() => expect(answers).toHaveLength(2));
    await answer(1);
    await shows('cuba OSNEL GANAS $19 USD!?');
    await answer(0);
    expect(bubble()).toBe('cuba OSNEL GANAS $19 USD!?');
  });
});

describe('cambios sin guardar', () => {
  const dialog = () => within(screen.getByRole('dialog', { name: '¿Salir sin guardar los cambios?' }));
  const answer = async (name) => {
    await user.click(dialog().getByRole('button', { name }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '¿Salir sin guardar los cambios?' })).toBeNull());
  };

  it('al volver a la entrada pregunta, y lo descartado no vuelve', async () => {
    onPhone();
    open();
    const input = await edit('Gana');
    await user.type(input, ' x');
    await user.click(button('Volver'));
    await answer('Seguir editando');
    expect(box().value).toBe('cuba {NOMBRE} GANAS {monto} x');
    await user.click(button('Volver'));
    await answer('Salir sin guardar');
    await closed();
    expect((await edit('Gana')).value).toBe('cuba {NOMBRE} GANAS {monto}');
  });

  it('en computadora, al elegir otro mensaje u otra región', async () => {
    onDesktop();
    open();
    await ready();
    await user.type(await screen.findByRole('textbox', { name: 'El mensaje' }), ' x');
    await user.click(button('Cambiar: Pierde'));
    await answer('Seguir editando');
    expect(box().value).toBe('cuba {NOMBRE} GANAS {monto} x');
    await user.click(screen.getByRole('tab', { name: 'República Dominicana' }));
    await answer('Seguir editando');
    await user.click(screen.getByRole('tab', { name: 'República Dominicana' }));
    await answer('Salir sin guardar');
    await waitFor(() => expect(box().value).toBe('rd {NOMBRE} GANAS {monto}'));
    await user.click(screen.getByRole('tab', { name: 'Cuba' }));
    await waitFor(() => expect(box().value).toBe('cuba {NOMBRE} GANAS {monto}'));
  });

  it('al ir a otra pantalla y al cerrar la página', async () => {
    onDesktop();
    open();
    await ready();
    const input = await screen.findByRole('textbox', { name: 'El mensaje' });
    expect(leavePage()).toBe(false);
    await user.type(input, ' x');
    expect(leavePage()).toBe(true);
    await user.click(screen.getByRole('link', { name: 'Ir a otra pantalla' }));
    await user.click(dialog().getByRole('button', { name: 'Salir sin guardar' }));
    expect(await screen.findByText('Otra pantalla')).toBeTruthy();
    expect(leavePage()).toBe(false);
  });

  it('en la aplicación: desde el menú del teléfono y el botón «atrás»', async () => {
    onPhone();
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
    await user.click(button('Abrir menú'));
    await user.click(within(await screen.findByRole('navigation', { name: 'Navegación principal' })).getByRole('button', { name: 'Mensajes' }));
    const input = await edit('Gana');
    expect(window.location.pathname).toBe('/mensajes');

    await user.type(input, ' x');
    act(() => window.history.back());
    await waitFor(() => expect(screen.getByRole('dialog', { name: '¿Salir sin guardar los cambios?' })).toBeTruthy());
    await answer('Salir sin guardar');
    await closed();
    expect(card('Gana')).toBeTruthy();
    expect(window.location.search).toBe('');
    window.history.pushState({}, '', '/');
  });
});
