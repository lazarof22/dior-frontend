import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

/** true por debajo de `sm`: la vista del teléfono. Se sabe desde el primer pintado. */
export default function usePhone() {
  return useMediaQuery(useTheme().breakpoints.down('sm'), { noSsr: true });
}
