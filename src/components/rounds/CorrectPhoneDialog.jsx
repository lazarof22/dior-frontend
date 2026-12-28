import { useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import EditRounded from '@mui/icons-material/EditRounded';
import PhoneField from '@/components/common/PhoneField';
import ExpiredPhotoDialog from './ExpiredPhotoDialog';
import useExpiredPhoto from './useExpiredPhoto';
import { getErrorCode, getErrorMessage, getErrorStatus } from '@/api/axiosClient';
import { correctEntryPhone } from '@/api/rounds.api';
import { colors } from '@/theme/palette';
import { plural, samePhone } from '@/utils/format';
import { composePhone, parsePhone, phoneError } from '@/utils/phoneInput';
import { REGIONS } from '@/utils/regions';

function describePhoneError(error) {
  const code = getErrorCode(error);
  if (code === 'ALREADY_SENT') return 'Este mensaje ya se envió: el teléfono no se puede corregir. Para avisar a otro número, edita la ronda.';
  if (code === 'ROUND_VOIDED') return 'La ronda está anulada: ya no se puede corregir.';
  if (getErrorStatus(error) === 404) return 'La jugada ya no existe. Actualiza el historial.';
  return getErrorMessage(error, 'No se pudo corregir el teléfono. Inténtalo de nuevo.');
}

function PhoneForm({ round, entry, savingRef, onClose, onFixed }) {
  const [phone, setPhone] = useState(() => parsePhone(entry.phone, round.region));
  const [saved, setSaved] = useState(() => composePhone(phone)); // último número que guardó el servidor
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null); // { severity, message }
  const photo = useExpiredPhoto();

  const typed = composePhone(phone);
  const problem = phoneError(phone);
  const others = round.operations.filter((op) => op.id !== entry.id && samePhone(op.phone, entry.phone)).length;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy || problem || typed === saved) return;
    setBusy(true);
    savingRef.current = true;
    setNotice(null);
    if (!(await photo.ask(round))) {
      savingRef.current = false;
      setBusy(false);
      return;
    }
    try {
      const { sendable } = await correctEntryPhone(round.id, entry.id, typed);
      setSaved(typed);
      if (!sendable) {
        const region = REGIONS[round.region]?.label ?? 'la región de la ronda';
        setNotice({ severity: 'warning', message: `Se guardó, pero no es un número válido para ${region}: todavía no recibirá su mensaje.` });
      }
      savingRef.current = false;
      onFixed?.({ round, entry, phone: typed, sendable });
    } catch (e) {
      setNotice({ severity: 'error', message: describePhoneError(e) });
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  };

  return (
    <Box component="form" noValidate onSubmit={handleSubmit}>
      <DialogContent>
        <Stack spacing={2}>
          <Typography>
            El mensaje de <strong>{entry.name}</strong> se enviará al número que escribas. La apuesta no cambia.
          </Typography>
          {/* El contenedor deja espacio arriba para la etiqueta flotante del campo */}
          <Box sx={{ pt: 1 }}>
            <PhoneField
              fullWidth
              autoFocus
              value={phone}
              disabled={busy}
              countryLabel="País del teléfono"
              onChange={(next) => {
                setPhone(next);
                setNotice(null);
              }}
              error={typed !== '' && Boolean(problem)}
              helperText={typed !== '' ? problem : undefined}
            />
          </Box>
          {entry.bettorId && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              También se corrige en la agenda, para las próximas peleas.
            </Typography>
          )}
          {others > 0 && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              Este número figura en {plural(others, 'jugada más', 'jugadas más')} de la ronda: {entry.bettorId ? 'se corrigen todas, porque comparten el mensaje.' : 'aquí se corrige solo esta.'}
            </Typography>
          )}
          {notice && <Alert severity={notice.severity}>{notice.message}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={busy} color="inherit">
          Cerrar
        </Button>
        <Button type="submit" variant="contained" loading={busy} disabled={Boolean(problem) || typed === saved}>
          Guardar y enviar
        </Button>
      </DialogActions>
      <ExpiredPhotoDialog question={photo.question} />
    </Box>
  );
}

/**
 * Corrige el teléfono de una jugada cuyo mensaje no salió (PATCH …/entries/:id/phone): si el número sirve,
 * el mensaje vuelve a la cola. `onFixed({ round, entry, phone, sendable })` avisa que la ronda cambió; el
 * diálogo sigue abierto con un aviso cuando el número se guardó pero no sirve para la región.
 *
 * `open` va separado de `entry` para que el contenido no desaparezca durante la animación de cierre.
 */
export default function CorrectPhoneDialog({ open, round, entry, onClose, onFixed }) {
  const savingRef = useRef(false);
  // Escape o un clic fuera, mientras se guarda, esconderían el error del servidor
  const handleClose = () => !savingRef.current && onClose();

  return (
    <Dialog open={open} onClose={handleClose} fullWidth maxWidth="xs" aria-labelledby="correct-phone-title">
      <DialogTitle id="correct-phone-title" sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
        <EditRounded sx={{ color: colors.mint }} />
        Corregir teléfono
      </DialogTitle>
      {round && entry && <PhoneForm round={round} entry={entry} savingRef={savingRef} onClose={onClose} onFixed={onFixed} />}
    </Dialog>
  );
}
