import { samePhone } from '@/utils/format';

/**
 * "Se vira (Ambos bandos)" (Readme v3 §3.2): el mismo teléfono aparece apostando a los dos lados.
 * Recibe jugadas con `phone` y `side` (filas del formulario u operaciones calculadas) y devuelve un
 * arreglo de booleanos alineado con la lista.
 */
export function viradoFlags(items) {
  return items.map((item, index) =>
    items.some((other, j) => j !== index && other.side !== item.side && samePhone(item.phone, other.phone)),
  );
}

export const VIRADO_LABEL = 'Se vira (Ambos bandos)';
