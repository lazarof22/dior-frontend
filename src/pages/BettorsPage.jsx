import { useCallback, useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useOutletContext } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Link from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import PersonOffRounded from '@mui/icons-material/PersonOffRounded';
import RestoreRounded from '@mui/icons-material/RestoreRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import ExemptMark from '@/components/common/ExemptMark';
import GlassCard from '@/components/common/GlassCard';
import { getErrorMessage } from '@/api/axiosClient';
import { getBettors, updateBettor } from '@/api/bettors.api';
import { BETTORS_PATH, CURRENCIES } from '@/config/app';
import { colors } from '@/theme/palette';
import { formatNet, netColor } from '@/utils/balance';
import { initials, plural } from '@/utils/format';

const SEARCH_DELAY = 250;

/** Cómo va esta semana, con una línea por cada moneda en la que tuvo movimiento. */
function WeekBalance({ balances }) {
  const lines = CURRENCIES.filter((code) => balances[code].today !== 0 || balances[code].week !== 0);
  if (lines.length === 0) {
    return (
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        Sin saldo esta semana
      </Typography>
    );
  }
  return lines.map((code) => (
    <Stack key={code} direction="row" useFlexGap sx={{ flexWrap: 'wrap', columnGap: 2, color: 'text.secondary', fontSize: '0.8125rem', fontVariantNumeric: 'tabular-nums' }}>
      {[
        ['Hoy', balances[code].today],
        ['Semana', balances[code].week],
      ].map(([label, value]) => (
        <span key={label}>
          {label}{' '}
          <Box component="span" sx={{ fontWeight: 800, color: netColor(value) }}>
            {formatNet(value, code)}
          </Box>
        </span>
      ))}
    </Stack>
  ));
}

