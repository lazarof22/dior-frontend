import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axiosClient from '@/api/axiosClient';
import { settle, validateRoundBody } from '@/api/mock/mockEngine';
import { buildMessages } from '@/api/mock/mockMessages';
import { normalizeRound } from '@/api/normalizers';
import { previewRound } from '@/api/rounds.api';
import CreateRoundDialog from '@/components/rounds/CreateRoundDialog';
import EditPreviewPanel from '@/components/rounds/EditPreviewPanel';
import { choicesOf } from '@/utils/messageCurrency';
import { REGIONS } from '@/utils/regions';
import { renderWithTheme } from './helpers';

const koki = { id: 'k', name: 'Koki', phone: '+5353510001', active: true };
const mario = { id: 'm', name: 'Mario', phone: '+5353510002', active: true };
const side = (person, amount) => ({ name: person.name, amount, bettor: person, suggestions: [] });
const pair = (line, up, down) => ({ line, raw: `línea ${line}`, up, down });

let post;
let user;
beforeEach(() => {
  localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn(); // jsdom no lo tiene
  user = userEvent.setup();
  vi.spyOn(axiosClient, 'get').mockResolvedValue({ data: { bettors: [koki, mario] } });
  post = vi.spyOn(axiosClient, 'post').mockImplementation(async (url, body) => {
    if (url.endsWith('/parse-list')) {
      return { data: { winnerColor: 'AZUL', pairs: [pair(1, side(koki, 20), side(mario, 16)), pair(2, side(koki, 50), side(mario, 40))], issues: [] } };
    }
    const messages = body.entries.slice(0, 2).map((entry) => ({
      phone: entry.phone,
      bettorNames: [entry.bettorName],
      type: 'SINGLE_WIN',
      caption: `${entry.bettorName} en ${entry.messageCurrency ?? body.currency}`,
    }));
    return { data: { settlement: { ...body }, fightNumber: 8, fightDate: '2026-12-25', messages } };
  });
});

const button = (name) => screen.getByRole('button', { name });
const previews = () => post.mock.calls.filter(([url]) => url.endsWith('/preview')).map(([, body]) => body);
const sentIn = (body) => body.entries.map((entry) => entry.messageCurrency ?? null);
const question = () => screen.findByRole('dialog', { name: '¿En qué moneda va el mensaje?' });

async function calculate(currency) {
  renderWithTheme(<CreateRoundDialog open region={REGIONS.CUBA} onClose={() => {}} />);
  await user.type(screen.getByLabelText('Lista de WhatsApp'), 'lista');
  await user.click(within(screen.getByRole('group', { name: 'Moneda de la lista' })).getByRole('button', { name: currency }));
  await user.click(button('Leer lista'));
  await screen.findByText('Línea 1: línea 1');
  await user.click(button('Realizar Cálculos'));
}

describe('moneda del mensaje al crear una pelea', () => {
  it('pregunta una sola vez por quienes apostaron en dólares', async () => {
    await calculate('USD');
    const dialog = within(await question());
    expect(dialog.getByText(/Apostaron en dólares: Koki, Mario\./)).toBeTruthy();
    expect(previews()).toHaveLength(0);

    await user.click(dialog.getByRole('button', { name: /En dólares/ }));
    expect(await screen.findByText('Koki en USD')).toBeTruthy();
    expect(previews()[0]).not.toHaveProperty('exchangeRate');
    expect(sentIn(previews()[0])).toEqual([null, null, null, null]);

    await user.click(button('Realizar Cálculos'));
    await waitFor(() => expect(previews()).toHaveLength(2));
    expect(screen.queryByRole('dialog', { name: '¿En qué moneda va el mensaje?' })).toBeNull();
  });

  it('en moneda nacional pide el cambio, que viaja con todas sus apuestas', async () => {
    await calculate('USD');
    const dialog = within(await question());
    await user.click(dialog.getByRole('button', { name: /En moneda nacional/ }));
    await user.click(dialog.getByRole('button', { name: 'Continuar' }));
    expect(dialog.getByText(/Escribe el tipo de cambio/)).toBeTruthy();
    expect(previews()).toHaveLength(0);

    await user.type(dialog.getByLabelText(/Cambio \(CUP por 1 USD\)/), '400');
    await user.click(dialog.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText('Koki en CUP')).toBeTruthy();
    expect(previews()[0]).toMatchObject({ currency: 'USD', exchangeRate: 400 });
    expect(sentIn(previews()[0])).toEqual(['CUP', 'CUP', 'CUP', 'CUP']);
  });

  it('después se cambia la de una sola persona y se ve el texto nuevo', async () => {
    await calculate('USD');
    await user.click(within(await question()).getByRole('button', { name: /En dólares/ }));
    await screen.findByText('Koki en USD');

    await user.click(within(screen.getByRole('group', { name: 'Moneda del mensaje de Mario' })).getByRole('button', { name: 'CUP' }));
    const dialog = within(await question());
    await user.type(dialog.getByLabelText(/Cambio \(CUP por 1 USD\)/), '400');
    await user.click(dialog.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText('Mario en CUP')).toBeTruthy();
    expect(screen.getByText('Koki en USD')).toBeTruthy();
    expect(sentIn(previews().at(-1))).toEqual([null, 'CUP', null, 'CUP']);

    // Al volver a dólares el cambio ya no hace falta, y el backend lo rechazaría
    await user.click(within(screen.getByRole('group', { name: 'Moneda del mensaje de Mario' })).getByRole('button', { name: 'USD' }));
    expect(await screen.findByText('Mario en USD')).toBeTruthy();
    expect(previews().at(-1)).not.toHaveProperty('exchangeRate');
  });

  it('cancelar la pregunta no calcula nada', async () => {
    await calculate('USD');
    await user.click(within(await question()).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '¿En qué moneda va el mensaje?' })).toBeNull());
    expect(previews()).toHaveLength(0);
    expect(button('Realizar Cálculos').disabled).toBe(false);
  });

  it('a quien apostó en pesos no se le pregunta nada', async () => {
    await calculate('CUP');
    expect(await screen.findByText('Koki en CUP')).toBeTruthy();
    expect(screen.queryByRole('group', { name: /Moneda del mensaje/ })).toBeNull();
    expect(sentIn(previews()[0])).toEqual([null, null, null, null]);
  });
});

