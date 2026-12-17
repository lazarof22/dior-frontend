import { useState } from 'react';
import AppBar from '@mui/material/AppBar';
import Avatar from '@mui/material/Avatar';
import Badge from '@mui/material/Badge';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import InputBase from '@mui/material/InputBase';
import ListItemIcon from '@mui/material/ListItemIcon';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Skeleton from '@mui/material/Skeleton';
import Toolbar from '@mui/material/Toolbar';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { keyframes } from '@emotion/react';
import AddRounded from '@mui/icons-material/AddRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import MenuRounded from '@mui/icons-material/MenuRounded';
import NotificationsNoneRounded from '@mui/icons-material/NotificationsNoneRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import DiorLogo from '@/components/common/DiorLogo';
import { useAuth } from '@/context/AuthContext';
import { useBank } from '@/context/BankContext';
import { useNotifications } from '@/context/NotificationsContext';
import useCountUp from '@/hooks/useCountUp';
import { BANK_LABEL } from '@/config/app';
import { colors } from '@/theme/palette';
import { formatMoney, initials, timeAgo } from '@/utils/format';

const pulse = keyframes`
  0%   { box-shadow: 0 0 0 0 ${alpha(colors.mint, 0.65)}; }
  70%  { box-shadow: 0 0 0 9px ${alpha(colors.mint, 0)}; }
  100% { box-shadow: 0 0 0 0 ${alpha(colors.mint, 0)}; }
`;

const glassPill = {
  display: 'flex',
  alignItems: 'center',
  gap: 1,
  height: 46,
  px: 2,
  borderRadius: 999,
  backgroundColor: alpha('#FFFFFF', 0.05),
  border: `1px solid ${alpha('#FFFFFF', 0.09)}`,
  backdropFilter: 'blur(14px)',
};

/**
 * Barra superior persistente (Readme §3.2):
 *  - logotipo DIOR a la izquierda (+ botón "Crear Apuesta")
 *  - a la derecha, píldora de alto contraste con el banco acumulado en tiempo real (USD y CUP)
 *  - campana de notificaciones, menú del operador y buscador
 */
