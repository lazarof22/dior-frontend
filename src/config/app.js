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

// WhatsApp: cada cuánto se consulta la conexión (el QR caduca en segundos, por eso `linking` es corto)
export const WHATSAPP_PATH = '/whatsapp';
export const BETTORS_PATH = '/apostadores';
export const MESSAGES_PATH = '/mensajes';
export const WHATSAPP_POLL_MS = { background: 30_000, page: 10_000, linking: 3_000 };

/**
 * Monedas. La ronda se liquida en UNA moneda, pero en una ronda en CUP cada monto se puede escribir en
 * dólares (el backend lo convierte: monto × cambio, al centavo) o directamente en pesos (queda igual).
 * El tipo de cambio solo hace falta si hay algún monto en dólares. El frontend no convierte nada: solo
 * muestra la conversión como ayuda visual.
 */
export const CURRENCIES = ['USD', 'CUP'];
export const DEFAULT_CURRENCY = 'USD';

// Tipo de cambio (CUP por 1 USD): mayor que 0, hasta 4 decimales y como máximo 1,000,000.
export const EXCHANGE_RATE = { max: 1_000_000, decimals: 4 };
export const AMOUNT_DECIMALS = 2; // los montos tienen centavos, no más

export const REASON_MAX = 200; // longitud máxima del motivo al anular o editar una ronda
export const MAX_ENTRIES = 1000; // jugadas por ronda que acepta el backend
export const MAX_FIGHT_NUMBER = 9999;

// "Distribuir" exige la foto de la apuesta (JPG, PNG o WEBP, máximo 10 MB).
export const PHOTO_REQUIRED = true;
export const MAX_PHOTO_MB = 10;
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// Historial: tamaños de página (el backend acepta de 1 a 100 por petición).
export const HISTORY_PAGE_SIZES = [5, 10, 25, 50, 100];
export const DEFAULT_PAGE_SIZE = 5;

export const STORAGE_KEYS = {
  session: 'dior.session',
  region: 'dior.region',
  lastRate: 'dior.lastExchangeRate', // último tipo de cambio usado (solo para precargar el campo)
  fightDraft: 'dior.fightDraft', // pelea que se está cargando, por región (sessionStorage; ver utils/fightDraft.js)
  distributeAttempt: 'dior.distributeAttempt', // clave del envío que todavía no se sabe si se guardó (sessionStorage)
  editRound: 'dior.editRound', // ronda que se está editando (sessionStorage; no hay GET /api/rounds/:id)
  mockDb: 'dior.mock.db.v3',
};
