import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormHelperText from '@mui/material/FormHelperText';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import BlockRounded from '@mui/icons-material/BlockRounded';
import ChatBubbleOutlineRounded from '@mui/icons-material/ChatBubbleOutlineRounded';
import ImageRounded from '@mui/icons-material/ImageRounded';
import NotificationsOffRounded from '@mui/icons-material/NotificationsOffRounded';
import SavingsRounded from '@mui/icons-material/SavingsRounded';
import { getErrorCode, getErrorMessage, getErrorStatus, hasNoResponse } from '@/api/axiosClient';
import { getHistory, voidRound } from '@/api/rounds.api';
import { REASON_MAX } from '@/config/app';
import { colors } from '@/theme/palette';
import { formatDate, formatMoney, shortId } from '@/utils/format';

/** Mensaje claro para los errores que el backend documenta al anular (404 y 409 BANK_REVERSAL_NEGATIVE). */
function describeVoidError(error, round) {
  const code = getErrorCode(error);
  const status = getErrorStatus(error);
  if (code === 'BANK_REVERSAL_NEGATIVE') {
    return `No se puede anular esta ronda: revertirla dejaría el banco en ${round.currency} con saldo negativo (el banco ya pagó o retiró esos fondos).`;
  }
  if (status === 404) return 'La ronda ya no existe. Actualiza el historial.';
  return getErrorMessage(error, 'No se pudo anular la ronda. Inténtalo de nuevo.');
}

const MAYBE_VOIDED =
  'No llegó la respuesta del servidor: puede que la ronda ya esté anulada. Estamos actualizando el historial y el banco: ' +
  'revísalos antes de volver a intentar (repetir no descuenta dos veces).';

/**
 * El DELETE responde igual si esta llamada anuló la ronda o si ya estaba anulada: se mira antes en las anuladas.
 * Si no se puede saber, se anula sin más (repetirlo es seguro).
 */
async function wasAlreadyVoided({ id, region, currency }) {
  try {
    const { rounds } = await getHistory({ region, currency, voided: true, limit: 100 });
    return rounds.some((item) => item.id === id);
  } catch {
    return false;
  }
}

/**
 * Confirmación para anular una ronda (DELETE /api/rounds/:id). Explica qué pasa antes de hacerlo:
 *  - se revierte del banco lo que la ronda aportó, en la moneda de la ronda;
 *  - se cancelan los mensajes de WhatsApp que sigan pendientes;
 *  - no se avisa a nadie (quien ya recibió su mensaje no recibe ninguna aclaración);
 *  - la foto la borra después la limpieza del backend.
 * El motivo es opcional (hasta 200 caracteres) y queda guardado con la ronda.
 *
 * `open` y `round` van separados para que el contenido no desaparezca durante la animación de cierre.
 * Al terminar bien llama a `onVoided({ round, bank })`; el padre refresca banco e historial y avisa. Si otra pestaña ya
 * la había anulado, `onVoided({ target, alreadyVoided: true })`; si la respuesta se pierde, `onUncertain()`.
 */
