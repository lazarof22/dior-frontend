import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Drawer from '@mui/material/Drawer';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import Sidebar from './Sidebar';
import TopbarDIOR from './TopbarDIOR';
import { BankProvider } from '@/context/BankContext';
import { NotificationsProvider } from '@/context/NotificationsContext';
import { WhatsappProvider } from '@/context/WhatsappContext';

/**
 * Estructura de la app autenticada: barra lateral + topbar persistente + contenido.
 * Aquí viven los estados de interfaz compartidos (buscador y diálogo "Crear Apuesta")
 * que la página recibe con useOutletContext().
 */
export default function AppLayout() {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const navigate = useNavigate();
  const onDashboard = useLocation().pathname === '/';

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [create, setCreate] = useState({ open: false, side: 'AZUL' });

  // "Crear Apuesta" vive en el dashboard: desde otra pantalla (p. ej. Editar ronda) se vuelve a él y se abre el diálogo
  const openCreate = useCallback(
    (side = 'AZUL') => {
      setCreate({ open: true, side });
      if (!onDashboard) navigate('/');
    },
    [onDashboard, navigate],
  );
  const closeCreate = useCallback(() => setCreate((c) => ({ ...c, open: false })), []);

  // Al pasar a escritorio, el Drawer móvil debe cerrarse
  useEffect(() => {
    if (isDesktop) setDrawerOpen(false);
  }, [isDesktop]);

  const outletContext = useMemo(
    () => ({ search, createOpen: create.open, createSide: create.side, openCreate, closeCreate }),
    [search, create, openCreate, closeCreate],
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
            {isDesktop && <Sidebar onCreate={() => openCreate()} />}

            <Drawer open={drawerOpen && !isDesktop} onClose={() => setDrawerOpen(false)}>
              <Sidebar variant="drawer" onCreate={() => openCreate()} onNavigate={() => setDrawerOpen(false)} />
            </Drawer>

            <Box component="main" sx={{ flex: 1, minWidth: 0 }}>
              <TopbarDIOR
                showMenuButton={!isDesktop}
                onMenu={() => setDrawerOpen(true)}
                onCreate={() => openCreate()}
                search={search}
                onSearch={onDashboard ? setSearch : undefined}
              />
              <Outlet context={outletContext} />
            </Box>
          </Box>
        </NotificationsProvider>
      </WhatsappProvider>
    </BankProvider>
  );
}
