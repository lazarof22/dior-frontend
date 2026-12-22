import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import AccountBalanceRounded from '@mui/icons-material/AccountBalanceRounded';
import CalculateRounded from '@mui/icons-material/CalculateRounded';
import ChatBubbleRounded from '@mui/icons-material/ChatBubbleRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import EmojiEventsRounded from '@mui/icons-material/EmojiEventsRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import EventRounded from '@mui/icons-material/EventRounded';
import HomeRounded from '@mui/icons-material/HomeRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import ShieldRounded from '@mui/icons-material/ShieldRounded';
import WhatsApp from '@mui/icons-material/WhatsApp';
import GlassCard from '@/components/common/GlassCard';
import StatusDot from '@/components/common/StatusDot';
import { useAuth } from '@/context/AuthContext';
import { useBank } from '@/context/BankContext';
import { useWhatsapp } from '@/context/WhatsappContext';
import useRegion from '@/hooks/useRegion';
import { API_URL, USE_MOCK, WHATSAPP_PATH } from '@/config/app';
import { colors } from '@/theme/palette';
import { initials, scrollToId } from '@/utils/format';
import { REGION_LIST } from '@/utils/regions';
import { connectionStatus } from '@/utils/whatsappStatus';

const apiHost = () => {
  try {
    return new URL(API_URL).host;
  } catch {
    return API_URL;
  }
};

/** Barra vertical de color menta que marca el ítem activo (como en la imagen). */
const activeBar = {
  '&::before': {
    content: '""',
    position: 'absolute',
    left: 2,
    top: '50%',
    height: 26,
    width: 3,
    transform: 'translateY(-50%)',
    borderRadius: 3,
    backgroundColor: colors.aqua,
    boxShadow: `0 0 12px ${alpha(colors.aqua, 0.8)}`,
  },
};

