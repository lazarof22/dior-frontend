import { createPortal } from 'react-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { SideDot } from '@/components/common/SideSelector';
import { colors } from '@/theme/palette';
import { SHORT, TOUCH } from './phoneStyles';

/** Pie fijo del teléfono: se pinta en `node`, fuera de lo que se desplaza. */
export default function PhoneFooter({ node, children }) {
  if (!node) return null;
  return createPortal(
    <Box
      data-testid="phone-footer"
      sx={{
        px: 2,
        pt: 1.25,
        pb: 'max(14px, env(safe-area-inset-bottom))',
        backgroundColor: '#0E1A20',
        borderTop: `1px solid ${alpha(colors.mint, 0.22)}`,
        [SHORT]: {
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          columnGap: 2,
          pt: 0.75,
          pb: 'max(6px, env(safe-area-inset-bottom))',
          '& > *': { flex: '1 1 0', mb: 0 },
          '& > [role="status"]': { flexBasis: '100%', mb: 0.25 },
          '& > .MuiButton-root': { minHeight: 44 },
        },
      }}
    >
      {children}
    </Box>,
    node,
  );
}

/** El ganador, siempre a la vista, con su botón para cambiarlo. */
export function WinnerBar({ form, onChange }) {
  const { winner, winnerName, busy } = form;
  return (
    <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', mb: 1 }}>
      <Typography sx={{ flex: 1, minWidth: 0, fontWeight: 700, overflowWrap: 'anywhere', color: winner ? undefined : 'warning.main' }}>
        {winner && <SideDot side={winner} size={12} sx={{ mr: 1.25, ml: 0.5 }} />}
        {winner ? `Ganó ${winnerName(winner)}` : 'Falta elegir quién ganó'}
      </Typography>
      <Button variant="outlined" color="primary" onClick={onChange} disabled={busy} sx={{ ...TOUCH, flexShrink: 0 }}>
        {winner ? 'Cambiar' : 'Elegir'}
      </Button>
    </Stack>
  );
}
