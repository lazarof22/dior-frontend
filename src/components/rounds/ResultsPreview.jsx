import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import SendRounded from '@mui/icons-material/SendRounded';
import FightNumberTaken from './FightNumberTaken';
import PhotoPair from './PhotoPair';
import SettlementView, { pct } from './SettlementView';
import WhatsAppPreview from './WhatsAppPreview';
import { BANK_RATE, PHOTO_REQUIRED } from '@/config/app';

/**
 * Previsualización y distribución masiva (Readme §3.5): la liquidación que devolvió `preview`
 * (monto escrito vs monto real, badges GANÓ / PERDIÓ, Ganancia del Banco), los mensajes REALES de
 * WhatsApp, el selector de fotos y el botón primario "Distribuir" (POST /api/rounds/distribute).
 * `notice` es una decisión pendiente: mientras esté, no se puede distribuir.
 * `messageCurrency` es el selector de moneda de los mensajes; `updating` = se están rehaciendo los textos.
 */
export default function ResultsPreview({ calculation, fightNumber, fightNumberTaken = false, messages, region, messageCurrency, pair, updating = false, onDistribute, distributing = false, error = null, notice = null }) {
  const [chosen, setChosen] = useState(null);
  const photo = pair ? pair.file : chosen;
  const messageCount = messages.length;
  const canDistribute = !distributing && !updating && !notice && (!PHOTO_REQUIRED || Boolean(photo));

  return (
    <Box
      sx={{
        p: { xs: 2, sm: 3 },
        borderRadius: '24px',
        backgroundColor: alpha('#FFFFFF', 0.025),
        border: `1px solid ${alpha('#FFFFFF', 0.08)}`,
      }}
    >
      <SettlementView
        settlement={calculation}
        region={region}
        title={fightNumber ? `Pelea ${fightNumber}` : 'Previsualización de operaciones'}
        subtitle="Revisa los resultados antes de enviar los mensajes por WhatsApp."
      />

      {fightNumberTaken && <FightNumberTaken fightNumber={fightNumber} when="hoy" />}

      {messageCurrency}

      {/* Los mensajes reales que se enviarán, uno por burbuja */}
      <WhatsAppPreview messages={messages} settlement={calculation} />

      {/* Foto + distribuir */}
      <Box sx={{ mt: 3 }}>
        <PhotoPair onChange={setChosen} pair={pair} required={PHOTO_REQUIRED} disabled={distributing || Boolean(notice)} />
      </Box>

      {notice}
      {error && (
        <Alert severity="error" data-testid="distribute-error" sx={{ mt: 2 }}>
          {error}
        </Alert>
      )}

      <Button
        fullWidth
        variant="contained"
        color="primary"
        size="large"
        loading={distributing}
        loadingPosition="start"
        startIcon={<SendRounded />}
        disabled={!canDistribute && !distributing}
        onClick={() => onDistribute?.(photo)}
        sx={{ mt: 2.5, height: 54, fontSize: '1.05rem' }}
      >
        Distribuir
      </Button>
      <Typography variant="caption" sx={{ display: 'block', mt: 1.25, textAlign: 'center', color: 'text.secondary' }}>
        {PHOTO_REQUIRED && !photo
          ? 'Adjunta la foto de la apuesta para habilitar el botón.'
          : `Se enviarán ${messageCount} ${messageCount === 1 ? 'mensaje' : 'mensajes'} de WhatsApp, se limpiará el formulario y se sumará el ${pct(BANK_RATE)} al banco.`}
      </Typography>
    </Box>
  );
}
