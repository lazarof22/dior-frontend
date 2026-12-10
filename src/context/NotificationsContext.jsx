import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { USE_MOCK } from '@/config/app';

const NotificationsContext = createContext(null);

const welcome = USE_MOCK
  ? [
      {
        id: 'welcome',
        title: 'Modo demo activo',
        body: 'Los datos son simulados y se guardan solo en este navegador.',
        at: Date.now(),
        read: false,
      },
    ]
  : [];

/** Notificaciones del operador (campana del topbar). Viven en memoria durante la sesión. */
export function NotificationsProvider({ children }) {
  const [items, setItems] = useState(welcome);

  const push = useCallback((notification) => {
    setItems((prev) =>
      [{ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: Date.now(), read: false, ...notification }, ...prev].slice(0, 20),
    );
  }, []);

  const markAllRead = useCallback(() => setItems((prev) => prev.map((i) => ({ ...i, read: true }))), []);

  const value = useMemo(
    () => ({ items, unread: items.filter((i) => !i.read).length, push, markAllRead }),
    [items, push, markAllRead],
  );
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications() {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error('useNotifications debe usarse dentro de <NotificationsProvider>.');
  return ctx;
}
