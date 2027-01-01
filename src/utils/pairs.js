import { BANK_RATE } from '@/config/app';

/** Lo que dicen las pantallas de las apuestas enfrentadas de una pelea. */
export const PAIR_RULE = `El ganador cobra lo suyo y gana el ${Math.round((1 - BANK_RATE) * 100)}% de lo que apostó su contrario.`;

/** Contra quién va cada jugada: Map(id → la otra de su pareja). Las guardadas antes (`pair` null) no tienen. */
export function opponentsOf(operations) {
  const pairs = new Map();
  for (const op of operations) {
    if (op.pair != null) pairs.set(op.pair, [...(pairs.get(op.pair) ?? []), op]);
  }
  return new Map([...pairs.values()].filter((own) => own.length === 2).flatMap(([a, b]) => [[a.id, b], [b.id, a]]));
}
