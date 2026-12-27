import axios from 'axios';
import { API_URL } from '@/config/app';
import { clearSession, getToken, UNAUTHORIZED_EVENT } from '@/utils/session';

/**
 * Cliente HTTP base (Readme §2).
 *  - baseURL  → VITE_API_URL (servidor Express)
 *  - header   → Authorization: Bearer <token>
 *
 * El resto de la app usa exactamente el mismo código con el backend real y con el simulado.
 */
const axiosClient = axios.create({
  baseURL: API_URL,
  timeout: 30_000,
  headers: { Accept: 'application/json' },
});

/*
 * Modo demo (VITE_USE_MOCK=true): un adaptador responde desde el propio navegador.
 * La condición va escrita aquí, con la variable de Vite en línea, para que en producción
 * (VITE_USE_MOCK=false) el compilador elimine el bloque y el mock NO se incluya en el build.
 */
if (import.meta.env.VITE_USE_MOCK === 'true') {
  axiosClient.defaults.adapter = (config) => import('./mock/mockAdapter').then((m) => m.mockAdapter(config));
}

axiosClient.interceptors.request.use((config) => {
  const token = getToken();
  if (token && !config.headers.Authorization) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const isLogin = String(error.config?.url ?? '').includes('/auth/operator-login');
    // Token vencido o inválido: limpia la sesión y avisa a AuthContext. Una respuesta tardía de una
    // sesión anterior no cuenta: cerraría la que está abierta.
    const token = getToken();
    const isCurrent = !token || error.config?.headers?.Authorization === `Bearer ${token}`;
    if (status === 401 && !isLogin && isCurrent) {
      clearSession();
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    return Promise.reject(error);
  },
);

/** Extrae un mensaje legible de cualquier error de axios. */
export function getErrorMessage(error, fallback = 'Ocurrió un error inesperado.') {
  const data = error?.response?.data;
  if (typeof data === 'string' && data.trim() && data.length < 200) return data;
  // El backend responde { error: { code, message } }: hay que leer el mensaje del objeto, no
  // stringificarlo (antes salía "[object Object]").
  const fromBody =
    data?.message ||
    (typeof data?.error === 'object' ? data.error?.message : data?.error) ||
    data?.detail;
  if (fromBody) return String(fromBody);
  if (error?.code === 'ERR_NETWORK') {
    return 'No se pudo conectar con el servidor. Revisa VITE_API_URL y que el backend esté encendido.';
  }
  if (error?.code === 'ECONNABORTED') return 'El servidor tardó demasiado en responder.';
  return error?.message || fallback;
}

/** Código de error del backend (`{ error: { code, message } }`): VALIDATION_ERROR, REVISION_MISMATCH… */
export const getErrorCode = (error) => error?.response?.data?.error?.code ?? error?.response?.data?.code ?? null;

/** Estado HTTP de un error de axios (undefined si no hubo respuesta: red caída, tiempo agotado). */
export const getErrorStatus = (error) => error?.response?.status;

/** true si la petición salió pero NO llegó respuesta (red caída, conexión cortada, tiempo agotado): el resultado es incierto. */
export const hasNoResponse = (error) => Boolean(error?.isAxiosError && !error.response);

export default axiosClient;
