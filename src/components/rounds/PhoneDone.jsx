import { useEffect } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { useWhatsappIfAvailable } from '@/context/WhatsappContext';
import { WHATSAPP_PATH } from '@/config/app';
import { colors } from '@/theme/palette';
import { stashRound } from '@/utils/editRoundStore';
import { formatMoney } from '@/utils/format';
import PhoneFooter from './PhoneFooter';
import useStepFocus from './useStepFocus';
import { LINK_BUTTON, MAIN_BUTTON, SECTION_TITLE, STEP_TITLE, TOUCH } from './phoneStyles';

/** Lo que se sabe de WhatsApp al terminar; sin datos, o si está bien, no se dice nada. */
function whatsappWarning(status, queued) {
  const one = queued === 1;
  if (status === 'qr') {
    const fate = one ? 'El mensaje espera y sale solo' : `Los ${queued} mensajes esperan y salen solos`;
    return { title: 'WhatsApp no está vinculado.', detail: queued > 0 ? `${fate} cuando lo vincules.` : '', action: 'Vincular WhatsApp' };
  }
  if (status === 'disconnected') {
    const fate = one ? 'El mensaje queda en cola y sale' : `Los ${queued} mensajes quedan en cola y salen`;
    return { title: 'WhatsApp está desconectado.', detail: queued > 0 ? `${fate} cuando vuelva la conexión.` : '', action: 'Ver WhatsApp' };
  }
  return null;
}

/**
 * La pelea quedó guardada. `done` = { response, calculation, fightNumber, roosters }; `onAgain()` carga otra y
 * `onLeave()` cierra el diálogo al ir a otra pantalla.
 */
export default function PhoneDone({ done, region, footer, onAgain, onLeave }) {
  const { response, calculation, fightNumber, roosters } = done;
  const { winner, currency, bankProfit } = calculation;
  const whatsapp = useWhatsappIfAvailable();
  const warning = whatsappWarning(whatsapp?.connection?.status, response.queued);
  const heading = useStepFocus(true);
  const refresh = whatsapp?.refresh;

  // El estado se consulta de fondo cada tanto: aquí importa el de ahora
  useEffect(() => {
    refresh?.();
  }, [refresh]);

  const name = roosters?.[winner === 'AZUL' ? 'up' : 'down'] ?? region.sideLabels[winner] ?? winner;
  const editable = response.round?.id;

  return (
    <Box>
      <Box sx={{ textAlign: 'center', pt: 4 }}>
        <Box aria-hidden="true" sx={{ width: 76, height: 76, mx: 'auto', mb: 1.75, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 40, backgroundColor: colors.mint, color: '#021310' }}>
          ✓
        </Box>
        <Typography ref={heading} tabIndex={-1} component="h3" sx={{ fontSize: '1.5rem', fontWeight: 800, ...STEP_TITLE }}>
          {fightNumber ? `Pelea ${fightNumber} distribuida` : 'Pelea distribuida'}
        </Typography>
        <Typography sx={{ color: 'text.secondary', mt: 0.5 }}>
          Ganó {name} · el banco suma {formatMoney(bankProfit, currency)}
        </Typography>
      </Box>

      {response.replayed && (
        <Alert severity="info" sx={{ mt: 2.5 }}>
          Esa distribución ya estaba registrada: no se creó otra ni se repitieron los mensajes.
        </Alert>
      )}
      {warning && (
        <Box sx={{ mt: 2.5 }}>
          <Alert severity="warning" variant="outlined">
            <strong>{warning.title}</strong> {warning.detail}
          </Alert>
          <Button component={RouterLink} to={WHATSAPP_PATH} onClick={onLeave} variant="outlined" color="primary" sx={{ ...TOUCH, mt: 1.5 }}>
            {warning.action}
          </Button>
        </Box>
      )}

      {editable && (
        <Box sx={{ mt: 3 }}>
          <Typography component="h3" sx={SECTION_TITLE}>
            ¿Te equivocaste?
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Puedes corregirla o anularla desde el historial. A quien le cambie el resultado le llega la corrección.
          </Typography>
          <Button
            component={RouterLink}
            to={`/rondas/${encodeURIComponent(response.round.id)}/editar`}
            state={{ round: response.round }}
            onClick={() => {
              stashRound(response.round); // no existe GET /api/rounds/:id: la pantalla recibe la ronda desde aquí
              onLeave();
            }}
            sx={{ ...LINK_BUTTON, px: 0 }}
          >
            Corregir esta pelea
          </Button>
        </Box>
      )}

      <PhoneFooter node={footer}>
        <Button fullWidth variant="contained" size="large" onClick={onAgain} sx={MAIN_BUTTON}>
          Cargar otra pelea
        </Button>
      </PhoneFooter>
    </Box>
  );
}
