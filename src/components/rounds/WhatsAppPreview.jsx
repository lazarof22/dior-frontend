import { useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import DoneAllRounded from '@mui/icons-material/DoneAllRounded';
import WhatsApp from '@mui/icons-material/WhatsApp';
import { colors } from '@/theme/palette';
import {
  MESSAGE_TYPES,
  MESSAGE_TYPE_LABEL,
  countByType,
  unsendableOperations,
} from '@/utils/whatsappMessages';

const TYPE_COLOR = { SINGLE_WIN: colors.green, SINGLE_LOSS: colors.red, SWITCHED_BOTH: colors.amber };
const VISIBLE_STEP = 8; // burbujas que se pintan de una vez (una ronda puede tener cientos)

/** Texto de WhatsApp: respeta los saltos de línea (las plantillas son una línea por fila). */
function WhatsAppText({ text }) {
  return text.split('\n').map((line, i) => (
    <Box component="span" key={i} sx={{ display: 'block', minHeight: line ? undefined : '0.7em' }}>
      {line}
    </Box>
  ));
}

/** La burbuja de un mensaje enviado, con el texto tal cual. `textTestId` marca solo el texto. */
export function ChatBubble({ text, textTestId, ...props }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
      <Box
        sx={{
          maxWidth: { xs: '100%', sm: 420 },
          minWidth: 0,
          px: 1.5,
          py: 1,
          borderRadius: '12px 12px 2px 12px',
          backgroundColor: '#005C4B',
          color: '#E9EDEF',
          fontSize: 14,
          lineHeight: 1.45,
          overflowWrap: 'anywhere',
          boxShadow: '0 1px 1px rgba(0,0,0,0.25)',
        }}
        {...props}
      >
        <Box data-testid={textTestId}>
          <WhatsAppText text={text} />
        </Box>
        <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end', alignItems: 'center', mt: 0.5 }}>
          <Typography component="span" sx={{ fontSize: 11, color: alpha('#E9EDEF', 0.6) }}>
            ahora
          </Typography>
          <DoneAllRounded sx={{ fontSize: 15, color: '#53BDEB' }} />
        </Stack>
      </Box>
    </Box>
  );
}

/**
 * Un mensaje real de WhatsApp (texto exacto) en su burbuja, con el destinatario debajo.
 * Se reutiliza en la vista previa de "Nueva pelea" y en la de "Editar ronda".
 */
export function WhatsAppBubble({ message }) {
  const recipient = message.names.join(', ');
  return (
    <Box>
      <ChatBubble text={message.text} data-testid="whatsapp-bubble" />
      <Typography variant="caption" sx={{ display: 'block', mt: 0.5, textAlign: 'right', color: 'text.secondary', overflowWrap: 'anywhere' }}>
        Para: {message.phone}
        {recipient ? ` · ${recipient}` : ''} · {MESSAGE_TYPE_LABEL[message.type]}
      </Typography>
    </Box>
  );
}

/** Fondo oscuro tipo chat donde se apilan las burbujas. */
export function ChatBackdrop({ children, sx }) {
  return (
    <Box
      sx={{
        p: { xs: 1.5, sm: 2 },
        borderRadius: '16px',
        backgroundColor: '#0B141A',
        backgroundImage: 'radial-gradient(circle at 15% 0%, rgba(255,255,255,0.04) 0, transparent 45%)',
        ...sx,
      }}
    >
      {children}
    </Box>
  );
}

/**
 * Vista previa de los mensajes REALES que enviará el backend, con el texto que él mismo arma: una burbuja por
 * mensaje (cada persona recibe uno solo, con el total de sus apuestas) y el contador de cuántos se mandarán.
 */
