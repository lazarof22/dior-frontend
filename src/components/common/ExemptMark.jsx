import Box from '@mui/material/Box';
import { alpha } from '@mui/material/styles';
import { colors } from '@/theme/palette';

/** Marca junto al nombre de quien cobra el 100 % cuando gana. En línea (`span`): cabe también dentro de un texto. */
export default function ExemptMark({ sx }) {
  return (
    <Box
      component="span"
      title="Gana el 100%: no se le quita el 5%"
      sx={[
        {
          display: 'inline-block',
          flexShrink: 0,
          px: 0.75,
          borderRadius: 999,
          fontSize: 11.5,
          fontWeight: 800,
          lineHeight: 1.6,
          whiteSpace: 'nowrap',
          verticalAlign: 'middle',
          color: colors.mintText,
          border: `1px solid ${alpha(colors.mint, 0.55)}`,
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      Sin 5%
    </Box>
  );
}
