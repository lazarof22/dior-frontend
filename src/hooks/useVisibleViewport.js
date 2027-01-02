import { useEffect, useState } from 'react';

const read = () => {
  const viewport = window.visualViewport;
  return viewport ? { height: viewport.height, top: viewport.offsetTop } : null;
};

/**
 * La parte de la pantalla que se ve de verdad, descontado el teclado: `dvh` no lo descuenta en el teléfono.
 * → { height, top } en píxeles, o null si el navegador no lo dice.
 */
export default function useVisibleViewport() {
  const [box, setBox] = useState(read);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const update = () => setBox(read());
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);

  return box;
}
