import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Drawer from '@mui/material/Drawer';
import Snackbar from '@mui/material/Snackbar';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import Sidebar from './Sidebar';
import TopbarDIOR from './TopbarDIOR';
import BettorDialog from '@/components/bettors/BettorDialog';
import { BankProvider } from '@/context/BankContext';
import { NotificationsProvider } from '@/context/NotificationsContext';
import { WhatsappProvider } from '@/context/WhatsappContext';
import useRegion from '@/hooks/useRegion';

/**
 * Estructura de la app autenticada: barra lateral + topbar persistente + contenido.
 * Aquí viven los estados de interfaz compartidos (buscador y los diálogos "Nueva pelea" y "Agregar apostador")
 * que la página recibe con useOutletContext().
 */
export default function AppLayout() {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const navigate = useNavigate();
  const onDashboard = useLocation().pathname === '/';

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [regionCode] = useRegion();
  const [bettorState, setBettorState] = useState({ open: false, bettor: null }); // sin `bettor`, uno nuevo
  const [agendaVersion, setAgendaVersion] = useState(0); // sube al guardar: las pantallas de la agenda se recargan
  const [notice, setNotice] = useState({ open: false, message: '', severity: 'success' });
  const [roundsVersion, setRoundsVersion] = useState(0); // sube si una pelea se guardó después de salir de su diálogo

  // "Nueva pelea" vive en el dashboard: desde otra pantalla (p. ej. Apostadores) se vuelve a él y se abre el diálogo
  const openCreate = useCallback(() => {
    setCreateOpen(true);
    if (!onDashboard) navigate('/');
  }, [onDashboard, navigate]);
  const closeCreate = useCallback(() => setCreateOpen(false), []);

  const openBettor = useCallback((bettor = null) => setBettorState({ open: true, bettor }), []);
  const closeBettor = () => setBettorState((state) => ({ ...state, open: false }));
  const notifyBettor = useCallback((message) => {
    setAgendaVersion((version) => version + 1);
    setNotice({ open: true, message, severity: 'success' });
  }, []);
  const notifyLateRound = useCallback(({ saved, message }) => {
    setRoundsVersion((version) => version + 1);
    setNotice({ open: true, message, severity: saved ? 'success' : saved === false ? 'error' : 'warning' });
  }, []);

  // Al pasar a escritorio, el Drawer móvil debe cerrarse
  useEffect(() => {
    if (isDesktop) setDrawerOpen(false);
  }, [isDesktop]);

  const outletContext = useMemo(
    () => ({ search, onSearch: setSearch, createOpen, openCreate, closeCreate, openBettor, notifyBettor, agendaVersion, notifyLateRound, roundsVersion }),
    [search, createOpen, openCreate, closeCreate, openBettor, notifyBettor, agendaVersion, notifyLateRound, roundsVersion],
  );

  return (
    <BankProvider>
      <WhatsappProvider>
        <NotificationsProvider>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 3,
              mx: 'auto',
              maxWidth: 1680,
              minHeight: '100vh',
              p: { xs: 2, md: 3 },
            }}
          >
            {isDesktop && <Sidebar />}

            <Drawer open={drawerOpen && !isDesktop} onClose={() => setDrawerOpen(false)}>
              <Sidebar variant="drawer" onNavigate={() => setDrawerOpen(false)} />
            </Drawer>

            <Box component="main" sx={{ flex: 1, minWidth: 0 }}>
              <TopbarDIOR
                showMenuButton={!isDesktop}
                onMenu={() => setDrawerOpen(true)}
                onAddBettor={() => openBettor()}
              />
              <Outlet context={outletContext} />
            </Box>
          </Box>

          <BettorDialog
            open={bettorState.open}
            bettor={bettorState.bettor}
            regionCode={regionCode}
            onClose={closeBettor}
            onSaved={(bettor) => {
              closeBettor();
              notifyBettor(bettorState.bettor ? `Se guardaron los cambios de ${bettor.name}.` : `${bettor.name} ya está en la agenda.`);
            }}
          />
          <Snackbar
            open={notice.open}
            autoHideDuration={notice.severity === 'success' ? 5000 : null} // un problema queda hasta cerrarlo
            onClose={(_, reason) => reason !== 'clickaway' && setNotice((state) => ({ ...state, open: false }))}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
          >
            <Alert severity={notice.severity} variant="filled" onClose={() => setNotice((state) => ({ ...state, open: false }))} sx={{ width: '100%', fontWeight: 600 }}>
              {notice.message}
            </Alert>
          </Snackbar>
        </NotificationsProvider>
      </WhatsappProvider>
    </BankProvider>
  );
}
