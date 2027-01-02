import { nameKey } from '@/utils/bettorName';
import { round2, samePhone } from '@/utils/format';
import { opponentsOf } from '@/utils/pairs';

/** Lo que gana (positivo) o pierde (negativo) con esas jugadas, en la moneda de la pelea. */
const netOf = (operations) => round2(operations.reduce((total, op) => total + (op.won ? op.net : -op.loss), 0));

/**
 * Una persona por renglón: cada mensaje que se va a mandar, con su resultado, y al final quienes tienen un teléfono
 * que no sirve (sin mensaje).
 * → [{ id, name, against: [contrarios], net, virado, exempt, message | null }]
 */
export default function personRows(messages, operations) {
  const used = new Set();
  const opponents = opponentsOf(operations);
  const against = (own) => [...new Set(own.map((op) => opponents.get(op.id)?.name).filter(Boolean))];
  const take = (belongs) => {
    const own = operations.filter((op) => !used.has(op) && op.sendable !== false && belongs(op));
    own.forEach((op) => used.add(op));
    return own;
  };

  const told = messages.map((message) => {
    const names = new Set(message.names.map(nameKey));
    const named = (op) => names.has(nameKey(op.name));
    let own = take((op) => named(op) && samePhone(op.phone, message.phone));
    if (own.length === 0) own = take(named);
    return { id: message.key, name: message.names.join(', ') || message.phone, against: against(own), net: netOf(own), virado: own.some((op) => op.virado), exempt: own.some((op) => op.commissionExempt), message };
  });

  const unreachable = new Map();
  for (const op of operations.filter((item) => item.sendable === false)) {
    const person = op.bettorId ?? `${op.name} ${op.phone}`;
    unreachable.set(person, [...(unreachable.get(person) ?? []), op]);
  }

  return [
    ...told,
    ...[...unreachable].map(([person, own]) => ({ id: String(person), name: own[0].name, against: against(own), net: netOf(own), virado: own.some((op) => op.virado), exempt: own.some((op) => op.commissionExempt), message: null })),
  ];
}
