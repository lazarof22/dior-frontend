import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@mui/material/styles';
import diorTheme from '@/theme/diorTheme';
import RoundForm from '@/components/rounds/RoundForm';
import { REGIONS } from '@/utils/regions';
import { composePhone, parsePhone, phoneError } from '@/utils/phoneInput';
import { renderWithTheme } from './helpers';

const row = (index) => within(screen.getByRole('group', { name: `Apostador ${index}` }));
const phoneField = (index) => row(index).getByLabelText('Teléfono WhatsApp');
const country = (index) => row(index).getByRole('combobox', { name: `País del teléfono del apostador ${index}` });

function setup(props = {}) {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  renderWithTheme(<RoundForm region={REGIONS.CUBA} onSubmit={onSubmit} {...props} />);
  return { user: userEvent.setup(), onSubmit };
}

async function submitAs(user, onSubmit) {
  await user.click(screen.getByRole('button', { name: 'Realizar Cálculos' }));
  return onSubmit.mock.calls.at(-1)?.[0].bettors.map((bettor) => bettor.phone);
}

const saved = (phone, side = 'AZUL') => ({ name: 'Ana', phone, amount: '20', side, currency: 'USD' });

describe('selector de país del teléfono', () => {
  it('arranca en el país de la región y manda el número completo', async () => {
    const { user, onSubmit } = setup({ initial: { winner: 'AZUL', rows: [{ ...saved(''), phone: '' }, { ...saved('', 'BLANCO'), name: 'Beto' }] } });
    expect(country(1).textContent).toContain('+53');
    await user.type(phoneField(1), '5351 2345');
    await user.click(country(2));
    await user.click(screen.getByRole('option', { name: /República Dominicana/ }));
    await user.type(phoneField(2), '809 555 0123');
    expect(await submitAs(user, onSubmit)).toEqual(['+5353512345', '+18095550123']);
  });

  it('en República Dominicana arranca en +1', () => {
    setup({ region: REGIONS.RD });
    expect(country(1).textContent).toContain('+1');
  });

  it('pegar un número completo cambia el país solo', async () => {
    const { user } = setup();
    await user.click(phoneField(1));
    await user.paste('+34 612 345 678');
    expect(country(1).textContent).toContain('+34');
    expect(phoneField(1).value.replace(/\D/g, '')).toBe('612345678');
  });

  it('avisa antes de calcular si faltan dígitos y no envía', async () => {
    const { user, onSubmit } = setup({ initial: { winner: 'AZUL', rows: [saved('')] } });
    await user.type(phoneField(1), '5351234');
    await user.click(screen.getByRole('button', { name: 'Realizar Cálculos' }));
    expect(row(1).getByText(/8 dígitos/)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('un teléfono guardado que nadie tocó viaja igual que estaba; si se cambia, viaja completo', async () => {
    const { user, onSubmit } = setup({ initial: { winner: 'AZUL', rows: [saved('53512345'), saved('+53 5351-2346', 'BLANCO'), saved('1234567'), saved('53512347', 'BLANCO')] } });
    expect(await submitAs(user, onSubmit)).toEqual(['53512345', '+53 5351-2346', '1234567', '53512347']);
    await user.clear(phoneField(1));
    await user.type(phoneField(1), '53519999');
    expect((await submitAs(user, onSubmit))[0]).toBe('+5353519999');
  });
});

describe('cambiar la región de una ronda guardada', () => {
  it('manda el número completo para que no pase a ser de otro país', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const form = (region) => <RoundForm region={region} initial={{ winner: 'AZUL', rows: [saved('53512345'), saved('53512346', 'BLANCO')] }} onSubmit={onSubmit} />;
    const { rerender } = renderWithTheme(form(REGIONS.CUBA));
    rerender(<ThemeProvider theme={diorTheme}>{form(REGIONS.RD)}</ThemeProvider>);
    expect(country(1).textContent).toContain('+53');
    expect(await submitAs(userEvent.setup(), onSubmit)).toEqual(['+5353512345', '+5353512346']);
  });
});

describe('reglas del teléfono', () => {
  it('reconoce el país de un número guardado', () => {
    const read = (text, region = 'CUBA') => parsePhone(text, region);
    expect(read('53512345')).toEqual({ country: 'CU', number: '53512345' });
    expect(read('5353512345')).toEqual({ country: 'CU', number: '53512345' });
    expect(read('+18095550123')).toEqual({ country: 'DO', number: '8095550123' });
    expect(read('+13055550123')).toEqual({ country: 'US', number: '3055550123' });
    expect(read('8295550123', 'RD')).toEqual({ country: 'DO', number: '8295550123' });
    expect(read('+4917612345678')).toMatchObject({ country: 'DE' });
    expect(read('+99812345678')).toEqual({ country: 'OTHER', number: '99812345678' });
  });

  it('valida por país con la misma regla del backend', () => {
    expect(phoneError({ country: 'CU', number: '53512345' })).toBeUndefined();
    expect(phoneError({ country: 'CU', number: '03512345' })).toBeTruthy();
    expect(phoneError({ country: 'DO', number: '8095550123' })).toBeUndefined();
    expect(phoneError({ country: 'DO', number: '3055550123' })).toMatch(/809, 829 o 849/);
    expect(phoneError({ country: 'US', number: '1095550123' })).toBeTruthy();
    expect(phoneError({ country: 'ES', number: '612345678' })).toBeUndefined();
    expect(phoneError({ country: 'OTHER', number: '123' })).toBeTruthy();
    expect(composePhone({ country: 'OTHER', number: '998 1234 5678' })).toBe('+99812345678');
  });
});
