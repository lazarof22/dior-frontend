import { useEffect, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import PhoneField from '@/components/common/PhoneField';
import { getErrorCode, getErrorMessage, getErrorStatus } from '@/api/axiosClient';
import { cancelPairingCode, requestPairingCode } from '@/api/whatsapp.api';
import { TOUCH } from '@/components/rounds/phoneStyles';
import useCountdown from '@/hooks/useCountdown';
import useRegion from '@/hooks/useRegion';
import { colors } from '@/theme/palette';
import { copyText } from '@/utils/copyText';
import { composePhone, defaultCountry, parsePhone, phoneError } from '@/utils/phoneInput';

const CODE_STEPS = [
  'Abre WhatsApp en el teléfono que enviará los mensajes.',
  'Entra en Ajustes (iPhone) o en el menú ⋮ (Android) y toca Dispositivos vinculados.',
  'Toca Vincular un dispositivo.',
  'Abajo, toca Vincular con el número de teléfono.',
  'Escribe el código.',
];
const NO_CODE = 'No se pudo pedir el código. Espera un momento e inténtalo de nuevo.';
const BY_CODE = {
  ALREADY_CONNECTED: 'Ese WhatsApp ya está vinculado.',
  NOT_APPLICABLE: 'El servidor no envía desde un teléfono propio: no hace falta vincular ninguno.',
  PAIRING_UNAVAILABLE: NO_CODE,
};

const problemOf = (error) =>
  BY_CODE[getErrorCode(error)] ??
  (getErrorStatus(error) === 400 ? 'Ese número no es válido. Revisa el país y el número.' : getErrorMessage(error, NO_CODE));

export function Steps({ steps }) {
  return (
    <Box component="ol" sx={{ m: 0, pl: 2.5, display: 'grid', gap: 1.25, color: 'text.secondary', fontSize: '0.9375rem' }}>
      {steps.map((step) => (
        <li key={step}>{step}</li>
      ))}
    </Box>
  );
}

/** El código en grande, en dos grupos de 4, con copiar y el tiempo que le queda. */
function CodeCard({ pairing }) {
  const { code, phone, expiresAt } = pairing;
  const left = useCountdown(Date.parse(expiresAt));
  const [copied, setCopied] = useState(null);
  const minutes = left.days * 1440 + left.hours * 60 + left.minutes;

  return (
    <Box sx={{ p: 2, borderRadius: '20px', textAlign: 'center', backgroundColor: alpha(colors.mint, 0.08), border: `1px solid ${alpha(colors.mint, 0.45)}` }}>
      <Typography variant="body2" sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}>
        Código para el número {phone}
      </Typography>
      <Box
        data-testid="pairing-code"
        role="group"
        aria-label="Código para escribir en WhatsApp"
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          columnGap: 2,
          my: 1,
          fontFamily: 'monospace',
          fontWeight: 800,
          fontSize: { xs: '2.25rem', sm: '2.75rem' },
          letterSpacing: '0.08em',
          opacity: left.finished ? 0.4 : 1,
        }}
      >
        <span>{code.slice(0, 4)}</span>
        <span>{code.slice(4)}</span>
      </Box>
      <Typography variant="body2" sx={{ fontWeight: 700, color: left.finished ? 'warning.main' : 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
        {left.finished ? 'El código venció. Pide otro.' : `Vence en ${minutes}:${String(left.seconds).padStart(2, '0')}`}
      </Typography>
      <Button
        variant="contained"
        startIcon={<ContentCopyRounded />}
        disabled={left.finished}
        onClick={async () => setCopied(await copyText(code))}
        sx={{ mt: 1.5, ...TOUCH }}
      >
        Copiar
      </Button>
      <Typography variant="body2" role="status" sx={{ mt: 0.75, color: copied === false ? 'warning.main' : colors.mintText }}>
        {copied === true ? 'Código copiado.' : copied === false ? 'No se pudo copiar: escríbelo a mano.' : ''}
      </Typography>
    </Box>
  );
}

/**
 * Vincular con el número de teléfono: se pide un código y se escribe en WhatsApp. El código vigente lo dice el
 * servidor (`pairing`), así sigue ahí al volver de WhatsApp. `refresh()` vuelve a consultar la conexión.
 */
export default function PairingCode({ pairing, refresh }) {
  const [regionCode] = useRegion();
  const [value, setValue] = useState(() => (pairing ? parsePhone(pairing.phone, regionCode) : { country: defaultCountry(regionCode), number: '' }));
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(null); // 'ask' | 'cancel'
  const [error, setError] = useState(null);
  const [hadCode, setHadCode] = useState(Boolean(pairing));
  const runningRef = useRef(false); // un doble toque no pide dos veces

  // El número del código queda escrito para pedir otro sin teclearlo
  const current = pairing?.phone;
  useEffect(() => {
    if (!current) return;
    setHadCode(true);
    setValue(parsePhone(current, regionCode));
  }, [current, regionCode]);

  const run = async (name, action) => {
    if (runningRef.current) return;
    runningRef.current = true;
    setBusy(name);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(name === 'cancel' ? getErrorMessage(e, 'No se pudo cancelar el código. Inténtalo de nuevo.') : problemOf(e));
    }
    await refresh();
    runningRef.current = false;
    setBusy(null);
  };
  const ask = (number) => run('ask', () => requestPairingCode(number));
  const cancel = () =>
    run('cancel', async () => {
      await cancelPairingCode();
      setHadCode(false);
    });

  const numberProblem = phoneError(value);
  const submit = (event) => {
    event.preventDefault();
    setSubmitted(true);
    if (!numberProblem) ask(composePhone(value));
  };
  const alert = error && (
    <Alert severity="error" sx={{ mt: 2 }}>
      {error}
    </Alert>
  );

  return (
    <Stack spacing={2.5} sx={{ mt: 2.5, maxWidth: 480 }}>
      {pairing ? (
        <Box>
          <CodeCard key={pairing.code} pairing={pairing} />
          {alert}
          <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 1.5, flexWrap: 'wrap' }}>
            <Button variant="outlined" loading={busy === 'ask'} disabled={Boolean(busy)} onClick={() => ask(pairing.phone)} sx={TOUCH}>
              Pedir otro código
            </Button>
            <Button color="inherit" loading={busy === 'cancel'} disabled={Boolean(busy)} onClick={cancel} sx={TOUCH}>
              Cancelar código
            </Button>
          </Stack>
        </Box>
      ) : (
        <Box component="form" noValidate onSubmit={submit}>
          {hadCode && (
            <Typography variant="body2" role="status" sx={{ mb: 2, fontWeight: 700, color: 'warning.main' }}>
              El código ya no sirve: venció o se canceló. Pide otro.
            </Typography>
          )}
          <PhoneField
            fullWidth
            value={value}
            onChange={setValue}
            disabled={Boolean(busy)}
            countryLabel="País del teléfono que envía"
            error={submitted && Boolean(numberProblem)}
            helperText={(submitted && numberProblem) || 'El número del WhatsApp que enviará los mensajes.'}
          />
          {alert}
          <Button type="submit" variant="contained" loading={busy === 'ask'} sx={{ mt: 1.5, ...TOUCH }}>
            Pedir código
          </Button>
        </Box>
      )}
      <Steps steps={CODE_STEPS} />
    </Stack>
  );
}
