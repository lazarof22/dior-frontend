import { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Fade from '@mui/material/Fade';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import PlaceRounded from '@mui/icons-material/PlaceRounded';
import BetSummaryCard from '@/components/dashboard/BetSummaryCard';
import EventHeroCard from '@/components/dashboard/EventHeroCard';
import TotalAssetCard from '@/components/dashboard/TotalAssetCard';
import CreateRoundDialog from '@/components/rounds/CreateRoundDialog';
import HistoryTable from '@/components/rounds/HistoryTable';
import { getHistory } from '@/api/rounds.api';
import { getErrorMessage } from '@/api/axiosClient';
import { useBank } from '@/context/BankContext';
import { useNotifications } from '@/context/NotificationsContext';
import useRegion from '@/hooks/useRegion';
import { colors } from '@/theme/palette';
import { formatMoney, round2 } from '@/utils/format';
import { REGION_LIST, REGIONS } from '@/utils/regions';

/**
 * Vista principal (Readme §3.3): <Tabs> por región — República Dominicana y Cuba —
 * con el evento activo, el botón de apuesta, el balance del banco y el historial de rondas
 * de la región elegida (GET /api/rounds/history).
 */
export default function DashboardPage() {
  const { search, createOpen, createSide, openCreate, closeCreate } = useOutletContext();
  const { refresh: refreshBank } = useBank();
  const { push } = useNotifications();

  const [regionCode, setRegion] = useRegion();
  const region = REGIONS[regionCode];

  const [history, setHistory] = useState({ rows: [], loading: true, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [toast, setToast] = useState({ open: false, severity: 'success', message: '' });

  // Historial de la región activa
  useEffect(() => {
    let ignore = false;
    setHistory((h) => ({ ...h, loading: true, error: null }));
    getHistory({ region: regionCode })
      .then((rows) => !ignore && setHistory({ rows, loading: false, error: null }))
      .catch(
        (error) =>
          !ignore &&
          setHistory({ rows: [], loading: false, error: getErrorMessage(error, 'No se pudo cargar el historial.') }),
      );
    return () => {
      ignore = true;
    };
  }, [regionCode, reloadKey]);

  // Monto movido por moneda: el CUP y el USD no se pueden sumar entre sí
  const totalsMoved = useMemo(() => {
    const totals = { USD: 0, CUP: 0 };
    history.rows
      .filter((r) => r.status === 'COMPLETED')
      .forEach((r) => {
        totals[r.currency] = round2((totals[r.currency] ?? 0) + r.totalBet);
      });
    return totals;
  }, [history.rows]);

  // "Distribuir" terminó bien: cierra el diálogo, actualiza el banco del header y añade la ronda al historial
  const handleDistributed = async ({ response, calculation }) => {
    closeCreate();
    refreshBank();
    setReloadKey((k) => k + 1);
    push({
      title: `Ronda distribuida · ${region.label}`,
      body: `${response.messagesSent} mensajes enviados por WhatsApp. Banco +${formatMoney(calculation.bankProfit, calculation.currency)}.`,
    });
    setToast({
      open: true,
      severity: 'success',
      message: `${response.message} ${response.messagesSent} mensajes enviados por WhatsApp.`,
    });
  };

  return (
    <Box
      sx={{
        display: 'grid',
        gap: 3,
        alignItems: 'start',
        gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) 384px' },
      }}
    >
      {/* Columna principal */}
      <Fade in appear timeout={500}>
        <Stack spacing={5} sx={{ minWidth: 0 }}>
          <Stack spacing={3}>
            <Stack
              direction="row"
              sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}
            >
              <Typography variant="h4" component="h1">
                Eventos Activos
              </Typography>

              <Tabs
                value={regionCode}
                onChange={(_, value) => setRegion(value)}
                aria-label="Región"
                variant="scrollable"
                scrollButtons={false}
                slotProps={{ indicator: { sx: { display: 'none' } } }}
                sx={{
                  minHeight: 0,
                  maxWidth: '100%',
                  p: 0.5,
                  borderRadius: 999,
                  backgroundColor: alpha('#FFFFFF', 0.045),
                  border: `1px solid ${alpha('#FFFFFF', 0.09)}`,
                  backdropFilter: 'blur(14px)',
                  '& .MuiTabs-list': { gap: 0.5 },
                  '& .MuiTab-root': {
                    minHeight: 38,
                    px: 2,
                    borderRadius: 999,
                    fontSize: '0.875rem',
                    whiteSpace: 'nowrap',
                    transition: 'background-color .2s, color .2s, box-shadow .2s',
                    '&.Mui-selected': {
                      color: colors.mint,
                      backgroundColor: alpha(colors.mint, 0.16),
                      boxShadow: `inset 0 0 0 1px ${alpha(colors.mint, 0.45)}`,
                    },
                  },
                }}
              >
                {REGION_LIST.map((r) => (
                  <Tab
                    key={r.code}
                    value={r.code}
                    label={r.label}
                    icon={<PlaceRounded sx={{ fontSize: 18 }} />}
                    iconPosition="start"
                    disableRipple
                  />
                ))}
              </Tabs>
            </Stack>

            <EventHeroCard region={region} />
          </Stack>

          <HistoryTable
            rows={history.rows}
            region={region}
            loading={history.loading}
            error={history.error}
            onRetry={() => setReloadKey((k) => k + 1)}
            query={search}
          />
        </Stack>
      </Fade>

      {/* Columna derecha */}
      <Fade in appear timeout={700}>
        <Stack spacing={3} sx={{ minWidth: 0 }}>
          <BetSummaryCard region={region} totals={totalsMoved} loading={history.loading} onBet={openCreate} />
          <TotalAssetCard rows={history.rows} region={region} loading={history.loading} />
        </Stack>
      </Fade>

      <CreateRoundDialog
        open={createOpen}
        onClose={closeCreate}
        region={region}
        initialSide={createSide}
        onDistributed={handleDistributed}
      />

      <Snackbar
        open={toast.open}
        autoHideDuration={6000}
        onClose={(_, reason) => reason !== 'clickaway' && setToast((t) => ({ ...t, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity={toast.severity}
          variant="filled"
          onClose={() => setToast((t) => ({ ...t, open: false }))}
          sx={{ width: '100%', fontWeight: 600 }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
