import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';

/**
 * Selector compacto que va DENTRO de un campo de texto (moneda del monto, país del teléfono), delante de lo
 * que se escribe. `options` = [{ value, label, short? }]: `short` es lo que se ve cerrado.
 */
export default function InlineSelect({ value, onChange, options, label, disabled }) {
  return (
    <Select
      variant="standard"
      disableUnderline
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      renderValue={(current) => {
        const option = options.find((item) => item.value === current);
        return option?.short ?? option?.label;
      }}
      SelectDisplayProps={{ 'aria-label': label }}
      MenuProps={{ slotProps: { paper: { sx: { maxHeight: 360 } } } }}
      sx={{
        fontSize: 12.5,
        fontWeight: 800,
        color: 'primary.main',
        '& .MuiSelect-select': { py: 0.25, '&:focus': { backgroundColor: 'transparent' } },
        '& .MuiSelect-select:focus-visible': { borderRadius: '6px', backgroundColor: 'action.focus' },
        '& .MuiSelect-icon': { fontSize: 18 },
      }}
    >
      {options.map((option) => (
        <MenuItem key={option.value} value={option.value}>
          {option.label}
        </MenuItem>
      ))}
    </Select>
  );
}
