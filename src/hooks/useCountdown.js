import { useEffect, useState } from 'react';

/** Cuenta regresiva hasta `targetTs` (ms). Se actualiza cada segundo. */
export default function useCountdown(targetTs) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const diff = Math.max(0, targetTs - now);
  const total = Math.floor(diff / 1000);
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
    finished: diff === 0,
  };
}

/** { days, hours, minutes, seconds } → "00:02:26:48" (d:h:m:s, como en la imagen) */
export const formatCountdown = ({ days, hours, minutes, seconds }) =>
  [days, hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
