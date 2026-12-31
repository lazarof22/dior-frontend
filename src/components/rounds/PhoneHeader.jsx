import Box from '@mui/material/Box';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { colors } from '@/theme/palette';
import { SHORT } from './phoneStyles';

const STEPS = [
  { id: 'list', label: 'Lista' },
  { id: 'review', label: 'Revisar' },
  { id: 'send', label: 'Enviar' },
];

/**
 * Cabecera del teléfono: volver o cerrar, el título y los pasos (los de «Nueva pelea», salvo que se den otros).
 * Sin `step` (ya distribuida) solo se cierra.
 */
export default function PhoneHeader({ titleId, title, titleComponent = 'h2', subtitle, step, steps = STEPS, closeLabel = 'Cerrar', disabled, onBack, onClose, sx }) {
  const at = steps.findIndex((item) => item.id === step);
  const back = at > 0;

  return (
    // Su propio id: el del título del diálogo lo lleva el <h2>
    <DialogTitle id={`${titleId}-bar`} component="div" sx={[{ px: 2, pt: 1, pb: 1, borderBottom: `1px solid ${alpha('#FFFFFF', 0.12)}`, [SHORT]: { pt: 0.25, pb: 0.25 } }, sx]}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mx: -1 }}>
        <IconButton aria-label={back ? 'Volver al paso anterior' : closeLabel} onClick={back ? onBack : onClose} disabled={disabled} sx={{ width: 44, height: 44 }}>
          {back ? <ArrowBackRounded /> : <CloseRounded />}
        </IconButton>
        <Box sx={{ flex: 1, minWidth: 0, [SHORT]: { display: 'flex', alignItems: 'baseline', gap: 1.5 } }}>
          <Typography id={titleId} component={titleComponent} sx={{ fontSize: '1.1875rem', fontWeight: 700, lineHeight: 1.2 }}>
            {title}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}>
            {subtitle}
          </Typography>
        </Box>
      </Box>

      {at >= 0 && (
        <Box component="ol" aria-label="Pasos" sx={{ display: 'grid', gridTemplateColumns: `repeat(${steps.length}, 1fr)`, gap: 1, listStyle: 'none', p: 0, m: 0, mt: 0.75, [SHORT]: { mt: 0 } }}>
          {steps.map((item, index) => (
            <Box
              component="li"
              key={item.id}
              aria-current={index === at ? 'step' : undefined}
              sx={{
                pt: 0.5,
                fontSize: 13,
                fontWeight: index === at ? 700 : 500,
                color: index === at ? 'text.primary' : 'text.secondary',
                borderTop: `4px solid ${index === at ? colors.mint : index < at ? colors.emerald : alpha('#FFFFFF', 0.16)}`,
              }}
            >
              {index < at && <span aria-hidden="true">✓ </span>}
              {item.label}
            </Box>
          ))}
        </Box>
      )}
    </DialogTitle>
  );
}
