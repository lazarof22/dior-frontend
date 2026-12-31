import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

/** Un teléfono acostado: pasa de `sm`, pero no tiene alto para la vista de computadora. */
const LANDSCAPE = '(max-width:1000px) and (max-height:500px)';

/** true en la vista del teléfono: por debajo de `sm`, o acostado. Se sabe desde el primer pintado. */
export default function usePhone() {
  return useMediaQuery(`${useTheme().breakpoints.down('sm')}, ${LANDSCAPE}`, { noSsr: true });
}
