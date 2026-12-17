import { useMemo, useState } from 'react';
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
import { CURRENCIES, DEFAULT_CURRENCY } from '@/config/app';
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

/**
 * "Total Asset" de la imagen → Balance del Banco de la región:
 * ganancia del 5 % en el período elegido y reparto del volumen apostado por ganador.
 * Las rondas en CUP y en USD no se suman: si hay de las dos, aparece un selector de moneda.
 */
export default function TotalAssetCard({ rows, region, loading }) {
  const [period, setPeriod] = useState('ALL');
  const [visible, setVisible] = useState({ AZUL: true, BLANCO: true, CANCELLED: true });
  const [picked, setPicked] = useState(null);

  const currencies = useMemo(() => CURRENCIES.filter((code) => rows.some((r) => r.currency === code)), [rows]);
  const currency = currencies.includes(picked)
    ? picked
    : currencies.length === 0 || currencies.includes(DEFAULT_CURRENCY)
      ? DEFAULT_CURRENCY
      : currencies[0];

  const stats = useMemo(() => {
    const since = sinceFor(period);
    const inPeriod = rows.filter((r) => r.currency === currency && new Date(r.date).getTime() >= since);
    const completed = inPeriod.filter((r) => r.status === 'COMPLETED');
    const cancelled = inPeriod.filter((r) => r.status === 'CANCELLED');
    const wonBy = (side) => completed.filter((r) => r.winner === side);
    return {
      rounds: inPeriod.length,
      bank: sum(completed, 'bankProfit'),
      volume: { AZUL: sum(wonBy('AZUL'), 'totalBet'), BLANCO: sum(wonBy('BLANCO'), 'totalBet'), CANCELLED: sum(cancelled, 'totalBet') },
    };
  }, [rows, period, currency]);

  // Etiquetas cortas (Azul / Blanco): el color ya identifica el lado en ambas regiones
  const filters = [
    { key: 'AZUL', label: 'Azul', paint: 'azul' },
    { key: 'BLANCO', label: 'Blanco', paint: 'blanco' },
    { key: 'CANCELLED', label: 'Canceladas', paint: 'hatch' },
  ];

  const segments = filters
    .filter((f) => visible[f.key])
    .map((f) => ({ key: f.key, label: f.label, paint: f.paint, value: stats.volume[f.key] }));
  const shown = segments.reduce((acc, s) => acc + s.value, 0);

  return (
    <GlassCard id="banco" elevation={0} sx={{ p: 3, scrollMarginTop: 24 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
          <Typography variant="h5" component="h3" noWrap>
            Total Banco
          </Typography>
          <Tooltip title="Suma del 5% retenido en las rondas liquidadas de esta región durante el período elegido.">
            <IconButton size="small" aria-label="Ayuda sobre el balance del banco" sx={{ color: 'text.secondary' }}>
              <HelpRounded fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>

        <Select
          size="small"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          IconComponent={KeyboardArrowDownRounded}
          inputProps={{ 'aria-label': 'Período del balance' }}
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

      <Stack direction="row" spacing={1.5} sx={{ mt: 2, alignItems: 'center' }}>
        <Typography sx={{ fontSize: 24, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
          {loading ? <Skeleton width={120} sx={{ display: 'inline-block' }} /> : formatMoney(stats.bank, currency)}
        </Typography>
        <Chip
          size="small"
          label="5%"
          sx={{ height: 26, fontWeight: 800, color: '#D8FFFC', backgroundColor: colors.emerald }}
        />
        {currencies.length > 1 && (
          <ToggleButtonGroup
            exclusive
            size="small"
            value={currency}
            onChange={(_, next) => next && setPicked(next)}
            aria-label="Moneda del balance"
            sx={{ ml: 'auto !important' }}
          >
            {currencies.map((code) => (
              <ToggleButton key={code} value={code} sx={{ px: 1.5, py: 0.25, fontSize: '0.75rem' }}>
                {code}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        )}
      </Stack>

      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', mt: 2, mb: 2.25 }}>
        {filters.map((f) => (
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
                {f.key !== 'CANCELLED' && <SideDot side={f.key} size={8} />}
                {f.label}
              </Box>
            }
          />
        ))}
      </Stack>

      {loading ? (
        <Skeleton variant="rounded" height={170} sx={{ borderRadius: '22px' }} />
      ) : (
        <AssetDonut
          segments={segments}
          centerTop={formatMoney(shown, currency)}
          centerBottom={`${stats.rounds} ${stats.rounds === 1 ? 'ronda' : 'rondas'} en total`}
        />
      )}
    </GlassCard>
  );
}
