import { useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import SwapVertRounded from '@mui/icons-material/SwapVertRounded';
import PhotoDropzone from './PhotoDropzone';
import useObjectUrl from '@/hooks/useObjectUrl';
import { colors } from '@/theme/palette';
import { joinPhotos } from '@/utils/photoPair';

const PLACES = ['arriba', 'abajo'];

/**
 * Las fotos de la pelea: una sola, o dos que se mandan juntas en una imagen (una arriba de la otra).
 * `onChange(file | null)` entrega siempre lo que se va a mandar; es null mientras se unen o si no se pudo.
 */
export default function PhotoPair({ onChange, required = false, disabled = false }) {
  const [photos, setPhotos] = useState([null, null]);
  const [joined, setJoined] = useState(null);
  const [joining, setJoining] = useState(false);
  const [failed, setFailed] = useState(false);
  const turn = useRef(0); // solo vale la última elección: unir tarda y se puede cambiar mientras tanto
  const joinedUrl = useObjectUrl(joined);
  const both = photos.every(Boolean);

  const choose = async (next) => {
    const current = ++turn.current;
    const pair = next.every(Boolean);
    setPhotos(next);
    setJoined(null);
    setFailed(false);
    setJoining(pair);
    onChange(pair ? null : (next.find(Boolean) ?? null));
    if (!pair) return;

    try {
      const file = await joinPhotos(...next);
      if (current !== turn.current) return;
      setJoined(file);
      onChange(file);
    } catch {
      if (current === turn.current) setFailed(true);
    } finally {
      if (current === turn.current) setJoining(false);
    }
  };

  return (
    <Box component="section" aria-label="Fotos de la pelea">
      <Typography variant="subtitle1" component="h4" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
        Foto de la pelea{required ? ' *' : ''}
      </Typography>
      <Typography variant="caption" sx={{ display: 'block', mb: 1.5, color: 'text.secondary' }}>
        Con una alcanza. Si pones las dos, se mandan juntas en una sola imagen.
      </Typography>

      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' } }}>
        {PLACES.map((place, index) => (
          <PhotoDropzone
            key={place}
            place={place}
            file={photos[index]}
            disabled={disabled}
            onChange={(file) => choose(photos.map((photo, i) => (i === index ? file : photo)))}
          />
        ))}
      </Box>

      {failed && (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          No se pudieron unir las fotos. Cambia una, o quita una para mandar solo la otra.
        </Alert>
      )}

      {both && !failed && (
        <Box sx={{ mt: 1.5, p: 1.5, borderRadius: '18px', backgroundColor: alpha(colors.mint, 0.06), border: `1px solid ${alpha(colors.mint, 0.35)}` }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              Así se manda, en una sola imagen:
            </Typography>
            <Button size="small" variant="text" startIcon={<SwapVertRounded />} disabled={disabled || joining} onClick={() => choose([photos[1], photos[0]])}>
              Invertir
            </Button>
          </Stack>
          <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 160 }}>
            {joinedUrl ? (
              <Box component="img" src={joinedUrl} alt="Las dos fotos unidas" sx={{ display: 'block', maxWidth: '100%', maxHeight: 420, borderRadius: '12px' }} />
            ) : (
              <CircularProgress size={28} aria-label="Uniendo las fotos" />
            )}
          </Box>
        </Box>
      )}
    </Box>
  );
}
