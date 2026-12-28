import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Fade from '@mui/material/Fade';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import LockRounded from '@mui/icons-material/LockRounded';
import PersonRounded from '@mui/icons-material/PersonRounded';
import VisibilityOffRounded from '@mui/icons-material/VisibilityOffRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import DiorLogo from '@/components/common/DiorLogo';
import GlassCard from '@/components/common/GlassCard';
import { getErrorMessage } from '@/api/axiosClient';
import { useAuth } from '@/context/AuthContext';
import { MOCK_CREDENTIALS, USE_MOCK } from '@/config/app';
import { colors } from '@/theme/palette';

/**
 * Acceso único del operador (Readme §3.1 · POST /api/auth/operator-login).
 * Sin enlaces de registro ni de recuperación de contraseña.
 */
export default function OperatorLoginPage() {
  const { isAuthenticated, sessionEnded, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from ? `${location.state.from.pathname}${location.state.from.search ?? ''}` : '/';

  const [form, setForm] = useState({ username: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [touched, setTouched] = useState(false);

  if (isAuthenticated) return <Navigate to={from} replace />;

  const missing = {
    username: !form.username.trim(),
    password: !form.password,
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setTouched(true);
    setError(null);
    if (missing.username || missing.password) return;

    setSubmitting(true);
    try {
      await login({ username: form.username.trim(), password: form.password });
      navigate(from, { replace: true });
    } catch (e) {
      setError(getErrorMessage(e, 'No se pudo iniciar sesión.'));
      setSubmitting(false);
    }
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2 }}>
      <Fade in appear timeout={600}>
        <GlassCard
          elevation={0}
          sx={{
            width: '100%',
            maxWidth: 440,
            p: { xs: 3.5, sm: 5 },
            borderRadius: '32px',
            backgroundImage: `radial-gradient(120% 60% at 50% 115%, ${alpha(colors.mint, 0.22)} 0%, transparent 62%), linear-gradient(180deg, ${alpha('#FFFFFF', 0.05)}, ${alpha('#FFFFFF', 0.012)})`,
          }}
        >
          <Stack spacing={0.5} sx={{ alignItems: 'center', textAlign: 'center', mb: 4 }}>
            <DiorLogo size="xl" />
            <Typography variant="overline" sx={{ mt: 3, color: 'primary.main' }}>
              Acceso del operador
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              Panel de apuestas · acceso restringido
            </Typography>
          </Stack>

          {sessionEnded && (
            <Alert severity="info" variant="outlined" sx={{ mb: 2.5 }}>
              Tu sesión terminó. Vuelve a entrar para seguir.
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit} noValidate>
            <Stack spacing={2.25}>
              <TextField
                label="Usuario"
                autoFocus
                fullWidth
                value={form.username}
                onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                error={touched && missing.username}
                helperText={touched && missing.username ? 'Escribe tu usuario' : undefined}
                disabled={submitting}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <PersonRounded fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                  htmlInput: { autoComplete: 'username', autoCapitalize: 'none', spellCheck: false },
                }}
              />

              <TextField
                label="Contraseña"
                fullWidth
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                error={touched && missing.password}
                helperText={touched && missing.password ? 'Escribe tu contraseña' : undefined}
                disabled={submitting}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <LockRounded fontSize="small" />
                      </InputAdornment>
                    ),
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          edge="end"
                          aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                          onClick={() => setShowPassword((s) => !s)}
                          onMouseDown={(e) => e.preventDefault()}
                        >
                          {showPassword ? <VisibilityOffRounded /> : <VisibilityRounded />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  },
                  htmlInput: { autoComplete: 'current-password' },
                }}
              />

              {error && (
                <Alert severity="error" role="alert">
                  {error}
                </Alert>
              )}

              <Button type="submit" variant="contained" color="primary" size="large" fullWidth loading={submitting} sx={{ height: 52 }}>
                Ingresar
              </Button>
            </Stack>
          </Box>

          {USE_MOCK && MOCK_CREDENTIALS && (
            <Alert
              severity="info"
              variant="outlined"
              sx={{ mt: 3, '& .MuiAlert-message': { width: '100%' } }}
              action={
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => setForm({ username: MOCK_CREDENTIALS.username, password: MOCK_CREDENTIALS.password })}
                >
                  Rellenar
                </Button>
              }
            >
              <strong>Modo demo.</strong> Usuario <code>{MOCK_CREDENTIALS.username}</code> · clave <code>{MOCK_CREDENTIALS.password}</code>
            </Alert>
          )}
        </GlassCard>
      </Fade>
    </Box>
  );
}