export default function TopbarDIOR({ onMenu, showMenuButton = false, onCreate, search, onSearch }) {
  const { operator, logout } = useAuth();
  const { balances, loading } = useBank();
  const { items, unread, markAllRead } = useNotifications();
  const animatedUSD = useCountUp(balances?.USD);
  const animatedCUP = useCountUp(balances?.CUP);
  // El CUP se escribe en miles y casi siempre es entero: durante la animación no se muestran decimales
  const shownCUP = Number.isInteger(balances?.CUP) ? Math.round(animatedCUP) : animatedCUP;
  const waiting = loading && balances == null;

  const [bellAnchor, setBellAnchor] = useState(null);
  const [userAnchor, setUserAnchor] = useState(null);

  const openBell = (event) => {
    setBellAnchor(event.currentTarget);
    markAllRead();
  };

  return (
    <AppBar
      position="static"
      color="transparent"
      elevation={0}
      sx={{ backgroundColor: 'transparent', backgroundImage: 'none', mb: 3 }}
    >
      <Toolbar disableGutters sx={{ gap: 1.5, rowGap: 1.5, flexWrap: 'wrap', minHeight: 'unset' }}>
        {showMenuButton && (
          <IconButton aria-label="Abrir menú" onClick={onMenu} sx={{ ...glassPill, width: 46, px: 0, justifyContent: 'center' }}>
            <MenuRounded />
          </IconButton>
        )}

        {/* Logotipo */}
        <Box sx={{ ...glassPill, pl: 2.25, pr: 2.5 }}>
          <DiorLogo size="sm" />
        </Box>

        {/* Crear apuesta (mismo lugar y estilo que el botón "Deposit" de la imagen) */}
        <Button
          variant="contained"
          color="primary"
          size="large"
          onClick={() => onCreate?.()}
          endIcon={
            <Box
              component="span"
              sx={{ display: 'grid', placeItems: 'center', width: 26, height: 26, borderRadius: '50%', backgroundColor: '#021310', color: colors.mint }}
            >
              <AddRounded sx={{ fontSize: 18 }} />
            </Box>
          }
          sx={{ height: 46, pl: 3, pr: 1.5 }}
        >
          Crear Apuesta
        </Button>

        <Box sx={{ flexGrow: 1 }} />

        {/* Contador en vivo del banco */}
        <Box
          role="status"
          aria-live="polite"
          aria-label={`${BANK_LABEL}: ${formatMoney(balances?.USD ?? 0)} y ${formatMoney(balances?.CUP ?? 0, 'CUP')}`}
          sx={{
            ...glassPill,
            gap: 1.5,
            pl: 2,
            pr: 2.5,
            backgroundColor: alpha(colors.mint, 0.1),
            border: `1px solid ${alpha(colors.mint, 0.55)}`,
            boxShadow: `0 0 0 4px ${alpha(colors.mint, 0.06)}, 0 12px 32px -14px ${alpha(colors.mint, 0.6)}`,
          }}
        >
          <Box
            sx={{
              width: 9,
              height: 9,
              flexShrink: 0,
              borderRadius: '50%',
              backgroundColor: colors.mint,
              animation: `${pulse} 2s infinite`,
              '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
            }}
          />
          <Box>
            <Typography
              sx={{
                display: { xs: 'none', sm: 'block' },
                fontSize: 10.5,
                fontWeight: 800,
                letterSpacing: '0.08em',
                lineHeight: 1.1,
                color: colors.mint,
              }}
            >
              {BANK_LABEL}
            </Typography>
            {/* Dos contadores: USD y CUP */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
              <Typography sx={{ fontSize: 17, fontWeight: 800, lineHeight: 1.25, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                {waiting ? <Skeleton width={72} sx={{ display: 'inline-block' }} /> : formatMoney(animatedUSD)}
              </Typography>
              <Box component="span" aria-hidden sx={{ width: '1px', alignSelf: 'stretch', my: 0.5, backgroundColor: alpha(colors.mint, 0.4) }} />
              <Typography sx={{ fontSize: 17, fontWeight: 800, lineHeight: 1.25, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                {waiting ? <Skeleton width={84} sx={{ display: 'inline-block' }} /> : formatMoney(shownCUP, 'CUP')}
              </Typography>
            </Box>
          </Box>
        </Box>

        {/* Notificaciones */}
        <Tooltip title="Notificaciones">
          <IconButton
            aria-label={`Notificaciones${unread ? `, ${unread} sin leer` : ''}`}
            onClick={openBell}
            sx={{ ...glassPill, width: 46, px: 0, justifyContent: 'center' }}
          >
            <Badge badgeContent={unread} color="primary" overlap="circular">
              <NotificationsNoneRounded />
            </Badge>
          </IconButton>
        </Tooltip>
        <Menu
          anchorEl={bellAnchor}
          open={Boolean(bellAnchor)}
          onClose={() => setBellAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{ paper: { sx: { width: 340, maxWidth: 'calc(100vw - 32px)', mt: 1 } } }}
        >
          <Typography variant="overline" sx={{ display: 'block', px: 1.5, pt: 0.5, pb: 0.5, color: 'text.secondary' }}>
            Notificaciones
          </Typography>
          {items.length === 0 && (
            <Typography variant="body2" sx={{ px: 1.5, py: 2, color: 'text.secondary' }}>
              No hay notificaciones por ahora.
            </Typography>
          )}
          {items.map((n) => (
            <MenuItem key={n.id} onClick={() => setBellAnchor(null)} sx={{ display: 'block', whiteSpace: 'normal' }}>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {n.title}
              </Typography>
              {n.body && (
                <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
                  {n.body}
                </Typography>
              )}
              <Typography variant="caption" sx={{ color: colors.textDisabled }}>
                {timeAgo(n.at)}
              </Typography>
            </MenuItem>
          ))}
        </Menu>

        {/* Operador */}
        <ButtonBase
          onClick={(e) => setUserAnchor(e.currentTarget)}
          aria-haspopup="menu"
          aria-label="Menú del operador"
          sx={{ ...glassPill, gap: 1, pl: 1, pr: 1.5 }}
        >
          <Avatar sx={{ width: 30, height: 30, fontSize: 12, color: colors.mint, backgroundColor: colors.surfaceRaised }}>
            {initials(operator?.name)}
          </Avatar>
          <Typography noWrap sx={{ display: { xs: 'none', sm: 'block' }, maxWidth: 110, fontWeight: 600 }}>
            {operator?.name ?? 'Operador'}
          </Typography>
          <KeyboardArrowDownRounded fontSize="small" sx={{ color: 'text.secondary' }} />
        </ButtonBase>
        <Menu
          anchorEl={userAnchor}
          open={Boolean(userAnchor)}
          onClose={() => setUserAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{ paper: { sx: { minWidth: 220, mt: 1 } } }}
        >
          <Box sx={{ px: 1.5, py: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              {operator?.name ?? 'Operador'}
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {operator?.username ? `@${operator.username}` : 'Acceso único de operador'}
            </Typography>
          </Box>
          <Divider sx={{ my: 0.5 }} />
          <MenuItem
            onClick={() => {
              setUserAnchor(null);
              logout();
            }}
          >
            <ListItemIcon sx={{ minWidth: 32 }}>
              <LogoutRounded fontSize="small" />
            </ListItemIcon>
            Cerrar sesión
          </MenuItem>
        </Menu>

        {/* Buscador (filtra el historial) */}
        <InputBase
          value={search}
          onChange={(e) => onSearch?.(e.target.value)}
          placeholder="Buscar en el historial…"
          slotProps={{ input: { 'aria-label': 'Buscar en el historial' } }}
          endAdornment={<SearchRounded sx={{ color: 'text.secondary' }} />}
          sx={{
            ...glassPill,
            order: { xs: 99, lg: 0 },
            flexBasis: { xs: '100%', lg: 'auto' },
            width: { lg: 250 },
            pr: 1.75,
            fontSize: '0.9rem',
            '&.Mui-focused': { borderColor: alpha(colors.mint, 0.6), boxShadow: `0 0 0 4px ${alpha(colors.mint, 0.12)}` },
          }}
        />
      </Toolbar>
    </AppBar>
  );
}
