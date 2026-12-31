import InputAdornment from '@mui/material/InputAdornment';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { CURRENCIES } from '@/config/app';
import { formatRate } from '@/utils/format';
import { REGION_LIST } from '@/utils/regions';
import { fightNumberError } from './roundRows';

/** Los datos de la pelea que no son apuestas. `form` viene de `useRoundForm`. */
export default function FightFields({ form, onRegionChange }) {
  const { agenda, region, busy, fightNumber, changeFightNumber, currency, chooseCurrency, hasPesos, isCup, needsRate, rate, rateParsed, showRateError, changeRate, touch } = form;

  return (
    <>
      {/* Número de pelea, región (solo al editar), moneda y tipo de cambio */}
      <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
        {agenda && (
          <TextField
            label="Pelea n.º"
            size="small"
            placeholder="Automático"
            value={fightNumber}
            disabled={busy}
            onChange={(e) => changeFightNumber(e.target.value)}
            error={Boolean(fightNumberError(fightNumber))}
            helperText={fightNumberError(fightNumber)}
            sx={{ width: 130 }}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { inputMode: 'numeric', maxLength: 4, autoComplete: 'off' } }}
          />
        )}

        {onRegionChange && (
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minHeight: 40 }}>
            <Typography variant="overline" sx={{ color: 'text.secondary', lineHeight: 1 }}>
              Región
            </Typography>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={region.code}
              onChange={(_, next) => {
                if (!next || next === region.code) return;
                onRegionChange(next);
                touch();
              }}
              disabled={busy}
              aria-label="Región de la ronda"
            >
              {REGION_LIST.map((r) => (
                <ToggleButton key={r.code} value={r.code} sx={{ px: 2, py: 0.75 }}>
                  {r.code === 'RD' ? 'Rep. Dominicana' : r.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Stack>
        )}

        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minHeight: 40 }}>
          <Typography variant="overline" sx={{ color: 'text.secondary', lineHeight: 1 }}>
            Moneda
          </Typography>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={currency}
            onChange={(_, next) => chooseCurrency(next)}
            disabled={busy}
            aria-label="Moneda de la apuesta"
          >
            {CURRENCIES.map((code) => (
              // Con montos en pesos la ronda no puede volver a USD: esos montos cambiarían de valor
              <ToggleButton key={code} value={code} disabled={busy || (code === 'USD' && hasPesos)} sx={{ px: 2.25, py: 0.75 }}>
                {code}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Stack>

        {needsRate && (
          <TextField
            label="Cambio (CUP por 1 USD)"
            size="small"
            required
            value={rate}
            disabled={busy}
            onChange={(e) => changeRate(e.target.value)}
            error={showRateError}
            helperText={showRateError ? rateParsed.error : rateParsed.ok ? `1 USD = ${formatRate(rateParsed.value)} CUP` : 'Obligatorio con CUP'}
            sx={{ width: { xs: '100%', sm: 270 } }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <Typography component="span" sx={{ fontSize: 12.5, fontWeight: 800, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                      1 USD =
                    </Typography>
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <Typography component="span" sx={{ fontSize: 12.5, fontWeight: 700, color: 'text.secondary' }}>
                      CUP
                    </Typography>
                  </InputAdornment>
                ),
              },
              htmlInput: { inputMode: 'decimal', autoComplete: 'off' },
            }}
          />
        )}
      </Stack>

      {isCup && (
        <Typography variant="caption" role="status" sx={{ color: 'text.secondary' }}>
          {hasPesos
            ? `Los montos en CUP van en miles: 20 son 20,000 CUP. Hay montos en pesos: la ronda se liquida en CUP${needsRate ? ' y los montos en USD se convierten con el cambio' : ''}.`
            : 'Los montos en USD se convierten a CUP con el cambio. Si alguien apostó en pesos, elige CUP en su monto.'}
        </Typography>
      )}
    </>
  );
}
