/**
 * Configuración por región (Readme §3.3).
 *
 *  - República Dominicana → selector de lado HORIZONTAL:  Azul | Blanco
 *  - Cuba                 → selector de lado VERTICAL:    Azul Arriba / Blanco Abajo
 *
 * `code` es el valor que viaja al backend en el campo `region`.
 * Si tu API usa otros códigos, cámbialos aquí (un solo lugar).
 */
export const SIDE_KEYS = ['AZUL', 'BLANCO'];

export const REGIONS = {
  RD: {
    code: 'RD',
    label: 'República Dominicana',
    layout: 'horizontal',
    sideLabels: { AZUL: 'Azul', BLANCO: 'Blanco' },
    betLabels: { AZUL: 'Apostar Azul', BLANCO: 'Apostar Blanco' },
    country: 'DO', // con el que arranca el selector del teléfono
  },
  CUBA: {
    code: 'CUBA',
    label: 'Cuba',
    layout: 'vertical',
    sideLabels: { AZUL: 'Azul Arriba', BLANCO: 'Blanco Abajo' },
    betLabels: { AZUL: 'Apostar Arriba', BLANCO: 'Apostar Abajo' },
    country: 'CU',
  },
};

// Orden de las pestañas: Tab 1 = República Dominicana, Tab 2 = Cuba
export const REGION_LIST = [REGIONS.RD, REGIONS.CUBA];

// Región con la que abre el dashboard (la imagen aprobada muestra Cuba)
export const DEFAULT_REGION = 'CUBA';
