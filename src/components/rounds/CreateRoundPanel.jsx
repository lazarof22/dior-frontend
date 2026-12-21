import RoundForm from '@/components/rounds/RoundForm';
import { calculateRound } from '@/api/rounds.api';
import { getErrorMessage } from '@/api/axiosClient';

/**
 * Paso 1 de "Crear apuesta" (Readme §3.4 · POST /api/rounds/calculate): el editor de rondas con el
 * botón "Realizar Cálculos". El formulario es el mismo que usa "Editar ronda" (`RoundForm`).
 *
 * `onCalculated({ calculation, request })` entrega el resultado al diálogo.
 * `onChange()` avisa que el formulario cambió → los resultados anteriores quedan obsoletos.
 */
export default function CreateRoundPanel({ region, initialSide = 'AZUL', disabled = false, onCalculated, onChange }) {
  return (
    <RoundForm
      region={region}
      initialSide={initialSide}
      disabled={disabled}
      onChange={onChange}
      describeError={(error) => getErrorMessage(error, 'No se pudo calcular la ronda.')}
      onSubmit={async (request) => {
        const calculation = await calculateRound(request);
        onCalculated?.({ calculation, request });
      }}
    />
  );
}
