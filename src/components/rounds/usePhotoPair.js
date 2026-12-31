import { useRef, useState } from 'react';
import { joinPhotos } from '@/utils/photoPair';

const EMPTY = { photos: [null, null], joined: null, joining: false, failed: false };

/**
 * Lo elegido en `PhotoPair`: hasta dos fotos y, con las dos, la imagen unida.
 * → { photos, joined, joining, failed, file, choose([arriba, abajo]), reset() }; `file` es lo que se va a mandar
 * (null mientras se unen o si no se pudo) y `onChange(file)` lo avisa.
 */
export default function usePhotoPair(onChange) {
  const [state, setState] = useState(EMPTY);
  const turn = useRef(0); // solo vale la última elección: unir tarda y se puede cambiar mientras tanto
  const { photos, joined } = state;

  const choose = async (next) => {
    const current = ++turn.current;
    const pair = next.every(Boolean);
    setState({ photos: next, joined: null, joining: pair, failed: false });
    onChange?.(pair ? null : (next.find(Boolean) ?? null));
    if (!pair) return;

    try {
      const file = await joinPhotos(...next);
      if (current !== turn.current) return;
      setState({ photos: next, joined: file, joining: false, failed: false });
      onChange?.(file);
    } catch {
      if (current === turn.current) setState({ photos: next, joined: null, joining: false, failed: true });
    }
  };

  const reset = () => {
    turn.current += 1;
    setState(EMPTY);
  };

  const file = photos.every(Boolean) ? joined : (photos.find(Boolean) ?? null);
  return { ...state, file, choose, reset };
}
