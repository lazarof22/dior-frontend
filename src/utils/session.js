import { STORAGE_KEYS } from '@/config/app';

/** Evento global que dispara axiosClient cuando el backend responde 401. */
export const UNAUTHORIZED_EVENT = 'dior:unauthorized';

// localStorage puede lanzar (modo privado, datos bloqueados): todo va protegido.
const safe = (fn, fallback = null) => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

export const readSession = () =>
  safe(() => {
    const raw = localStorage.getItem(STORAGE_KEYS.session);
    return raw ? JSON.parse(raw) : null;
  });

export const saveSession = (session) =>
  safe(() => localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(session)));

export const clearSession = () => safe(() => localStorage.removeItem(STORAGE_KEYS.session));

export const getToken = () => readSession()?.token ?? null;
