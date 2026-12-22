import { colors } from '@/theme/palette';

/** Cómo se presenta cada estado de la conexión: lo comparten el indicador del menú y la pantalla de WhatsApp. */
export const CONNECTION_STATUS = {
  connected: { label: 'Conectado', color: colors.green, detail: 'Los mensajes de las rondas salen desde este teléfono.' },
  connecting: { label: 'Conectando', color: colors.amber, detail: 'Esperando a WhatsApp. Suele tardar unos segundos.' },
  qr: { label: 'Esperando vinculación', color: colors.amber, detail: 'Escanea el código con el teléfono que enviará los mensajes.' },
  disconnected: {
    label: 'Desconectado',
    color: colors.red,
    detail: 'Los mensajes quedan en cola y salen cuando vuelva la conexión. Si no vuelve sola, pulsa Reconectar.',
  },
  not_applicable: {
    label: 'Sin teléfono vinculado',
    color: colors.textDisabled,
    detail: 'El servidor no envía desde un teléfono propio, así que no hay nada que vincular aquí.',
  },
};

export const UNKNOWN_STATUS = { label: 'Sin datos', color: colors.textDisabled, detail: 'Todavía no se sabe el estado de la conexión.' };

export const connectionStatus = (connection) => CONNECTION_STATUS[connection?.status] ?? UNKNOWN_STATUS;
