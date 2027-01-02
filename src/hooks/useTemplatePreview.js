import { useCallback, useEffect, useRef, useState } from 'react';
import { previewMessageTemplates } from '@/api/messageTemplates.api';
import useDebounced from '@/hooks/useDebounced';

const PREVIEW_DELAY = 300;

/**
 * Cómo se ven unos textos (`texts` = los cinco de la región, o null para no pedir nada), según el servidor, al dejar
 * de escribir. Las respuestas viejas se ignoran. → { captions, errors, failed, retry }
 */
export default function useTemplatePreview(region, texts) {
  const wanted = useDebounced(texts ? JSON.stringify([region, texts]) : null, PREVIEW_DELAY);
  const [state, setState] = useState({ region: null, captions: {}, errors: {}, failed: false });
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    if (!wanted) return;
    const [code, draft] = JSON.parse(wanted);
    const request = (latest.current += 1);
    previewMessageTemplates(code, draft)
      .then((result) => request === latest.current && setState({ region: code, ...result, failed: false }))
      .catch(() => request === latest.current && setState({ region: code, captions: {}, errors: {}, failed: true }));
  }, [wanted, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const own = state.region === region;
  return { captions: own ? state.captions : {}, errors: own ? state.errors : {}, failed: own && state.failed, retry };
}
