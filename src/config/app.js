/**
 * Configuración global del frontend.
 * Los valores VITE_* se leen de los archivos .env (ver .env.example).
 */
export const APP_NAME = 'DIOR';

// Backend Express (Readme §1). Sin barra final.
// Por defecto, el backend de DIOR en local (docker compose / npm run dev del backend: puerto 3000).
export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/+$/, '');

// "true" (en minúsculas) → backend simulado dentro del navegador, sin servidor.
// Comparación literal a propósito: así el compilador elimina el mock de las compilaciones de producción.
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

// Credenciales del modo demo. Solo existen cuando VITE_USE_MOCK=true: en producción el compilador las elimina.
export const MOCK_CREDENTIALS = USE_MOCK ? { username: 'operador', password: 'dior2026' } : null;

// Reglas de negocio mostradas en la interfaz
export const BANK_RATE = 0.05; // 5 % que retiene el banco
export const BANK_LABEL = 'BANCO ACUMULADO (5%)';
export const BANK_POLL_MS = 30_000; // refresco automático del contador en vivo

// Monedas de una ronda (Readme v3 §3.1): el CUP se escribe en miles (20 = 20,000 CUP) y el USD tal cual.
export const CURRENCIES = ['CUP', 'USD'];
export const DEFAULT_CURRENCY = 'USD';
export const CUP_MULTIPLIER = 1000;

// ¿Cómo viaja un monto en CUP al backend (POST /api/rounds/calculate y /distribute)?
//   true  → tal como se escribe (en miles) junto con `currency: 'CUP'`; el backend lo convierte
//           (Readme v3 §4: "Convierte CUP (miles) / USD"). Es lo que asumen el panel y el modo demo.
//   false → el panel lo multiplica por 1000 y envía el monto real (20 → 20000).
// Si tu backend trabaja al revés, es el único valor que hay que cambiar.
export const CUP_SENT_IN_THOUSANDS = true;

// "Distribuir" exige la foto de la apuesta (Readme §3.5). Ponlo en false si el backend la trata como opcional.
export const PHOTO_REQUIRED = true;
export const MAX_PHOTO_MB = 8;

export const STORAGE_KEYS = {
  session: 'dior.session',
  region: 'dior.region',
  mockDb: 'dior.mock.db.v1',
};
