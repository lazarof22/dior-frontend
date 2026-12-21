import { useEffect, useState } from 'react';
import { getHistory } from '@/api/rounds.api';
import { getErrorMessage } from '@/api/axiosClient';

const LIMIT = 100; // máximo que acepta el backend por petición

/**
 * Datos del gráfico "Total Banco": las rondas más recientes de una región y moneda, activas y anuladas
 * (hasta 100 de cada tipo). El gráfico trabaja SIEMPRE con una sola moneda: CUP y USD no se mezclan.
 * `activeTotal` / `voidedTotal` son los totales reales del servidor, para avisar si hay más de las que se cargaron.
 */
export default function useRoundsVolume({ region, currency, reloadKey }) {
  const [state, setState] = useState({ active: [], voided: [], activeTotal: 0, voidedTotal: 0, loading: true, error: null });

  useEffect(() => {
    let ignore = false;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    Promise.all([
      getHistory({ region, currency, limit: LIMIT, offset: 0 }),
      getHistory({ region, currency, voided: true, limit: LIMIT, offset: 0 }),
    ])
      .then(([active, voided]) => {
        if (ignore) return;
        setState({
          active: active.rounds,
          voided: voided.rounds,
          activeTotal: active.pagination.total,
          voidedTotal: voided.pagination.total,
          loading: false,
          error: null,
        });
      })
      .catch((error) => {
        if (!ignore) {
          setState({ active: [], voided: [], activeTotal: 0, voidedTotal: 0, loading: false, error: getErrorMessage(error) });
        }
      });
    return () => {
      ignore = true;
    };
  }, [region, currency, reloadKey]);

  return { ...state, limit: LIMIT };
}
