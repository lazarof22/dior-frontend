import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import PhotoPair from './PhotoPair';
import { getErrorCode, getErrorMessage, getErrorStatus, hasNoResponse } from '@/api/axiosClient';
import { uploadRoundPhoto } from '@/api/rounds.api';
import usePhone from '@/hooks/usePhone';
import { TOUCH } from './phoneStyles';

function PhotoQuestion({ open, question }) {
  const [photo, setPhoto] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const phone = usePhone();
  const touch = phone ? TOUCH : undefined;

  const upload = async () => {
    setUploading(true);
    setError(null);
    try {
      await uploadRoundPhoto(question.roundId, photo);
    } catch (e) {
      // 409 PHOTO_NOT_EXPIRED: ya hay una foto (otra subida llegó antes), se sigue con ella
      if (getErrorCode(e) !== 'PHOTO_NOT_EXPIRED') {
        // Sin respuesta, la foto pudo haber subido: no se dice que falló. Reintentar es seguro.
        setError(
          hasNoResponse(e) || getErrorStatus(e) === 408
            ? 'No se pudo confirmar que la foto subiera, y no se envió nada.'
            : `No se pudo subir la foto y no se envió nada. ${getErrorMessage(e, 'Error del servidor').replace(/\.$/, '')}.`,
        );
        setUploading(false);
        return;
      }
    }
    question.answer(true, true);
  };

  const cancel = () => !uploading && question.answer(false);

  return (
    <Dialog open={open} onClose={cancel} fullWidth maxWidth="sm" aria-labelledby="expired-photo-title">
      <DialogTitle id="expired-photo-title">La foto de esta pelea ya no se guarda</DialogTitle>
      <DialogContent>
        <Typography sx={{ mb: 2, color: 'text.secondary' }}>
          Suba la foto otra vez para enviarla con el mensaje, o siga sin foto: se enviará solo el texto.
        </Typography>
        <PhotoPair compact={phone} onChange={setPhoto} disabled={uploading} />
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error} Puede reintentar o seguir sin foto.
          </Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Stack direction={{ xs: 'column-reverse', sm: 'row' }} spacing={1} sx={{ width: { xs: '100%', sm: 'auto' } }}>
          <Button color="inherit" onClick={cancel} disabled={uploading} sx={touch}>
            Cancelar
          </Button>
          <Button variant="outlined" onClick={() => question.answer(true)} disabled={uploading} sx={touch}>
            Seguir sin foto
          </Button>
          <Button variant="contained" onClick={upload} loading={uploading} disabled={!photo} sx={touch}>
            Subir foto y enviar
          </Button>
        </Stack>
      </DialogActions>
    </Dialog>
  );
}

/** Pide otra vez la foto vencida antes de un envío. `question` viene de `useExpiredPhoto`. */
export default function ExpiredPhotoDialog({ question }) {
  const [shown, setShown] = useState(question); // se conserva mientras el diálogo se cierra
  if (question && question !== shown) setShown(question);
  return shown && <PhotoQuestion key={shown.key} open={question === shown} question={shown} />;
}
