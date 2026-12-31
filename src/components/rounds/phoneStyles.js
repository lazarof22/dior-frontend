import { colors } from '@/theme/palette';

/** Medidas de la vista del teléfono: todo lo que se toca mide 44 px o más. */
export const TOUCH = { minHeight: 44 };
/** El teléfono acostado: poco alto, así que la cabecera y el pie se achican. */
export const SHORT = '@media (max-height:500px)';
export const MAIN_BUTTON = { minHeight: 54, fontSize: '1.05rem', lineHeight: 1.25 };
/** Acción secundaria escrita como enlace: en menta, para que se vea (la variante de texto del tema es gris). */
export const LINK_BUTTON = { minHeight: 44, color: colors.mintText, '&:hover': { color: colors.mintText } };
/** El foco va al título del paso para los lectores de pantalla; un título no se opera: sin recuadro. */
const NO_RING = { '&:focus, &:focus-visible': { outline: 'none' } };
export const STEP_TITLE = NO_RING;
export const SECTION_TITLE = { fontSize: '1.0625rem', fontWeight: 700, lineHeight: 1.25, mb: 1.25, ...NO_RING };
/** Campos, listas y botones heredados del formulario de computadora, agrandados para el dedo. */
export const TOUCH_CONTROLS = {
  '& .MuiInputBase-root': { minHeight: 48 },
  '& .MuiInputBase-root .MuiSelect-select': { minHeight: 44, display: 'flex', alignItems: 'center' },
  '& .MuiToggleButton-root': { minHeight: 44, minWidth: 44 },
  '& .MuiIconButton-root': { width: 44, height: 44 },
  // Lugar para «Borrar» y «Ver la agenda», que miden lo mismo
  '& .MuiAutocomplete-root .MuiAutocomplete-inputRoot.MuiOutlinedInput-root': { pr: '97px' },
  '& .MuiAutocomplete-endAdornment': { top: '50%', transform: 'translateY(-50%)' },
  // En los más angostos, para que «Blanco Abajo» no toque el borde
  '@media (max-width:359px)': { '& .MuiToggleButtonGroup-root .MuiToggleButton-root': { px: 0.5, fontSize: 12, letterSpacing: 0 } },
  '& .MuiChip-clickable': { minHeight: 44, borderRadius: '22px' },
};
