import { useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import DoneAllRounded from '@mui/icons-material/DoneAllRounded';
import WhatsApp from '@mui/icons-material/WhatsApp';
import { colors } from '@/theme/palette';
import { MESSAGE_TYPES, buildMessage, buildRecipients, sampleRecipient } from '@/utils/whatsappMessages';

const TYPE_META = {
  WON: { label: 'GANÓ', color: colors.green },
  LOST: { label: 'PERDIÓ', color: colors.red },
  VIRADO: { label: 'SE VIRA', color: colors.amber },
};

/** Texto de WhatsApp: respeta los saltos de línea y pinta *negrita* como en la app. */
function WhatsAppText({ text }) {
  return text.split('\n').map((line, i) => (
    <Box component="span" key={i} sx={{ display: 'block', minHeight: line ? undefined : '0.7em' }}>
      {line.split(/(\*[^*\n]+\*)/g).map((part, j) =>
        /^\*[^*\n]+\*$/.test(part) ? <strong key={j}>{part.slice(1, -1)}</strong> : part,
      )}
    </Box>
  ));
}

/**
 * Previsualización de los 3 formatos de mensaje de WhatsApp (Readme v3 §1 y §3.3):
 * GANÓ · PERDIÓ · SE VIRA (Ambos bandos). Cada pestaña muestra el mensaje real de un destinatario
 * de esta ronda; si nadie lo recibe, enseña un ejemplo para conocer el formato.
 * Los textos viven en `utils/whatsappMessages.js`.
 */
export default function WhatsAppPreview({ calculation, region }) {
  const { winner, currency } = calculation;
  const recipients = useMemo(() => buildRecipients(calculation), [calculation]);
  const byType = useMemo(
    () => Object.fromEntries(MESSAGE_TYPES.map((t) => [t, recipients.filter((r) => r.type === t)])),
    [recipients],
  );

  const [type, setType] = useState(() => MESSAGE_TYPES.find((t) => byType[t].length > 0) ?? 'WON');
  const [picked, setPicked] = useState({});

  const list = byType[type];
  const recipient = list.find((r) => r.key === picked[type]) ?? list[0] ?? sampleRecipient(type, { winner, currency });
  const text = buildMessage(recipient, { region, winner, currency });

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
        <Box>
          <Typography variant="subtitle1" component="h4" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
            Vista previa de mensajes de WhatsApp
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            Así recibirá cada apostador su resultado (3 formatos).
          </Typography>
        </Box>
      </Stack>

      <Tabs
        value={type}
        onChange={(_, next) => setType(next)}
        variant="fullWidth"
        aria-label="Formato del mensaje"
        sx={{
          minHeight: 40,
          // minWidth: 0 y sin salto de línea para que "SE VIRA" quepa en una línea con 390 px de pantalla
          '& .MuiTab-root': { minHeight: 40, minWidth: 0, px: 0.5, fontSize: { xs: '0.75rem', sm: '0.8125rem' }, whiteSpace: 'nowrap' },
        }}
      >
        {MESSAGE_TYPES.map((t) => (
          <Tab
            key={t}
            value={t}
            disableRipple
            label={
              <Stack direction="row" sx={{ alignItems: 'center', gap: { xs: 0.5, sm: 0.75 } }}>
                {/* en móvil se omite el punto de color: el número de destinatarios ya lleva el color */}
                <Box
                  component="span"
                  sx={{ display: { xs: 'none', sm: 'block' }, width: 8, height: 8, borderRadius: '50%', backgroundColor: TYPE_META[t].color }}
                />
                <span>{TYPE_META[t].label}</span>
                <Box
                  component="span"
                  sx={{
                    minWidth: 20,
                    px: 0.5,
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 800,
                    textAlign: 'center',
                    color: byType[t].length ? TYPE_META[t].color : 'text.disabled',
                    backgroundColor: alpha(TYPE_META[t].color, byType[t].length ? 0.16 : 0.06),
                  }}
                >
                  {byType[t].length}
                </Box>
              </Stack>
            }
          />
        ))}
      </Tabs>

      <Box
        sx={{
          mt: 2,
          p: { xs: 1.5, sm: 2 },
          borderRadius: '16px',
          backgroundColor: '#0B141A',
          backgroundImage: 'radial-gradient(circle at 15% 0%, rgba(255,255,255,0.04) 0, transparent 45%)',
        }}
      >
        {list.length > 1 && (
          <TextField
            select
            size="small"
            label="Destinatario"
            value={recipient.key}
            onChange={(e) => setPicked((p) => ({ ...p, [type]: e.target.value }))}
            sx={{ mb: 1.5, minWidth: 220, maxWidth: '100%' }}
          >
            {list.map((r) => (
              <MenuItem key={r.key} value={r.key}>
                {r.name}
              </MenuItem>
            ))}
          </TextField>
        )}

        {recipient.sample && (
          <Typography variant="caption" sx={{ display: 'block', mb: 1.25, color: 'text.secondary' }}>
            Nadie recibe este formato en esta ronda. Así se vería:
          </Typography>
        )}

        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Box
            data-testid="whatsapp-bubble"
            sx={{
              maxWidth: { xs: '100%', sm: 420 },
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
          >
            <WhatsAppText text={text} />
            <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end', alignItems: 'center', mt: 0.5 }}>
              <Typography component="span" sx={{ fontSize: 11, color: alpha('#E9EDEF', 0.6) }}>
                ahora
              </Typography>
              <DoneAllRounded sx={{ fontSize: 15, color: '#53BDEB' }} />
            </Stack>
          </Box>
        </Box>

        {!recipient.sample && (
          <Typography variant="caption" sx={{ display: 'block', mt: 1, textAlign: 'right', color: 'text.secondary' }}>
            Para: {recipient.name}
            {recipient.phone ? ` · ${recipient.phone}` : ''}
          </Typography>
        )}
      </Box>
    </Box>
  );
}
