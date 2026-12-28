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

/* Mensajes del backend que nombran piezas internas: se dicen como los conoce el operador. */
const BY_CODE = {
  STORAGE_UNAVAILABLE: 'No se pudo subir la foto: el almacenamiento de fotos no está disponible. Inténtalo de nuevo en unos minutos.',
};
const FIELDS = { amountBet: 'El monto', bettorName: 'El nombre', phone: 'El teléfono', exchangeRate: 'El tipo de cambio', reason: 'El motivo', entries: 'La ronda' };
// HTML, nombres en camelCase o EN_MAYÚSCULAS, rutas y palabras en inglés del contrato
const TECHNICAL = /<|\b[a-z]+[A-Z]\w*|\b[A-Z]+_[A-Z_]+\b|\/api\/|\b(entries|phone|name|reason|currency|search|password|user|JSON|header|charset|Content-Encoding|multipart|Cuerpo|cuerpo|Parámetros)\b/;

/** El mensaje del backend sin nombres de campo, o null si aun así es demasiado técnico para mostrarlo. */
function plainMessage(message) {
  const text = String(message)
    .replace(/^entries\[(\d+)\](: |\.)/, (_, index) => `Apuesta ${Number(index) + 1}: `)
    .replace(/(^|: )(amountBet|bettorName|phone|exchangeRate|reason|entries)\b/, (_, before, field) => before + FIELDS[field])
    .replace('para currency CUP', 'para una ronda en CUP');
  // Lo que va entre «» lo escribió el operador, y «WhatsApp» no es un nombre de campo
  return TECHNICAL.test(text.replace(/«[^»]*»|WhatsApp/g, '')) ? null : text;
}

/** El mensaje para el operador de cualquier error: nunca el texto técnico de axios, del navegador o de un intermediario. */
export function getErrorMessage(error, fallback = 'Ocurrió un error inesperado.') {
  const data = error?.response?.data;
  // El backend responde { error: { code, message } }: hay que leer el mensaje del objeto, no
  // stringificarlo (antes salía "[object Object]"). Un texto suelto o una página no son suyos.
  const fromBody =
    data?.message ||
    (typeof data?.error === 'object' ? data.error?.message : data?.error) ||
    data?.detail;
  if (fromBody) return plainMessage(fromBody) ?? BY_CODE[getErrorCode(error)] ?? fallback;
  if (error?.code === 'ERR_NETWORK') {
    return 'No se pudo conectar con el servidor. Revisa tu conexión a internet e inténtalo de nuevo.';
  }
  if (error?.code === 'ECONNABORTED') return 'El servidor tardó demasiado en responder.';
  // Los avisos que lanza el propio panel (new Error) ya están escritos para el operador
  return (error?.name === 'Error' && error.message) || fallback;
}

/** Código de error del backend (`{ error: { code, message } }`): VALIDATION_ERROR, REVISION_MISMATCH… */
export const getErrorCode = (error) => error?.response?.data?.error?.code ?? error?.response?.data?.code ?? null;

/** Estado HTTP de un error de axios (undefined si no hubo respuesta: red caída, tiempo agotado). */
export const getErrorStatus = (error) => error?.response?.status;

/** true si la petición salió pero NO llegó respuesta (red caída, conexión cortada, tiempo agotado): el resultado es incierto. */
export const hasNoResponse = (error) => Boolean(error?.isAxiosError && !error.response);

export default axiosClient;
