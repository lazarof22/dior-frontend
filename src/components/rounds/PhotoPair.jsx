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
import usePhotoPair from './usePhotoPair';

const PLACES = ['arriba', 'abajo'];

/**
 * Las fotos de la pelea: una sola, o dos que se mandan juntas en una imagen (una arriba de la otra).
 * `onChange(file | null)` entrega siempre lo que se va a mandar; es null mientras se unen o si no se pudo.
 * `pair` (de `usePhotoPair`) guarda lo elegido fuera: así no se pierde al salir de la pantalla. `compact` es la
 * vista del teléfono.
 */
export default function PhotoPair({ onChange, pair, required = false, disabled = false, compact = false }) {
  const own = usePhotoPair(onChange);
  const { photos, joined, joining, failed, choose } = pair ?? own;
  const joinedUrl = useObjectUrl(joined);
  const both = photos.every(Boolean);

  return (
    <Box component="section" aria-label="Fotos de la pelea">
      <Typography variant="subtitle1" component="h4" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
        Foto de la pelea{required ? ' *' : ''}
      </Typography>
      <Typography variant="caption" sx={{ display: 'block', mb: 1.5, color: 'text.secondary' }}>
        {compact ? 'Con una alcanza. Si pones las dos, van juntas en una sola imagen.' : 'Con una alcanza. Si pones las dos, se mandan juntas en una sola imagen.'}
      </Typography>

      <Box sx={{ display: 'grid', gap: compact ? 1.25 : 1.5, gridTemplateColumns: compact ? 'repeat(2, minmax(0, 1fr))' : { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' } }}>
        {PLACES.map((place, index) => (
          <PhotoDropzone
            key={place}
            place={place}
            file={photos[index]}
            disabled={disabled}
            compact={compact}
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
            <Button size="small" variant="text" startIcon={<SwapVertRounded />} disabled={disabled || joining} onClick={() => choose([photos[1], photos[0]])} sx={compact ? { minHeight: 44 } : undefined}>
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
