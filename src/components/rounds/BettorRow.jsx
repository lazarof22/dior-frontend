import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import PersonAddAlt1Rounded from '@mui/icons-material/PersonAddAlt1Rounded';
import PersonRounded from '@mui/icons-material/PersonRounded';
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded';
import BettorField from '@/components/bettors/BettorField';
import ExemptMark from '@/components/common/ExemptMark';
import InlineSelect from '@/components/common/InlineSelect';
import PhoneField from '@/components/common/PhoneField';
import SideSelector from '@/components/common/SideSelector';
import { CURRENCIES } from '@/config/app';
import { colors } from '@/theme/palette';
import { hasStrayText } from '@/utils/exchange';
import { formatMoney } from '@/utils/format';
import { VIRADO_LABEL } from '@/utils/virado';
import { rowPhone } from './roundRows';

const CURRENCY_OPTIONS = CURRENCIES.map((code) => ({ value: code, label: code }));

/** Salidas para un nombre que no está en la agenda: elegir un parecido, reactivarlo o agregarlo. */
function UnknownBettor({ row, disabled, onPick, onAdd }) {
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ order: 3, gridColumn: '1 / -1', alignItems: 'center', flexWrap: 'wrap' }}>
      {(row.suggestions ?? []).map((bettor) => (
        <Chip
          key={bettor.id}
          size="small"
          clickable
          disabled={disabled}
          label={bettor.active ? `Es ${bettor.name}` : `Reactivar a ${bettor.name}`}
          onClick={() => onPick(bettor)}
        />
      ))}
      <Chip
        size="small"
        color="primary"
        variant="outlined"
        clickable
        disabled={disabled}
        icon={<PersonAddAlt1Rounded />}
        label={`Agregar a «${row.name.trim()}»`}
        onClick={() => onAdd(row.name.trim())}
      />
    </Stack>
  );
}

/**
 * Una fila del formulario dinámico: Apostador · Monto (con su moneda) · Lado apostado. El apostador se elige de la
 * agenda, que pone el teléfono; en una fila `manual` se escriben el nombre y el teléfono.
 * En una ronda en CUP, debajo de un monto en dólares aparece la conversión (≈ 25,010.00 CUP) como simple
 * ayuda visual: la cifra oficial la calcula el backend.
 * Si el mismo teléfono apuesta a los dos lados, la fila lleva la etiqueta "Se vira (Ambos bandos)".
 * Quitarla saca a su pareja entera. Sin contrario lo dice (`errors.pair`) y, con `onAddOpponent`, se le agrega.
 */
export default function BettorRow({ index, row, bettors, region, cup, virado, exempt, errors, showErrors, canRemove, disabled, autoFocus, onChange, onRemove, onAddOpponent, onPick, onAdd }) {
  // Un monto con algo que no es un número se señala en el momento: antes se descartaba y «20/16» quedaba en 2016
  const err = (key) => (showErrors || (key === 'amount' && hasStrayText(row.amount)) ? errors[key] : undefined);
  const conversion = cup != null ? `${row.currency === 'CUP' ? '=' : '≈'} ${formatMoney(cup, 'CUP')}` : undefined;
  const unknown = !row.manual && !row.bettor && row.name.trim() !== '' && (showErrors || Boolean(row.source));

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
          // en el teléfono, todo a lo ancho: a medias, el nombre del apostador no se llegaba a leer
          xs: 'minmax(0, 1fr)',
          // el monto lleva debajo la conversión a CUP: necesita algo más de ancho
          md: row.manual ? 'minmax(0,1.05fr) minmax(0,1.2fr) minmax(0,1.05fr) auto' : 'minmax(0,1.7fr) minmax(0,1fr) auto',
        },
      }}
    >
      {row.manual ? (
        <>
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
        </>
      ) : (
        <BettorField
          label={`${index + 1}. Apostador`}
          name={row.name}
          bettor={row.bettor}
          bettors={bettors}
          disabled={disabled}
          autoFocus={autoFocus}
          onChange={onChange}
          onAdd={onAdd}
          error={unknown || Boolean(err('name'))}
          helperText={
            row.bettor ? (
              <>
                {row.bettor.phone}
                {exempt && <ExemptMark sx={{ ml: 1 }} />}
              </>
            ) : unknown ? (
              errors.name
            ) : (
              err('name')
            )
          }
        />
      )}

      <TextField
        label="Monto"
        size="small"
        value={row.amount}
        disabled={disabled}
        onChange={(e) => onChange({ amount: e.target.value })}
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
          htmlInput: { inputMode: 'decimal', autoComplete: 'off' },
          formHelperText: { sx: { color: err('amount') ? undefined : 'success.light', fontWeight: err('amount') ? undefined : 600 } },
        }}
      />

      <Stack direction="row" spacing={0.5} sx={{ order: { xs: 2, md: 0 }, gridColumn: { xs: '1 / -1', md: 'auto' }, alignItems: 'center', justifyContent: { xs: 'space-between', md: 'flex-end' } }}>
        <SideSelector value={row.side} onChange={(side) => onChange({ side })} region={region} disabled={disabled} orientation="horizontal" sx={{ flex: { xs: 1, md: 'none' }, '& .MuiToggleButton-root': { flex: { xs: 1, md: 'none' }, height: 40, px: 1.25 } }} />
        <Tooltip title={!canRemove ? 'Debe haber al menos una pareja' : errors.pair ? 'Quitar apostador' : 'Quitar la pareja'}>
          <span>
            <IconButton
              aria-label={errors.pair ? `Quitar apostador ${index + 1}` : `Quitar apostador ${index + 1} y su contrario`}
              onClick={onRemove}
              disabled={disabled || !canRemove}
              sx={{ color: 'text.secondary', '&:hover': { color: 'error.main' } }}
            >
              <DeleteOutlineRounded />
            </IconButton>
          </span>
        </Tooltip>
      </Stack>

      {errors.pair && (
        <Stack data-alone tabIndex={-1} direction="row" spacing={1} useFlexGap sx={{ order: 3, gridColumn: '1 / -1', alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="body2" sx={{ fontWeight: 700, color: colors.redSoft }}>
            {errors.pair}
          </Typography>
          {onAddOpponent && (
            <Button variant="outlined" color="inherit" onClick={onAddOpponent} disabled={disabled} sx={{ minHeight: 44 }}>
              Agregar su contrario
            </Button>
          )}
        </Stack>
      )}

      {unknown && <UnknownBettor row={row} disabled={disabled} onPick={onPick} onAdd={onAdd} />}

      {virado && (
        <Box sx={{ order: 3, gridColumn: '1 / -1' }}>
          <Chip size="small" color="warning" variant="outlined" icon={<SwapHorizRounded />} label={VIRADO_LABEL} />
        </Box>
      )}
    </Box>
  );
}
