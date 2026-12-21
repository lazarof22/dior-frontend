import { useCallback } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { STORAGE_KEYS } from '@/config/app';
import { DEFAULT_REGION, REGIONS } from '@/utils/regions';

const readStored = () => {
  try {
    return localStorage.getItem(STORAGE_KEYS.region);
  } catch {
    return null;
  }
};

/**
 * Región activa del dashboard (pestaña "República Dominicana" / "Cuba").
 * Vive en la URL (?region=CUBA) para poder compartir el enlace y volver a la misma vista;
 * la última elegida también se recuerda en localStorage.
 */
export default function useRegion() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const fromUrl = params.get('region')?.toUpperCase();
  const stored = readStored();

  let code = DEFAULT_REGION;
  if (fromUrl && REGIONS[fromUrl]) code = fromUrl;
  else if (stored && REGIONS[stored]) code = stored;

  const setRegion = useCallback(
    (next) => {
      if (!REGIONS[next]) return;
      try {
        localStorage.setItem(STORAGE_KEYS.region, next);
      } catch {
        /* sin almacenamiento */
      }
      // Desde otra pantalla (p. ej. Editar ronda) elegir una región lleva de vuelta al dashboard
      if (pathname !== '/') {
        navigate({ pathname: '/', search: `?region=${next}` });
        return;
      }
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          p.set('region', next);
          return p;
        },
        { replace: true },
      );
    },
    [setParams, navigate, pathname],
  );

  return [code, setRegion];
}
