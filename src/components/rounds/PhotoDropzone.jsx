import { useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import FormHelperText from '@mui/material/FormHelperText';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import CloseRounded from '@mui/icons-material/CloseRounded';
import CloudUploadRounded from '@mui/icons-material/CloudUploadRounded';
import { MAX_PHOTO_MB, PHOTO_TYPES } from '@/config/app';
import useObjectUrl from '@/hooks/useObjectUrl';
import { colors } from '@/theme/palette';
import { formatFileSize } from '@/utils/format';

/**
 * Selector de una de las fotos de la pelea, con arrastrar y soltar (Readme §3.5). `place` es «arriba» o «abajo».
 * `file` / `onChange(file | null)` controlan el estado desde el padre. `compact` = media pantalla de un teléfono.
 */
export default function PhotoDropzone({ place, file, onChange, disabled = false, compact = false }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState(null);
  const preview = useObjectUrl(file);

  const accept = (candidate) => {
    if (!candidate) return;
    if (!PHOTO_TYPES.includes(candidate.type)) {
      setError('La foto debe ser JPG, PNG o WEBP.');
      return;
    }
    if (candidate.size > MAX_PHOTO_MB * 1024 * 1024) {
      setError(`La imagen pesa ${formatFileSize(candidate.size)} y el máximo es ${MAX_PHOTO_MB} MB.`);
      return;
    }
    setError(null);
    onChange(candidate);
  };

  const openPicker = () => !disabled && inputRef.current?.click();

  return (
    <Box>
      <input
        ref={inputRef}
        type="file"
        accept={PHOTO_TYPES.join(',')}
        hidden
        aria-label={`Archivo de la foto de ${place}`}
        onChange={(e) => {
          accept(e.target.files?.[0]);
          e.target.value = ''; // permite volver a elegir el mismo archivo
        }}
      />

      {file && compact ? (
        <Stack spacing={0.5} sx={{ alignItems: 'center', p: 1, borderRadius: '16px', textAlign: 'center', backgroundColor: alpha(colors.mint, 0.06), border: `1px solid ${colors.mint}` }}>
          <Box component="img" src={preview ?? undefined} alt={`Foto de ${place}`} sx={{ width: '100%', height: 72, borderRadius: '12px', objectFit: 'cover', backgroundColor: colors.surfaceRaised }} />
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            ✓ Foto de {place}
          </Typography>
          <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'center' }}>
            <Button size="small" variant="text" onClick={openPicker} disabled={disabled} aria-label={`Cambiar la foto de ${place}`} sx={{ minHeight: 44, minWidth: 44, px: 0.75, color: colors.mintText }}>
              Cambiar
            </Button>
            <Button size="small" variant="text" onClick={() => onChange(null)} disabled={disabled} aria-label={`Quitar foto de ${place}`} sx={{ minHeight: 44, minWidth: 44, px: 0.75, color: colors.mintText }}>
              Quitar
            </Button>
          </Stack>
        </Stack>
      ) : file ? (
        <Stack
          direction="row"
          spacing={1.5}
          sx={{
            alignItems: 'center',
            p: 1.5,
            borderRadius: '18px',
            backgroundColor: alpha(colors.mint, 0.06),
            border: `1px solid ${alpha(colors.mint, 0.35)}`,
          }}
        >
          <Box
            component="img"
            src={preview ?? undefined}
            alt={`Foto de ${place}`}
            sx={{ width: 72, height: 72, flexShrink: 0, borderRadius: '14px', objectFit: 'cover', backgroundColor: colors.surfaceRaised }}
          />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 700 }}>
              Foto de {place}
            </Typography>
            <Typography variant="caption" noWrap sx={{ display: 'block', color: 'text.secondary' }}>
              {file.name} · {formatFileSize(file.size)}
            </Typography>
            <Button size="small" variant="text" onClick={openPicker} disabled={disabled} aria-label={`Cambiar la foto de ${place}`} sx={{ mt: 0.5, ml: -0.75, px: 0.75, py: 0.25, minWidth: 0 }}>
              Cambiar
            </Button>
          </Box>
          <IconButton aria-label={`Quitar foto de ${place}`} onClick={() => onChange(null)} disabled={disabled}>
            <CloseRounded />
          </IconButton>
        </Stack>
      ) : (
        <Box
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-label={`Subir foto de ${place}`}
          aria-disabled={disabled}
          onClick={openPicker}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openPicker();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!disabled) accept(e.dataTransfer.files?.[0]);
          }}
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 0.5,
            px: compact ? 1 : 2,
            py: compact ? 1.5 : 3,
            minHeight: compact ? 92 : undefined,
            justifyContent: compact ? 'center' : undefined,
            height: compact ? '100%' : undefined,
            boxSizing: compact ? 'border-box' : undefined,
            textAlign: 'center',
            cursor: disabled ? 'not-allowed' : 'pointer',
            borderRadius: '20px',
            border: `2px dashed ${alpha(colors.mint, dragging ? 0.95 : 0.38)}`,
            backgroundColor: alpha(colors.mint, dragging ? 0.12 : 0.035),
            transition: 'all .2s ease',
            outline: 'none',
            '&:hover, &:focus-visible': {
              borderColor: colors.mint,
              backgroundColor: alpha(colors.mint, 0.08),
            },
          }}
        >
          {!compact && <CloudUploadRounded sx={{ fontSize: 36, color: colors.mint }} />}
          <Typography sx={{ fontWeight: 700, color: compact ? 'success.light' : undefined }}>
            {compact ? '＋ ' : ''}Foto de {place}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {compact ? 'Cámara o galería' : `Arrastra la imagen o haz clic · JPG, PNG o WEBP (máx. ${MAX_PHOTO_MB} MB)`}
          </Typography>
        </Box>
      )}

      {error && (
        <FormHelperText error role="alert" sx={{ mx: 1.75 }}>
          {error}
        </FormHelperText>
      )}
    </Box>
  );
}
