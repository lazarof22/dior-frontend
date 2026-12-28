import { useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import HelpRounded from '@mui/icons-material/HelpRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import GlassCard from '@/components/common/GlassCard';
import { SideDot } from '@/components/common/SideSelector';
import AssetDonut from './AssetDonut';
import { useBank } from '@/context/BankContext';
import useRoundsVolume from '@/hooks/useRoundsVolume';
import { BANK_RATE, CURRENCIES, DEFAULT_CURRENCY } from '@/config/app';
import { colors } from '@/theme/palette';
import { formatMoney } from '@/utils/format';

const DAY = 86_400_000;
const PERIODS = [
  { value: 'ALL', label: 'Todo' },
  { value: 'TODAY', label: 'Hoy' },
  { value: '7D', label: '7 días' },
  { value: '30D', label: '30 días' },
];

const sinceFor = (period) => {
  if (period === 'TODAY') {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  if (period === '7D') return Date.now() - 7 * DAY;
  if (period === '30D') return Date.now() - 30 * DAY;
  return 0;
};

const sum = (list, key) => list.reduce((acc, item) => acc + (Number(item[key]) || 0), 0);

const checkPill = {
  m: 0,
  pr: 1.25,
  pl: 0.25,
  borderRadius: 999,
  backgroundColor: alpha('#FFFFFF', 0.045),
  border: `1px solid ${alpha('#FFFFFF', 0.05)}`,
  // Checkbox compacto para que los tres filtros quepan en una sola fila (como en el diseño)
  '& .MuiCheckbox-root': { p: 0.625 },
  '& .MuiFormControlLabel-label': { fontSize: '0.8125rem', fontWeight: 600 },
};

const FILTERS = [
  { key: 'AZUL', label: 'Azul', paint: 'azul' },
  { key: 'BLANCO', label: 'Blanco', paint: 'blanco' },
  { key: 'VOIDED', label: 'Anuladas', paint: 'hatch' },
];

/**
 * "Total Asset" de la imagen → "Total Banco":
 *  - arriba, el banco acumulado (5 %) con las DOS cifras, USD y CUP, tal como las informa el backend
 *    (nunca se suman entre sí);
 *  - abajo, el volumen apostado de la región por color ganador, separado por moneda: el selector
 *    USD | CUP elige qué moneda se dibuja y el gráfico no mezcla ni muestra CUP con "$".
 */
export default function TotalAssetCard({ region, reloadKey = 0 }) {
  const { balances, loading: bankLoading } = useBank();
  const [period, setPeriod] = useState('ALL');
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);
  const [visible, setVisible] = useState({ AZUL: true, BLANCO: true, VOIDED: true });

  const volume = useRoundsVolume({ region: region.code, currency, reloadKey });

  const stats = useMemo(() => {
    const since = sinceFor(period);
    const inPeriod = (list) => list.filter((r) => new Date(r.date).getTime() >= since);
    const active = inPeriod(volume.active);
    const voided = inPeriod(volume.voided);
    const wonBy = (side) => active.filter((r) => r.winner === side);
    return {
      rounds: active.length + voided.length,
      volume: { AZUL: sum(wonBy('AZUL'), 'totalBet'), BLANCO: sum(wonBy('BLANCO'), 'totalBet'), VOIDED: sum(voided, 'totalBet') },
    };
  }, [volume.active, volume.voided, period]);

  const segments = FILTERS.filter((f) => visible[f.key]).map((f) => ({
    key: f.key,
    label: f.label,
    paint: f.paint,
    value: stats.volume[f.key],
  }));
  const shown = segments.reduce((acc, s) => acc + s.value, 0);
  const truncated =
    volume.activeTotal > volume.active.length || volume.voidedTotal > volume.voided.length
      ? `Gráfico con las últimas ${volume.limit} rondas de cada tipo (hay ${volume.activeTotal} activas y ${volume.voidedTotal} anuladas).`
      : null;

  return (
    <GlassCard id="banco" elevation={0} sx={{ p: 3, scrollMarginTop: 24 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
          <Typography variant="h5" component="h3" noWrap>
            Total Banco
          </Typography>
          <Tooltip
            title={`Banco acumulado (${Math.round(BANK_RATE * 100)}%) de todas las rondas activas, en dólares y en pesos por separado. El gráfico reparte el volumen apostado de esta región según el color ganador.`}
          >
            <IconButton size="small" aria-label="Ayuda sobre el balance del banco" sx={{ color: 'text.secondary' }}>
              <HelpRounded fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
        <Chip
          size="small"
          label={`${Math.round(BANK_RATE * 100)}%`}
          sx={{ height: 26, fontWeight: 800, color: '#D8FFFC', backgroundColor: colors.emerald }}
        />
      </Stack>

      {/* Banco acumulado: una cifra por moneda, nunca sumadas */}
      <Box role="group" aria-label="Banco acumulado en USD y CUP" sx={{ mt: 2 }}>
        {CURRENCIES.map((code) => (
          <Stack key={code} direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', gap: 1 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.06em' }}>
              {code}
            </Typography>
            <Typography
              data-testid={`bank-card-${code}`}
              sx={{ fontSize: 24, fontWeight: 700, fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}
            >
              {bankLoading && !balances ? <Skeleton width={120} sx={{ display: 'inline-block' }} /> : balances ? formatMoney(balances[code] ?? 0, code) : '—'}
            </Typography>
          </Stack>
        ))}
      </Box>

      {/* Controles del gráfico: moneda y período */}
      <Stack direction="row" sx={{ mt: 2.5, alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={currency}
          onChange={(_, next) => next && setCurrency(next)}
          aria-label="Moneda del gráfico"
        >
          {CURRENCIES.map((code) => (
            <ToggleButton key={code} value={code} sx={{ px: 1.75, py: 0.4, fontSize: '0.75rem' }}>
              {code}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>

        <Select
          size="small"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          IconComponent={KeyboardArrowDownRounded}
          inputProps={{ 'aria-label': 'Período del gráfico' }}
          sx={{
            minWidth: 104,
            borderRadius: 999,
            fontWeight: 600,
            backgroundColor: alpha('#0F1B27', 0.9),
            '& .MuiOutlinedInput-notchedOutline': { borderColor: alpha('#FFFFFF', 0.1) },
          }}
        >
          {PERIODS.map((p) => (
            <MenuItem key={p.value} value={p.value}>
              {p.label}
            </MenuItem>
          ))}
        </Select>
      </Stack>

      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', mt: 2, mb: 2.25 }}>
        {FILTERS.map((f) => (
          <FormControlLabel
            key={f.key}
            sx={checkPill}
            control={
              <Checkbox
                size="small"
                checked={visible[f.key]}
                onChange={(e) => setVisible((v) => ({ ...v, [f.key]: e.target.checked }))}
              />
            }
            label={
              <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                {f.key !== 'VOIDED' && <SideDot side={f.key} size={8} />}
                {f.label}
              </Box>
            }
          />
        ))}
      </Stack>

      {volume.error ? (
        <Alert severity="warning">No se pudo cargar el gráfico: {volume.error}</Alert>
      ) : volume.loading ? (
        <Skeleton variant="rounded" height={170} sx={{ borderRadius: '22px' }} />
      ) : (
        <AssetDonut
          segments={segments}
          centerTop={formatMoney(shown, currency)}
          centerBottom={`${stats.rounds} ${stats.rounds === 1 ? 'ronda' : 'rondas'} en total`}
        />
      )}

      <Typography variant="caption" sx={{ display: 'block', mt: 1.25, color: 'text.secondary' }}>
        Volumen apostado en {currency} · {region.label}
        {truncated ? ` · ${truncated}` : ''}
      </Typography>
    </GlassCard>
  );
}
