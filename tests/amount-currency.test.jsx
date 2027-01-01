import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axiosClient from '@/api/axiosClient';
import { settle, validateRoundBody } from '@/api/mock/mockEngine';
import { normalizeEntry } from '@/api/normalizers';
import { previewRound, distributeRound, previewRoundEdit } from '@/api/rounds.api';
import RoundForm from '@/components/rounds/RoundForm';
import { amountText, parseAmount } from '@/utils/exchange';
import { REGIONS } from '@/utils/regions';
import { renderWithTheme } from './helpers';

const row = (index) => within(screen.getByRole('group', { name: `Apostador ${index}` }));
const rateField = () => screen.queryByLabelText(/Cambio \(CUP por 1 USD\)/);

async function fillRow(user, index, { name, phone, amount, currency }) {
  await user.type(row(index).getByLabelText(/Nombre/), name);
  await user.type(row(index).getByLabelText('Teléfono WhatsApp'), phone);
  if (currency) await pickCurrency(user, index, currency);
  await user.type(row(index).getByLabelText('Monto'), amount);
}

async function pickCurrency(user, index, currency) {
  await user.click(row(index).getByRole('combobox', { name: `Moneda del monto del apostador ${index}` }));
  await user.click(await screen.findByRole('option', { name: currency }));
}

async function chooseWinner(user) {
  await user.click(screen.getByRole('combobox', { name: /Color ganador/ }));
  await user.click(await screen.findByRole('option', { name: /AZUL/ }));
}

const setup = (props = {}) => {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  renderWithTheme(<RoundForm region={REGIONS.CUBA} onSubmit={onSubmit} {...props} />);
  return { user: userEvent.setup(), onSubmit };
};
const submit = (user) => user.click(screen.getByRole('button', { name: 'Realizar Cálculos' }));

