import { useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import FormControl from '@mui/material/FormControl';
import FormHelperText from '@mui/material/FormHelperText';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import InputLabel from '@mui/material/InputLabel';
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import AddRounded from '@mui/icons-material/AddRounded';
import CalculateRounded from '@mui/icons-material/CalculateRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import PersonRounded from '@mui/icons-material/PersonRounded';
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded';
import WhatsApp from '@mui/icons-material/WhatsApp';
import SideSelector, { SideDot } from '@/components/common/SideSelector';
import { getErrorMessage } from '@/api/axiosClient';
import { CURRENCIES, DEFAULT_CURRENCY, MAX_ENTRIES } from '@/config/app';
import { amountInCup, parseAmount, parseRate, readLastRate, saveLastRate } from '@/utils/exchange';
import { formatMoney, formatRate, formatTyped } from '@/utils/format';
import { REGION_LIST, SIDE_KEYS } from '@/utils/regions';
import { VIRADO_LABEL, viradoFlags } from '@/utils/virado';

let rowSeq = 0;
const newRow = (side, data = {}) => ({ id: ++rowSeq, name: '', phone: '', amount: '', currency: DEFAULT_CURRENCY, side, ...data });
const opposite = (side) => (side === 'AZUL' ? 'BLANCO' : 'AZUL');

/**
 * Regla de teléfono del backend (`src/kernel/phone.ts`): solo se rechaza lo que no puede ser un
 * teléfono, es decir menos de 7 dígitos o un carácter de control. Todo lo demás se envía tal cual
 * y es el backend el que decide si el número resuelve a la región: si no resuelve, la jugada se
 * guarda igual y queda marcada como no enviable para corregirla después.
 */
const MIN_PHONE_DIGITS = 7;
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;

const isValidPhone = (value) => {
  const raw = String(value ?? '').trim();
  if (CONTROL_CHARS.test(raw)) return false;
  return raw.replace(/\D/g, '').length >= MIN_PHONE_DIGITS;
};

const validateRow = (row) => {
  const errors = {};
  if (row.name.trim().length < 2) errors.name = 'Escribe el nombre';
  if (!isValidPhone(row.phone)) errors.phone = 'WhatsApp inválido (7 dígitos como mínimo)';
  const amount = parseAmount(row.amount);
  if (!amount.ok) errors.amount = amount.error;
  return errors;
};

/** Moneda en la que se escribe el monto de una fila: va dentro del propio campo, delante de la cifra. */
function AmountCurrencySelect({ value, onChange, disabled, label }) {
  return (
    <InputAdornment position="start" sx={{ mr: 0.5 }}>
      <Select
        variant="standard"
        disableUnderline
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        SelectDisplayProps={{ 'aria-label': label }}
        sx={{
          fontSize: 12.5,
          fontWeight: 800,
          color: 'primary.main',
          '& .MuiSelect-select': { py: 0.25, '&:focus': { backgroundColor: 'transparent' } },
          '& .MuiSelect-select:focus-visible': { borderRadius: '6px', backgroundColor: 'action.focus' },
          '& .MuiSelect-icon': { fontSize: 18 },
        }}
      >
        {CURRENCIES.map((code) => (
          <MenuItem key={code} value={code}>
            {code}
          </MenuItem>
        ))}
      </Select>
    </InputAdornment>
  );
}

/**
 * Una fila del formulario dinámico: Nombre · Teléfono WhatsApp · Monto (con su moneda) · Lado apostado.
 * En una ronda en CUP, debajo de un monto en dólares aparece la conversión (≈ 25,010.00 CUP) como simple
 * ayuda visual: la cifra oficial la calcula el backend.
 * Si el mismo teléfono apuesta a los dos lados, la fila lleva la etiqueta "Se vira (Ambos bandos)".
 */
function BettorRow({ index, row, region, cup, virado, errors, showErrors, canRemove, disabled, onChange, onRemove }) {
  const err = (key) => (showErrors ? errors[key] : undefined);
  const conversion = cup != null ? `≈ ${formatMoney(cup, 'CUP')}` : undefined;

  return (
    <Box
      role="group"
      aria-label={`Apostador ${index + 1}`}
      sx={{
        display: 'grid',
        gap: 1.5,
        p: 2,
        alignItems: 'start',
        borderRadius: '20px',
        backgroundColor: alpha('#FFFFFF', 0.03),
        border: `1px solid ${alpha('#FFFFFF', 0.07)}`,
        gridTemplateColumns: {
          xs: '1fr',
          sm: 'repeat(2, minmax(0, 1fr))',
          // el monto lleva debajo la conversión a CUP: necesita algo más de ancho
          md: 'minmax(0,1.05fr) minmax(0,1.2fr) minmax(0,1.05fr) auto',
        },
      }}
    >
      <Typography
        variant="overline"
        sx={{ display: { md: 'none' }, gridColumn: '1 / -1', color: 'text.secondary', lineHeight: 1 }}
      >
        Apostador #{index + 1}
      </Typography>

      <TextField
        label="Nombre"
        size="small"
        value={row.name}
        disabled={disabled}
        onChange={(e) => onChange({ name: e.target.value })}
        error={Boolean(err('name'))}
        helperText={err('name')}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <PersonRounded fontSize="small" />
              </InputAdornment>
            ),
          },
          htmlInput: { maxLength: 60, autoComplete: 'off' },
        }}
      />

      <TextField
        label="Teléfono WhatsApp"
        size="small"
        type="tel"
        placeholder={region.phonePlaceholder}
        value={row.phone}
        disabled={disabled}
        onChange={(e) => onChange({ phone: e.target.value.replace(/[^\d+()\-\s]/g, '') })}
        error={Boolean(err('phone'))}
        helperText={err('phone')}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <WhatsApp fontSize="small" sx={{ color: 'success.main' }} />
              </InputAdornment>
            ),
          },
          htmlInput: { maxLength: 22, autoComplete: 'off' },
        }}
      />

      <TextField
        label="Monto"
        size="small"
        value={row.amount}
        disabled={disabled}
        onChange={(e) => onChange({ amount: e.target.value.replace(/[^\d.,]/g, '') })}
        error={Boolean(err('amount'))}
        helperText={err('amount') ?? conversion}
        slotProps={{
          input: {
            startAdornment: (
              <AmountCurrencySelect
                value={row.currency}
                disabled={disabled}
                label={`Moneda del monto del apostador ${index + 1}`}
                onChange={(currency) => onChange({ currency })}
              />
            ),
          },
          htmlInput: { inputMode: 'decimal', maxLength: 12, autoComplete: 'off' },
          formHelperText: { sx: { color: err('amount') ? undefined : 'success.light', fontWeight: err('amount') ? undefined : 600 } },
        }}
      />

      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: { xs: 'space-between', md: 'flex-end' } }}>
        <SideSelector value={row.side} onChange={(side) => onChange({ side })} region={region} disabled={disabled} />
        <Tooltip title={canRemove ? 'Quitar apostador' : 'Debe haber al menos un apostador'}>
          <span>
            <IconButton
              aria-label={`Quitar apostador ${index + 1}`}
              onClick={onRemove}
              disabled={disabled || !canRemove}
              sx={{ color: 'text.secondary', '&:hover': { color: 'error.main' } }}
            >
              <DeleteOutlineRounded />
            </IconButton>
          </span>
        </Tooltip>
      </Stack>

      {virado && (
        <Box sx={{ gridColumn: '1 / -1' }}>
          <Chip size="small" color="warning" variant="outlined" icon={<SwapHorizRounded />} label={VIRADO_LABEL} />
        </Box>
      )}
    </Box>
  );
}

