import { useState } from 'react';
import { dollarBettors, withMessageCurrency } from '@/utils/messageCurrency';

/**
 * Recuerda en qué moneda va el mensaje de cada apostador y pregunta lo que falte.
 *  - `prepare(request)`: antes de calcular; pregunta una vez por quienes apostaron en dólares.
 *  - `choose(request, person, currency)`: cambia la de una persona.
 *  - `editRate(request)`: cambia el cambio de una ronda en dólares.
 * Las tres resuelven con la petición lista, o con null si se canceló la pregunta.
 *  - `question` va en `MessageCurrencyDialog`.
 */
export default function useMessageCurrency(initial) {
  const [choices, setChoices] = useState(initial?.choices ?? {});
  const [rate, setRate] = useState(initial?.rate ?? null);
  const [question, setQuestion] = useState(null);

  const ask = (options) =>
    new Promise((resolve) => {
      const close = (answer) => {
        setQuestion(null);
        resolve(answer);
      };
      setQuestion({ ...options, onAnswer: close, onCancel: () => close(null) });
    });

  const apply = (request, people, answer) => {
    if (!answer) return null;
    const next = { ...choices, ...Object.fromEntries(people.map((person) => [person.id, answer.currency])) };
    const known = answer.rate ?? rate;
    setChoices(next);
    setRate(known);
    return withMessageCurrency(request, next, known);
  };

  const prepare = async (request) => {
    const people = dollarBettors(request);
    const known = request.exchangeRate ?? rate;
    const unasked = people.filter((person) => !choices[person.id]);
    if (unasked.length > 0) return apply(request, unasked, await ask({ people: unasked, rate: known }));

    // La ronda pudo pasar a dólares y quedarse sin el cambio que alguien necesita
    const inOther = people.filter((person) => choices[person.id] !== request.currency);
    if (known == null && inOther.length > 0) return apply(request, inOther, await ask({ people: inOther, currency: 'CUP' }));
    return apply(request, [], { rate: known });
  };

  const choose = async (request, person, currency) => {
    const known = request.exchangeRate ?? rate;
    const missing = currency !== request.currency && known == null;
    return apply(request, [person], missing ? await ask({ people: [person], currency }) : { currency, rate: known });
  };

  const editRate = async (request) => apply(request, [], await ask({ people: [], currency: 'CUP', rate: request.exchangeRate, editing: true }));

  const reset = () => {
    setChoices({});
    setRate(null);
  };

  return { prepare, choose, editRate, reset, question };
}
