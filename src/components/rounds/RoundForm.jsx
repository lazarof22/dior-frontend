import { useEffect, useMemo, useRef, useState } from 'react';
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
import { colors } from '@/theme/palette';
import AddRounded from '@mui/icons-material/AddRounded';
import CalculateRounded from '@mui/icons-material/CalculateRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import PersonRounded from '@mui/icons-material/PersonRounded';
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded';
import InlineSelect from '@/components/common/InlineSelect';
import PhoneField from '@/components/common/PhoneField';
import SideSelector, { SideDot } from '@/components/common/SideSelector';
import { getErrorMessage } from '@/api/axiosClient';
import { CURRENCIES, DEFAULT_CURRENCY, MAX_ENTRIES } from '@/config/app';
import { amountInCup, parseAmount, parseRate, readLastRate, saveLastRate } from '@/utils/exchange';
import { formatMoney, formatRate, formatTyped } from '@/utils/format';
import { composePhone, defaultCountry, parsePhone, phoneError } from '@/utils/phoneInput';
import { REGION_LIST, SIDE_KEYS } from '@/utils/regions';
import { VIRADO_LABEL, viradoFlags } from '@/utils/virado';

const CURRENCY_OPTIONS = CURRENCIES.map((code) => ({ value: code, label: code }));

let rowSeq = 0;
const newRow = (side, data = {}) => ({
  id: ++rowSeq,
  name: '',
  phone: { country: null, number: '' }, // sin país elegido, el de la región
  amount: '',
  currency: DEFAULT_CURRENCY,
  side,
  ...data,
});
/** Fila de una ronda guardada: el teléfono se separa en país y número, y se recuerda tal como estaba. */
const savedRow = (row, region) => newRow(row.side, { ...row, savedPhone: row.phone.trim(), savedRegion: region, phone: parsePhone(row.phone, region) });
const rowPhone = (row, region) => ({ ...row.phone, country: row.phone.country ?? defaultCountry(region) });
const opposite = (side) => (side === 'AZUL' ? 'BLANCO' : 'AZUL');

const validateRow = (row, region) => {
  const errors = {};
  if (row.name.trim().length < 2) errors.name = 'Escribe el nombre';
  // Un teléfono guardado que nadie tocó no se vuelve a juzgar: no debe impedir editar lo demás
  const phone = row.savedPhone ? undefined : phoneError(rowPhone(row, region));
  if (phone) errors.phone = phone;
  const amount = parseAmount(row.amount);
  if (!amount.ok) errors.amount = amount.error;
  return errors;
};

/**
 * Una fila del formulario dinámico: Nombre · Teléfono WhatsApp · Monto (con su moneda) · Lado apostado.
 * En una ronda en CUP, debajo de un monto en dólares aparece la conversión (≈ 25,010.00 CUP) como simple
 * ayuda visual: la cifra oficial la calcula el backend.
 * Si el mismo teléfono apuesta a los dos lados, la fila lleva la etiqueta "Se vira (Ambos bandos)".
 */
