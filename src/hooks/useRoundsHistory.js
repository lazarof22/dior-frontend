import { useEffect, useState } from 'react';
import { getHistory } from '@/api/rounds.api';
import { getErrorMessage } from '@/api/axiosClient';

/**
 * Una página del historial (GET /api/rounds/history con region, currency, voided, search, limit y offset).
 * Descarta las respuestas que llegan fuera de orden (cambiar de filtro o de página rápido) y vuelve a
 * pedir la página cuando cambia `reloadKey` (tras distribuir, anular o editar una ronda).
 * → { rounds, total, loading, error }
 */
export default function useRoundsHistory({ region, currency, voided, search, limit, offset, reloadKey }) {
  const [state, setState] = useState({ rounds: [], total: 0, loading: true, error: null });

  useEffect(() => {
    let ignore = false;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    getHistory({ region, currency, voided, search, limit, offset })
      .then(({ rounds, pagination }) => {
        if (!ignore) setState({ rounds, total: pagination.total, loading: false, error: null });
      })
      .catch((error) => {
        if (!ignore) {
          setState({ rounds: [], total: 0, loading: false, error: getErrorMessage(error, 'No se pudo cargar el historial.') });
        }
      });
    return () => {
      ignore = true;
    };
  }, [region, currency, voided, search, limit, offset, reloadKey]);

  return state;
}