/**
 * Editor de una ronda: moneda (USD | CUP), tipo de cambio (solo CUP), apostadores dinámicos, color
 * ganador y el botón que lanza el cálculo. Es el ÚNICO editor: lo usan "Crear apuesta" (calculate) y
 * "Editar ronda" (edit/preview), que solo cambian `initial`, el texto del botón y `onSubmit`.
 *
 *  - La ronda se liquida en una sola moneda, pero cada monto lleva la suya. Escribir un monto en pesos pasa
 *    la ronda a CUP (y no deja volver a USD mientras haya pesos: cambiarían de valor). El cambio (CUP por
 *    1 USD) se pide solo si queda algún monto en dólares; la conversión que se muestra es ayuda visual.
 *  - `onSubmit(request)` recibe { region, winner, currency, exchangeRate?, bettors } ya validado y puede
 *    lanzar un error: el formulario lo muestra con `describeError`.
 *  - `onChange()` avisa que el formulario cambió → los resultados anteriores quedan obsoletos.
 *  - `onRegionChange` (solo en edición) añade el selector de región.
 */
export default function RoundForm({
  region,
  onRegionChange,
  initial,
  initialSide = 'AZUL',
  disabled = false,
  title = 'Apostadores del grupo de WhatsApp',
  subtitle = 'Agrega una fila por cada participante: nombre, WhatsApp, monto (en USD o CUP) y lado apostado.',
  submitLabel = 'Realizar Cálculos',
  submitIcon = <CalculateRounded />,
  describeError,
  onSubmit,
  onChange,
}) {
  const [rows, setRows] = useState(() =>
    initial?.rows?.length
      ? initial.rows.map((row) => newRow(row.side, row))
      : [newRow(initialSide), newRow(opposite(initialSide))],
  );
  const [winner, setWinner] = useState(initial?.winner ?? '');
  const [currency, setCurrency] = useState(initial?.currency ?? DEFAULT_CURRENCY);
  const [rate, setRate] = useState(() => initial?.rate ?? (initial?.currency === 'CUP' ? readLastRate() : ''));
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState(null);

  const isCup = currency === 'CUP';
  const hasPesos = rows.some((r) => r.currency === 'CUP');
  const needsRate = isCup && rows.some((r) => r.currency !== 'CUP');
  const rateParsed = useMemo(() => parseRate(rate), [rate]);
  const showRateError = needsRate && !rateParsed.ok && (submitted || rate.trim() !== '');

  const rowErrors = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, validateRow(r)])), [rows]);
  // Filas cuyo teléfono apuesta a los dos lados → "Se vira (Ambos bandos)"
  const virados = useMemo(() => viradoFlags(rows), [rows]);
  // Lo escrito y, en una ronda en CUP, su monto real en pesos fila por fila (así suma el backend)
  const parsed = useMemo(() => rows.map((r) => parseAmount(r.amount)), [rows]);
  const converted = useMemo(
    () => (isCup ? parsed.map((amount, i) => amountInCup(amount, rows[i].currency, rateParsed)) : parsed.map(() => null)),
    [rows, parsed, rateParsed, isCup],
  );

  const totals = useMemo(() => {
    // Lo escrito se suma por moneda (en centavos): dólares y pesos nunca se mezclan sin convertir
    const cents = { all: { USD: 0, CUP: 0 }, AZUL: { USD: 0, CUP: 0 }, BLANCO: { USD: 0, CUP: 0 } };
    const count = { AZUL: 0, BLANCO: 0 };
    let cupCents = 0;
    rows.forEach((r, i) => {
      const typed = parsed[i].ok ? parsed[i].cents : 0;
      cents.all[r.currency] += typed;
      cents[r.side][r.currency] += typed;
      count[r.side] += 1;
      if (converted[i] != null) cupCents += Math.round(converted[i] * 100);
    });
    const text = ({ USD, CUP }) => formatTyped({ USD: USD / 100, CUP: CUP / 100 });
    return { count, cup: cupCents / 100, all: text(cents.all), AZUL: text(cents.AZUL), BLANCO: text(cents.BLANCO) };
  }, [rows, parsed, converted]);

  const touch = () => onChange?.();
  const switchToCup = () => {
    setCurrency('CUP');
    // Se precarga el último cambio usado (solo ayuda: sigue siendo obligatorio y editable si hay dólares)
    if (!rate.trim()) setRate(readLastRate());
  };
  const updateRow = (id, patch) => {
    if (patch.currency === 'CUP' || (patch.currency && isCup)) switchToCup();
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    touch();
  };
  const addRow = () => {
    setRows((rs) => {
      const last = rs[rs.length - 1];
      return [...rs, newRow(opposite(last?.side ?? 'AZUL'), last ? { currency: last.currency } : {})];
    });
    touch();
  };
  const removeRow = (id) => {
    setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.id !== id) : rs));
    touch();
  };

  const chooseCurrency = (next) => {
    if (!next || next === currency) return;
    if (next === 'CUP') switchToCup();
    else setCurrency(next);
    touch();
  };

  const emptySide = SIDE_KEYS.find((side) => totals.count[side] === 0);

  const handleSubmit = async () => {
    setSubmitted(true);
    setApiError(null);
    const hasRowErrors = Object.values(rowErrors).some((e) => Object.keys(e).length > 0);
    if (hasRowErrors || !winner || (needsRate && !rateParsed.ok)) return;

    const request = {
      region: region.code,
      winner,
      currency,
      // El cambio solo viaja si hay dólares que convertir a CUP: con USD el backend lo rechaza
      ...(needsRate ? { exchangeRate: rateParsed.value } : {}),
      bettors: rows.map((r, i) => ({
        name: r.name.trim(),
        // Tal como lo tipeó el operador: el backend normaliza y guarda el original.
        phone: r.phone.trim(),
        amount: parsed[i].value, // tal como se escribió, en `currency`
        currency: r.currency,
        side: r.side,
      })),
    };

    setLoading(true);
    try {
      await onSubmit(request);
      if (needsRate) saveLastRate(rateParsed.text);
    } catch (error) {
      setApiError((describeError ?? ((e) => getErrorMessage(e, 'No se pudo calcular la ronda.')))(error));
    } finally {
      setLoading(false);
    }
  };

  const busy = disabled || loading;

  return (
    <Stack spacing={2.5}>
      {loading && <LinearProgress aria-label="Calculando ronda" />}

      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap' }}>
        <Box>
          <Typography variant="h6" component="h3">
            {title}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {subtitle}
          </Typography>
        </Box>
        <Chip label={`${rows.length} ${rows.length === 1 ? 'apostador' : 'apostadores'}`} variant="outlined" />
      </Stack>

      {/* Región (solo al editar), moneda y tipo de cambio */}
      <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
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
            onChange={(e) => {
              setRate(e.target.value.replace(/[^\d.,]/g, ''));
              touch();
            }}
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
              htmlInput: { inputMode: 'decimal', maxLength: 12, autoComplete: 'off' },
            }}
          />
        )}
      </Stack>

      {hasPesos && (
        <Typography variant="caption" role="status" sx={{ color: 'text.secondary' }}>
          Hay montos en pesos: la ronda se liquida en CUP{needsRate ? ' y los montos en USD se convierten con el cambio' : ''}.
        </Typography>
      )}

      <Stack spacing={1.5}>
        {rows.map((row, index) => (
          <BettorRow
            key={row.id}
            index={index}
            row={row}
            region={region}
            cup={row.currency === 'CUP' ? null : converted[index]}
            virado={virados[index]}
            errors={rowErrors[row.id]}
            showErrors={submitted}
            canRemove={rows.length > 1}
            disabled={busy}
            onChange={(patch) => updateRow(row.id, patch)}
            onRemove={() => removeRow(row.id)}
          />
        ))}
      </Stack>

      <Box>
        <Button
          variant="outlined"
          color="primary"
          startIcon={<AddRounded />}
          onClick={addRow}
          disabled={busy || rows.length >= MAX_ENTRIES}
        >
          Agregar apostador
        </Button>
      </Box>

      {/* Totales en vivo de lo escrito; si hay dólares que convertir y el cambio es válido, también el total en CUP */}
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Chip
          label={`Total apostado: ${totals.all}${needsRate && rateParsed.ok ? ` ≈ ${formatMoney(totals.cup, 'CUP')}` : ''}`}
          sx={{ fontWeight: 700 }}
        />
        {SIDE_KEYS.map((side) => (
          <Chip
            key={side}
            variant="outlined"
            icon={<SideDot side={side} size={9} />}
            label={`${region.sideLabels[side]}: ${totals[side]} · ${totals.count[side]}`}
          />
        ))}
      </Stack>

      {emptySide && (
        <Alert severity="info" variant="outlined">
          Nadie apostó por <strong>{region.sideLabels[emptySide]}</strong>. Puedes calcular igualmente, pero no habrá contrapartida.
        </Alert>
      )}

      {/* Ganador + calcular */}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{
          alignItems: { xs: 'stretch', sm: 'flex-start' },
          pt: 2.5,
          borderTop: `1px solid ${alpha('#FFFFFF', 0.08)}`,
        }}
      >
        <FormControl size="small" sx={{ minWidth: 240 }} error={submitted && !winner} disabled={busy}>
          <InputLabel id="winner-label">Color ganador</InputLabel>
          <Select
            labelId="winner-label"
            label="Color ganador"
            value={winner}
            onChange={(e) => {
              setWinner(e.target.value);
              touch();
            }}
          >
            {SIDE_KEYS.map((side) => (
              <MenuItem key={side} value={side} sx={{ gap: 1.25 }}>
                <SideDot side={side} />
                {side} · {region.sideLabels[side]}
              </MenuItem>
            ))}
          </Select>
          {submitted && !winner && <FormHelperText>Elige el color ganador</FormHelperText>}
        </FormControl>

        <Button
          variant="contained"
          color="primary"
          size="large"
          loading={loading}
          loadingPosition="start"
          startIcon={submitIcon}
          onClick={handleSubmit}
          disabled={disabled}
          sx={{ height: 44 }}
        >
          {submitLabel}
        </Button>
      </Stack>

      {apiError && <Alert severity="error">{apiError}</Alert>}
    </Stack>
  );
}
