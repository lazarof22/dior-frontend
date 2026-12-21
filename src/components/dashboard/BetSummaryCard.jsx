import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import AddCircleRounded from '@mui/icons-material/AddCircleRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import ArrowOutwardRounded from '@mui/icons-material/ArrowOutwardRounded';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import DiorLogo from '@/components/common/DiorLogo';
import GlassCard from '@/components/common/GlassCard';
import { CURRENCIES } from '@/config/app';
import { colors } from '@/theme/palette';
import { formatMoney } from '@/utils/format';

/**
 * Tarjeta derecha de la imagen: logotipo, "Monto Total Movido" y los dos botones de apuesta.
 * Los botones abren el diálogo "Crear Apuesta" con el primer apostador ya en ese lado.
 * `moved` = { USD, CUP } viene del resumen del banco (GET /api/bank/summary): siempre las dos cifras,
 * nunca sumadas entre sí.
 */
export default function BetSummaryCard({ region, moved, loading, onBet }) {
  const [collapsed, setCollapsed] = useState(false);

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
      <Collapse in={!collapsed} timeout={350}>
        <Box sx={{ display: 'grid', placeItems: 'center', pt: 8, pb: 7 }}>
          <DiorLogo size="xl" />
        </Box>
      </Collapse>

      <Box sx={{ p: 3, pt: collapsed ? 3 : 1 }}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2.5 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
            <AddCircleRounded sx={{ color: '#FFFFFF' }} />
            <Typography noWrap sx={{ fontSize: 14, fontWeight: 600 }}>
              {region.label}
            </Typography>
          </Stack>

          <Tooltip title={collapsed ? 'Mostrar logotipo' : 'Ocultar logotipo'}>
            <ButtonBase
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Mostrar logotipo' : 'Ocultar logotipo'}
              aria-expanded={!collapsed}
              sx={{
                width: 46,
                height: 26,
                borderRadius: 13,
                color: '#04211C',
                backgroundColor: alpha(colors.mintSoft, 0.92),
                boxShadow: `0 0 18px ${alpha(colors.mint, 0.45)}`,
                transition: 'transform .15s ease, background-color .2s',
                '&:hover': { backgroundColor: colors.mintSoft, transform: 'scale(1.05)' },
              }}
            >
              {collapsed ? <AddRounded sx={{ fontSize: 20 }} /> : <RemoveRounded sx={{ fontSize: 20 }} />}
            </ButtonBase>
          </Tooltip>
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
