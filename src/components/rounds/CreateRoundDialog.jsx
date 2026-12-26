import { useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Collapse from '@mui/material/Collapse';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Step from '@mui/material/Step';
import StepLabel from '@mui/material/StepLabel';
import Stepper from '@mui/material/Stepper';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import CloseRounded from '@mui/icons-material/CloseRounded';
import CreateRoundPanel from './CreateRoundPanel';
import { MessageCurrencyDialog, MessageCurrencyPicker } from './MessageCurrency';
import ResultsPreview from './ResultsPreview';
import { distributeRound, newIdempotencyKey, previewRound } from '@/api/rounds.api';
import { getErrorMessage, getErrorStatus, hasNoResponse } from '@/api/axiosClient';
import useMessageCurrency from '@/hooks/useMessageCurrency';

const NO_RESPONSE =
  'No se recibió respuesta del servidor. Revisa tu conexión y que el backend esté encendido. Si la ronda ya se había creado, no pasa nada: ' +
  'pulsa «Distribuir» otra vez y el backend reconocerá el reintento (no duplica la ronda ni repite los mensajes de WhatsApp).';

/**
 * Diálogo "Nueva pelea": paso 1 = CreateRoundPanel (lista pegada, formulario y cálculo),
 * paso 2 = ResultsPreview (previsualización + mensajes de WhatsApp + foto + Distribuir).
 *
 * Al distribuir con éxito llama a `onDistributed({ response, calculation })`;
 * el padre cierra el diálogo y refresca banco e historial.
 */
export default function CreateRoundDialog({ open, onClose, region, onDistributed }) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));

  const [result, setResult] = useState(null); // { calculation, fightNumber, messages, request }
  const [distributing, setDistributing] = useState(false);
  const [updating, setUpdating] = useState(false); // rehaciendo los textos con otra moneda
  const [error, setError] = useState(null);
  const messageCurrency = useMessageCurrency();
  const resultsRef = useRef(null);
  // Intento de distribución en curso: { signature, key }. Cada intento lleva su propia Idempotency-Key y
  // un reintento IDÉNTICO (mismos datos y misma foto) reutiliza la misma, para que el backend nunca cree
  // dos rondas si la primera respuesta se perdió.
  const attemptRef = useRef(null);

  const handleClose = () => {
    if (!distributing) onClose();
  };

  const showResults = () => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const handleCalculated = (next) => {
    if (result) showResults(); // recalcular sin cambios: la lista ya está desplegada
    setResult(next);
    setError(null);
  };

  /** Vuelve a pedir los textos con lo elegido; null = se canceló. */
  const refreshMessages = async (pending) => {
    const request = await pending;
    if (!request) return;
    setUpdating(true);
    setError(null);
    try {
      setResult({ ...(await previewRound(request)), request });
    } catch (e) {
      setError(getErrorMessage(e, 'No se pudieron actualizar los mensajes. Inténtalo de nuevo.'));
    } finally {
      setUpdating(false);
    }
  };

  const handleDistribute = async (photo) => {
    if (!result) return;
    setDistributing(true);
    setError(null);

    const signature = JSON.stringify([result.request, photo?.name, photo?.size, photo?.lastModified]);
    if (attemptRef.current?.signature !== signature) attemptRef.current = { signature, key: newIdempotencyKey() };

    try {
      const response = await distributeRound({ ...result.request, photo, idempotencyKey: attemptRef.current.key });
      attemptRef.current = null; // distribuida: el siguiente intento será otro y usará una clave nueva
      await onDistributed?.({ response, calculation: result.calculation });
    } catch (e) {
      // Si el servidor rechazó la petición (4xx) el intento terminó: el próximo lleva clave nueva. Si el
      // resultado es incierto (sin respuesta, tiempo agotado, 5xx), se conserva la clave para reintentar.
      const status = getErrorStatus(e);
      if (status >= 400 && status < 500) attemptRef.current = null;
      const message = getErrorMessage(e, 'No se pudo distribuir la ronda. Inténtalo de nuevo.');
      if (hasNoResponse(e)) setError(NO_RESPONSE);
      else if (status >= 500) setError(`${message} Puedes volver a pulsar «Distribuir»: reintentar no duplica la ronda.`);
      else setError(message);
    } finally {
      setDistributing(false);
    }
  };

  // Al terminar la animación de cierre, el diálogo vuelve a su estado inicial (formulario limpio)
  const resetAfterClose = () => {
    setResult(null);
    setError(null);
    setDistributing(false);
    messageCurrency.reset();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      fullScreen={fullScreen}
      fullWidth
      maxWidth="md"
      scroll="paper"
      aria-labelledby="create-round-title"
      slotProps={{ transition: { onExited: resetAfterClose } }}
    >
      <DialogTitle component="div" sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, pb: 1 }}>
        <Box>
          <Typography variant="overline" sx={{ display: 'block', color: 'primary.main' }}>
            {region.label}
          </Typography>
          <Typography id="create-round-title" variant="h5" component="h2">
            Nueva pelea
          </Typography>
        </Box>
        <IconButton aria-label="Cerrar" onClick={handleClose} disabled={distributing} edge="end">
          <CloseRounded />
        </IconButton>
      </DialogTitle>

      <Stepper activeStep={result ? 1 : 0} sx={{ px: 3, pb: 1.5 }}>
        <Step>
          <StepLabel>Apuestas</StepLabel>
        </Step>
        <Step>
          <StepLabel>Resultados y distribución</StepLabel>
        </Step>
      </Stepper>

      <DialogContent sx={{ pt: 2 }}>
        <CreateRoundPanel
          region={region}
          disabled={distributing || updating}
          prepare={messageCurrency.prepare}
          onCalculated={handleCalculated}
          onChange={() => result && setResult(null)} // si editan el formulario, el cálculo anterior queda obsoleto
        />

        {/* onEntered: mientras se despliega, el navegador descarta el desplazamiento */}
        <Collapse in={Boolean(result)} timeout={400} unmountOnExit onEntered={showResults}>
          <Box ref={resultsRef} sx={{ pt: 5.5, scrollMarginTop: '-20px' }}>
            {result && (
              <ResultsPreview
                calculation={result.calculation}
                fightNumber={result.fightNumber}
                messages={result.messages}
                region={region}
                distributing={distributing}
                error={error}
                updating={updating}
                messageCurrency={
                  <MessageCurrencyPicker
                    request={result.request}
                    disabled={distributing || updating}
                    onChoose={(person, currency) => refreshMessages(messageCurrency.choose(result.request, person, currency))}
                    onEditRate={() => refreshMessages(messageCurrency.editRate(result.request))}
                  />
                }
                onDistribute={handleDistribute}
              />
            )}
          </Box>
        </Collapse>
      </DialogContent>
      <MessageCurrencyDialog question={messageCurrency.question} />
    </Dialog>
  );
}
