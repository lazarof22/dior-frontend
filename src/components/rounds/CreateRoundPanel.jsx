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
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import AddRounded from '@mui/icons-material/AddRounded';
import AttachMoneyRounded from '@mui/icons-material/AttachMoneyRounded';
import CalculateRounded from '@mui/icons-material/CalculateRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import PersonRounded from '@mui/icons-material/PersonRounded';
import WhatsApp from '@mui/icons-material/WhatsApp';
import SideSelector, { SideDot } from '@/components/common/SideSelector';
import { calculateRound } from '@/api/rounds.api';
import { getErrorMessage } from '@/api/axiosClient';
import { formatMoney, round2, toNumber } from '@/utils/format';
import { SIDE_KEYS } from '@/utils/regions';

let rowSeq = 0;
const newRow = (side) => ({ id: ++rowSeq, name: '', phone: '', amount: '', side });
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
  if (!(toNumber(row.amount, NaN) > 0)) errors.amount = 'Monto mayor a 0';
  return errors;
};

/** Una fila del formulario dinámico: Nombre · Teléfono WhatsApp · Suma ($) · Lado apostado. */
function BettorRow({ index, row, region, errors, showErrors, canRemove, disabled, onChange, onRemove }) {
  const err = (key) => (showErrors ? errors[key] : undefined);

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
          md: 'minmax(0,1.2fr) minmax(0,1.3fr) minmax(0,0.9fr) auto',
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
        label="Suma de dinero"
        size="small"
        value={row.amount}
        disabled={disabled}
        onChange={(e) => onChange({ amount: e.target.value.replace(/[^\d.,]/g, '') })}
        error={Boolean(err('amount'))}
        helperText={err('amount')}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <AttachMoneyRounded fontSize="small" />
              </InputAdornment>
            ),
          },
          htmlInput: { inputMode: 'decimal', maxLength: 12, autoComplete: 'off' },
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
    </Box>
  );
}

/**
 * Formulario dinámico de apostadores + selector de ganador + botón "Realizar Cálculos"
 * (Readme §3.4 · POST /api/rounds/calculate).
 *
 * `onCalculated({ calculation, request })` entrega el resultado al diálogo.
 * `onChange()` avisa que el formulario cambió → los resultados anteriores quedan obsoletos.
 */
export default function CreateRoundPanel({ region, initialSide = 'AZUL', disabled = false, onCalculated, onChange }) {
  const [rows, setRows] = useState(() => [newRow(initialSide), newRow(opposite(initialSide))]);
  const [winner, setWinner] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState(null);

  const rowErrors = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, validateRow(r)])), [rows]);

  const totals = useMemo(() => {
    const t = { all: 0, AZUL: 0, BLANCO: 0, countAZUL: 0, countBLANCO: 0 };
    rows.forEach((r) => {
      const amount = Math.max(0, toNumber(r.amount, 0));
      t.all += amount;
      t[r.side] += amount;
      t[`count${r.side}`] += 1;
    });
    return t;
  }, [rows]);

  const touch = () => onChange?.();
  const updateRow = (id, patch) => {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    touch();
  };
  const addRow = () => {
    setRows((rs) => [...rs, newRow(opposite(rs[rs.length - 1]?.side ?? 'AZUL'))]);
    touch();
  };
  const removeRow = (id) => {
    setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.id !== id) : rs));
    touch();
  };

  const emptySide = SIDE_KEYS.find((side) => totals[`count${side}`] === 0);

  const handleCalculate = async () => {
    setSubmitted(true);
    setApiError(null);
    const hasRowErrors = Object.values(rowErrors).some((e) => Object.keys(e).length > 0);
    if (hasRowErrors || !winner) return;

    const request = {
      region: region.code,
      winner,
      bettors: rows.map((r) => ({
        name: r.name.trim(),
        // Tal como lo tipeó el operador: el backend normaliza y guarda el original.
        phone: r.phone.trim(),
        amount: round2(toNumber(r.amount)),
        side: r.side,
      })),
    };

    setLoading(true);
    try {
      const calculation = await calculateRound(request);
      onCalculated?.({ calculation, request });
    } catch (error) {
      setApiError(getErrorMessage(error, 'No se pudo calcular la ronda.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Stack spacing={2.5}>
      {loading && <LinearProgress aria-label="Calculando ronda" />}

      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap' }}>
        <Box>
          <Typography variant="h6" component="h3">
            Apostadores del grupo de WhatsApp
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Agrega una fila por cada participante: nombre, WhatsApp, monto y lado apostado.
          </Typography>
        </Box>
        <Chip label={`${rows.length} ${rows.length === 1 ? 'apostador' : 'apostadores'}`} variant="outlined" />
      </Stack>

      <Stack spacing={1.5}>
        {rows.map((row, index) => (
          <BettorRow
            key={row.id}
            index={index}
            row={row}
            region={region}
            errors={rowErrors[row.id]}
            showErrors={submitted}
            canRemove={rows.length > 1}
            disabled={disabled || loading}
            onChange={(patch) => updateRow(row.id, patch)}
            onRemove={() => removeRow(row.id)}
          />
        ))}
      </Stack>

      <Box>
        <Button variant="outlined" color="primary" startIcon={<AddRounded />} onClick={addRow} disabled={disabled || loading}>
          Agregar apostador
        </Button>
      </Box>

      {/* Totales en vivo */}
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Chip label={`Total apostado: ${formatMoney(totals.all)}`} sx={{ fontWeight: 700 }} />
        {SIDE_KEYS.map((side) => (
          <Chip
            key={side}
            variant="outlined"
            icon={<SideDot side={side} size={9} />}
            label={`${region.sideLabels[side]}: ${formatMoney(totals[side])} · ${totals[`count${side}`]}`}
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
        <FormControl size="small" sx={{ minWidth: 240 }} error={submitted && !winner} disabled={disabled || loading}>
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
          startIcon={<CalculateRounded />}
          onClick={handleCalculate}
          disabled={disabled}
          sx={{ height: 44 }}
        >
          Realizar Cálculos
        </Button>
      </Stack>

      {apiError && <Alert severity="error">{apiError}</Alert>}
    </Stack>
  );
}
