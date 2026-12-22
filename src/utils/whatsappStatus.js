import { colors } from '@/theme/palette';

/** Cómo se presenta cada estado de la conexión: lo comparten el indicador del menú y la pantalla de WhatsApp. */
export const CONNECTION_STATUS = {
  connected: { label: 'Conectado', color: colors.green, detail: 'Los mensajes de las rondas salen desde este teléfono.' },
  connecting: { label: 'Conectando', color: colors.amber, detail: 'Esperando a WhatsApp. Suele tardar unos segundos.' },
  qr: { label: 'Esperando vinculación', color: colors.amber, detail: 'Escanea el código con el teléfono que enviará los mensajes.' },
  disconnected: {
    label: 'Desconectado',
    color: colors.red,
    detail:
      'Los mensajes quedan en cola y salen cuando vuelva la conexión. Pulsa Reconectar para intentarlo ahora: si no hay un teléfono vinculado, aparecerá el código QR.',
  },
  not_applicable: {
    label: 'Sin teléfono vinculado',
    color: colors.textDisabled,
    detail:
      'El servidor está configurado para no enviar desde un teléfono propio, por eso no hay código QR. Para vincular uno debe arrancar con WHATSAPP_PROVIDER=baileys.',
  },
};

export const UNKNOWN_STATUS = { label: 'Sin datos', color: colors.textDisabled, detail: 'Todavía no se sabe el estado de la conexión.' };

export const connectionStatus = (connection) => CONNECTION_STATUS[connection?.status] ?? UNKNOWN_STATUS;
