import { useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import PersonAddAlt1Rounded from '@mui/icons-material/PersonAddAlt1Rounded';
import PhoneField from '@/components/common/PhoneField';
import { getErrorMessage } from '@/api/axiosClient';
import { createBettor, updateBettor } from '@/api/bettors.api';
import { TOUCH, TOUCH_CONTROLS } from '@/components/rounds/phoneStyles';
import usePhone from '@/hooks/usePhone';
import { colors } from '@/theme/palette';
import { nameKey } from '@/utils/bettorName';
import { DEFAULT_REGION } from '@/utils/regions';
import { composePhone, defaultCountry, parsePhone, phoneError } from '@/utils/phoneInput';

function BettorForm({ bettor, initialName, regionCode, savingRef, onClose, onSaved }) {
  const [name, setName] = useState(bettor?.name ?? initialName);
  const [phone, setPhone] = useState(() => (bettor ? parsePhone(bettor.phone, regionCode) : { country: defaultCountry(regionCode), number: '' }));
  const [commissionExempt, setCommissionExempt] = useState(bettor?.commissionExempt === true);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const phoneScreen = usePhone();
  const touch = phoneScreen ? TOUCH : undefined;

  const nameProblem = nameKey(name) ? undefined : 'Escribe el nombre';
  const phoneProblem = phoneError(phone);

  const handleSubmit = async (event) => {
    event.preventDefault();
    event.stopPropagation(); // puede abrirse sobre el formulario de una pelea
    setSubmitted(true);
    if (busy || nameProblem || phoneProblem) return;
    setBusy(true);
    savingRef.current = true;
    setError(null);
    const values = { name: name.trim(), phone: composePhone(phone), commissionExempt };
    try {
      const saved = bettor ? await updateBettor(bettor.id, values) : await createBettor(values);
      savingRef.current = false;
      onSaved(saved);
    } catch (e) {
      savingRef.current = false;
      setError(getErrorMessage(e, 'No se pudo guardar el apostador. Inténtalo de nuevo.'));
      setBusy(false);
    }
  };

  return (
    <Box component="form" noValidate onSubmit={handleSubmit}>
      <DialogContent sx={phoneScreen ? TOUCH_CONTROLS : undefined}>
        {/* pt: espacio para la etiqueta flotante del primer campo */}
        <Stack spacing={2.5} sx={{ pt: 1 }}>
          <TextField
            label="Nombre"
            autoFocus={!initialName}
            fullWidth
            value={name}
            disabled={busy}
            onChange={(e) => setName(e.target.value)}
            error={submitted && Boolean(nameProblem)}
            helperText={(submitted && nameProblem) || 'Como aparece en la lista de WhatsApp. No puede haber dos iguales.'}
            slotProps={{ htmlInput: { maxLength: 60, autoComplete: 'off' } }}
          />
          <PhoneField
            fullWidth
            autoFocus={Boolean(initialName)}
            value={phone}
            disabled={busy}
            countryLabel="País del teléfono"
            onChange={setPhone}
            error={submitted && Boolean(phoneProblem)}
            helperText={submitted ? phoneProblem : undefined}
          />
          <FormControlLabel
            control={<Switch checked={commissionExempt} disabled={busy} onChange={(e) => setCommissionExempt(e.target.checked)} />}
            label="Gana el 100% (no se le quita el 5%)"
            sx={{ mx: 0, ...touch }}
          />
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={busy} color="inherit" sx={touch}>
          Cancelar
        </Button>
        <Button type="submit" variant="contained" loading={busy} sx={touch}>
          {bettor ? 'Guardar cambios' : 'Agregar'}
        </Button>
      </DialogActions>
    </Box>
  );
}

/**
 * Agrega un apostador a la agenda o corrige uno (`bettor`). `initialName` precarga el nombre cuando viene de una
 * lista pegada y `regionCode` decide con qué país arranca el teléfono. `onSaved(bettor)` recibe el apostador guardado; quien lo abre decide cerrarlo.
 */
export default function BettorDialog({ open, bettor = null, initialName = '', regionCode = DEFAULT_REGION, onClose, onSaved }) {
  const savingRef = useRef(false);
  // Escape o un clic fuera, mientras se guarda, esconderían el error del servidor
  const handleClose = () => !savingRef.current && onClose();

  return (
    <Dialog open={open} onClose={handleClose} fullWidth maxWidth="xs" aria-labelledby="bettor-title">
      <DialogTitle id="bettor-title" sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
        <PersonAddAlt1Rounded sx={{ color: colors.mint }} />
        {bettor ? 'Editar apostador' : 'Agregar apostador'}
      </DialogTitle>
      <BettorForm bettor={bettor} initialName={initialName} regionCode={regionCode} savingRef={savingRef} onClose={onClose} onSaved={onSaved} />
    </Dialog>
  );
}
