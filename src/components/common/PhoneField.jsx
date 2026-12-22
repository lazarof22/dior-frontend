import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import WhatsApp from '@mui/icons-material/WhatsApp';
import InlineSelect from '@/components/common/InlineSelect';
import { COUNTRIES, countryOf } from '@/utils/countries';
import { typePhone } from '@/utils/phoneInput';

const OPTIONS = COUNTRIES.map(({ code, name, dial }) => ({
  value: code,
  label: dial ? `${name} (+${dial})` : `${name} (escribe el código)`,
  short: `+${dial}`,
}));

/** Teléfono de WhatsApp: el país se elige de una lista y el operador escribe solo el número. */
export default function PhoneField({ value, onChange, countryLabel, disabled, ...props }) {
  return (
    <TextField
      label="Teléfono WhatsApp"
      type="tel"
      placeholder={countryOf(value.country).example}
      value={value.number}
      disabled={disabled}
      onChange={(e) => onChange(typePhone(value, e.target.value))}
      slotProps={{
        input: {
          startAdornment: (
            <InputAdornment position="start" sx={{ gap: 0.75, mr: 0.5 }}>
              <WhatsApp fontSize="small" sx={{ color: 'success.main' }} />
              <InlineSelect
                value={value.country}
                disabled={disabled}
                label={countryLabel}
                options={OPTIONS}
                onChange={(country) => onChange({ ...value, country })}
              />
            </InputAdornment>
          ),
        },
        htmlInput: { maxLength: 22, autoComplete: 'off' },
      }}
      {...props}
    />
  );
}
