/**
 * WhatsApp simulado (modo demo): un teléfono ya vinculado que se puede reconectar o desvincular. Tras
 * desvincularlo aparece un QR de mentira o se puede pedir un código; pasado un rato, el demo hace como si lo
 * hubieras escaneado o escrito. Vive en memoria: al recargar la página vuelve a estar conectado.
 */
const CONNECTING_MS = 2_500;
const QR_MS = 60_000;
const CODE_MS = 40_000; // lo que "tarda" el demo en escribir el código
const CODE_LIFE_MS = 150_000;
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTVWXYZ123456789';
const DEMO_PHONE = '18095550100';

// Pasos que faltan: [{ status, until }]; el último (conectado) no vence
let steps = [{ status: 'connected', since: Date.now(), until: Infinity }];
let phone = DEMO_PHONE;

function plan(...stages) {
  let at = Date.now();
  steps = [...stages, ['connected', Infinity]].map(([status, ms, pairing = null]) => {
    const step = { status, since: at, until: at + ms, pairing };
    at += ms;
    return step;
  });
}

/** Vinculado, reconecta con la sesión; si no lo está (p. ej. con un código a medias), vuelve el QR. */
export function reconnect() {
  if (status().status === 'connected') plan(['connecting', CONNECTING_MS]);
  else {
    phone = DEMO_PHONE;
    plan(['connecting', CONNECTING_MS], ['qr', QR_MS], ['connecting', CONNECTING_MS]);
  }
}
export const unlink = () => {
  phone = DEMO_PHONE;
  plan(['connecting', CONNECTING_MS], ['qr', QR_MS], ['connecting', CONNECTING_MS]);
};
export function cancelPairing() {
  if (!status().pairing) return; // sin código pedido no hay nada que descartar
  phone = DEMO_PHONE;
  plan(['qr', QR_MS], ['connecting', CONNECTING_MS]);
}

/** Un código de 8 caracteres para vincular ese número; mientras vale no hay QR. */
export function requestPairing(number) {
  const code = Array.from({ length: 8 }, () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]).join('');
  const pairing = { code, phone: number, expiresAt: new Date(Date.now() + CODE_LIFE_MS).toISOString() };
  phone = number.replace(/\D/g, '');
  plan(['qr', CODE_MS, pairing], ['connecting', CONNECTING_MS]);
  return pairing;
}

export function status() {
  const now = Date.now();
  const step = steps.find((item) => now < item.until);
  const connected = step.status === 'connected';
  return {
    provider: 'baileys',
    status: step.status,
    qr: step.status === 'qr' && !step.pairing ? `DIOR-DEMO-${step.since}-codigo-de-ejemplo-que-no-vincula-ningun-telefono` : null,
    pairing: step.pairing ?? null,
    phone: connected ? phone : null,
    connectedSince: connected ? new Date(step.since).toISOString() : null,
  };
}
