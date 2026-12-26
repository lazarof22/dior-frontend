import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PhotoPair from '@/components/rounds/PhotoPair';
import { joinPhotos, pairLayout } from '@/utils/photoPair';
import { renderWithTheme } from './helpers';

vi.mock('@/utils/photoPair', async (original) => ({ ...(await original()), joinPhotos: vi.fn() }));

const size = (width, height) => ({ width, height });

describe('medidas de las dos fotos unidas', () => {
  it.each([
    ['dos acostadas', size(4000, 3000), size(4000, 3000), 853, [640, 640]],
    ['dos verticales', size(3000, 4000), size(3000, 4000), 720, [960, 960]],
    ['de anchos distintos', size(1000, 500), size(2000, 2000), 853, [427, 853]],
    ['chicas: no se agrandan más que la más ancha', size(400, 300), size(300, 300), 400, [300, 400]],
  ])('%s', (_name, top, bottom, width, heights) => {
    const layout = pairLayout(top, bottom);
    expect(layout.width).toBe(width);
    expect(layout.heights).toEqual(heights);
    expect(layout.height).toBe(heights[0] + heights[1]);
  });

  it('dos fotos larguísimas no pasan de 2560 de alto', () => {
    expect(pairLayout(size(1000, 4000), size(1000, 4000)).height).toBeLessThanOrEqual(2561);
  });
});

describe('elegir una o dos fotos', () => {
  const photo = (name) => new File(['x'], name, { type: 'image/jpeg', lastModified: 1 });
  const top = photo('arriba.jpg');
  const bottom = photo('abajo.jpg');
  const joined = photo('unida.jpg');
  let onChange;
  let user;
  const last = () => onChange.mock.lastCall?.[0];
  const pick = (place, file) => fireEvent.change(screen.getByLabelText(`Archivo de la foto de ${place}`), { target: { files: [file] } });

  beforeEach(() => {
    joinPhotos.mockReset().mockResolvedValue(joined);
    globalThis.URL.createObjectURL = vi.fn((file) => `blob:${file.name}`);
    globalThis.URL.revokeObjectURL = vi.fn();
    onChange = vi.fn();
    user = userEvent.setup();
    renderWithTheme(<PhotoPair onChange={onChange} />);
  });

  it('con una sola manda esa misma foto, esté arriba o abajo', async () => {
    pick('abajo', bottom);
    await waitFor(() => expect(last()).toBe(bottom));
    expect(joinPhotos).not.toHaveBeenCalled();
    expect(screen.queryByText('Así se manda, en una sola imagen:')).toBeNull();
  });

  it('con las dos manda una sola imagen, la muestra y deja invertir el orden', async () => {
    pick('arriba', top);
    pick('abajo', bottom);
    await waitFor(() => expect(last()).toBe(joined));
    expect(joinPhotos).toHaveBeenLastCalledWith(top, bottom);
    expect((await screen.findByAltText('Las dos fotos unidas')).src).toBe('blob:unida.jpg');

    await user.click(screen.getByRole('button', { name: 'Invertir' }));
    await waitFor(() => expect(joinPhotos).toHaveBeenLastCalledWith(bottom, top));
    await waitFor(() => expect(last()).toBe(joined));
  });

  it('mientras las une no hay foto para mandar, y al quitar una queda la otra', async () => {
    let finish;
    joinPhotos.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    pick('arriba', top);
    pick('abajo', bottom);
    expect(last()).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Quitar foto de arriba' }));
    expect(last()).toBe(bottom);
    finish(joined); // la unión que ya no corresponde no pisa la elección
    await Promise.resolve();
    expect(last()).toBe(bottom);
  });

  it('si no se pueden unir lo avisa y no deja mandar una sin decirlo', async () => {
    joinPhotos.mockRejectedValue(new Error('no'));
    pick('arriba', top);
    pick('abajo', bottom);
    expect(await screen.findByText(/No se pudieron unir las fotos/)).toBeTruthy();
    expect(last()).toBeNull();
  });
});