function BettorRow({ bettor, busy, onEdit, onToggle }) {
  const historyPath = `${BETTORS_PATH}/${encodeURIComponent(bettor.id)}`;
  return (
    <Box
      data-testid="bettor-row"
      sx={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        px: 1.5,
        py: 1.25,
        borderRadius: '16px',
        backgroundColor: alpha('#FFFFFF', 0.03),
        border: `1px solid ${alpha('#FFFFFF', 0.07)}`,
        '&:hover': { backgroundColor: alpha(colors.mint, 0.07) },
      }}
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <Avatar sx={{ width: 40, height: 40, fontSize: 14, color: colors.mint, backgroundColor: colors.surfaceRaised, opacity: bettor.active ? 1 : 0.5 }}>
          {initials(bettor.name)}
        </Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
            {/* El enlace cubre toda la fila; los botones van por encima */}
            <Link
              component={RouterLink}
              to={historyPath}
              color="inherit"
              underline="none"
              noWrap
              sx={{ fontWeight: 700, '&::after': { content: '""', position: 'absolute', inset: 0, borderRadius: '16px' } }}
            >
              {bettor.name}
            </Link>
            {bettor.commissionExempt && <ExemptMark />}
            {!bettor.active && <Chip size="small" variant="outlined" label="Desactivado" sx={{ height: 22, color: 'text.secondary' }} />}
          </Stack>
          <Typography variant="body2" sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
            {bettor.phone}
          </Typography>
        </Box>
        <Stack direction="row" spacing={0.5} sx={{ position: 'relative', zIndex: 1 }}>
          <Tooltip title="Editar">
            <IconButton size="small" aria-label={`Editar a ${bettor.name}`} onClick={() => onEdit(bettor)} sx={{ color: colors.mint }}>
              <EditRounded fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title={bettor.active ? 'Desactivar' : 'Reactivar'}>
            <span>
              <IconButton
                size="small"
                disabled={busy}
                aria-label={`${bettor.active ? 'Desactivar' : 'Reactivar'} a ${bettor.name}`}
                onClick={() => onToggle(bettor)}
                sx={{ color: bettor.active ? colors.redSoft : colors.mint }}
              >
                {bettor.active ? <PersonOffRounded fontSize="small" /> : <RestoreRounded fontSize="small" />}
              </IconButton>
            </span>
          </Tooltip>
        </Stack>
      </Stack>

      {/* mt auto: con dos por fila, los pies quedan a la misma altura */}
      <Stack direction="row" spacing={1} sx={{ mt: 'auto', pt: 0.75, alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <Box sx={{ minWidth: 0 }}>{bettor.balances && <WeekBalance balances={bettor.balances} />}</Box>
        <Button
          component={RouterLink}
          to={historyPath}
          size="small"
          aria-label={`Ver historial de ${bettor.name}`}
          endIcon={<ChevronRightRounded />}
          sx={{ position: 'relative', zIndex: 1, flexShrink: 0, py: 0.25, whiteSpace: 'nowrap', color: colors.mint }}
        >
          Ver historial
        </Button>
      </Stack>
    </Box>
  );
}

/**
 * Pantalla "Apostadores" (/apostadores): la agenda. Cada nombre es único porque la lista de WhatsApp trae solo
 * nombres. Desactivar saca a alguien de las peleas nuevas sin borrar su historial. Cada fila dice cómo
 * va hoy y en la semana, y lleva a su historial.
 */
export default function BettorsPage() {
  const { openBettor, notifyBettor, agendaVersion } = useOutletContext();
  const [search, setSearch] = useState('');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [state, setState] = useState({ bettors: null, error: null });
  const [busyId, setBusyId] = useState(null);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const request = ++requestRef.current; // solo cuenta la última búsqueda, aunque una anterior tarde más
    try {
      const bettors = await getBettors({ search, includeInactive });
      if (request === requestRef.current) setState({ bettors, error: null });
    } catch (error) {
      if (request === requestRef.current) setState({ bettors: null, error: getErrorMessage(error, 'No se pudo cargar la agenda.') });
    }
  }, [search, includeInactive]);

  useEffect(() => {
    const timer = setTimeout(load, search ? SEARCH_DELAY : 0);
    return () => clearTimeout(timer);
  }, [load, search, agendaVersion]);

  const handleToggle = async (bettor) => {
    setBusyId(bettor.id);
    try {
      await updateBettor(bettor.id, { active: !bettor.active });
      notifyBettor(bettor.active ? `${bettor.name} quedó desactivado. Su historial se conserva.` : `${bettor.name} vuelve a estar en la agenda.`);
    } catch (error) {
      setState((prev) => ({ ...prev, error: getErrorMessage(error, 'No se pudo guardar el cambio.') }));
    } finally {
      setBusyId(null);
    }
  };

  const { bettors, error } = state;

  return (
    <Stack spacing={3} sx={{ minWidth: 0 }}>
      <Box component="header">
        <Typography variant="h4" component="h1">
          Apostadores
        </Typography>
        <Typography variant="body2" sx={{ mt: 0.5, color: 'text.secondary' }}>
          No puede haber dos con el mismo nombre: la lista de WhatsApp trae solo nombres, y así cada mensaje llega a quien corresponde.
        </Typography>
      </Box>

      <GlassCard elevation={0} component="section" aria-label="Agenda" sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack direction="row" spacing={2} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 2 }}>
          <TextField
            size="small"
            type="search"
            placeholder="Buscar por nombre o teléfono"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ flex: 1, minWidth: 220, maxWidth: { sm: 380 } }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRounded fontSize="small" />
                  </InputAdornment>
                ),
              },
              htmlInput: { 'aria-label': 'Buscar apostador', maxLength: 100, autoComplete: 'off' },
            }}
          />
          <FormControlLabel
            control={<Switch checked={includeInactive} onChange={(e) => setIncludeInactive(e.target.checked)} />}
            label="Ver desactivados"
            sx={{ mr: 0 }}
          />
          {bettors && (
            <Typography variant="body2" role="status" sx={{ ml: { sm: 'auto' }, color: 'text.secondary' }}>
              {plural(bettors.length, 'apostador', 'apostadores')}
            </Typography>
          )}
        </Stack>

        {error && (
          <Alert
            severity="error"
            variant="outlined"
            sx={{ mb: 2 }}
            action={
              <Button color="inherit" size="small" onClick={load}>
                Reintentar
              </Button>
            }
          >
            {error}
          </Alert>
        )}

        {!bettors && !error && (
          <Stack spacing={1}>
            {[0, 1, 2, 3].map((item) => (
              <Skeleton key={item} variant="rounded" height={104} sx={{ borderRadius: '16px' }} />
            ))}
          </Stack>
        )}

        {bettors?.length === 0 && (
          <Stack spacing={1.5} sx={{ py: 4, alignItems: 'center', textAlign: 'center' }}>
            <Typography sx={{ color: 'text.secondary' }}>
              {search.trim() ? `Nadie coincide con «${search.trim()}».` : 'La agenda está vacía. Agrega a quienes aparecen en tu lista de WhatsApp.'}
            </Typography>
            {!search.trim() && (
              <Button variant="outlined" onClick={() => openBettor()}>
                Agregar el primero
              </Button>
            )}
          </Stack>
        )}

        {bettors?.length > 0 && (
          <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' } }}>
            {bettors.map((bettor) => (
              <BettorRow key={bettor.id} bettor={bettor} busy={busyId === bettor.id} onEdit={openBettor} onToggle={handleToggle} />
            ))}
          </Box>
        )}
      </GlassCard>
    </Stack>
  );
}
