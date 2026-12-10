import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getBankSummary } from '@/api/rounds.api';
import { getErrorMessage } from '@/api/axiosClient';
import { BANK_POLL_MS } from '@/config/app';

const BankContext = createContext(null);

/**
 * Contador en vivo "BANCO ACUMULADO (5%)" (Readme §3.2).
 * Se sincroniza con GET /api/bank/summary: al montar, cada 30 s y al volver a la pestaña.
 * `refresh()` se llama también tras "Distribuir" para actualizarlo al instante.
 */
export function BankProvider({ children }) {
  const [state, setState] = useState({ total: null, loading: true, error: null });

  const refresh = useCallback(async () => {
    try {
      const { total } = await getBankSummary();
      setState({ total, loading: false, error: null });
    } catch (error) {
      setState((prev) => ({ ...prev, loading: false, error: getErrorMessage(error) }));
    }
  }, []);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, BANK_POLL_MS);
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const value = useMemo(() => ({ ...state, refresh }), [state, refresh]);
  return <BankContext.Provider value={value}>{children}</BankContext.Provider>;
}

export function useBank() {
  const ctx = useContext(BankContext);
  if (!ctx) throw new Error('useBank debe usarse dentro de <BankProvider>.');
  return ctx;
}
