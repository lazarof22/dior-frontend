import RoundForm from '@/components/rounds/RoundForm';
import useAgenda from '@/hooks/useAgenda';
import { previewRound } from '@/api/rounds.api';
import { getErrorMessage } from '@/api/axiosClient';

/**
 * Paso 1 de "Nueva pelea" (POST /api/rounds/preview): pegar la lista o cargar las apuestas a mano, y el botón
 * "Realizar Cálculos". El formulario es el mismo que usa "Editar ronda" (`RoundForm`).
 *
 * `prepare(request)` completa la petición antes de calcular (null = se canceló).
 * `onCalculated({ calculation, fightNumber, messages, request })` entrega el resultado al diálogo.
 * `onChange()` avisa que el formulario cambió → los resultados anteriores quedan obsoletos.
 */
export default function CreateRoundPanel({ region, disabled = false, prepare = async (request) => request, onCalculated, onChange }) {
  const agenda = useAgenda();
  return (
    <RoundForm
      region={region}
      agenda={agenda}
      withList
      disabled={disabled}
      onChange={onChange}
      describeError={(error) => getErrorMessage(error, 'No se pudo calcular la pelea.')}
      onSubmit={async (typed) => {
        const request = await prepare(typed);
        if (!request) return;
        const result = await previewRound(request);
        onCalculated?.({ ...result, request });
      }}
    />
  );
}