describe('moneda de cada monto en el formulario', () => {
  it('sigue enviando dólares, sin cambio, cuando nadie elige pesos', async () => {
    const { user, onSubmit } = setup();
    await fillRow(user, 1, { name: 'Ana', phone: '53512345', amount: '20' });
    await fillRow(user, 2, { name: 'Beto', phone: '53512346', amount: '10' });
    await chooseWinner(user);
    await submit(user);

    const request = onSubmit.mock.calls[0][0];
    expect(request.currency).toBe('USD');
    expect(request).not.toHaveProperty('exchangeRate');
    expect(request.bettors.map((b) => [b.amount, b.currency])).toEqual([[20, 'USD'], [10, 'USD']]);
  });

  it('al elegir CUP en una fila pasa la ronda a CUP, pide el cambio y mezcla las dos monedas', async () => {
    const { user, onSubmit } = setup();
    await fillRow(user, 1, { name: 'Ana', phone: '53512345', amount: '20' });
    await fillRow(user, 2, { name: 'Beto', phone: '53512346', amount: '5', currency: 'CUP' });
    await chooseWinner(user);

    expect(row(2).getByText('= 5,000.00 CUP')).toBeTruthy();
    expect(screen.getByText(/la ronda se liquida en CUP/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'USD' }).disabled).toBe(true);
    await submit(user);
    expect(onSubmit).not.toHaveBeenCalled(); // falta el cambio: hay un monto en dólares

    await user.type(rateField(), '400');
    expect(row(1).getByText('≈ 8,000.00 CUP')).toBeTruthy();
    expect(screen.getByText('Total: $20.00 + 5,000.00 CUP ≈ 13,000.00 CUP')).toBeTruthy();
    await submit(user);
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      currency: 'CUP',
      exchangeRate: 400,
      bettors: [{ amount: 20, currency: 'USD' }, { amount: 5000, currency: 'CUP' }],
    });
  });

  it('no pide ni envía el cambio si todos los montos están en pesos', async () => {
    const { user, onSubmit } = setup();
    await fillRow(user, 1, { name: 'Ana', phone: '53512345', amount: '3', currency: 'CUP' });
    await fillRow(user, 2, { name: 'Beto', phone: '53512346', amount: '5', currency: 'CUP' });
    await chooseWinner(user);
    expect(rateField()).toBeNull();
    await submit(user);

    const request = onSubmit.mock.calls[0][0];
    expect(request.currency).toBe('CUP');
    expect(request.bettors.map((b) => b.amount)).toEqual([3000, 5000]);
    expect(request).not.toHaveProperty('exchangeRate');
  });

  it('una pareja nueva hereda la moneda de la anterior y USD vuelve a poder elegirse sin montos en pesos', async () => {
    const { user } = setup();
    await pickCurrency(user, 2, 'CUP');
    await user.click(screen.getByRole('button', { name: 'Agregar apuesta' }));
    for (const index of [3, 4]) expect(row(index).getByRole('combobox', { name: /Moneda del monto/ }).textContent).toContain('CUP');

    for (const index of [2, 3, 4]) await pickCurrency(user, index, 'USD');
    expect(screen.getByRole('button', { name: 'USD' }).disabled).toBe(false);
  });

  it('vuelve a USD al quitar los pesos si nadie eligió CUP para la ronda', async () => {
    const { user } = setup();
    const roundIsUsd = () => screen.getByRole('button', { name: 'USD' }).getAttribute('aria-pressed') === 'true';
    await pickCurrency(user, 2, 'CUP');
    expect(roundIsUsd()).toBe(false);
    await pickCurrency(user, 2, 'USD');
    expect(roundIsUsd()).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Agregar apuesta' }));
    await pickCurrency(user, 4, 'CUP');
    expect(roundIsUsd()).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Quitar apostador 4 y su contrario' }));
    expect(roundIsUsd()).toBe(true);
  });

  it('avisa que los montos siguen en dólares al elegir CUP para la ronda, y no vuelve sola a USD', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'CUP' }));
    expect(screen.getByText(/Los montos en USD se convierten a CUP con el cambio/)).toBeTruthy();
    await pickCurrency(user, 2, 'CUP');
    await pickCurrency(user, 2, 'USD');
    expect(screen.getByRole('button', { name: 'CUP' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('no confunde los miles escritos con punto con decimales', () => {
    for (const text of ['5.000', '10.500', '1.250.000']) expect(parseAmount(text).ok).toBe(false);
    expect(parseAmount('5.000').error).toBe('Para miles escribe 5000');
    expect(['5000', '5,000', '1,250.50', '20.5', '20,5', '0.50'].map((text) => parseAmount(text).value)).toEqual([5000, 5000, 1250.5, 20.5, 20.5, 0.5]);
  });

  it('en pesos lo escrito son miles: 20 son 20,000 CUP', () => {
    const cup = (text) => parseAmount(text, 'CUP');
    expect(['20', '12,5', '0.05', '0.00001', '1500'].map((text) => cup(text).value)).toEqual([20_000, 12_500, 50, 0.01, 1_500_000]);
    // Escribir los miles completos con separador daría mil veces más: no se adivina
    expect(cup('5,000').error).toBe('En CUP son miles: para 5,000 escribe 5');
    expect(cup('5.000').error).toBe('En CUP son miles: para 5,000 escribe 5');
    expect(cup('0.000001').ok).toBe(false);
  });

  it('un monto guardado se vuelve a escribir igual', () => {
    for (const [value, currency, text] of [[20_000, 'CUP', '20'], [250, 'CUP', '0.25'], [1234.56, 'CUP', '1.23456'], [20.5, 'USD', '20.5']]) {
      expect(amountText(value, currency)).toBe(text);
      expect(parseAmount(text, currency).value).toBe(value);
    }
  });

  it('al editar una ronda conserva la moneda en que se escribió cada monto', () => {
    setup({
      initial: {
        currency: 'CUP',
        rate: '400',
        winner: 'AZUL',
        rows: [
          { name: 'Ana', phone: '53512345', amount: '20', side: 'AZUL', currency: 'USD' },
          { name: 'Beto', phone: '53512346', amount: '5', side: 'BLANCO', currency: 'CUP' },
        ],
      },
    });
    expect(row(1).getByRole('combobox', { name: /Moneda del monto/ }).textContent).toContain('USD');
    expect(row(2).getByRole('combobox', { name: /Moneda del monto/ }).textContent).toContain('CUP');
  });
});

describe('moneda de cada monto en la API', () => {
  const bettors = [
    { name: 'Ana', phone: '53512345', side: 'AZUL', amount: 20, currency: 'USD' },
    { name: 'Beto', phone: '53512346', side: 'BLANCO', amount: 5000, currency: 'CUP' },
  ];

  it('envía amountCurrency y exige el cambio solo si hay dólares', async () => {
    const post = vi.spyOn(axiosClient, 'post').mockImplementation(async (_url, body) => ({ data: { settlement: { entries: body.entries } } }));
    await previewRound({ region: 'CUBA', winner: 'AZUL', currency: 'CUP', exchangeRate: 400, bettors });
    expect(post.mock.calls[0][1].entries.map((e) => [e.amountBet, e.amountCurrency])).toEqual([[20, 'USD'], [5000, 'CUP']]);

    await previewRound({ region: 'CUBA', winner: 'AZUL', currency: 'CUP', bettors: [bettors[1]] });
    expect(post.mock.calls[1][1]).not.toHaveProperty('exchangeRate');
    await expect(previewRound({ region: 'CUBA', winner: 'AZUL', currency: 'CUP', bettors })).rejects.toThrow('Falta el tipo de cambio');
  });

  it('distribuye una ronda solo en pesos sin el campo exchangeRate', async () => {
    const post = vi.spyOn(axiosClient, 'post').mockResolvedValue({ data: {} });
    await distributeRound({ region: 'CUBA', winner: 'BLANCO', currency: 'CUP', bettors: [bettors[1]], idempotencyKey: 'k' });
    const form = post.mock.calls[0][1];
    expect(form.has('exchangeRate')).toBe(false);
    expect(JSON.parse(form.get('entries'))[0].amountCurrency).toBe('CUP');
  });

  it('no deja seguir si el servidor es anterior y tomaría los pesos como dólares', async () => {
    const old = (entries) => entries.map((entry) => ({ ...entry, amountCurrency: undefined }));
    vi.spyOn(axiosClient, 'post').mockImplementation(async (_url, body) => ({ data: { settlement: { entries: old(body.entries) } } }));
    const request = { region: 'CUBA', winner: 'AZUL', currency: 'CUP', exchangeRate: 400, bettors };
    await expect(previewRound(request)).rejects.toThrow('todavía no acepta montos en pesos');
    await expect(previewRoundEdit('r1', request)).rejects.toThrow('todavía no acepta montos en pesos');
    await expect(previewRound({ ...request, bettors: [bettors[0]] })).resolves.toBeTruthy(); // solo dólares: igual que siempre
  });

  it('lee la moneda escrita y trata como dólares a un backend que no la informa', () => {
    expect(normalizeEntry({ rawAmount: 5000, amountBet: 5000, amountCurrency: 'CUP' }).rawCurrency).toBe('CUP');
    expect(normalizeEntry({ rawAmount: 20, amountBet: 8000 }).rawCurrency).toBe('USD');
  });
});

describe('modo demo con montos en las dos monedas', () => {
  const body = (entries, extra = {}) => ({ region: 'CUBA', currency: 'CUP', winnerColor: 'AZUL', entries, ...extra });
  const ana = { bettorName: 'Ana', phone: '53512345', selectedColor: 'AZUL', amountBet: 20, amountCurrency: 'USD', pair: 1 };
  const beto = { bettorName: 'Beto', phone: '53512346', selectedColor: 'BLANCO', amountBet: 5000, amountCurrency: 'CUP', pair: 1 };

  it('convierte solo los dólares, igual que el backend', () => {
    const result = settle(validateRoundBody(body([ana, beto], { exchangeRate: 400 })));
    expect(result.entries.map((e) => [e.rawAmount, e.amountCurrency, e.amountBet])).toEqual([[20, 'USD', 8000], [5000, 'CUP', 5000]]);
    expect(result.totalMoved).toBe(13_000);
  });

  it('acepta solo pesos sin cambio y rechaza pesos en una ronda en USD', () => {
    const rita = { ...beto, bettorName: 'Rita', selectedColor: 'AZUL' };
    expect(settle(validateRoundBody(body([rita, beto]))).totalMoved).toBe(10_000);
    expect(() => validateRoundBody(body([ana, beto]))).toThrow('exchangeRate es obligatorio');
    expect(() => validateRoundBody(body([rita, beto], { currency: 'USD' }))).toThrow('solo se permite con currency CUP');
  });
});
