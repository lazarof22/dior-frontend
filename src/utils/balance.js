import { colors } from '@/theme/palette';
import { formatMoney, formatSigned } from './format';

/** Color de lo que alguien va ganando (verde) o perdiendo (rojo). */
export const netColor = (value) => (value > 0 ? colors.green : value < 0 ? colors.redSoft : colors.textSecondary);

/** "+$55.00", "-$40.00" o "$0.00", con el signo solo si va arriba o abajo. */
export const formatNet = (value, currency) => (value === 0 ? formatMoney(0, currency) : formatSigned(value, value > 0 ? '+' : '-', currency));
