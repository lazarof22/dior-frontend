import { useEffect, useState } from 'react';

/** `value`, pero solo cuando lleva `ms` sin cambiar. */
export default function useDebounced(value, ms) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
