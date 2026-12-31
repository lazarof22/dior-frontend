import { useCallback, useEffect, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import RoundForm from '@/components/rounds/RoundForm';
import useAgenda from '@/hooks/useAgenda';
import { previewRound } from '@/api/rounds.api';
import { getErrorMessage } from '@/api/axiosClient';
import { abandonAttempt, clearDraft, mayBeSaved, readDraft, saveDraft } from '@/utils/fightDraft';

/**
 * Paso 1 de "Nueva pelea" (POST /api/rounds/preview): pegar la lista o cargar las apuestas a mano, y el botón
 * "Realizar Cálculos". El formulario es el mismo que usa "Editar ronda" (`RoundForm`).
 *
 * Lo cargado se guarda como borrador de la región: si se sale sin querer (Atrás, recargar, sesión vencida), al
 * volver a abrir sigue ahí, con un aviso.
 *
 * `prepare(request)` completa la petición antes de calcular (null = se canceló).
 * `onCalculated({ calculation, fightNumber, messages, request })` entrega el resultado al diálogo.
 * `onChange()` avisa que el formulario cambió → los resultados anteriores quedan obsoletos.
 * `onLoaded(boolean)` dice si hay algo cargado que se perdería al cerrar.
 * `onStartOver()` avisa que se descartó el borrador. `phone` (ver `PhoneRoundForm`) pide la vista del teléfono.
 */
export default function CreateRoundPanel({ region, disabled = false, prepare = async (request) => request, onCalculated, onChange, onLoaded, onStartOver, phone }) {
  const agenda = useAgenda();
  const [draft, setDraft] = useState(() => readDraft(region.code));
  const [version, setVersion] = useState(0); // cada una es un formulario nuevo

  const handleDraft = useCallback(
    (next) => {
      if (next) saveDraft(region.code, next);
      else clearDraft(region.code);
      onLoaded?.(Boolean(next));
    },
    [region.code, onLoaded],
  );

  const startOver = () => {
    abandonAttempt();
    setDraft(null);
    setVersion((n) => n + 1);
    onChange?.();
    onStartOver?.();
  };

  // Un cálculo que llega después de cerrar no debe aparecer sobre el formulario que se abra luego
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  return (
    <>
      {draft && (
        <Alert
          severity="info"
          variant="outlined"
          data-testid="draft-restored"
          sx={{ mb: 2.5, ...(phone && { '& .MuiAlert-action .MuiButton-root': { minHeight: 44 } }) }}
          action={
            <Button color="inherit" size="small" onClick={startOver} disabled={disabled}>
              Empezar de cero
            </Button>
          }
        >
          Recuperamos la pelea que estabas cargando.{' '}
          {mayBeSaved()
            ? 'El último envío quedó sin respuesta: puede que ya esté guardada. Búscala en el historial o distribúyela otra vez; no se guarda dos veces.'
            : 'Todavía no se guardó.'}
        </Alert>
      )}
      <RoundForm
        key={version}
        region={region}
        phone={phone}
        agenda={agenda}
        withList
        disabled={disabled}
        draft={draft}
        onDraft={handleDraft}
        onChange={onChange}
        describeError={(error) => getErrorMessage(error, 'No se pudo calcular la pelea.')}
        onSubmit={async (typed, list) => {
          const request = await prepare(typed);
          if (!request) return;
          const result = await previewRound(request);
          if (mounted.current) onCalculated?.({ ...result, request }, list);
        }}
      />
    </>
  );
}