export default function WhatsAppPreview({ messages, settlement }) {
  const counts = useMemo(() => countByType(messages), [messages]);
  const skipped = useMemo(() => unsendableOperations(settlement), [settlement]);

  const [filter, setFilter] = useState('ALL');
  const [limit, setLimit] = useState(VISIBLE_STEP);

  const shown = filter === 'ALL' ? messages : messages.filter((message) => message.type === filter);
  const visible = shown.slice(0, limit);

  const tabs = [
    { value: 'ALL', label: 'Todos', count: messages.length, color: colors.mint },
    ...MESSAGE_TYPES.map((type) => ({ value: type, label: MESSAGE_TYPE_LABEL[type], count: counts[type], color: TYPE_COLOR[type] })),
  ];

  return (
    <Box
      component="section"
      aria-label="Vista previa de los mensajes de WhatsApp"
      sx={{
        mt: 3,
        p: { xs: 2, sm: 2.5 },
        borderRadius: '20px',
        backgroundColor: alpha('#FFFFFF', 0.03),
        border: `1px solid ${alpha('#FFFFFF', 0.08)}`,
      }}
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 1.5 }}>
        <WhatsApp sx={{ color: 'success.main' }} />
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" component="h4" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
            Vista previa de mensajes de WhatsApp
          </Typography>
          <Typography variant="caption" role="status" data-testid="whatsapp-count" sx={{ color: 'text.secondary' }}>
            {messages.length === 0
              ? 'No se enviará ningún mensaje.'
              : `Se enviarán ${messages.length} ${messages.length === 1 ? 'mensaje' : 'mensajes'} · uno por persona, con el total de sus apuestas.`}
          </Typography>
        </Box>
      </Stack>

      {skipped.length > 0 && (
        <Alert severity="warning" variant="outlined" sx={{ mb: 1.5 }}>
          <strong>Sin WhatsApp:</strong> {skipped.map((op) => `${op.name} (${op.phone})`).join(', ')}. Ese teléfono no recibirá mensaje (no es un
          número válido para la región).
        </Alert>
      )}

      <Tabs
        value={filter}
        onChange={(_, next) => {
          setFilter(next);
          setLimit(VISIBLE_STEP);
        }}
        variant="fullWidth"
        aria-label="Formato del mensaje"
        sx={{
          minHeight: 40,
          // minWidth: 0 y sin salto de línea para que "Se viró" quepa en una línea con 390 px de pantalla
          '& .MuiTab-root': { minHeight: 40, minWidth: 0, px: 0.5, fontSize: { xs: '0.75rem', sm: '0.8125rem' }, whiteSpace: 'nowrap' },
        }}
      >
        {tabs.map((tab) => (
          <Tab
            key={tab.value}
            value={tab.value}
            disableRipple
            label={
              <Stack direction="row" sx={{ alignItems: 'center', gap: { xs: 0.5, sm: 0.75 } }}>
                {/* en móvil se omite el punto de color: el número de mensajes ya lleva el color */}
                <Box
                  component="span"
                  sx={{ display: { xs: 'none', sm: 'block' }, width: 8, height: 8, borderRadius: '50%', backgroundColor: tab.color }}
                />
                <span>{tab.label}</span>
                <Box
                  component="span"
                  sx={{
                    minWidth: 20,
                    px: 0.5,
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 800,
                    textAlign: 'center',
                    color: tab.count ? tab.color : 'text.disabled',
                    backgroundColor: alpha(tab.color, tab.count ? 0.16 : 0.06),
                  }}
                >
                  {tab.count}
                </Box>
              </Stack>
            }
          />
        ))}
      </Tabs>

      <ChatBackdrop sx={{ mt: 2 }}>
        {visible.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {messages.length === 0 ? 'Ningún teléfono recibe mensajes en esta ronda.' : 'Nadie recibe este formato en esta ronda.'}
          </Typography>
        ) : (
          <Stack spacing={1.75}>
            {visible.map((message) => (
              <WhatsAppBubble key={message.key} message={message} />
            ))}
          </Stack>
        )}

        {shown.length > visible.length && (
          <Box sx={{ mt: 1.5, textAlign: 'center' }}>
            <Button size="small" variant="text" onClick={() => setLimit((n) => n + VISIBLE_STEP * 4)}>
              Ver más mensajes ({shown.length - visible.length} restantes)
            </Button>
          </Box>
        )}
      </ChatBackdrop>
    </Box>
  );
}
