import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import PersonRounded from '@mui/icons-material/PersonRounded';
import { nameKey } from '@/utils/bettorName';

const MAX_OPTIONS = 50;

/**
 * Elige un apostador de la agenda. `name` es lo escrito y `bettor` el elegido (null mientras no coincida con
 * nadie). `onChange({ name, bettor })` avisa los dos; `onAdd(name)` pide agregar a quien no está.
 */
export default function BettorField({ label, name, bettor, bettors, onChange, onAdd, error, helperText, disabled, autoFocus }) {
  const match = (text) => bettors.find((item) => nameKey(item.name) === nameKey(text));

  return (
    <Autocomplete
      size="small"
      options={bettor && !bettors.some((item) => item.id === bettor.id) ? [bettor, ...bettors] : bettors}
      value={bettor}
      inputValue={name}
      disabled={disabled}
      autoHighlight
      openOnFocus={false}
      clearOnBlur={false}
      getOptionLabel={(option) => option.name}
      getOptionKey={(option) => option.id ?? 'agregar'}
      isOptionEqualToValue={(option, value) => option.id === value.id}
      filterOptions={(options, { inputValue }) => {
        const wanted = nameKey(inputValue);
        const digits = inputValue.replace(/\D/g, '');
        const found = options.filter((item) => nameKey(item.name).includes(wanted) || (digits.length > 3 && item.phone.includes(digits)));
        const known = found.some((item) => nameKey(item.name) === wanted);
        return [...found.slice(0, MAX_OPTIONS), ...(wanted && !known ? [{ name: inputValue.trim(), add: true }] : [])];
      }}
      // 'reset' es el propio campo acomodando su texto: lo escrito lo manda la fila
      onInputChange={(_, text, reason) => {
        if (reason === 'input' || reason === 'clear') onChange({ name: text, bettor: null });
      }}
      onChange={(_, option) => {
        if (option?.add) onAdd(option.name);
        else if (option) onChange({ name: option.name, bettor: option });
      }}
      onBlur={() => {
        const known = !bettor && name.trim() && match(name);
        if (known) onChange({ name: known.name, bettor: known });
      }}
      noOptionsText="La agenda está vacía"
      clearText="Borrar"
      openText="Ver la agenda"
      closeText="Cerrar"
      renderOption={({ key, ...props }, option) => (
        <Box component="li" key={key} {...props}>
          {option.add ? (
            <Typography sx={{ fontWeight: 700, color: 'primary.main' }}>Agregar «{option.name}»</Typography>
          ) : (
            <Box sx={{ minWidth: 0 }}>
              <Typography noWrap>{option.name}</Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
                {option.phone}
              </Typography>
            </Box>
          )}
        </Box>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          autoFocus={autoFocus}
          error={error}
          helperText={helperText}
          slotProps={{
            ...params.slotProps,
            input: {
              ...params.slotProps.input,
              startAdornment: (
                <InputAdornment position="start">
                  <PersonRounded fontSize="small" />
                </InputAdornment>
              ),
            },
            htmlInput: { ...params.slotProps.htmlInput, maxLength: 60 },
          }}
        />
      )}
    />
  );
}
