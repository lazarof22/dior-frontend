import { useId } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import { TOUCH } from '@/components/rounds/phoneStyles';
import usePhone from '@/hooks/usePhone';

/** Pregunta de dos salidas antes de perder algo. Escape y el fondo equivalen a `onCancel`, que nunca pierde nada. */
export default function ConfirmDialog({ open, title, children, confirmLabel, cancelLabel, onConfirm, onCancel }) {
  const titleId = useId();
  const touch = usePhone() ? TOUCH : undefined;
  return (
    <Dialog open={open} onClose={onCancel} fullWidth maxWidth="xs" aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{children}</DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button color="inherit" onClick={onConfirm} sx={touch}>
          {confirmLabel}
        </Button>
        <Button variant="contained" onClick={onCancel} autoFocus sx={{ whiteSpace: 'nowrap', ...touch }}>
          {cancelLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