function NavItem({ icon, label, selected = false, onClick, trailing, sx }) {
  return (
    <ListItemButton
      selected={selected}
      onClick={onClick}
      sx={[
        { position: 'relative', py: 1.25, px: 1.75, mb: 0.5 },
        selected && activeBar,
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <ListItemIcon sx={selected ? { color: '#FFFFFF' } : undefined}>{icon}</ListItemIcon>
      <ListItemText
        primary={label}
        sx={{
          '& .MuiListItemText-primary': {
            fontSize: '1rem',
            fontWeight: selected ? 700 : 500,
            color: selected ? '#FFFFFF' : 'rgba(244,248,247,0.82)',
          },
        }}
      />
      {trailing}
    </ListItemButton>
  );
}

/**
 * Barra lateral (diseño aprobado): perfil del operador, navegación y dos tarjetas de estado.
 * `onCreate` abre el diálogo "Crear Apuesta"; `onNavigate` cierra el Drawer en móvil.
 */
export default function Sidebar({ onCreate, onNavigate, variant = 'permanent' }) {
  const { operator, logout } = useAuth();
  const { error: bankError } = useBank();
  const [regionCode, setRegion] = useRegion();
  const [eventsOpen, setEventsOpen] = useState(true);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const onDashboard = pathname === '/';
  const whatsapp = connectionStatus(useWhatsapp().connection);

  // Historial y Banco están en el dashboard: desde otra pantalla (Editar ronda) se vuelve a él y se baja hasta la sección
  const goTo = (id) => () => (onDashboard ? scrollToId(id) : navigate({ pathname: '/', hash: `#${id}` }));

  const run = (fn) => () => {
    fn();
    onNavigate?.();
  };
  const connected = !bankError;

  return (
    <GlassCard
      component="aside"
      elevation={0}
      sx={[
        {
          display: 'flex',
          flexDirection: 'column',
          width: 264,
          flexShrink: 0,
          p: 2.5,
          background: `linear-gradient(180deg, ${colors.sidebarTop} 0%, ${colors.sidebarMid} 42%, ${colors.sidebarBottom} 100%)`,
        },
        variant === 'permanent'
          ? { position: 'sticky', top: 24, height: 'calc(100vh - 48px)', overflowY: 'auto' }
          : { height: '100%', borderRadius: 0, width: 280 },
      ]}
    >
      {/* Perfil */}
      <Stack
        direction="row"
        spacing={1.5}
        sx={{ alignItems: 'center', pb: 2.5, mb: 1.5, borderBottom: `1px solid ${alpha(colors.mintSoft, 0.14)}` }}
      >
        <Avatar
          sx={{
            width: 48,
            height: 48,
            fontSize: 16,
            color: colors.mint,
            backgroundColor: colors.surfaceRaised,
            border: `2px solid ${alpha(colors.mint, 0.55)}`,
          }}
        >
          {initials(operator?.name)}
        </Avatar>
        <Box sx={{ minWidth: 0 }}>
          <Typography noWrap sx={{ fontWeight: 700, lineHeight: 1.25 }}>
            {operator?.name ?? 'Operador'}
          </Typography>
          <Typography variant="body2" noWrap sx={{ color: 'text.secondary' }}>
            {operator?.username ? `@${operator.username}` : 'Acceso único'}
          </Typography>
        </Box>
      </Stack>

      {/* Navegación */}
      <List component="nav" aria-label="Navegación principal" disablePadding sx={{ flex: 1 }}>
        <NavItem
          icon={<HomeRounded />}
          label="Dashboard"
          selected={onDashboard}
          onClick={run(() => (onDashboard ? window.scrollTo({ top: 0, behavior: 'smooth' }) : navigate('/')))}
        />

        <NavItem
          icon={<EventRounded />}
          label="Eventos"
          onClick={() => setEventsOpen((open) => !open)}
          trailing={
            <KeyboardArrowDownRounded
              fontSize="small"
              sx={{ color: 'text.secondary', transition: 'transform .2s', transform: eventsOpen ? 'rotate(180deg)' : 'none' }}
            />
          }
        />
        <Collapse in={eventsOpen} timeout="auto" unmountOnExit>
          <List disablePadding sx={{ pl: 4.5, pb: 0.5 }}>
            {REGION_LIST.map((r) => (
              <ListItemButton
                key={r.code}
                selected={onDashboard && regionCode === r.code}
                onClick={run(() => {
                  setRegion(r.code);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                })}
                sx={{ py: 0.75, px: 1.5, minHeight: 36, '&.Mui-selected': { backgroundColor: 'transparent' } }}
              >
                <ListItemText
                  primary={r.label}
                  sx={{
                    '& .MuiListItemText-primary': {
                      fontSize: '0.84rem',
                      whiteSpace: 'nowrap',
                      fontWeight: regionCode === r.code ? 700 : 500,
                      color: regionCode === r.code ? colors.mint : colors.textSecondary,
                    },
                  }}
                />
              </ListItemButton>
            ))}
          </List>
        </Collapse>

        <NavItem icon={<CalculateRounded />} label="Calculadora" onClick={run(() => onCreate?.())} />
        <NavItem icon={<EmojiEventsRounded />} label="Historial" onClick={run(goTo('historial'))} />
        <NavItem
          icon={<AccountBalanceRounded />}
          label="Banco"
          onClick={run(goTo('banco'))}
          trailing={
            <Chip
              label="5%"
              size="small"
              sx={{
                height: 22,
                fontSize: 12,
                fontWeight: 800,
                color: '#002911',
                backgroundColor: colors.green,
              }}
            />
          }
        />
        <NavItem
          icon={<WhatsApp />}
          label="WhatsApp"
          selected={pathname === WHATSAPP_PATH}
          onClick={run(() => navigate(WHATSAPP_PATH))}
          trailing={<StatusDot color={whatsapp.color} label={`WhatsApp: ${whatsapp.label}`} />}
        />
      </List>

      {/* Tarjetas inferiores */}
      <Stack spacing={1.5} sx={{ mt: 2 }}>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1.25,
            p: 1.5,
            borderRadius: '18px',
            backgroundColor: alpha('#0A2733', 0.75),
            border: `1px solid ${alpha('#FFFFFF', 0.08)}`,
          }}
        >
          <ChatBubbleRounded sx={{ color: 'text.secondary' }} />
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
              Servidor
            </Typography>
            <Typography variant="caption" noWrap sx={{ display: 'block', color: 'text.secondary' }}>
              {connected ? (USE_MOCK ? 'Modo demo' : apiHost()) : 'Sin conexión'}
            </Typography>
          </Box>
          {connected ? (
            <CheckCircleRounded sx={{ color: 'success.main', fontSize: 22 }} aria-label="Conectado" />
          ) : (
            <ErrorOutlineRounded sx={{ color: 'error.main', fontSize: 22 }} aria-label="Sin conexión" />
          )}
        </Box>

        <ButtonBase
          onClick={run(logout)}
          aria-label="Cerrar sesión"
          sx={{
            flexDirection: 'column',
            gap: 0.75,
            py: 2,
            borderRadius: '20px',
            backgroundColor: alpha('#212C33', 0.55),
            border: `1px solid ${alpha('#FFFFFF', 0.08)}`,
            transition: 'background-color .2s, border-color .2s',
            '&:hover': { backgroundColor: alpha(colors.mint, 0.1), borderColor: alpha(colors.mint, 0.4) },
          }}
        >
          <Box
            sx={{
              display: 'grid',
              placeItems: 'center',
              width: 40,
              height: 40,
              borderRadius: '14px',
              color: colors.aqua,
              background: `linear-gradient(135deg, ${alpha(colors.mint, 0.35)}, ${alpha(colors.emerald, 0.35)})`,
              boxShadow: `0 0 24px ${alpha(colors.mint, 0.35)}`,
            }}
          >
            <ShieldRounded />
          </Box>
          <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
            Sesión del operador
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            Cerrar sesión
          </Typography>
        </ButtonBase>
      </Stack>
    </GlassCard>
  );
}