function BettorRow({ index, row, region, cup, virado, errors, showErrors, canRemove, disabled, autoFocus, onChange, onRemove }) {
  const err = (key) => (showErrors ? errors[key] : undefined);
  const conversion = cup != null ? `≈ ${formatMoney(cup, 'CUP')}` : undefined;

  return (
    <Box
      role="group"
      aria-label={`Apostador ${index + 1}`}
      sx={{
        display: 'grid',
        gap: { xs: 1.25, md: 1.5 },
        p: { xs: 1.5, md: 1.5 },
        alignItems: 'start',
        // Al saltar de campo en campo, el pie fijo no debe tapar el que se está escribiendo
        '& input': { scrollMarginBlock: '32px 170px' },
        borderRadius: '20px',
        backgroundColor: alpha('#FFFFFF', 0.03),
        border: `1px solid ${alpha('#FFFFFF', 0.07)}`,
        gridTemplateColumns: {
          // en el teléfono: nombre y monto arriba, teléfono debajo a todo el ancho
          xs: 'repeat(2, minmax(0, 1fr))',
          // el monto lleva debajo la conversión a CUP: necesita algo más de ancho
          md: 'minmax(0,1.05fr) minmax(0,1.2fr) minmax(0,1.05fr) auto',
        },
      }}
    >
      <Typography
        variant="overline"
        sx={{ display: 'none' }}
      >
        Apostador #{index + 1}
      </Typography>

      <TextField
        label={`${index + 1}. Nombre`}
        size="small"
        autoFocus={autoFocus}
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

      <PhoneField
        size="small"
        sx={{ order: { xs: 1, md: 0 }, gridColumn: { xs: '1 / -1', md: 'auto' } }}
        value={rowPhone(row, region.code)}
        disabled={disabled}
        countryLabel={`País del teléfono del apostador ${index + 1}`}
        onChange={(phone) => onChange({ phone, savedPhone: undefined })}
        error={Boolean(err('phone'))}
        helperText={err('phone')}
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
              <InputAdornment position="start" sx={{ mr: 0.5 }}>
                <InlineSelect
                  value={row.currency}
                  disabled={disabled}
                  label={`Moneda del monto del apostador ${index + 1}`}
                  options={CURRENCY_OPTIONS}
                  onChange={(currency) => onChange({ currency })}
                />
              </InputAdornment>
            ),
          },
          htmlInput: { inputMode: 'decimal', maxLength: 12, autoComplete: 'off' },
          formHelperText: { sx: { color: err('amount') ? undefined : 'success.light', fontWeight: err('amount') ? undefined : 600 } },
        }}
      />

      <Stack direction="row" spacing={0.5} sx={{ order: { xs: 2, md: 0 }, gridColumn: { xs: '1 / -1', md: 'auto' }, alignItems: 'center', justifyContent: { xs: 'space-between', md: 'flex-end' } }}>
        <SideSelector value={row.side} onChange={(side) => onChange({ side })} region={region} disabled={disabled} orientation="horizontal" sx={{ flex: { xs: 1, md: 'none' }, '& .MuiToggleButton-root': { flex: { xs: 1, md: 'none' }, height: 40, px: 1.25 } }} />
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
        <Box sx={{ order: 3, gridColumn: '1 / -1' }}>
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
 *  - Los totales, el color ganador y el botón van en un pie fijo. Sus márgenes son los de un DialogContent;
 *    `footerSx` los ajusta cuando el formulario vive en otro contenedor.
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
  footerSx,
}) {
  const [rows, setRows] = useState(() =>
    initial?.rows?.length
      ? initial.rows.map((row) => savedRow(row, region.code))
      : [newRow(initialSide), newRow(opposite(initialSide))],
  );
  const [winner, setWinner] = useState(initial?.winner ?? '');
  const [chosenCurrency, setChosenCurrency] = useState(initial?.currency ?? DEFAULT_CURRENCY);
  const [rate, setRate] = useState(() => initial?.rate ?? (initial?.currency === 'CUP' ? readLastRate() : ''));
  const [attempts, setAttempts] = useState(0); // veces que se pulsó calcular con lo que hay escrito
  const submitted = attempts > 0;
  const [addedId, setAddedId] = useState(null); // la fila recién agregada recibe el cursor
  const formRef = useRef(null);

  // El botón está siempre a la vista, pero el dato que falta puede no estarlo: se lleva al operador hasta él
  useEffect(() => {
    if (attempts) formRef.current?.querySelector('input[aria-invalid="true"]:not([aria-hidden])')?.focus();
  }, [attempts]);

  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState(null);

  // Con algún monto en pesos la ronda es en CUP; sin ninguno, vuelve a ser la que eligió el operador
  const hasPesos = rows.some((r) => r.currency === 'CUP');
  const currency = hasPesos ? 'CUP' : chosenCurrency;
  const isCup = currency === 'CUP';
  const needsRate = isCup && rows.some((r) => r.currency !== 'CUP');
  const rateParsed = useMemo(() => parseRate(rate), [rate]);
  const showRateError = needsRate && !rateParsed.ok && (submitted || rate.trim() !== '');

  const rowErrors = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, validateRow(r, region.code)])), [rows, region.code]);
  // Lo que viaja: el número completo, o el guardado tal cual si nadie lo tocó (reescribirlo contaría como un
  // cambio y reenviaría su mensaje). Si cambia la región va completo: un número local pasaría a ser de otro país.
  const phones = useMemo(() => rows.map((r) => (r.savedPhone && r.savedRegion === region.code ? r.savedPhone : composePhone(rowPhone(r, region.code)))), [rows, region.code]);
  // Filas cuyo teléfono apuesta a los dos lados → "Se vira (Ambos bandos)"
  const virados = useMemo(() => viradoFlags(rows.map((r, i) => ({ side: r.side, phone: phones[i] }))), [rows, phones]);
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
  // Se precarga el último cambio usado (solo ayuda: sigue siendo obligatorio y editable si hay dólares)
  const suggestRate = () => {
    if (!rate.trim()) setRate(readLastRate());
  };
  const updateRow = (id, patch) => {
    if (patch.currency === 'CUP' || (patch.currency && isCup)) suggestRate();
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    touch();
  };
  const addRow = () => {
    const last = rows[rows.length - 1];
    const added = newRow(opposite(last?.side ?? 'AZUL'), last ? { currency: last.currency } : {});
    setRows((rs) => [...rs, added]);
    setAddedId(added.id);
    touch();
  };
  const removeRow = (id) => {
    setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.id !== id) : rs));
    touch();
  };

  const chooseCurrency = (next) => {
    if (!next || next === currency) return;
    setChosenCurrency(next);
    if (next === 'CUP') suggestRate();
    touch();
  };

  const emptySide = SIDE_KEYS.find((side) => totals.count[side] === 0);

  const handleSubmit = async () => {
    setAttempts((n) => n + 1);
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
        phone: phones[i],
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
    // useFlexGap: el pie usa márgenes propios para llegar a los bordes
    <Stack ref={formRef} spacing={2.5} useFlexGap>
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

      {isCup && (
        <Typography variant="caption" role="status" sx={{ color: 'text.secondary' }}>
          {hasPesos
            ? `Hay montos en pesos: la ronda se liquida en CUP${needsRate ? ' y los montos en USD se convierten con el cambio' : ''}.`
            : 'Los montos en USD se convierten a CUP con el cambio. Si alguien apostó en pesos, elige CUP en su monto.'}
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
            autoFocus={row.id === addedId}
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

      {emptySide && (
        <Alert severity="info" variant="outlined">
          Nadie apostó por <strong>{region.sideLabels[emptySide]}</strong>. Puedes calcular igualmente, pero no habrá contrapartida.
        </Alert>
      )}

      {/* Pie fijo: con muchos apostadores, el total y el botón no se pierden al bajar */}
      <Box
        data-testid="form-footer"
        sx={[
          {
            position: 'sticky',
            bottom: '-20px',
            zIndex: 3,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 1.25,
            mx: -3,
            mb: '-20px',
            px: 3,
            py: 1.75,
            backgroundColor: '#0E1A20',
            borderTop: `1px solid ${alpha(colors.mint, 0.22)}`,
            boxShadow: `0 -18px 30px -18px ${alpha('#000000', 0.7)}`,
          },
          footerSx,
        ]}
      >
        {apiError && <Alert severity="error" sx={{ width: '100%' }}>{apiError}</Alert>}
      {/* Totales en vivo de lo escrito; si hay dólares que convertir y el cambio es válido, también el total en CUP */}
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Chip
          label={`Total: ${totals.all}${needsRate && rateParsed.ok ? ` ≈ ${formatMoney(totals.cup, 'CUP')}` : ''}`}
          sx={{ maxWidth: '100%', height: 'auto', minHeight: 32, fontWeight: 700, '& .MuiChip-label': { py: 0.5, whiteSpace: 'normal' } }}
        />
        {SIDE_KEYS.map((side) => (
          <Chip
            key={side}
            variant="outlined"
            icon={<SideDot side={side} size={9} />}
            label={`${totals[side]} · ${totals.count[side]}`}
            title={region.sideLabels[side]}
            aria-label={`${region.sideLabels[side]}: ${totals[side]} · ${totals.count[side]}`}
          />
        ))}
      </Stack>

      {/* Ganador + calcular */}
      <Stack
        direction="row"
        spacing={1.5}
        sx={{
          alignItems: 'flex-start', ml: { md: 'auto' }, width: { xs: '100%', md: 'auto' },
        }}
      >
        <FormControl size="small" sx={{ minWidth: { xs: 0, sm: 172 }, flex: { xs: 1, md: 'none' } }} error={submitted && !winner} disabled={busy}>
          <InputLabel id="winner-label">Color ganador</InputLabel>
          <Select
            labelId="winner-label"
            label="Color ganador"
            value={winner}
            renderValue={(side) => (
              <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <SideDot side={side} size={9} sx={{ ml: 0.5 }} />
                {region.sideLabels[side]}
              </Box>
            )}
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
          sx={{ height: 44, whiteSpace: 'nowrap', px: { xs: 2, sm: 2.5 }, '& .MuiButton-startIcon': { display: { xs: 'none', sm: 'inherit' } } }}
        >
          {submitLabel}
        </Button>
      </Stack>

      </Box>
    </Stack>
  );
}
