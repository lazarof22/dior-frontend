import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { CURRENCIES } from '@/config/app';
import PhoneFooter from './PhoneFooter';
import useListReader from './useListReader';
import useStepFocus from './useStepFocus';
import { LINK_BUTTON, MAIN_BUTTON, SECTION_TITLE, TOUCH } from './phoneStyles';

const CURRENCY_LABEL = { USD: 'Dólares (USD)', CUP: 'Pesos (CUP)' };

/** Paso 1 en el teléfono: moneda, texto y leer la lista (o cargar las apuestas a mano). */
export default function PhoneListStep({ form, phone }) {
  const { listBox, changeListBox, handleList, busy } = form;
  const { text, currency, read } = listBox;
  const { asked, busy: reading, error, handleRead } = useListReader({ value: listBox, onChange: changeListBox, onRead: handleList });
  const [pasteError, setPasteError] = useState(false);
  const heading = useStepFocus(phone.moved);
  // Ya leída y sin cambios: seguir no la vuelve a leer, que pisaría el ganador elegido
  const unchanged = Boolean(read) && read.text === text && read.currency === currency;

  const readAndGo = async () => {
    if (await handleRead()) phone.go('review');
  };
  const paste = async () => {
    setPasteError(false);
    try {
      const copied = await navigator.clipboard.readText();
      if (copied) changeListBox({ text: copied });
    } catch {
      setPasteError(true);
    }
  };

  return (
    <Box>
      <Typography ref={heading} tabIndex={-1} component="h3" sx={SECTION_TITLE}>
        Moneda de la lista
      </Typography>
      <ToggleButtonGroup exclusive fullWidth value={currency} onChange={(_, next) => next && changeListBox({ currency: next })} disabled={busy || reading} aria-label="Moneda de la lista">
        {CURRENCIES.map((code) => (
          <ToggleButton key={code} value={code} sx={{ ...TOUCH, px: 1 }}>
            {currency === code && <span aria-hidden="true">✓</span>}
            {CURRENCY_LABEL[code]}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {asked && !currency && (
        <Typography variant="body2" role="alert" sx={{ mt: 0.75, color: 'error.light', fontWeight: 700 }}>
          Elige la moneda
        </Typography>
      )}

      <Stack direction="row" sx={{ mt: 3, mb: 1.25, alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography component="h3" sx={{ ...SECTION_TITLE, mb: 0 }}>
          Lista de apuestas
        </Typography>
        {navigator.clipboard?.readText && (
          <Button variant="outlined" onClick={paste} disabled={busy || reading} sx={TOUCH}>
            Pegar
          </Button>
        )}
      </Stack>
      <TextField
        label="Pega el mensaje completo de WhatsApp"
        placeholder={'Arriba          Abajo\nGanó\nAna  20/16  Beto\nEva  10  Luis'}
        multiline
        minRows={7}
        maxRows={12}
        fullWidth
        value={text}
        disabled={busy || reading}
        onChange={(event) => changeListBox({ text: event.target.value })}
        error={asked && !text.trim()}
        helperText={asked && !text.trim() ? 'Pega la lista' : 'Con el encabezado (Arriba y Abajo, o los gallos). Un solo monto es para los dos.'}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { spellCheck: false } }}
      />
      {pasteError && (
        <Alert severity="info" sx={{ mt: 1.5 }}>
          No se pudo pegar: mantén pulsado el cuadro y elige «Pegar».
        </Alert>
      )}
      {error && (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          {error}
        </Alert>
      )}
      <Button onClick={() => phone.go('review')} disabled={busy || reading} sx={{ ...LINK_BUTTON, mt: 1, px: 0 }}>
        Cargar las apuestas a mano
      </Button>
      {unchanged && (
        <Button onClick={readAndGo} disabled={busy || reading} sx={{ ...LINK_BUTTON, display: 'flex', px: 0 }}>
          Leer la lista otra vez
        </Button>
      )}

      <PhoneFooter node={phone.footer}>
        <Button
          fullWidth
          variant="contained"
          size="large"
          loading={reading}
          loadingPosition="start"
          disabled={busy}
          onClick={unchanged ? () => phone.go('review') : readAndGo}
          sx={MAIN_BUTTON}
        >
          {unchanged ? 'Revisar' : 'Leer la lista'}
        </Button>
      </PhoneFooter>
    </Box>
  );
}
