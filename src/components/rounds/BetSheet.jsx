import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import BettorRow from './BettorRow';
import BottomSheet from './BottomSheet';
import { MAIN_BUTTON, TOUCH, TOUCH_CONTROLS } from './phoneStyles';

/** Corregir un renglón: cada apuesta con todo lo que permite la fila del formulario. `ids` = las filas del renglón. */
export default function BetSheet({ form, ids, check, onClose }) {
  const { rows, rowErrors, agenda, region, converted, virados, busy, submitted, addedId, updateRow, removeRow, removeRows, pickSuggestion, setAdding } = form;
  const own = rows.filter((row) => ids.includes(row.id));
  const source = own.find((row) => row.source)?.source;

  return (
    <BottomSheet
      title="Corregir apuesta"
      onClose={onClose}
      actions={
        <>
          <Button fullWidth variant="contained" size="large" onClick={onClose} sx={MAIN_BUTTON}>
            Listo
          </Button>
          {own.length > 1 && (
            <Button fullWidth color="error" disabled={busy || rows.length <= own.length} onClick={() => removeRows(ids)} sx={{ mt: 0.75, ...TOUCH, color: 'error.light' }}>
              Quitar esta pareja
            </Button>
          )}
        </>
      }
    >
      {source && (
        <Typography variant="body2" sx={{ mb: 1.5, color: 'text.secondary', overflowWrap: 'anywhere' }}>
          Decía: «{source.slice(source.indexOf(':') + 2)}»
        </Typography>
      )}
      <Stack spacing={1.5} sx={{ pt: 0.5, ...TOUCH_CONTROLS }}>
        {own.map((row) => {
          const index = rows.indexOf(row);
          return (
            <Box key={row.id}>
              <BettorRow
                index={index}
                row={row}
                bettors={agenda?.bettors ?? []}
                region={region}
                cup={converted[index]}
                virado={virados[index]}
                errors={rowErrors[row.id]}
                showErrors={submitted || check || Boolean(row.source)}
                canRemove={rows.length > 1}
                disabled={busy}
                autoFocus={row.id === addedId}
                onChange={(patch) => updateRow(row.id, patch)}
                onRemove={() => removeRow(row.id)}
                onPick={(bettor) => pickSuggestion(row.name, bettor)}
                onAdd={(name) => setAdding({ open: true, name })}
              />
            </Box>
          );
        })}
      </Stack>
    </BottomSheet>
  );
}
