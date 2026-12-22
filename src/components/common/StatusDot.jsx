import Box from '@mui/material/Box';
import { alpha } from '@mui/material/styles';

/** Punto de estado con halo. Con `label` se anuncia; sin él es decorativo (el texto va al lado). */
export default function StatusDot({ color, size = 10, label }) {
  return (
    <Box
      component="span"
      title={label}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      sx={{ flexShrink: 0, width: size, height: size, borderRadius: '50%', backgroundColor: color, boxShadow: `0 0 0 3px ${alpha(color, 0.22)}` }}
    />
  );
}
