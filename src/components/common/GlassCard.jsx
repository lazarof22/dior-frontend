import Paper from '@mui/material/Paper';
import { alpha, styled } from '@mui/material/styles';

/**
 * Tarjeta de "vidrio" oscuro: la base visual de todos los paneles de la imagen
 * (sidebar, evento, tarjetas de la derecha, tabla). Úsala con elevation={0}.
 */
const GlassCard = styled(Paper, { name: 'DiorGlassCard' })(({ theme }) => ({
  position: 'relative',
  overflow: 'hidden',
  borderRadius: 28,
  backgroundColor: theme.palette.background.paper,
  backgroundImage: `linear-gradient(180deg, ${alpha('#FFFFFF', 0.055)} 0%, ${alpha('#FFFFFF', 0.015)} 100%)`,
  border: `1px solid ${theme.palette.glass.border}`,
  backdropFilter: theme.palette.glass.blur,
  boxShadow: `0 28px 60px -28px rgba(0,0,0,0.7), inset 0 1px 0 ${alpha('#FFFFFF', 0.06)}`,
}));

export default GlassCard;
