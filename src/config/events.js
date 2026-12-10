import { SIDE_KEYS } from '@/utils/regions';

/**
 * Evento destacado de cada región (tarjeta grande "Eventos Activos").
 *
 * ⚠️ Contenido de DEMOSTRACIÓN: el Readme no define un endpoint para eventos,
 * así que esta tarjeta es presentacional. Cuando exista un endpoint, reemplaza
 * este objeto por una llamada a la API desde DashboardPage.
 *
 * La cuenta regresiva arranca en 00:02:26:48 (d:h:m:s), igual que en la imagen.
 */
const DEMO_START_IN_MS = ((2 * 60 + 26) * 60 + 48) * 1000;
const bootTime = Date.now();

export const ACTIVE_EVENTS = {
  CUBA: {
    title: 'Cuba',
    competitors: [
      { name: 'El Rayo de Matanzas', side: SIDE_KEYS[0] },
      { name: 'El Trueno de Camagüey', side: SIDE_KEYS[1] },
    ],
    startsAt: bootTime + DEMO_START_IN_MS,
  },
  RD: {
    title: 'República Dominicana',
    competitors: [
      { name: 'La Centella de Santiago', side: SIDE_KEYS[0] },
      { name: 'El Gallo de La Vega', side: SIDE_KEYS[1] },
    ],
    startsAt: bootTime + DEMO_START_IN_MS + 38 * 60 * 1000,
  },
};
