import { useEffect, useRef, useState } from 'react';

/** Al llegar a un paso nuevo, el foco va a su título (`focus` es false cuando el diálogo recién se abre). */
export default function useStepFocus(focus) {
  const ref = useRef(null);
  const [arriving] = useState(focus); // solo cuenta cómo se llegó, no lo que cambie después
  useEffect(() => {
    if (arriving) ref.current?.focus();
  }, [arriving]);
  return ref;
}
