import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getErrorMessage } from '@/api/axiosClient';
import { getWhatsappOutbox, getWhatsappStatus } from '@/api/whatsapp.api';
import { WHATSAPP_PATH, WHATSAPP_POLL_MS } from '@/config/app';

const WhatsappContext = createContext(null);

const INITIAL = { connection: null, outbox: null, loading: true, error: null };

/** Cada cuánto se consulta: seguido mientras se espera el escaneo del QR, y de fondo en el resto del panel. */
const pollDelay = (watching, connection) => {
  if (!watching) return WHATSAPP_POLL_MS.background;
  return connection?.status === 'connected' || connection?.status === 'not_applicable' ? WHATSAPP_POLL_MS.page : WHATSAPP_POLL_MS.linking;
};

/**
 * Estado de WhatsApp compartido por el menú (indicador) y la pantalla /whatsapp. La cola de salida solo se
 * pide con la pantalla abierta. Con la pestaña oculta no se consulta nada; al volver se actualiza enseguida.
 *
 *   connection = { provider, status, qr, phone, connectedSince } · null si todavía no hay datos o falló la consulta
 */
export function WhatsappProvider({ children }) {
  const watching = useLocation().pathname === WHATSAPP_PATH;
  const [state, setState] = useState(INITIAL);
  const lastRequest = useRef(0);
  const delay = useRef(WHATSAPP_POLL_MS.background);

  const refresh = useCallback(async () => {
    const request = (lastRequest.current += 1);
    let next;
    try {
      const [connection, outbox] = await Promise.all([getWhatsappStatus(), watching ? getWhatsappOutbox() : null]);
      next = { connection, outbox, loading: false, error: null };
    } catch (error) {
      // Sin respuesta no se sabe el estado: un QR o un "Conectado" viejos confundirían
      next = { ...INITIAL, loading: false, error: getErrorMessage(error) };
    }
    if (request !== lastRequest.current) return; // llegó tarde: ya hay una consulta más nueva
    delay.current = pollDelay(watching, next.connection);
    setState(next);
  }, [watching]);

  useEffect(() => {
    let timer;
    let stopped = false;
    // La siguiente consulta se programa al terminar la anterior: con el servidor lento no se acumulan
    const loop = async () => {
      if (document.visibilityState !== 'hidden') await refresh();
      if (!stopped) timer = setTimeout(loop, delay.current);
    };
    loop();
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const value = useMemo(() => ({ ...state, refresh }), [state, refresh]);
  return <WhatsappContext.Provider value={value}>{children}</WhatsappContext.Provider>;
}

export function useWhatsapp() {
  const ctx = useContext(WhatsappContext);
  if (!ctx) throw new Error('useWhatsapp debe usarse dentro de <WhatsappProvider>.');
  return ctx;
}

/** El estado si hay quien lo consulte; null fuera del panel. Para avisos que, sin ese dato, no se dan. */
export const useWhatsappIfAvailable = () => useContext(WhatsappContext);
