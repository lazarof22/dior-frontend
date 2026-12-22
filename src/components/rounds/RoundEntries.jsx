import { useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded';
import { SideDot } from '@/components/common/SideSelector';
import { colors } from '@/theme/palette';
import { MESSAGE_TYPE_LABEL } from '@/utils/whatsappMessages';
import { formatMoney, formatSigned, plural } from '@/utils/format';

const PAGE = 50; // jugadas que se pintan de una vez (una ronda puede tener cientos)

/**
 * Estado del WhatsApp de una jugada (`whatsappStatus` + `whatsappError`):
 *   PENDING → Pendiente · SENT → Enviado · FAILED → Falló · CANCELLED → Cancelado · `invalid_phone` → "Sin WhatsApp"
 */
export function whatsappState(entry) {
  if (entry.whatsappError === 'invalid_phone' || entry.sendable === false) {
    return { key: 'NONE', label: 'Sin WhatsApp', color: 'default', hint: 'El teléfono no pudo asociarse a la región: no recibe mensaje.' };
  }
  switch (entry.whatsappStatus) {
    case 'SENT':
      return { key: 'SENT', label: 'Enviado', color: 'success' };
    case 'FAILED':
      return { key: 'FAILED', label: 'Falló', color: 'error', hint: entry.whatsappError ?? undefined };
    case 'PENDING':
      return { key: 'PENDING', label: 'Pendiente', color: 'warning' };
    case 'CANCELED':
    case 'CANCELLED':
      return { key: 'CANCELED', label: 'Cancelado', color: 'default', hint: 'Se canceló al anular la ronda: no llegó a enviarse.' };
    default:
      return { key: 'UNKNOWN', label: 'Sin estado', color: 'default' };
  }
}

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
 * Jugadas de una ronda guardada (historial): nombre, teléfono, lado, el monto real en la moneda de la ronda y,
 * si se convirtió, los dólares que escribió el operador, resultado (GANÓ / PERDIÓ), formato del mensaje (Ganó / Perdió /
 * Se viró) y el estado del WhatsApp (Pendiente / Enviado / Falló / Sin WhatsApp) con su error si lo hubo.
 */
export default function RoundEntries({ round, region }) {
  const { operations, currency } = round;
  const [limit, setLimit] = useState(PAGE);
  const summary = useMemo(() => whatsappSummary(operations), [operations]);
  const isCup = currency === 'CUP';
  const visible = operations.slice(0, limit);

  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 2, mb: 1 }}>
        <Typography variant="subtitle2" component="h4" sx={{ fontWeight: 800 }}>
          Jugadas ({operations.length})
        </Typography>
        {summary && (
          <Typography variant="caption" data-testid="whatsapp-summary" sx={{ color: 'text.secondary' }}>
            WhatsApp: {summary}
          </Typography>
        )}
      </Stack>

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
                py: 1,
                gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1.1fr) minmax(0, 1fr) auto' },
                borderRadius: '14px',
                backgroundColor: alpha('#FFFFFF', 0.03),
                border: `1px solid ${alpha(op.won ? colors.green : colors.red, 0.14)}`,
              }}
            >
              {/* Quién */}
              <Box sx={{ minWidth: 0 }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
                  <SideDot side={op.side} size={9} />
                  <Typography noWrap sx={{ fontWeight: 700 }}>
                    {op.name}
                  </Typography>
                </Stack>
                <Typography variant="caption" noWrap sx={{ display: 'block', color: 'text.secondary' }}>
                  {op.phone} · {region.sideLabels[op.side] ?? op.side}
                </Typography>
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
              <Stack spacing={0.75} sx={{ alignItems: { xs: 'flex-start', sm: 'flex-end' } }}>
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
                <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', justifyContent: { sm: 'flex-end' } }}>
                  <Chip
                    size="small"
                    variant="outlined"
                    label={`Mensaje: ${MESSAGE_TYPE_LABEL[op.whatsappType] ?? op.whatsappType}`}
                    icon={op.virado ? <SwapHorizRounded /> : undefined}
                    color={op.virado ? 'warning' : 'default'}
                    sx={{ height: 22 }}
                  />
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

              {/* Error de WhatsApp (salvo "sin WhatsApp", que ya lo dice la etiqueta) */}
              {op.whatsappError && wa.key !== 'NONE' && (
                <Typography variant="caption" sx={{ gridColumn: '1 / -1', color: colors.redSoft, overflowWrap: 'anywhere' }}>
                  Error de WhatsApp: {op.whatsappError}
                </Typography>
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
    </Box>
  );
}
