import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { cancelPairingCode } from '@/api/whatsapp.api';
import { getErrorMessage } from '@/api/axiosClient';
import { TOUCH } from '@/components/rounds/phoneStyles';
import usePhone from '@/hooks/usePhone';
import { colors } from '@/theme/palette';
import PairingCode, { Steps } from './PairingCode';

const QR_STEPS = [
  'Abre WhatsApp en el teléfono que enviará los mensajes.',
  'Entra en Dispositivos vinculados y pulsa Vincular un dispositivo.',
  'Apunta la cámara a este código. Se renueva solo: no hace falta recargar.',
];

/** El QR va sobre blanco y con margen: en negativo muchos teléfonos no lo leen. */
function QrCode({ qr }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} sx={{ mt: 3, alignItems: { xs: 'center', sm: 'flex-start' } }}>
      <Box data-testid="whatsapp-qr" sx={{ p: 2, lineHeight: 0, flexShrink: 0, maxWidth: '100%', borderRadius: '20px', backgroundColor: colors.white }}>
        <QRCodeSVG value={qr} size={232} title="Código QR para vincular WhatsApp" style={{ maxWidth: '100%', height: 'auto' }} />
      </Box>
      <Steps steps={QR_STEPS} />
    </Stack>
  );
}

/** Mientras hay un código pedido no hay QR: para verlo hay que cancelarlo. */
function CancelForQr({ refresh }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const cancel = async () => {
    setBusy(true);
    setError(null);
    try {
      await cancelPairingCode();
    } catch (e) {
      setError(getErrorMessage(e, 'No se pudo cancelar el código. Inténtalo de nuevo.'));
    }
    await refresh();
    setBusy(false);
  };
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="body2" sx={{ mb: 1.5, color: 'text.secondary' }}>
        Hay un código pedido: mientras valga no hay código QR.
      </Typography>
      <Button variant="outlined" loading={busy} onClick={cancel} sx={TOUCH}>
        Cancelar el código y ver el QR
      </Button>
      {error && (
        <Typography variant="body2" role="alert" sx={{ mt: 1, color: colors.redSoft }}>
          {error}
        </Typography>
      )}
    </Box>
  );
}

/**
 * Cómo vincular el teléfono: «Con código» (para quien usa el panel en ese mismo teléfono) o «Con QR». En el teléfono
 * abre en código y en computadora en QR; con un código vigente, en él. Un servidor anterior (sin `pairing`) solo da QR.
 * Con el teléfono ya vinculado, o sin teléfono que vincular, no pinta nada.
 */
export default function LinkDevice({ connection, refresh }) {
  const phone = usePhone();
  const [chosen, setChosen] = useState(null);
  const { status, qr, pairing } = connection;

  // Una vez visto un código, la pestaña no cambia sola cuando vence
  const hasCode = Boolean(pairing);
  useEffect(() => {
    if (hasCode) setChosen((current) => current ?? 'code');
  }, [hasCode]);

  if (status === 'connected' || status === 'not_applicable') return null;
  if (pairing === undefined) return qr ? <QrCode qr={qr} /> : null;

  const mode = chosen ?? (hasCode || phone ? 'code' : 'qr');
  return (
    <Box sx={{ mt: 2.5 }}>
      <ToggleButtonGroup
        exclusive
        fullWidth
        value={mode}
        onChange={(_, next) => next && setChosen(next)}
        aria-label="Cómo vincular"
        sx={{ maxWidth: 360, '& .MuiToggleButton-root': TOUCH }}
      >
        <ToggleButton value="code">Con código</ToggleButton>
        <ToggleButton value="qr">Con QR</ToggleButton>
      </ToggleButtonGroup>

      {mode === 'code' ? (
        <PairingCode status={status} pairing={pairing} refresh={refresh} />
      ) : pairing ? (
        <CancelForQr refresh={refresh} />
      ) : qr ? (
        <QrCode qr={qr} />
      ) : (
        <Typography variant="body2" sx={{ mt: 2, color: 'text.secondary' }}>
          El código QR aparece en unos segundos. Si no sale, pulsa Reconectar.
        </Typography>
      )}
    </Box>
  );
}
