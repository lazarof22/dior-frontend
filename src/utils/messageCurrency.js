/**
 * Moneda en que se le escribe a cada apostador. Solo cambia el texto del mensaje: las cuentas siguen en la
 * moneda de la ronda. Se elige para quien apostó en dólares; a los demás se les escribe en la de la ronda.
 */

/** Los apostadores de la agenda con algún monto en dólares, una vez cada uno: [{ id, name }]. */
export function dollarBettors(request) {
  const people = new Map();
  for (const { bettorId, name, currency } of request?.bettors ?? []) {
    if (bettorId && currency !== 'CUP' && !people.has(bettorId)) people.set(bettorId, { id: bettorId, name });
  }
  return [...people.values()];
}

/** En qué moneda va hoy el mensaje de un apostador en una petición ya armada. */
export const currencyOf = (request, id) =>
  request.bettors.find((bettor) => bettor.bettorId === id && bettor.messageCurrency)?.messageCurrency ?? request.currency;

/** La petición con lo elegido en `choices` ({ [bettorId]: 'USD' | 'CUP' }) y, solo si hace falta, el cambio. */
export function withMessageCurrency(request, choices, rate) {
  const asked = new Set(dollarBettors(request).map((person) => person.id));
  const bettors = request.bettors.map((bettor) => {
    const chosen = asked.has(bettor.bettorId) ? choices[bettor.bettorId] : undefined;
    return { ...bettor, messageCurrency: chosen && chosen !== request.currency ? chosen : null };
  });
  const { exchangeRate, ...rest } = request;
  if (request.currency === 'CUP') return { ...rest, ...(exchangeRate == null ? {} : { exchangeRate }), bettors };
  // En una ronda en dólares el cambio solo sirve para escribir en pesos: sin uso, el backend lo rechaza
  return { ...rest, ...(bettors.some((bettor) => bettor.messageCurrency) ? { exchangeRate: rate } : {}), bettors };
}

/** Lo que ya se eligió en una pelea guardada: { choices, rate }. */
export function choicesOf(round) {
  const inDollars = round.operations.filter((op) => op.bettorId && op.rawCurrency !== 'CUP');
  return {
    choices: Object.fromEntries(inDollars.map((op) => [op.bettorId, op.messageCurrency ?? round.currency])),
    rate: round.exchangeRate,
  };
}
