import { useEffect, useState } from 'react';

/** URL para mostrar un archivo local; se libera al cambiar de archivo o al desmontar. */
export default function useObjectUrl(file) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return undefined;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}
