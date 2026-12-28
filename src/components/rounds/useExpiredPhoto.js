import { useState } from 'react';
import { findRound } from '@/api/rounds.api';

const DAY = 86_400_000; // lo que dura una foto
const restored = new WeakMap(); // ronda en pantalla → cuándo se le volvió a subir la foto
let asked = 0;

/** La pantalla puede llevar abierta desde antes de que la foto venciera: con más de un día, se vuelve a mirar. */
async function hasExpired(round) {
  if (round.photoExpired) return true;
  if (!(Date.now() - Date.parse(round.date) >= DAY)) return false;
  try {
    return (await findRound(round.id))?.round.photoExpired === true;
  } catch {
    return false; // sin respuesta: el envío dirá lo que pasa
  }
}

/**
 * Antes de reenviar o corregir una pelea: si su foto venció, pide otra.
 *  - `ask(round)` resuelve true para seguir (ya subida, o sin foto) y false si se canceló.
 *  - `question` va en `ExpiredPhotoDialog`.
 */
export default function useExpiredPhoto() {
  const [question, setQuestion] = useState(null);

  const ask = async (round) => {
    if (restored.get(round) > Date.now() - DAY || !(await hasExpired(round))) return true;
    return new Promise((resolve) => {
      const answer = (proceed, uploaded = false) => {
        if (uploaded) restored.set(round, Date.now());
        setQuestion(null);
        resolve(proceed);
      };
      asked += 1;
      setQuestion({ key: asked, roundId: round.id, answer });
    });
  };

  return { ask, question };
}
