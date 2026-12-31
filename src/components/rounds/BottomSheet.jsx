import { useId } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import { MAIN_BUTTON } from './phoneStyles';

/** El botón de una hoja que solo se lee o se va cambiando: se cierra sin más. */
export function DoneButton({ onClick }) {
  return (
    <Button fullWidth variant="contained" size="large" onClick={onClick} sx={MAIN_BUTTON}>
      Listo
    </Button>
  );
}

/** Hoja que sube desde abajo, con su título; `actions` queda fijo debajo. Se monta solo mientras está abierta. */
export default function BottomSheet({ title, onClose, actions, children }) {
  const titleId = useId();
  return (
    <Dialog
      open
      onClose={onClose}
      aria-labelledby={titleId}
      sx={{ '& .MuiDialog-container': { alignItems: 'flex-end' } }}
      slotProps={{ paper: { sx: { '&.MuiDialog-paper': { m: 0, width: '100%', maxWidth: 600, maxHeight: '88dvh', borderRadius: '24px 24px 0 0' } } } }}
    >
      <DialogTitle id={titleId} sx={{ px: 2, pb: 1, overflowWrap: 'anywhere' }}>
        {title}
      </DialogTitle>
      <DialogContent sx={{ px: 2, pb: actions ? 1.5 : 'max(20px, env(safe-area-inset-bottom))', overflowX: 'hidden' }}>{children}</DialogContent>
      {actions && (
        <DialogActions disableSpacing sx={{ flexDirection: 'column', px: 2, pt: 1, pb: 'max(16px, env(safe-area-inset-bottom))' }}>
          {actions}
        </DialogActions>
      )}
    </Dialog>
  );
}
