import { useEffect, useRef, useState } from 'react';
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
import { colors } from '@/theme/palette';
import { formatFileSize } from '@/utils/format';

/**
 * Selector de archivo con arrastrar y soltar: "Subir foto de la apuesta" (Readme §3.5).
 * `file` / `onChange(file | null)` controlan el estado desde el padre.
 */
export default function PhotoDropzone({ file, onChange, required = false, disabled = false }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);

  // URL de vista previa (se libera al cambiar o desmontar)
  useEffect(() => {
    if (!file) {
      setPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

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
        onChange={(e) => {
          accept(e.target.files?.[0]);
          e.target.value = ''; // permite volver a elegir el mismo archivo
        }}
      />

      {file ? (
        <Stack
          direction="row"
          spacing={2}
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
            alt="Vista previa de la foto de la apuesta"
            sx={{ width: 72, height: 72, flexShrink: 0, borderRadius: '14px', objectFit: 'cover', backgroundColor: colors.surfaceRaised }}
          />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 700 }}>
              {file.name}
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {formatFileSize(file.size)} · lista para enviar
            </Typography>
          </Box>
          <Button size="small" variant="text" onClick={openPicker} disabled={disabled}>
            Cambiar
          </Button>
          <IconButton aria-label="Quitar foto" onClick={() => onChange(null)} disabled={disabled}>
            <CloseRounded />
          </IconButton>
        </Stack>
      ) : (
        <Box
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-label="Subir foto de la apuesta"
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
            px: 2,
            py: 3,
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
          <CloudUploadRounded sx={{ fontSize: 36, color: colors.mint }} />
          <Typography sx={{ fontWeight: 700 }}>
            Subir foto de la apuesta{required ? ' *' : ''}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Arrastra la imagen aquí o haz clic para seleccionarla · JPG, PNG o WEBP (máx. {MAX_PHOTO_MB} MB)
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
