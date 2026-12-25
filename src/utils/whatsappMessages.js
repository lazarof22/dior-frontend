/**
 * Etiquetas de los mensajes de WhatsApp y de los motivos de reenvío. El TEXTO de cada mensaje no se arma aquí:
 * lo devuelve el backend, listo (`preview` y `edit/preview`), así lo que se ve es exactamente lo que se envía.
 */

export const MESSAGE_TYPES = ['SINGLE_WIN', 'SINGLE_LOSS', 'SWITCHED_BOTH'];
export const MESSAGE_TYPE_LABEL = { SINGLE_WIN: 'Ganó', SINGLE_LOSS: 'Perdió', SWITCHED_BOTH: 'Se viró' };

/** Motivos por los que una edición reenvía el mensaje de un teléfono (`messages.resend[].reasons`). */
export const RESEND_REASON_LABELS = {
  new_participant: 'Participante nuevo',
  amounts_changed: 'Cambiaron sus montos',
  winner_color_changed: 'Cambió el color ganador',
  exchange_rate_changed: 'Cambió el tipo de cambio',
  currency_changed: 'Cambió la moneda',
  becomes_combined: 'Pasa a recibir un mensaje combinado',
  stops_being_combined: 'Deja de recibir un mensaje combinado',
  text_changed: 'Cambió el texto del mensaje',
  entries_changed: 'Cambiaron sus apuestas',
};

export const reasonLabel = (code) => RESEND_REASON_LABELS[code] ?? String(code).replace(/_/g, ' ');

/** Cuántos mensajes hay de cada formato: { SINGLE_WIN, SINGLE_LOSS, SWITCHED_BOTH }. */
export function countByType(messages) {
  const counts = Object.fromEntries(MESSAGE_TYPES.map((type) => [type, 0]));
  for (const message of messages) counts[message.type] += 1;
  return counts;
}

/** Jugadas de la liquidación cuyo teléfono no recibirá WhatsApp (`sendable: false`). */
export const unsendableOperations = (settlement) => (settlement?.operations ?? []).filter((op) => op.sendable === false);
