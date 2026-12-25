const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const cup = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rate = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });

const pad = (n) => String(n).padStart(2, '0');

/**
 * Importe con el formato de los mensajes: comas de millares y siempre dos decimales.
 *   formatMoney(1234.5)          → "$1,234.50"
 *   formatMoney(1234.5, 'CUP')   → "1,234.50 CUP"
 */
export const formatMoney = (value, currency = 'USD') => {
  const n = Number(value) || 0; // NaN y -0 → 0
  return currency === 'CUP' ? `${cup.format(n)} CUP` : usd.format(n);
};

/** formatSigned(95, '+') → "+$95.00" · formatSigned(19000, '+', 'CUP') → "+19,000.00 CUP" */
export const formatSigned = (value, sign, currency = 'USD') =>
  `${sign}${formatMoney(Math.abs(Number(value) || 0), currency)}`;

/** Suma de montos escritos en las dos monedas, sin mezclarlas: { USD: 20, CUP: 5000 } → "$20.00 + 5,000.00 CUP" */
export const formatTyped = ({ USD = 0, CUP = 0 }) => {
  const parts = [];
  if (USD || !CUP) parts.push(formatMoney(USD));
  if (CUP) parts.push(formatMoney(CUP, 'CUP'));
  return parts.join(' + ');
};

/** Tipo de cambio (CUP por 1 USD) con hasta 4 decimales: 1250.5 → "1,250.5" */
export const formatRate = (value) => rate.format(Number(value) || 0);

/** ISO → "13/03/24" */
export const formatDate = (input) => {
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '—';
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(-2)}`;
};

/** Día sin hora "2024-03-13" → "13/03/24" (sin pasar por Date: la zona horaria lo correría un día) */
export const formatDay = (day) => {
  const [year, month, date] = String(day ?? '').split('-');
  return date ? `${date}/${month}/${year.slice(-2)}` : '—';
};

/** ISO → "13/03/24 14:32" */
export const formatDateTime = (input) => {
  const d = new Date(input);
  return Number.isNaN(d.getTime()) ? '—' : `${formatDate(d)} ${formatTime(d)}`;
};

/** ISO → "14:32" */
export const formatTime = (input) => {
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** timestamp → "hace 5 min" */
export const timeAgo = (ts) => {
  const diff = Math.max(0, Date.now() - ts);
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.floor(h / 24)} d`;
};

/** "Carlos Habana" → "CH" */
export const initials = (name = '') =>
  String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || '?';

/** Convierte "1,234.50" o 1234.5 a número; devuelve `fallback` si no es válido. */
export const toNumber = (value, fallback = 0) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[^0-9.,-]/g, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.');
  const n = Number(cleaned);
  return cleaned !== '' && Number.isFinite(n) ? n : fallback;
};

export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/** Deja solo dígitos y un "+" inicial: "+53 (5) 123-4567" → "+5351234567" */
export const cleanPhone = (value = '') => {
  const trimmed = String(value).trim();
  return (trimmed.startsWith('+') ? '+' : '') + trimmed.replace(/\D/g, '');
};

export const isValidPhone = (value) => /^\+?\d{8,15}$/.test(cleanPhone(value));

/**
 * ¿Es el mismo teléfono? Compara solo los dígitos y admite que uno lleve el prefijo del país
 * y el otro no ("5 123 4567" y "+53 5 123 4567" son el mismo número).
 */
export const samePhone = (a, b) => {
  const x = String(a ?? '').replace(/\D/g, '');
  const y = String(b ?? '').replace(/\D/g, '');
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 7 && long.length - short.length <= 3 && long.endsWith(short);
};

export const formatFileSize = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/** Identificador largo → forma corta para mostrarlo: "f47ac10b-58cc-4372-a567-0e02b2c3d479" → "f47ac10b" */
export const shortId = (id) => {
  const text = String(id ?? '');
  return text.length > 12 ? text.slice(0, 8) : text;
};

/** "1 jugada" / "3 jugadas" */
export const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

export const scrollToId = (id) =>
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