describe('moneda del mensaje al editar', () => {
  const entry = (bettor, amountCurrency, messageCurrency) => ({ id: bettor.id, bettorId: bettor.id, bettorName: bettor.name, phone: bettor.phone, status: 'WON', selectedColor: 'AZUL', rawAmount: 20, amountBet: 20, amountCurrency, messageCurrency });

  it('recuerda lo elegido en la pelea guardada y su cambio, también en dólares', () => {
    const round = normalizeRound({ currency: 'USD', exchangeRate: 400, entries: [entry(koki, 'USD', 'CUP'), entry(mario, 'USD', null)] });
    expect(choicesOf(round)).toEqual({ choices: { k: 'CUP', m: 'USD' }, rate: 400 });
    const pesos = normalizeRound({ currency: 'CUP', exchangeRate: null, entries: [entry(koki, 'CUP', null)] });
    expect(choicesOf(pesos)).toEqual({ choices: {}, rate: null });
  });

  it('si cambian los mensajes hay que volver a confirmar', async () => {
    const empty = { balances: { USD: 0, CUP: 0 } };
    const preview = () => ({
      settlement: normalizeRound({ currency: 'USD', winnerColor: 'AZUL', entries: [] }),
      bank: { before: empty, after: empty, delta: empty },
      messages: { resend: [], unchanged: 1, removed: [] },
      previews: [],
    });
    const panel = (data) => <EditPreviewPanel preview={data} region={REGIONS.CUBA} onBack={() => {}} onConfirm={() => {}} />;
    const { rerender } = renderWithTheme(panel(preview()));
    await user.click(screen.getByRole('checkbox'));
    expect(button('Confirmar edición').disabled).toBe(false);
    rerender(panel(preview()));
    expect(button('Confirmar edición').disabled).toBe(true);
  });
});

describe('contrato con el backend', () => {
  const bettor = (currency, messageCurrency) => ({ bettorId: 'k', name: 'Koki', phone: koki.phone, amount: 20, side: 'AZUL', currency, messageCurrency });

  it('manda la moneda solo si no es la de la ronda, y exige el cambio', async () => {
    await previewRound({ region: 'CUBA', winner: 'AZUL', currency: 'CUP', exchangeRate: 400, bettors: [bettor('USD', 'USD'), bettor('USD', 'CUP')] });
    expect(previews()[0].entries.map((e) => 'messageCurrency' in e)).toEqual([true, false]);
    await expect(previewRound({ region: 'CUBA', winner: 'AZUL', currency: 'USD', bettors: [bettor('USD', 'CUP')] })).rejects.toThrow('Falta el tipo de cambio');
  });
});

describe('modo demo', () => {
  const body = (entries, extra = {}) => ({ region: 'CUBA', currency: 'USD', winnerColor: 'AZUL', entries, ...extra });
  const bet = (amountBet, extra = {}) => ({ bettorId: 'k', bettorName: 'Koki', phone: koki.phone, selectedColor: 'AZUL', amountBet, amountCurrency: 'USD', pair: 1, ...extra });
  // El contrario de cada apuesta, con un teléfono sin WhatsApp: no suma mensajes
  const rival = (amountBet, extra = {}) => bet(amountBet, { bettorId: null, bettorName: 'Rival', phone: '5550000', selectedColor: 'BLANCO', ...extra });
  const texts = (data) => buildMessages(normalizeRound({ ...settle(validateRoundBody(data)), fightNumber: 1, fightDate: '2026-12-25' })).map((m) => m.text);

  it('un solo mensaje por persona, con el total de sus apuestas', () => {
    expect(texts(body([bet(20), rival(20), bet(100, { pair: 2 }), rival(100, { pair: 2 })]))).toEqual(['KOKI\n🟢 GANAS $19 USD contra RIVAL\n🟢 GANAS $95 USD contra RIVAL']);
  });

  it('escribe en la moneda elegida, con el cambio de la pelea', () => {
    expect(texts(body([bet(20, { messageCurrency: 'CUP' }), rival(20)], { exchangeRate: 400 }))).toEqual(['KOKI GANAS 7,600 CUP contra RIVAL ✅']);
    expect(texts(body([bet(20, { messageCurrency: 'USD' }), rival(20)], { currency: 'CUP', exchangeRate: 400 }))).toEqual(['KOKI GANAS $19 USD contra RIVAL ✅']);
    expect(() => validateRoundBody(body([bet(20), rival(20)], { exchangeRate: 400 }))).toThrow('exchangeRate solo se permite');
    expect(() => validateRoundBody(body([bet(20, { messageCurrency: 'CUP' }), rival(20)]))).toThrow('exchangeRate es obligatorio');
  });
});
