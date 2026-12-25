import { useCallback, useEffect, useState } from 'react';
import { getErrorMessage } from '@/api/axiosClient';
import { getBettors } from '@/api/bettors.api';

const byName = (a, b) => a.name.localeCompare(b.name, 'es');

/**
 * Apostadores activos para elegir en el formulario de una pelea. `upsert` suma el que se acaba de agregar o
 * reactivar, sin volver a pedir la lista. Con `enabled: false` no consulta nada (rondas sin agenda).
 */
export default function useAgenda(enabled = true) {
  const [state, setState] = useState({ bettors: [], loading: enabled, error: null });

  const load = useCallback(async () => {
    try {
      const bettors = await getBettors();
      setState({ bettors, loading: false, error: null });
    } catch (error) {
      setState((prev) => ({ ...prev, loading: false, error: getErrorMessage(error, 'No se pudo cargar la agenda de apostadores.') }));
    }
  }, []);

  useEffect(() => {
    if (enabled) load();
  }, [enabled, load]);

  const upsert = useCallback((bettor) => {
    setState((prev) => ({ ...prev, bettors: [...prev.bettors.filter((item) => item.id !== bettor.id), bettor].sort(byName) }));
  }, []);

  return enabled ? { ...state, reload: load, upsert } : undefined;
}
