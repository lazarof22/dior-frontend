/**
 * WhatsApp simulado (modo demo): un teléfono ya vinculado que se puede reconectar o desvincular. Tras
 * desvincularlo aparece un QR de mentira y, pasados unos segundos, el demo hace como si lo hubieras escaneado.
 * Vive en memoria: al recargar la página vuelve a estar conectado.
 */
const CONNECTING_MS = 2_500;
const QR_MS = 15_000;
const DEMO_PHONE = '18095550100';

// Pasos que faltan: [{ status, until }]; el último (conectado) no vence
let steps = [{ status: 'connected', since: Date.now(), until: Infinity }];

function plan(...stages) {
  let at = Date.now();
  steps = [...stages, ['connected', Infinity]].map(([status, ms]) => {
    const step = { status, since: at, until: at + ms };
    at += ms;
    return step;
  });
}

export const reconnect = () => plan(['connecting', CONNECTING_MS]);
export const unlink = () => plan(['connecting', CONNECTING_MS], ['qr', QR_MS], ['connecting', CONNECTING_MS]);

export function status() {
  const now = Date.now();
  const step = steps.find((item) => now < item.until);
  const connected = step.status === 'connected';
  return {
    provider: 'baileys',
    status: step.status,
    qr: step.status === 'qr' ? `DIOR-DEMO-${step.since}-codigo-de-ejemplo-que-no-vincula-ningun-telefono` : null,
    phone: connected ? DEMO_PHONE : null,
    connectedSince: connected ? new Date(step.since).toISOString() : null,
  };
}
