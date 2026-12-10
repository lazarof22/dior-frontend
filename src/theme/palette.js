/**
 * Paleta DIOR — extraída de la imagen aprobada por el cliente.
 *
 * Cada color fue muestreado directamente de los píxeles del diseño
 * (botones, fondos, píldoras de estado, gráfico). Se exportan dos cosas:
 *
 *  - `colors`  → tokens crudos, con el elemento de la imagen de donde salen.
 *  - `palette` → objeto listo para `createTheme({ palette })` de Material UI.
 */
export const colors = {
  // ── Acento (verde menta) ──────────────────────────────────────────────
  mint: '#22E5B9', // botón "Deposit"                → primary.main
  aqua: '#31F9E7', // botón "Apostar Arriba"         → primary.light
  mintSoft: '#6EEDD1', // chips flotantes del gráfico, indicador de tabs
  mintText: '#5FFBEE', // texto de la píldora "Completed"
  emerald: '#019371', // chip "LEST"                  → primary.dark
  emeraldDeep: '#01493E', // fondo de la píldora "Completed"
  green: '#15EF8E', // badge "new" y check            → success.main
  chartLight: '#3FFBBB', // arco claro del gráfico
  chartDark: '#04CF8A', // arco oscuro del gráfico

  // ── Fondos ────────────────────────────────────────────────────────────
  bg: '#020F15', // fondo de la app
  surface: '#08161D', // tarjetas
  surfaceRaised: '#0D2B2F', // cabecera de tabla, chips, inputs enfocados
  surfaceRow: '#0B1D22', // filas de tabla
  glowTeal: '#014640', // resplandor superior izquierdo
  sidebarTop: '#073435', // degradado de la barra lateral (arriba)
  sidebarMid: '#011B20', // (centro)
  sidebarBottom: '#020C12', // (abajo)

  // ── Texto ─────────────────────────────────────────────────────────────
  textPrimary: '#F4F8F7',
  textSecondary: '#AFC0C0',
  textDisabled: '#6B7E80',

  // ── Semánticos ────────────────────────────────────────────────────────
  red: '#FD2D65', // texto "Buy" / errores         → error.main
  redSoft: '#FF7B96', // texto de la píldora "Cancelled"
  redDeep: '#38091A', // fondo de la píldora "Cancelled"
  amber: '#FFB547', // advertencias (no aparece en la imagen, armoniza con el resto)

  // ── Lados de la apuesta (definidos en el Readme) ──────────────────────
  blue: '#2563EB', // Azul
  white: '#FFFFFF', // Blanco
};

/** Objeto `palette` de Material UI (modo oscuro). */
export const palette = {
  mode: 'dark',

  primary: {
    main: colors.mint,
    light: colors.aqua,
    dark: colors.emerald,
    contrastText: '#021310',
  },
  secondary: {
    main: '#B8C7CC',
    light: '#DEEDE3',
    dark: '#39726F', // "Apostar Abajo" sobre el resplandor
    contrastText: '#021310',
  },
  success: {
    main: colors.green,
    light: colors.mintText,
    dark: colors.emeraldDeep,
    contrastText: '#002911',
  },
  error: {
    main: colors.red,
    light: colors.redSoft,
    dark: colors.redDeep,
    contrastText: '#FFFFFF',
  },
  warning: {
    main: colors.amber,
    light: '#FFD08A',
    dark: '#B97A12',
    contrastText: '#241600',
  },
  info: {
    main: colors.blue,
    light: '#6FA2FF',
    dark: '#1D4ED8',
    contrastText: '#FFFFFF',
  },

  grey: {
    50: '#F4F8F7',
    100: '#DEEDE3',
    200: '#BFCBD1',
    300: '#AFC0C0',
    400: '#8A949C',
    500: '#6B7E80',
    600: '#485059',
    700: '#2D3D49',
    800: '#0D2B2F',
    900: '#08161D',
  },

  background: {
    default: colors.bg,
    paper: colors.surface,
  },
  text: {
    primary: colors.textPrimary,
    secondary: colors.textSecondary,
    disabled: colors.textDisabled,
  },
  divider: 'rgba(255,255,255,0.08)',
  action: {
    active: '#DEEDE3',
    hover: 'rgba(34,229,185,0.08)',
    selected: 'rgba(34,229,185,0.16)',
    focus: 'rgba(34,229,185,0.22)',
    disabled: 'rgba(255,255,255,0.32)',
    disabledBackground: 'rgba(255,255,255,0.08)',
  },

  // ── Extensiones propias (accesibles como theme.palette.glass, etc.) ───
  glass: {
    bg: 'rgba(255,255,255,0.045)',
    bgStrong: 'rgba(255,255,255,0.08)',
    border: 'rgba(255,255,255,0.09)',
    blur: 'blur(18px)',
  },
  sides: {
    AZUL: { main: colors.blue, light: '#6FA2FF', contrastText: '#FFFFFF' },
    BLANCO: { main: colors.white, light: '#E6EFEC', contrastText: '#0A0A0A' },
  },
  status: {
    completed: { bg: colors.emeraldDeep, text: colors.mintText },
    cancelled: { bg: colors.redDeep, text: colors.redSoft },
  },
};

export default palette;
