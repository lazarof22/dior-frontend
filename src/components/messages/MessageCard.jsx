import { useId } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import EditRounded from '@mui/icons-material/EditRounded';
import SampleBubble from './SampleBubble';
import { colors } from '@/theme/palette';

/** Un mensaje tal como llega: cuándo se manda, su burbuja de ejemplo y «Cambiar». `selected`: el que se edita al lado. */
export default function MessageCard({ message, caption, failed, selected, disabled, onEdit }) {
  const titleId = useId();
  return (
    <Box
      component="section"
      aria-labelledby={titleId}
      sx={{
        p: 1.75,
        borderRadius: '20px',
        backgroundColor: alpha('#FFFFFF', 0.035),
        border: `1px solid ${selected ? colors.mint : alpha('#FFFFFF', 0.09)}`,
        boxShadow: selected ? `0 0 0 1px ${colors.mint}` : 'none',
      }}
    >
      <Typography id={titleId} variant="h6" component="h2">
        {message.title}
      </Typography>
      <Typography variant="body2" sx={{ mb: 1.25, color: 'text.secondary' }}>
        {message.when}
      </Typography>
      <SampleBubble caption={caption} fallback={failed ? 'Sin ejemplo por ahora.' : undefined} />
      <Button
        fullWidth
        variant="outlined"
        color="inherit"
        disabled={disabled}
        startIcon={<EditRounded />}
        aria-label={`Cambiar: ${message.title}`}
        aria-pressed={selected}
        onClick={onEdit}
        sx={{ mt: 1.25, minHeight: 44, borderColor: alpha(colors.mint, 0.5) }}
      >
        Cambiar
      </Button>
    </Box>
  );
}
