import { useState } from 'react';
import { getErrorMessage } from '@/api/axiosClient';
import { parseBetList } from '@/api/rounds.api';

/**
 * Leer la lista escrita (`value`, ver EMPTY_LIST): pide la moneda y el texto, la lee el backend y la entrega a
 * `onRead`. `handleRead()` resuelve en true si se llegó a entregar.
 */
export default function useListReader({ value, onChange, onRead }) {
  const { text, currency } = value;
  const [asked, setAsked] = useState(false); // ya intentó leer: se señala lo que falte
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const handleRead = async () => {
    setAsked(true);
    if (!text.trim() || !currency) return false;
    setBusy(true);
    setError(null);
    try {
      const list = await parseBetList(text);
      if (list.pairs.length + list.issues.length === 0) {
        setError('No se encontró ninguna apuesta en el texto.');
        return false;
      }
      const loaded = await onRead(list, currency);
      onChange({ open: false, ...(loaded ? { read: { lines: list.pairs.length, text, currency, roosters: list.roosters } } : {}) });
      return true;
    } catch (e) {
      setError(getErrorMessage(e, 'No se pudo leer la lista. Inténtalo de nuevo.'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { asked, busy, error, handleRead };
}
