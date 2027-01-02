import { act, render } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import diorTheme from '@/theme/diorTheme';

export const renderWithTheme = (node) => render(<ThemeProvider theme={diorTheme}>{node}</ThemeProvider>);

/** Pantalla de teléfono: solo responde que sí a las consultas de ancho máximo (jsdom no trae `matchMedia`). → restaurar() */
export function phoneScreen() {
  const before = window.matchMedia;
  window.matchMedia = (query) => ({
    matches: /max-width/.test(query) && !/min-width/.test(query),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  });
  return () => {
    window.matchMedia = before;
  };
}

/** Un teléfono que se puede girar: `turn(false)` pasa al ancho de computadora. */
export function turningScreen() {
  const before = window.matchMedia;
  let narrow = true;
  const listeners = new Set();
  window.matchMedia = (query) => ({
    get matches() {
      return narrow && /max-width/.test(query) && !/min-width/.test(query);
    },
    media: query,
    addEventListener: (_, listener) => listeners.add(listener),
    removeEventListener: (_, listener) => listeners.delete(listener),
    addListener: (listener) => listeners.add(listener),
    removeListener: (listener) => listeners.delete(listener),
  });
  return {
    turn: (next) =>
      act(() => {
        narrow = next;
        listeners.forEach((listener) => listener({}));
      }),
    restore: () => {
      window.matchMedia = before;
    },
  };
}

/** Pantalla de computadora ancha: responde que sí a las consultas de ancho mínimo. → restaurar() */
export function desktopScreen() {
  const before = window.matchMedia;
  window.matchMedia = (query) => ({
    matches: /min-width/.test(query) && !/max-width/.test(query),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  });
  return () => {
    window.matchMedia = before;
  };
}
