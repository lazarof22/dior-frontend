import { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import LinearProgress from '@mui/material/LinearProgress';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import LinkOffRounded from '@mui/icons-material/LinkOffRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import GlassCard from '@/components/common/GlassCard';
import StatusDot from '@/components/common/StatusDot';
import { getErrorMessage } from '@/api/axiosClient';
import { reconnectWhatsapp, unlinkWhatsapp } from '@/api/whatsapp.api';
import { useWhatsapp } from '@/context/WhatsappContext';
import { colors } from '@/theme/palette';
import { formatDateTime } from '@/utils/format';
import { connectionStatus } from '@/utils/whatsappStatus';

const LINK_STEPS = [
  'Abre WhatsApp en el teléfono que enviará los mensajes.',
  'Entra en Dispositivos vinculados y pulsa Vincular un dispositivo.',
  'Apunta la cámara a este código. Se renueva solo: no hace falta recargar.',
];

/** El QR va sobre blanco y con margen: en negativo muchos teléfonos no lo leen. */
function LinkDevice({ qr }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} sx={{ mt: 3, alignItems: { xs: 'center', sm: 'flex-start' } }}>
      <Box data-testid="whatsapp-qr" sx={{ p: 2, lineHeight: 0, flexShrink: 0, borderRadius: '20px', backgroundColor: colors.white }}>
        <QRCodeSVG value={qr} size={232} title="Código QR para vincular WhatsApp" />
      </Box>
      <Box component="ol" sx={{ m: 0, pl: 2.5, display: 'grid', gap: 1.25, color: 'text.secondary', fontSize: '0.9375rem' }}>
        {LINK_STEPS.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </Box>
    </Stack>
  );
}

function OutboxFigure({ id, label, value, color }) {
  return (
    <Box
      data-testid={`outbox-${id}`}
      sx={{ minWidth: 0, p: 1.5, borderRadius: '16px', backgroundColor: alpha('#FFFFFF', 0.03), border: `1px solid ${alpha('#FFFFFF', 0.08)}` }}
    >
      <Typography sx={{ fontSize: '1.5rem', fontWeight: 800, lineHeight: 1.2, color, fontVariantNumeric: 'tabular-nums' }}>{value}</Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
    </Box>
  );
}

/** Cola de salida: cuenta mensajes de todas las rondas (quien se vira cuenta uno solo). */
function OutboxCard({ outbox }) {
  return (
    <GlassCard elevation={0} component="section" aria-labelledby="outbox-title" sx={{ p: { xs: 2, sm: 3 } }}>
      <Typography id="outbox-title" variant="h6" component="h2">
        Cola de mensajes
      </Typography>
      <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
        Suma de todas las rondas.
      </Typography>
      {outbox ? (
        <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          <OutboxFigure id="pending" label="Pendientes" value={outbox.pending} color={outbox.pending ? colors.amber : undefined} />
          <OutboxFigure id="sent" label="Enviados" value={outbox.sent} />
          <OutboxFigure id="failed" label="Fallidos" value={outbox.failed} color={outbox.failed ? colors.redSoft : undefined} />
        </Box>
      ) : (
        <Skeleton variant="rounded" height={74} sx={{ borderRadius: '16px' }} />
      )}
      {outbox?.oldestPendingAt && (
        <Typography variant="caption" sx={{ display: 'block', mt: 1.5, color: 'text.secondary' }}>
          El más antiguo espera desde el {formatDateTime(outbox.oldestPendingAt)}.
        </Typography>
      )}
      {outbox?.failed > 0 && (
        <Typography variant="caption" sx={{ display: 'block', mt: 1.5, color: 'text.secondary' }}>
          Los fallidos se reenvían desde el historial, en el detalle de cada ronda. La cifra incluye los cancelados al anular una ronda.
        </Typography>
      )}
    </GlassCard>
  );
}

/**
 * Pantalla "WhatsApp" (/whatsapp): estado del teléfono que envía los mensajes, código QR para vincularlo,
 * reconectar, desvincular y la cola de salida. Se actualiza sola (ver WhatsappContext).
 */
