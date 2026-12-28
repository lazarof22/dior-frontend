/**
 * Textos para el operador de los errores de envío (`whatsappError` de cada jugada). Los códigos que no
 * figuran aquí son detalles del proveedor: se muestran tal cual para poder diagnosticarlos.
 */
const TEXTS = {
  invalid_phone: 'El teléfono no es válido para la región: corrígelo para enviarle su mensaje.',
  round_voided: 'Se canceló al anular la ronda: no llegó a enviarse.',
  phone_changed: 'Se canceló porque el teléfono cambió.',
  max_attempts_exceeded: 'No se pudo confirmar el envío: el mensaje pudo haber llegado. Compruébalo antes de reenviar.',
  whatsapp_rejected: 'WhatsApp rechazó el mensaje.',
  whatsapp_rejected_463: 'WhatsApp restringió la cuenta que envía: espera antes de reenviar.',
  delivery_failed: 'No se pudo entregar el mensaje.',
  pending_expired: 'Esperó 7 días sin poder enviarse: no se envió. Se puede reenviar.',
};

export function describeWhatsappError(error) {
  if (!error) return null;
  const code = String(error);
  if (TEXTS[code]) return TEXTS[code];
  const rejected = /^whatsapp_rejected_(.+)$/.exec(code);
  return rejected ? `WhatsApp rechazó el mensaje (código ${rejected[1]}).` : `No se pudo enviar: ${code}`;
}