export default function VoidRoundDialog({ open, round, onClose, onVoided, onUncertain }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const handleClose = () => {
    if (!busy) onClose();
  };

  const handleConfirm = async () => {
    setBusy(true);
    setError(null);
    try {
      if (await wasAlreadyVoided(round)) {
        await onVoided?.({ target: round, alreadyVoided: true });
        return;
      }
      const result = await voidRound(round.id, reason);
      await onVoided?.({ ...result, target: round });
    } catch (e) {
      const status = getErrorStatus(e);
      if (hasNoResponse(e) || status === 408 || status >= 500) {
        setError(MAYBE_VOIDED);
        onUncertain?.();
      } else {
        setError(describeVoidError(e, round));
      }
    } finally {
      setBusy(false);
    }
  };

  // Al terminar la animación de cierre el diálogo vuelve a su estado inicial
  const resetAfterClose = () => {
    setReason('');
    setError(null);
    setBusy(false);
  };

  const currency = round?.currency ?? 'USD';
  const reverted = formatMoney(round?.bankProfit ?? 0, currency);

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="void-round-title"
      slotProps={{ transition: { onExited: resetAfterClose } }}
    >
      <DialogTitle id="void-round-title" sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
        <BlockRounded sx={{ color: colors.redSoft }} />
        Anular ronda
      </DialogTitle>

      <DialogContent>
        {round && (
          <Stack spacing={2}>
            <Typography>
              Vas a anular la ronda <strong>#{shortId(round.id)}</strong> del {formatDate(round.date)} (
              {formatMoney(round.totalBet, currency)} apostados). Esta acción no se puede deshacer.
            </Typography>

            <List disablePadding dense aria-label="Qué ocurre al anular">
              <ListItem disableGutters sx={{ alignItems: 'flex-start' }}>
                <ListItemIcon sx={{ minWidth: 36, mt: 0.5 }}>
                  <SavingsRounded fontSize="small" sx={{ color: colors.mint }} />
                </ListItemIcon>
                <ListItemText
                  primary={
                    <span data-testid="void-reverts">
                      Se revierten <strong>{reverted}</strong> del banco en {currency}.
                    </span>
                  }
                />
              </ListItem>
              <ListItem disableGutters sx={{ alignItems: 'flex-start' }}>
                <ListItemIcon sx={{ minWidth: 36, mt: 0.5 }}>
                  <ChatBubbleOutlineRounded fontSize="small" sx={{ color: colors.mint }} />
                </ListItemIcon>
                <ListItemText primary="Se cancelan los mensajes de WhatsApp que sigan pendientes." />
              </ListItem>
              <ListItem disableGutters sx={{ alignItems: 'flex-start' }}>
                <ListItemIcon sx={{ minWidth: 36, mt: 0.5 }}>
                  <NotificationsOffRounded fontSize="small" sx={{ color: colors.amber }} />
                </ListItemIcon>
                <ListItemText primary="No se avisa a nadie: quienes ya recibieron su mensaje no recibirán ninguna aclaración." />
              </ListItem>
              <ListItem disableGutters sx={{ alignItems: 'flex-start' }}>
                <ListItemIcon sx={{ minWidth: 36, mt: 0.5 }}>
                  <ImageRounded fontSize="small" sx={{ color: 'text.secondary' }} />
                </ListItemIcon>
                <ListItemText primary="La foto de la apuesta se guarda solo por un tiempo." />
              </ListItem>
            </List>

            {/* El contenedor deja espacio arriba: así la etiqueta flotante del campo no se recorta ni pisa el texto */}
            <Box sx={{ pt: 1.25 }}>
              <TextField
                label="Motivo (opcional)"
                placeholder="Ej.: apuesta cargada dos veces"
                value={reason}
                onChange={(event) => setReason(event.target.value.slice(0, REASON_MAX))}
                disabled={busy}
                fullWidth
                multiline
                minRows={2}
                maxRows={4}
                slotProps={{
                  // La etiqueta queda siempre arriba (con el marco abierto) para que nunca se superponga al texto
                  inputLabel: { shrink: true },
                  htmlInput: { maxLength: REASON_MAX, 'aria-describedby': 'void-reason-helper' },
                }}
              />
              <FormHelperText id="void-reason-helper" component="div" sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, mx: 1.75 }}>
                <span>Queda guardado con la ronda anulada.</span>
                <span data-testid="void-reason-counter">
                  {reason.length}/{REASON_MAX}
                </span>
              </FormHelperText>
            </Box>

            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={handleClose} disabled={busy} color="inherit">
          Cancelar
        </Button>
        <Button onClick={handleConfirm} loading={busy} variant="contained" color="error" startIcon={<BlockRounded />}>
          Anular ronda
        </Button>
      </DialogActions>
    </Dialog>
  );
}
