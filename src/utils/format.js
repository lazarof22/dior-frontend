const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

const pad = (n) => String(n).padStart(2, '0');

/** 10000 → "$10,000.00" */
export const formatMoney = (value) => money.format(Number.isFinite(Number(value)) ? Number(value) : 0);

/** formatSigned(95, '+') → "+$95.00" */
export const formatSigned = (value, sign) => `${sign}${formatMoney(Math.abs(Number(value) || 0))}`;

/** ISO → "13/03/24" */
export const formatDate = (input) => {
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '—';
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(-2)}`;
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

export const formatFileSize = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const scrollToId = (id) =>
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
