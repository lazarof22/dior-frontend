import { alpha, createTheme, responsiveFontSizes } from '@mui/material/styles';
import { colors, palette } from './palette';

/**
 * Tema Material UI de DIOR (modo oscuro, verde menta sobre negro-azulado).
 * Reproduce la interfaz aprobada: tarjetas de vidrio, botones en píldora,
 * tabs con subrayado, tabla con píldoras de estado, menús translúcidos.
 */

const fontSans =
  '"Inter Variable", "Inter", system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
// Serif editorial para el logotipo DIOR (Readme §1)
const fontSerif =
  '"Playfair Display Variable", "Playfair Display", "Didot", "Bodoni MT", Georgia, serif';

const focusRing = `0 0 0 4px ${alpha(colors.mint, 0.14)}`;
const hairline = alpha('#FFFFFF', 0.12);

let diorTheme = createTheme({
  palette,
  shape: { borderRadius: 16 },

  typography: {
    fontFamily: fontSans,
    fontFamilySerif: fontSerif, // propiedad propia: theme.typography.fontFamilySerif
    h1: { fontWeight: 800, fontSize: '3rem', letterSpacing: '-0.03em', lineHeight: 1.1 },
    h2: { fontWeight: 800, fontSize: '2.5rem', letterSpacing: '-0.03em', lineHeight: 1.1 },
    h3: { fontWeight: 800, fontSize: '2.5rem', letterSpacing: '-0.03em', lineHeight: 1.1 },
    h4: { fontWeight: 700, fontSize: '2rem', letterSpacing: '-0.02em', lineHeight: 1.2 },
    h5: { fontWeight: 700, fontSize: '1.5rem', letterSpacing: '-0.015em', lineHeight: 1.25 },
    h6: { fontWeight: 700, fontSize: '1.125rem', letterSpacing: '-0.01em', lineHeight: 1.3 },
    subtitle1: { fontWeight: 600, fontSize: '1rem', lineHeight: 1.4 },
    subtitle2: { fontWeight: 600, fontSize: '0.875rem', lineHeight: 1.4 },
    body1: { fontSize: '0.95rem', lineHeight: 1.55 },
    body2: { fontSize: '0.875rem', lineHeight: 1.5 },
    caption: { fontSize: '0.75rem', lineHeight: 1.4 },
    overline: { fontWeight: 700, fontSize: '0.6875rem', letterSpacing: '0.08em', lineHeight: 1.4 },
    button: { textTransform: 'none', fontWeight: 700, letterSpacing: 0 },
  },

  components: {
    /* ───────────── Base global ───────────── */
    MuiCssBaseline: {
      styleOverrides: {
        html: { colorScheme: 'dark', scrollBehavior: 'smooth' },
        body: {
          minHeight: '100vh',
          backgroundColor: colors.bg,
          // Resplandores verdes de la imagen: arriba-izquierda e izquierda-centro
          backgroundImage: [
            `radial-gradient(1200px 760px at 20% -6%, ${alpha('#00A58E', 0.62)} 0%, transparent 62%)`,
            `radial-gradient(760px 640px at 8% 52%, ${alpha(colors.glowTeal, 0.85)} 0%, transparent 66%)`,
            `radial-gradient(1000px 520px at 42% 112%, ${alpha('#006E66', 0.5)} 0%, transparent 66%)`,
          ].join(', '),
          backgroundRepeat: 'no-repeat',
          backgroundAttachment: 'fixed',
        },
        '*': { scrollbarWidth: 'thin', scrollbarColor: `${alpha('#FFFFFF', 0.22)} transparent` },
        '::selection': { background: alpha(colors.mint, 0.35) },
        'input[type=number]': { MozAppearance: 'textfield' },
        'input[type=number]::-webkit-outer-spin-button, input[type=number]::-webkit-inner-spin-button': {
          WebkitAppearance: 'none',
          margin: 0,
        },
      },
    },

    MuiPaper: {
      styleOverrides: { root: { backgroundImage: 'none' } },
    },

    /* ───────────── Botones ───────────── */
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 999,
          textTransform: 'none',
          fontWeight: 700,
          letterSpacing: 0,
          padding: '9px 22px',
          transition: 'background-color .2s ease, box-shadow .2s ease, transform .2s ease, border-color .2s ease',
        },
      },
      variants: [
        { props: { size: 'large' }, style: { padding: '13px 28px', fontSize: '1rem' } },
        { props: { size: 'small' }, style: { padding: '6px 16px', fontSize: '0.8125rem' } },
        // Principal: menta sólido (botón "Deposit" / "Apostar Arriba")
        {
          props: { variant: 'contained', color: 'primary' },
          style: {
            backgroundColor: colors.mint,
            color: '#021310',
            boxShadow: `0 10px 28px -10px ${alpha(colors.mint, 0.65)}`,
            '&:hover': {
              backgroundColor: colors.aqua,
              boxShadow: `0 14px 34px -10px ${alpha(colors.aqua, 0.75)}`,
              transform: 'translateY(-1px)',
            },
          },
        },
        // Secundario: gris translúcido (botón "Apostar Abajo")
        {
          props: { variant: 'contained', color: 'secondary' },
          style: {
            backgroundColor: alpha('#B8C7CC', 0.2),
            color: '#FFFFFF',
            backdropFilter: 'blur(10px)',
            '&:hover': { backgroundColor: alpha('#B8C7CC', 0.32), transform: 'translateY(-1px)' },
          },
        },
        {
          props: { variant: 'contained', color: 'error' },
          style: { boxShadow: `0 10px 28px -10px ${alpha(colors.red, 0.6)}` },
        },
        // Contorno: píldora oscura con borde menta (botón "View All")
        {
          props: { variant: 'outlined', color: 'primary' },
          style: {
            color: '#FFFFFF',
            borderColor: alpha(colors.mint, 0.35),
            backgroundColor: alpha('#002C2C', 0.7),
            '&:hover': { borderColor: colors.mint, backgroundColor: alpha(colors.mint, 0.12) },
          },
        },
        {
          props: { variant: 'text' },
          style: { color: colors.textSecondary, '&:hover': { backgroundColor: alpha('#FFFFFF', 0.06), color: '#FFFFFF' } },
        },
        {
          props: { variant: 'contained' },
          style: {
            '&.Mui-disabled': {
              backgroundColor: alpha('#FFFFFF', 0.08),
              color: alpha('#FFFFFF', 0.35),
              boxShadow: 'none',
            },
          },
        },
      ],
    },
    MuiIconButton: {
      styleOverrides: {
        root: { '&:hover': { backgroundColor: alpha('#FFFFFF', 0.08) } },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 700,
          gap: 8,
          color: colors.textSecondary,
          borderColor: hairline,
          '&:hover': { backgroundColor: alpha('#FFFFFF', 0.07) },
          '&.Mui-selected': {
            color: '#FFFFFF',
            backgroundColor: alpha(colors.mint, 0.16),
            '&:hover': { backgroundColor: alpha(colors.mint, 0.24) },
          },
        },
      },
    },

    /* ───────────── Formularios ───────────── */
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 14,
          backgroundColor: alpha('#FFFFFF', 0.04),
          transition: 'box-shadow .2s ease, background-color .2s ease',
          '& .MuiOutlinedInput-notchedOutline': { borderColor: hairline },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: alpha('#FFFFFF', 0.28) },
          '&.Mui-focused': { backgroundColor: alpha(colors.mint, 0.05), boxShadow: focusRing },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: colors.mint, borderWidth: 1 },
          '&.Mui-error.Mui-focused': { boxShadow: `0 0 0 4px ${alpha(colors.red, 0.14)}` },
        },
        input: {
          '&:-webkit-autofill': {
            WebkitBoxShadow: `0 0 0 100px ${colors.surfaceRaised} inset`,
            WebkitTextFillColor: colors.textPrimary,
            caretColor: colors.textPrimary,
            borderRadius: 'inherit',
          },
          '&::placeholder': { color: colors.textDisabled, opacity: 1 },
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: { color: colors.textSecondary, '&.Mui-focused': { color: colors.mint } },
      },
    },
    MuiSelect: {
      styleOverrides: { icon: { color: colors.textSecondary } },
    },
    MuiCheckbox: {
      styleOverrides: {
        root: {
          color: alpha('#FFFFFF', 0.4),
          borderRadius: 8,
          '&.Mui-checked': { color: colors.mint },
        },
      },
    },
    MuiFormControlLabel: {
      styleOverrides: { label: { fontSize: '0.875rem', fontWeight: 500 } },
    },

    /* ───────────── Navegación ───────────── */
    MuiTabs: {
      styleOverrides: {
        root: { minHeight: 44 },
        indicator: { height: 3, borderRadius: 3, backgroundColor: colors.mintSoft },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 700,
          fontSize: '1rem',
          minHeight: 44,
          color: colors.textSecondary,
          '&.Mui-selected': { color: '#FFFFFF' },
        },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderRadius: 14,
          '&:hover': { backgroundColor: alpha('#FFFFFF', 0.05) },
          '&.Mui-selected': {
            backgroundColor: alpha('#FFFFFF', 0.06),
            '&:hover': { backgroundColor: alpha('#FFFFFF', 0.08) },
          },
        },
      },
    },
    MuiListItemIcon: {
      styleOverrides: { root: { minWidth: 40, color: '#BFCBD1' } },
    },

    /* ───────────── Superposiciones ───────────── */
    MuiBackdrop: {
      styleOverrides: {
        root: {
          backgroundColor: alpha('#00070B', 0.72),
          backdropFilter: 'blur(6px)',
          '&.MuiBackdrop-invisible': { backgroundColor: 'transparent', backdropFilter: 'none' },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          backgroundColor: alpha('#07151B', 0.94),
          backgroundImage: `linear-gradient(180deg, ${alpha('#FFFFFF', 0.05)}, ${alpha('#FFFFFF', 0.012)})`,
          backdropFilter: 'blur(24px)',
          border: `1px solid ${alpha('#FFFFFF', 0.1)}`,
          borderRadius: 28,
          boxShadow: '0 40px 100px -20px rgba(0,0,0,0.8)',
          '&.MuiDialog-paperFullScreen': { borderRadius: 0, border: 0 },
        },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: { backgroundColor: 'transparent', backgroundImage: 'none', border: 0, boxShadow: 'none' },
      },
    },
    MuiPopover: {
      styleOverrides: {
        paper: {
          backgroundColor: alpha('#08161D', 0.94),
          backgroundImage: 'none',
          backdropFilter: 'blur(20px)',
          border: `1px solid ${alpha('#FFFFFF', 0.1)}`,
          borderRadius: 16,
          boxShadow: '0 24px 60px -12px rgba(0,0,0,0.7)',
        },
      },
    },
    MuiMenu: {
      styleOverrides: { list: { padding: 6 } },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          fontSize: '0.9rem',
          '&.Mui-selected': {
            backgroundColor: alpha(colors.mint, 0.14),
            '&:hover': { backgroundColor: alpha(colors.mint, 0.22) },
          },
        },
      },
    },
    MuiTooltip: {
      defaultProps: { arrow: true },
      styleOverrides: {
        tooltip: {
          backgroundColor: colors.surfaceRaised,
          border: `1px solid ${alpha('#FFFFFF', 0.1)}`,
          borderRadius: 10,
          padding: '8px 12px',
          fontSize: '0.75rem',
          fontWeight: 500,
        },
        arrow: { color: colors.surfaceRaised },
      },
    },

    /* ───────────── Datos ───────────── */
    MuiTableCell: {
      styleOverrides: {
        root: { borderBottom: 'none', padding: '14px 16px' },
        head: { color: colors.textSecondary, fontWeight: 600, fontSize: '0.8125rem', backgroundColor: 'transparent' },
      },
    },
    MuiTablePagination: {
      styleOverrides: { root: { color: colors.textSecondary, borderBottom: 'none' } },
    },
    MuiChip: {
      styleOverrides: { root: { borderRadius: 999, fontWeight: 600 } },
    },
    MuiAvatar: {
      styleOverrides: { root: { fontWeight: 800 } },
    },
    MuiDivider: {
      styleOverrides: { root: { borderColor: alpha('#FFFFFF', 0.08) } },
    },
    MuiSkeleton: {
      defaultProps: { animation: 'wave' },
      styleOverrides: { root: { backgroundColor: alpha('#FFFFFF', 0.07) } },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: { borderRadius: 999, height: 6, backgroundColor: alpha('#FFFFFF', 0.08) },
        bar: { borderRadius: 999 },
      },
    },
    MuiAlert: {
      styleOverrides: { root: { borderRadius: 14, alignItems: 'center' } },
    },

    /* ───────────── Stepper del diálogo de apuesta ───────────── */
    MuiStepIcon: {
      styleOverrides: {
        root: {
          color: alpha('#FFFFFF', 0.14),
          '&.Mui-active': { color: colors.mint },
          '&.Mui-completed': { color: colors.mint },
        },
        text: { fill: '#021310', fontWeight: 800 },
      },
    },
    MuiStepLabel: {
      styleOverrides: {
        label: {
          color: colors.textSecondary,
          fontWeight: 600,
          '&.Mui-active': { color: '#FFFFFF', fontWeight: 700 },
          '&.Mui-completed': { color: '#FFFFFF' },
        },
      },
    },
    MuiStepConnector: {
      styleOverrides: { line: { borderColor: alpha('#FFFFFF', 0.12) } },
    },
  },
});

// Escala los títulos (h1–h6) automáticamente en pantallas pequeñas
diorTheme = responsiveFontSizes(diorTheme, { factor: 2.2 });

export default diorTheme;