export default function WhatsappPage() {
  const { connection, outbox, loading, error, refresh } = useWhatsapp();
  const [busy, setBusy] = useState(null); // 'reconnect' | 'unlink'
  const [actionError, setActionError] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const runningRef = useRef(false); // un doble clic no manda dos pedidos

  const view = connectionStatus(connection);
  const hasDevice = Boolean(connection) && connection.status !== 'not_applicable';

  const run = async (name, action, fallback) => {
    if (runningRef.current) return;
    runningRef.current = true;
    setBusy(name);
    setActionError(null);
    try {
      await action();
    } catch (e) {
      setActionError(getErrorMessage(e, fallback));
    } finally {
      await refresh();
      runningRef.current = false;
      setBusy(null);
    }
  };
  const handleUnlink = () => {
    setConfirming(false);
    run('unlink', unlinkWhatsapp, 'No se pudo desvincular el teléfono.');
  };

  return (
    <Stack spacing={3} sx={{ minWidth: 0 }}>
      <Box component="header">
        <Typography variant="h4" component="h1">
          WhatsApp
        </Typography>
        <Typography variant="body2" sx={{ mt: 0.5, color: 'text.secondary' }}>
          El teléfono desde el que salen los mensajes de cada ronda.
        </Typography>
      </Box>

      <Box sx={{ display: 'grid', gap: 3, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) 384px' } }}>
        <GlassCard elevation={0} component="section" aria-label="Conexión" sx={{ p: { xs: 2, sm: 3 } }}>
          {(connection?.status === 'connecting' || busy) && (
            <LinearProgress aria-label="Conectando con WhatsApp" sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3 }} />
          )}

          {loading ? (
            <Skeleton width={220} height={40} />
          ) : error ? (
            <Alert
              severity="error"
              variant="outlined"
              action={
                <Button color="inherit" size="small" onClick={refresh}>
                  Reintentar
                </Button>
              }
            >
              {error}
            </Alert>
          ) : (
            <>
              <Stack direction="row" spacing={1.5} role="status" sx={{ alignItems: 'center' }}>
                <StatusDot color={view.color} size={12} />
                <Typography variant="h6" component="h2">
                  {view.label}
                </Typography>
              </Stack>
              {connection.phone && (
                <Typography sx={{ mt: 1, fontSize: '1.25rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{connection.phone}</Typography>
              )}
              <Typography variant="body2" sx={{ mt: 0.75, color: 'text.secondary' }}>
                {view.detail}
                {connection.connectedSince && ` Conectado desde el ${formatDateTime(connection.connectedSince)}.`}
              </Typography>

              {connection.qr && <LinkDevice qr={connection.qr} />}

              {actionError && (
                <Alert severity="error" sx={{ mt: 2 }}>
                  {actionError}
                </Alert>
              )}

              {hasDevice && (
                <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 3, flexWrap: 'wrap' }}>
                  <Button
                    variant="outlined"
                    startIcon={<RefreshRounded />}
                    loading={busy === 'reconnect'}
                    loadingPosition="start"
                    disabled={Boolean(busy)}
                    onClick={() => run('reconnect', reconnectWhatsapp, 'No se pudo reconectar.')}
                  >
                    Reconectar
                  </Button>
                  {connection.status === 'connected' && (
                    <Button
                      variant="outlined"
                      color="error"
                      startIcon={<LinkOffRounded />}
                      loading={busy === 'unlink'}
                      loadingPosition="start"
                      disabled={Boolean(busy)}
                      onClick={() => setConfirming(true)}
                    >
                      Desvincular
                    </Button>
                  )}
                </Stack>
              )}
            </>
          )}
        </GlassCard>

        {!error && <OutboxCard outbox={outbox} />}
      </Box>

      <Dialog open={confirming} onClose={() => setConfirming(false)} fullWidth maxWidth="xs" aria-labelledby="unlink-title">
        <DialogTitle id="unlink-title" sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          <LinkOffRounded sx={{ color: colors.redSoft }} />
          Desvincular WhatsApp
        </DialogTitle>
        <DialogContent>
          <Typography>
            Se cerrará la sesión{connection?.phone ? ` de ${connection.phone}` : ''}. Hasta que escanees un código nuevo no saldrá ningún mensaje: los
            pendientes esperan en la cola.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button color="inherit" onClick={() => setConfirming(false)}>
            Cancelar
          </Button>
          <Button variant="contained" color="error" onClick={handleUnlink}>
            Desvincular teléfono
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
