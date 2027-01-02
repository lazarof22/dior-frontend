import { useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import List from '@mui/material/List';
import IconButton from '@mui/material/IconButton';
import ListItem from '@mui/material/ListItem';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import EditRounded from '@mui/icons-material/EditRounded';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded';
import ExemptMark from '@/components/common/ExemptMark';
import { SideDot } from '@/components/common/SideSelector';
import ExpiredPhotoDialog from './ExpiredPhotoDialog';
import useExpiredPhoto from './useExpiredPhoto';
import { BETTORS_PATH } from '@/config/app';
import { colors } from '@/theme/palette';
import { describeWhatsappError } from '@/utils/whatsappErrors';
import { MESSAGE_TYPE_LABEL } from '@/utils/whatsappMessages';
import { nameKey } from '@/utils/bettorName';
import { formatMoney, formatSigned, plural } from '@/utils/format';
import { opponentsOf } from '@/utils/pairs';

const PAGE = 50; // jugadas que se pintan de una vez (una ronda puede tener cientos)

/**
 * Estado del WhatsApp de una jugada (`whatsappStatus` + `whatsappError`):
 *   PENDING → Pendiente · SENT → Enviado · FAILED → Falló · `round_voided` → Cancelado · `invalid_phone` → "Sin WhatsApp"
 */
export function whatsappState(entry) {
  if (entry.whatsappError === 'invalid_phone' || entry.sendable === false) {
    return { key: 'NONE', label: 'Sin WhatsApp', color: 'default', hint: 'El teléfono no pudo asociarse a la región: no recibe mensaje.' };
  }
  // Al anular una ronda, los mensajes que seguían en cola quedan FAILED con este código: no son un fallo
  if (entry.whatsappError === 'round_voided') {
    return { key: 'CANCELED', label: 'Cancelado', color: 'default', hint: describeWhatsappError(entry.whatsappError) };
  }
  switch (entry.whatsappStatus) {
    case 'SENT':
      return { key: 'SENT', label: 'Enviado', color: 'success' };
    case 'FAILED':
      return { key: 'FAILED', label: 'Falló', color: 'error', hint: describeWhatsappError(entry.whatsappError) ?? undefined };
    case 'PENDING':
      return { key: 'PENDING', label: 'Pendiente', color: 'warning' };
    default:
      return { key: 'UNKNOWN', label: 'Sin estado', color: 'default' };
  }
}

/**
 * Cuántos mensajes hay detrás de unas jugadas: uno por persona (la de la agenda; a mano, mismo teléfono y mismo
 * nombre). Una pelea anterior a la agenda (`byName` falso) salió como entonces: a mano, solo junta al que se vira.
 */
const countMessages = (operations, byName) =>
  new Set(operations.map((op) => op.bettorId ?? (byName ? `${phoneDigits(op)} ${nameKey(op.name)}` : op.virado ? phoneDigits(op) : `jugada-${op.id}`))).size;
const phoneDigits = (op) => String(op.phoneE164 ?? op.phone).replace(/\D/g, '');

/** "4 enviados · 1 pendiente · 1 falló · 1 sin WhatsApp" */
export function whatsappSummary(operations) {
  const counts = { SENT: 0, PENDING: 0, FAILED: 0, CANCELED: 0, NONE: 0 };
  operations.forEach((op) => {
    const { key } = whatsappState(op);
    if (key in counts) counts[key] += 1;
  });
  return [
    counts.SENT && plural(counts.SENT, 'enviado', 'enviados'),
    counts.PENDING && plural(counts.PENDING, 'pendiente', 'pendientes'),
    counts.FAILED && plural(counts.FAILED, 'fallido', 'fallidos'),
    counts.CANCELED && plural(counts.CANCELED, 'cancelado', 'cancelados'),
    counts.NONE && `${counts.NONE} sin WhatsApp`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Jugadas de una ronda guardada (historial): nombre, teléfono, contra quién fue, lado, el monto real en la moneda de la ronda y,
 * si se convirtió, los dólares que escribió el operador, resultado (GANÓ / PERDIÓ), formato del mensaje (Ganó / Perdió /
 * Se viró) y el estado del WhatsApp (Pendiente / Enviado / Falló / Sin WhatsApp) con su error si lo hubo.
 *
 * En una ronda vigente, `onResend(round, entryIds?)` reenvía un mensaje fallido (o todos, sin ids; si la foto venció, antes la pide) y
 * `onFixPhone(round, entry)` corrige el teléfono de una jugada cuyo mensaje todavía no salió.
 */
export default function RoundEntries({ round, region, onResend, onFixPhone }) {
  const { operations, currency } = round;
  const [limit, setLimit] = useState(PAGE);
  const summary = useMemo(() => whatsappSummary(operations), [operations]);
  const isCup = currency === 'CUP';
  const opponents = useMemo(() => opponentsOf(operations), [operations]);
  const visible = operations.slice(0, limit);

  const [resending, setResending] = useState(false);
  const photo = useExpiredPhoto();
  const canResend = Boolean(onResend) && !round.voided;
  const canFix = Boolean(onFixPhone) && !round.voided;
  const byName = Boolean(round.fightDate);
  const failed = useMemo(() => countMessages(operations.filter((op) => whatsappState(op).key === 'FAILED'), byName), [operations, byName]);
  const invalidPhones = useMemo(() => operations.filter((op) => op.whatsappError === 'invalid_phone').length, [operations]);
  const resend = async (...args) => {
    setResending(true);
    try {
      if (await photo.ask(round)) await onResend(round, ...args);
    } finally {
      setResending(false);
    }
  };

  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 2, mb: 1 }}>
        <Typography variant="subtitle2" component="h4" sx={{ fontWeight: 800 }}>
          Jugadas ({operations.length})
        </Typography>
        <Stack direction="row" useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 1.5, rowGap: 0.5 }}>
          {summary && (
            <Typography variant="caption" data-testid="whatsapp-summary" sx={{ color: 'text.secondary' }}>
              WhatsApp: {summary}
            </Typography>
          )}
          {canResend && failed > 0 && (
            <Button size="small" variant="outlined" startIcon={<ReplayRounded />} disabled={resending} onClick={() => resend()}>
              Reenviar fallidos ({failed})
            </Button>
          )}
        </Stack>
      </Stack>

      {canFix && invalidPhones > 0 && (
        <Alert severity="warning" variant="outlined" icon={false} data-testid="invalid-phones" sx={{ mb: 1, py: 0 }}>
          {plural(invalidPhones, 'jugada', 'jugadas')} con teléfono inválido: sin corregirlo no reciben su mensaje. Toca el lápiz para hacerlo.
        </Alert>
      )}

      <List disablePadding aria-label={`Jugadas de la ronda ${round.id}`} sx={{ display: 'grid', gap: 0.75, gridTemplateColumns: 'minmax(0, 1fr)' }}>
        {visible.map((op) => {
          const wa = whatsappState(op);
          return (
            <ListItem
              key={op.id}
              disableGutters
              data-testid="round-entry"
              sx={{
                display: 'grid',
                alignItems: 'start',
                columnGap: 1.5,
                rowGap: 0.75,
                minWidth: 0,
                px: 1.5,
                py: 0.75,
                gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', sm: 'minmax(0, 1.2fr) minmax(0, 0.9fr) auto' },
                borderRadius: '14px',
                backgroundColor: alpha('#FFFFFF', 0.03),
                border: `1px solid ${alpha(op.won ? colors.green : colors.red, 0.14)}`,
              }}
            >
              {/* Quién */}
              <Box sx={{ minWidth: 0 }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
                  <SideDot side={op.side} size={9} />
                  {op.bettorId ? (
                    <Link
                      component={RouterLink}
                      to={`${BETTORS_PATH}/${encodeURIComponent(op.bettorId)}`}
                      title="Ver su historial"
                      color="inherit"
                      noWrap
                      sx={{ fontWeight: 700, textDecorationColor: alpha(colors.mint, 0.6), textUnderlineOffset: 3 }}
                    >
                      {op.name}
                    </Link>
                  ) : (
                    <Typography noWrap sx={{ fontWeight: 700 }}>
                      {op.name}
                    </Typography>
                  )}
                  {op.commissionExempt && <ExemptMark />}
                </Stack>
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', minWidth: 0 }}>
                  <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>
                    {op.phone}<Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}> · {region.sideLabels[op.side] ?? op.side}</Box>
                  </Typography>
                  {canFix && op.whatsappStatus !== 'SENT' && (
                    <Tooltip title="Corregir teléfono">
                      <IconButton
                        size="small"
                        aria-label={`Corregir teléfono de ${op.name}`}
                        onClick={() => onFixPhone(round, op)}
                        sx={{ p: 0.25, color: colors.mint }}
                      >
                        <EditRounded sx={{ fontSize: 16 }} />
                      </IconButton>
                    </Tooltip>
                  )}
                </Stack>
                {opponents.has(op.id) && (
                  <Typography variant="caption" sx={{ display: 'block', fontWeight: 600, overflowWrap: 'anywhere' }}>
                    Contra {opponents.get(op.id).name}
                  </Typography>
                )}
              </Box>

              {/* Cuánto: el monto real y, si se convirtió, los dólares escritos */}
              <Box sx={{ minWidth: 0 }}>
                <Typography data-testid="entry-amount" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {formatMoney(op.amount, currency)}
                </Typography>
                {isCup && op.rawCurrency !== 'CUP' && (
                  <Typography data-testid="entry-raw" variant="caption" sx={{ display: 'block', color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
                    escribió {formatMoney(op.rawAmount)}
                  </Typography>
                )}
              </Box>

              {/* Resultado y mensaje */}
              <Stack spacing={0.75} sx={{ alignItems: 'flex-end', gridRow: { xs: '1 / span 2', sm: 'auto' }, gridColumn: { xs: 2, sm: 'auto' } }}>
                <Chip
                  size="small"
                  label={op.won ? `GANÓ ${formatSigned(op.net, '+', currency)}` : `PERDIÓ ${formatSigned(op.loss, '-', currency)}`}
                  sx={{
                    height: 24,
                    fontWeight: 800,
                    color: op.won ? colors.mintText : colors.redSoft,
                    backgroundColor: alpha(op.won ? colors.green : colors.red, 0.16),
                  }}
                />
                <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {op.virado && <Chip size="small" variant="outlined" label={MESSAGE_TYPE_LABEL[op.whatsappType] ?? op.whatsappType} icon={<SwapHorizRounded />} color="warning" sx={{ height: 22 }} />}
                  <Chip
                    size="small"
                    variant="outlined"
                    color={wa.color}
                    label={wa.label}
                    title={wa.hint}
                    data-testid="entry-whatsapp"
                    sx={{ height: 22 }}
                  />
                </Stack>
              </Stack>

              {/* Por qué no recibió su mensaje (la etiqueta ya dice lo cancelado; el aviso de arriba, los teléfonos inválidos) */}
              {op.whatsappError && wa.key !== 'CANCELED' && op.whatsappError !== 'invalid_phone' && (
                <Stack direction="row" useFlexGap sx={{ gridColumn: '1 / -1', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 1.5 }}>
                  <Typography variant="caption" sx={{ flex: '1 1 200px', minWidth: 0, color: wa.key === 'NONE' ? 'text.secondary' : colors.redSoft, overflowWrap: 'anywhere' }}>
                    {describeWhatsappError(op.whatsappError)}
                  </Typography>
                  {canResend && wa.key === 'FAILED' && (
                    <Button
                      size="small"
                      startIcon={<ReplayRounded />}
                      disabled={resending}
                      aria-label={`Reenviar mensaje de ${op.name}`}
                      sx={{ px: 1, ml: -1 }}
                      onClick={() => resend([op.id])}
                    >
                      Reenviar
                    </Button>
                  )}
                </Stack>
              )}
            </ListItem>
          );
        })}
      </List>

      {operations.length > visible.length && (
        <Box sx={{ mt: 1.5, textAlign: 'center' }}>
          <Button size="small" onClick={() => setLimit((n) => n + PAGE * 4)}>
            Ver más jugadas ({operations.length - visible.length} restantes)
          </Button>
        </Box>
      )}
      <ExpiredPhotoDialog question={photo.question} />
    </Box>
  );
}
