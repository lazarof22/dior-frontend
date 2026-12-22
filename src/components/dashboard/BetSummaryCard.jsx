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

/**
 * Tarjeta derecha de la imagen: "Monto Total Movido" y los dos botones de apuesta.
 * Los botones abren el diálogo "Crear Apuesta" con el primer apostador ya en ese lado.
 * `moved` = { USD, CUP } viene del resumen del banco (GET /api/bank/summary): siempre las dos cifras,
 * nunca sumadas entre sí.
 */
export default function BetSummaryCard({ region, moved, loading, onBet }) {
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
              {formatMoney(moved?.[code] ?? 0, code)}
            </Typography>
          ))
        )}
        <Typography variant="caption" sx={{ display: 'block', mt: 0.5, color: 'text.secondary' }}>
          Todas las regiones · USD y CUP por separado
        </Typography>

        <Stack direction="row" spacing={1.5} sx={{ mt: 3 }}>
          <Button
            fullWidth
            variant="contained"
            color="primary"
            size="large"
            onClick={() => onBet?.('AZUL')}
            endIcon={<ArrowOutwardRounded sx={{ fontSize: '20px !important' }} />}
            sx={{
              height: 52,
              pl: 2,
              pr: 1.5,
              justifyContent: 'space-between',
              whiteSpace: 'nowrap',
              fontSize: '0.875rem',
              backgroundColor: colors.aqua,
              '&:hover': { backgroundColor: '#6CFFF0' },
            }}
          >
            {region.betLabels.AZUL}
          </Button>
          <Button
            fullWidth
            variant="contained"
            color="secondary"
            size="large"
            onClick={() => onBet?.('BLANCO')}
            endIcon={
              <Box
                component="span"
                sx={{ display: 'grid', placeItems: 'center', width: 24, height: 24, borderRadius: '50%', backgroundColor: alpha('#FFFFFF', 0.2) }}
              >
                <ArrowOutwardRounded sx={{ fontSize: 15 }} />
              </Box>
            }
            sx={{ height: 52, pl: 2, pr: 1.5, justifyContent: 'space-between', whiteSpace: 'nowrap', fontSize: '0.875rem' }}
          >
            {region.betLabels.BLANCO}
          </Button>
        </Stack>
      </Box>
    </GlassCard>
  );
}
