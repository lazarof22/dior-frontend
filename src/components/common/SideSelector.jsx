import Box from '@mui/material/Box';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { alpha } from '@mui/material/styles';
import { colors } from '@/theme/palette';
import { SIDE_KEYS } from '@/utils/regions';

/** Punto de color del lado: Azul (#2563EB) o Blanco (#FFFFFF). */
export function SideDot({ side, size = 10, className, sx }) {
  const color = side === 'AZUL' ? colors.blue : colors.white;
  return (
    <Box
      component="span"
      className={className}
      sx={[
        {
          display: 'inline-block',
          flexShrink: 0,
          width: size,
          height: size,
          borderRadius: '50%',
          backgroundColor: color,
          boxShadow: `0 0 0 3px ${alpha(color, 0.25)}`,
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    />
  );
}

const selectedStyles = (side) => {
  const { bg, fg } = side === 'AZUL' ? { bg: colors.blue, fg: '#FFFFFF' } : { bg: colors.white, fg: '#0A0A0A' };
  return {
    '&.Mui-selected, &.Mui-selected:hover': { backgroundColor: bg, color: fg },
    '&.Mui-selected .side-dot': { display: 'none' },
  };
};

/**
 * Selector de lado (Readme §3.3).
 * La orientación sale de la región: horizontal en República Dominicana
 * (Azul | Blanco) y vertical en Cuba (Azul Arriba / Blanco Abajo).
 */
export default function SideSelector({
  value,
  onChange,
  region,
  orientation,
  size = 'small',
  fullWidth = false,
  disabled = false,
  sx,
}) {
  return (
    <ToggleButtonGroup
      exclusive
      value={value}
      onChange={(_, next) => next && onChange(next)}
      orientation={orientation ?? region.layout}
      size={size}
      fullWidth={fullWidth}
      disabled={disabled}
      aria-label="Lado apostado"
      sx={sx}
    >
      {SIDE_KEYS.map((side) => (
        <ToggleButton
          key={side}
          value={side}
          aria-label={region.sideLabels[side]}
          sx={{ px: 1.75, py: 0.75, whiteSpace: 'nowrap', ...selectedStyles(side) }}
        >
          <SideDot side={side} size={8} className="side-dot" />
          {region.sideLabels[side]}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
