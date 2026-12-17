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
import ResultsPreview from './ResultsPreview';
import { distributeRound } from '@/api/rounds.api';
import { getErrorMessage } from '@/api/axiosClient';

/**
 * Diálogo "+ Crear Apuesta": paso 1 = CreateRoundPanel (formulario + cálculo),
 * paso 2 = ResultsPreview (previsualización + mensajes de WhatsApp + foto + Distribuir).
 *
 * Al distribuir con éxito llama a `onDistributed({ response, calculation })`;
 * el padre cierra el diálogo y refresca banco e historial.
 */
export default function CreateRoundDialog({ open, onClose, region, initialSide = 'AZUL', onDistributed }) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));

  const [result, setResult] = useState(null); // { calculation, request }
  const [distributing, setDistributing] = useState(false);
  const [error, setError] = useState(null);
  const resultsRef = useRef(null);

  const handleClose = () => {
    if (!distributing) onClose();
  };

  const handleCalculated = (next) => {
    setResult(next);
    setError(null);
    // Espera a que el Collapse monte la lista y lleva la vista hasta ella
    setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 280);
  };

  const handleDistribute = async (photo) => {
    if (!result) return;
    setDistributing(true);
    setError(null);
    try {
      const response = await distributeRound({
        ...result.request,
        calculationId: result.calculation.calculationId,
        photo,
      });
      await onDistributed?.({ response, calculation: result.calculation });
    } catch (e) {
      setError(getErrorMessage(e, 'No se pudo distribuir la ronda. Inténtalo de nuevo.'));
    } finally {
      setDistributing(false);
    }
  };

  // Al terminar la animación de cierre, el diálogo vuelve a su estado inicial (formulario limpio)
  const resetAfterClose = () => {
    setResult(null);
    setError(null);
    setDistributing(false);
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
            Crear Apuesta
          </Typography>
        </Box>
        <IconButton aria-label="Cerrar" onClick={handleClose} disabled={distributing} edge="end">
          <CloseRounded />
        </IconButton>
      </DialogTitle>

      <Stepper activeStep={result ? 1 : 0} sx={{ px: 3, pb: 1.5 }}>
        <Step>
          <StepLabel>Apostadores</StepLabel>
        </Step>
        <Step>
          <StepLabel>Resultados y distribución</StepLabel>
        </Step>
      </Stepper>

      <DialogContent sx={{ pt: 2 }}>
        <CreateRoundPanel
          region={region}
          initialSide={initialSide}
          disabled={distributing}
          onCalculated={handleCalculated}
          onChange={() => result && setResult(null)} // si editan el formulario, el cálculo anterior queda obsoleto
        />

        <Collapse in={Boolean(result)} timeout={400} unmountOnExit>
          <Box ref={resultsRef} sx={{ pt: 3, scrollMarginTop: 16 }}>
            {result && (
              <ResultsPreview
                calculation={result.calculation}
                region={region}
                distributing={distributing}
                error={error}
                onDistribute={handleDistribute}
              />
            )}
          </Box>
        </Collapse>
      </DialogContent>
    </Dialog>
  );
}
