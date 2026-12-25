import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import ContentPasteRounded from '@mui/icons-material/ContentPasteRounded';
import { getErrorMessage } from '@/api/axiosClient';
import { parseBetList } from '@/api/rounds.api';
import { CURRENCIES } from '@/config/app';
import { colors } from '@/theme/palette';
import { plural } from '@/utils/format';

const ISSUE_TEXT = {
  unreadable: 'no tiene la forma «Nombre 20/16 Nombre»',
  missing_name: 'falta un nombre',
  ambiguous_amount: 'el monto se puede leer de dos formas: escríbelo sin separar los miles',
  invalid_amount: 'el monto debe ser mayor que 0',
};

/**
 * Cuadro para pegar la lista de WhatsApp. La lee el backend; `onRead(list, currency)` entrega el resultado, que
 * se revisa en las filas del formulario. La lista no dice la moneda, así que hay que elegirla antes de leer.
 */
export default function PasteListBox({ disabled, onRead }) {
  const [text, setText] = useState('');
  const [currency, setCurrency] = useState(null);
  const [asked, setAsked] = useState(false); // ya intentó leer: se señala lo que falte
  const [read, setRead] = useState(null); // líneas leídas; con la lista ya cargada el cuadro se pliega
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const handleRead = async () => {
    setAsked(true);
    if (!text.trim() || !currency) return;
    setBusy(true);
    setError(null);
    try {
      const list = await parseBetList(text);
      if (list.pairs.length + list.issues.length === 0) {
        setError('No se encontró ninguna apuesta en el texto.');
        return;
      }
      onRead(list, currency);
      setRead(list.pairs.length);
    } catch (e) {
      setError(getErrorMessage(e, 'No se pudo leer la lista. Inténtalo de nuevo.'));
    } finally {
      setBusy(false);
    }
  };

  const frame = { p: { xs: 1.5, sm: 2 }, borderRadius: '20px', backgroundColor: alpha(colors.mint, 0.05), border: `1px solid ${alpha(colors.mint, 0.25)}` };

  if (read != null) {
    return (
      <Stack direction="row" spacing={1.5} useFlexGap role="status" sx={{ ...frame, alignItems: 'center', flexWrap: 'wrap' }}>
        <CheckCircleRounded sx={{ color: 'success.main' }} />
        <Typography sx={{ flex: 1, minWidth: 180, fontWeight: 600 }}>
          {plural(read, 'línea cargada', 'líneas cargadas')} en {currency}. Revisa las filas antes de calcular.
        </Typography>
        <Button size="small" onClick={() => setRead(null)} disabled={disabled}>
          Cambiar la lista
        </Button>
      </Stack>
    );
  }

  return (
    <Box component="section" aria-label="Pegar la lista de WhatsApp" sx={frame}>
      <TextField
        label="Lista de WhatsApp"
        placeholder={'Arriba          Abajo\nGanó\nAna  20/16  Beto'}
        multiline
        minRows={3}
        maxRows={10}
        fullWidth
        value={text}
        disabled={disabled || busy}
        onChange={(e) => setText(e.target.value)}
        error={asked && !text.trim()}
        helperText={asked && !text.trim() ? 'Pega la lista' : 'Pega el mensaje completo, con el encabezado. También puedes cargar las filas a mano.'}
        slotProps={{ inputLabel: { shrink: true } }}
      />
      <Stack direction="row" spacing={1.5} useFlexGap sx={{ mt: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="overline" sx={{ color: asked && !currency ? 'error.light' : 'text.secondary', lineHeight: 1 }}>
          {asked && !currency ? 'Elige la moneda' : 'Montos en'}
        </Typography>
        <ToggleButtonGroup exclusive size="small" value={currency} onChange={(_, next) => next && setCurrency(next)} disabled={disabled || busy} aria-label="Moneda de la lista">
          {CURRENCIES.map((code) => (
            <ToggleButton key={code} value={code} sx={{ px: 2.25, py: 0.75 }}>
              {code}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <Button
          variant="contained"
          startIcon={<ContentPasteRounded />}
          loading={busy}
          loadingPosition="start"
          disabled={disabled}
          onClick={handleRead}
          sx={{ ml: { sm: 'auto' } }}
        >
          Leer lista
        </Button>
      </Stack>
      {error && (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          {error}
        </Alert>
      )}
    </Box>
  );
}

/** Líneas que no se entendieron: bloquean el cálculo hasta que el operador las cargue a mano o las descarte. */
export function ListIssues({ issues, blocking, disabled, onAddRows, onDiscard, ref }) {
  if (issues.length === 0) return null;
  return (
    <Alert ref={ref} severity={blocking ? 'error' : 'warning'} variant="outlined" data-testid="list-issues" sx={{ '& .MuiAlert-message': { flex: 1, minWidth: 0 } }}>
      <Typography sx={{ fontWeight: 700 }}>
        {plural(issues.length, 'línea no se entendió. Resuélvela', 'líneas no se entendieron. Resuélvelas')} para poder calcular.
      </Typography>
      <Stack spacing={1} sx={{ mt: 1 }}>
        {issues.map((issue) => (
          <Stack key={issue.line} direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Box sx={{ flex: 1, minWidth: 200 }}>
              <Typography sx={{ overflowWrap: 'anywhere' }}>«{issue.raw}»</Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                Línea {issue.line}: {ISSUE_TEXT[issue.reason] ?? 'no se pudo leer'}
              </Typography>
            </Box>
            <Button size="small" variant="outlined" color="inherit" disabled={disabled} onClick={() => onAddRows(issue)}>
              Cargar a mano
            </Button>
            <Button size="small" color="inherit" disabled={disabled} onClick={() => onDiscard(issue)} aria-label={`Descartar la línea ${issue.line}`}>
              Descartar
            </Button>
          </Stack>
        ))}
      </Stack>
    </Alert>
  );
}
