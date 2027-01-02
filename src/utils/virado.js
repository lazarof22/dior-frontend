import { nameKey } from '@/utils/bettorName';
import { samePhone } from '@/utils/format';

/**
 * "Se vira (Ambos bandos)" (Readme v3 §3.2): la misma persona aparece apostando a los dos lados. Es la misma si
 * coinciden el teléfono y el nombre: dos que comparten teléfono no se juntan.
 * Recibe jugadas con `name`, `phone` y `side` (filas del formulario u operaciones calculadas) y devuelve un
 * arreglo de booleanos alineado con la lista.
 */
export function viradoFlags(items) {
  const person = (a, b) => samePhone(a.phone, b.phone) && nameKey(a.name) === nameKey(b.name);
  return items.map((item, index) => items.some((other, j) => j !== index && other.side !== item.side && person(item, other)));
}

export const VIRADO_LABEL = 'Se vira (Ambos bandos)';
