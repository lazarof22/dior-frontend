import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import AddCircleRounded from '@mui/icons-material/AddCircleRounded';
import ArrowOutwardRounded from '@mui/icons-material/ArrowOutwardRounded';
import GlassCard from '@/components/common/GlassCard';
import { CURRENCIES } from '@/config/app';
import { colors } from '@/theme/palette';
import { formatMoney } from '@/utils/format';

/** Botón "Nueva pelea": abre el diálogo para pegar la lista o cargar las apuestas. */
export function NewFightButton({ onClick, sx }) {
  return (
    <Button
      fullWidth
      variant="contained"
      color="primary"
      size="large"
      onClick={onClick}
      endIcon={<ArrowOutwardRounded sx={{ fontSize: '20px !important' }} />}
      sx={{ height: 52, px: 2.5, justifyContent: 'space-between', backgroundColor: colors.aqua, '&:hover': { backgroundColor: '#6CFFF0' }, ...sx }}
    >
      Nueva pelea
    </Button>
  );
}

/**
 * Tarjeta derecha de la imagen: "Monto Total Movido" y el botón "Nueva pelea".
 * `moved` = { USD, CUP } viene del resumen del banco (GET /api/bank/summary): siempre las dos cifras,
 * nunca sumadas entre sí.
 */
export default function BetSummaryCard({ region, moved, loading, onNewFight }) {
  return (
    <GlassCard
      elevation={0}
      sx={{
        borderRadius: '32px',
        backgroundImage: [
          `radial-gradient(120% 62% at 50% 112%, ${alpha(colors.mint, 0.55)} 0%, transparent 64%)`,
          `linear-gradient(180deg, ${colors.surface} 0%, #07171C 46%, #0A3A38 100%)`,
        ].join(', '),
      }}
    >

      <Box sx={{ p: 3, pt: 3 }}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
            <AddCircleRounded sx={{ color: '#FFFFFF' }} />
            <Typography noWrap sx={{ fontSize: 14, fontWeight: 600 }}>
              {region.label}
            </Typography>
          </Stack>

        </Stack>

        <Typography variant="h5" component="p" sx={{ lineHeight: 1.3 }}>
          Monto Total Movido
        </Typography>
        {loading && !moved ? (
          <Typography variant="h5" component="p" aria-live="polite" sx={{ fontVariantNumeric: 'tabular-nums' }}>
            <Skeleton width={170} sx={{ display: 'inline-block' }} />
          </Typography>
        ) : (
          CURRENCIES.map((code) => (
            <Typography key={code} variant="h5" component="p" aria-live="polite" sx={{ fontVariantNumeric: 'tabular-nums' }}>
              {moved ? formatMoney(moved[code] ?? 0, code) : '—'}
            </Typography>
          ))
        )}
        <Typography variant="caption" sx={{ display: 'block', mt: 0.5, color: 'text.secondary' }}>
          Todas las regiones · USD y CUP por separado
        </Typography>

        <NewFightButton onClick={onNewFight} sx={{ mt: 3, display: { xs: 'none', lg: 'inline-flex' } }} />
      </Box>
    </GlassCard>
  );
}
