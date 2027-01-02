import { useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Popover from '@mui/material/Popover';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import AddRounded from '@mui/icons-material/AddRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { colors } from '@/theme/palette';
import { shortLabel } from '@/utils/templateTokens';

const CHIP = {
  minHeight: 44,
  minWidth: 0,
  px: 1.25,
  py: 0.5,
  lineHeight: 1.2,
  fontSize: '0.75rem',
  fontWeight: 600,
  textAlign: 'left',
  borderColor: alpha(colors.mint, 0.4),
};
const TITLE_ID = 'more-data-title';
/** Sin quitarle el foco al texto: en el teléfono no se cierra ni se abre el teclado. */
const keepFocus = (event) => event.preventDefault();

/** El resto de los datos, por grupos, cada uno con su nombre en palabras y su ejemplo. */
function AllData({ fields, onPick }) {
  const groups = [...new Set(fields.map((item) => item.group))];
  return groups.map((group) => (
    <Box key={group} role="group" aria-label={group} sx={{ mt: 1 }}>
      <Typography variant="overline" sx={{ display: 'block', color: colors.mint }}>
        {group}
      </Typography>
      {fields
        .filter((item) => item.group === group)
        .map(({ key: name, label, example }) => (
          <Button
            key={name}
            fullWidth
            color="inherit"
            aria-label={`Insertar ${label}`}
            onClick={() => onPick(name)}
            sx={{
              display: 'block',
              minHeight: 52,
              px: 1,
              py: 0.75,
              borderRadius: '12px',
              textAlign: 'left',
              borderBottom: `1px solid ${alpha('#FFFFFF', 0.08)}`,
            }}
          >
            <Box component="span" sx={{ display: 'block', fontSize: '0.9375rem', fontWeight: 600, lineHeight: 1.3 }}>
              {label}
            </Box>
            <Box component="span" sx={{ display: 'block', fontSize: '0.8125rem', fontWeight: 400, color: 'text.secondary', overflowWrap: 'anywhere' }}>
              Ejemplo: {example}
            </Box>
          </Button>
        ))}
    </Box>
  ));
}

function Title({ onClose }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
      <span id={TITLE_ID}>Más datos</span>
      <IconButton aria-label="Cerrar" onClick={onClose} sx={{ width: 44, height: 44 }}>
        <CloseRounded />
      </IconButton>
    </Box>
  );
}

/**
 * Los datos que se pueden poner en la parte que se edita: los más usados (`common`) a un toque y el resto en
 * «Más datos» (una hoja en el teléfono, un recuadro junto al botón en computadora). `onInsert(campo)`; desde «Más
 * datos» se llama al terminar de cerrarse, con `focus`, para volver al cursor.
 */
export default function DataPicker({ fields, wide, disabled, onInsert }) {
  const [anchor, setAnchor] = useState(null); // el botón «Más datos» mientras está abierto
  const [open, setOpen] = useState(false);
  const picked = useRef(null);
  const moreRef = useRef(null);
  const common = fields.filter((item) => item.common);
  const rest = fields.filter((item) => !item.common);

  const close = () => setOpen(false);
  const pick = (name) => {
    picked.current = name;
    close();
  };
  /** Cerrada del todo: lo elegido entra donde estaba el cursor; sin elegir, el foco vuelve al botón. */
  const closed = () => {
    const name = picked.current;
    picked.current = null;
    if (name) onInsert(name, { focus: true });
    else moreRef.current?.focus();
  };
  const overlay = { open, onClose: close, disableRestoreFocus: true };
  const transition = { onExited: closed };

  return (
    <Box>
      <Box role="group" aria-label="Datos frecuentes" sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
        {common.map(({ key: name, label }) => (
          <Button
            key={name}
            variant="outlined"
            color="inherit"
            disabled={disabled}
            aria-label={`Insertar ${label}`}
            onMouseDown={keepFocus}
            onClick={() => onInsert(name)}
            sx={CHIP}
          >
            {shortLabel(label)}
          </Button>
        ))}
        {rest.length > 0 && (
          <Button
            ref={moreRef}
            variant="text"
            disabled={disabled}
            startIcon={<AddRounded />}
            onClick={(event) => {
              setAnchor(event.currentTarget);
              setOpen(true);
            }}
            sx={{ ...CHIP, color: colors.mintText }}
          >
            Más datos
          </Button>
        )}
      </Box>

      {wide ? (
        <Popover
          {...overlay}
          anchorEl={anchor}
          anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
          transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
          slotProps={{ transition, paper: { role: 'dialog', 'aria-labelledby': TITLE_ID, sx: { width: 360, maxHeight: 440, p: 1.5 } } }}
        >
          <Typography component="h3" variant="h6" sx={{ px: 1 }}>
            <Title onClose={close} />
          </Typography>
          <AllData fields={rest} onPick={pick} />
        </Popover>
      ) : (
        <Dialog
          {...overlay}
          aria-labelledby={TITLE_ID}
          sx={{ '& .MuiDialog-container': { alignItems: 'flex-end' } }}
          slotProps={{
            transition,
            paper: { sx: { '&.MuiDialog-paper': { m: 0, width: '100%', maxWidth: 600, maxHeight: '80dvh', borderRadius: '24px 24px 0 0' } } },
          }}
        >
          <DialogTitle component="div" sx={{ px: 2, pt: 1, pb: 0, fontSize: '1.125rem', fontWeight: 700 }}>
            <Title onClose={close} />
          </DialogTitle>
          <DialogContent sx={{ px: 2, pb: 'max(20px, env(safe-area-inset-bottom))' }}>
            <AllData fields={rest} onPick={pick} />
          </DialogContent>
        </Dialog>
      )}
    </Box>
  );
}
