import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom';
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
import BetSummaryCard, { NewFightButton } from '@/components/dashboard/BetSummaryCard';
import TotalAssetCard from '@/components/dashboard/TotalAssetCard';
import CreateRoundDialog from '@/components/rounds/CreateRoundDialog';
import HistoryTable from '@/components/rounds/HistoryTable';
import CorrectPhoneDialog from '@/components/rounds/CorrectPhoneDialog';
import VoidRoundDialog from '@/components/rounds/VoidRoundDialog';
import { useBank } from '@/context/BankContext';
import { getErrorMessage } from '@/api/axiosClient';
import { resendRound } from '@/api/rounds.api';
import { useNotifications } from '@/context/NotificationsContext';
import useDebounced from '@/hooks/useDebounced';
import useRegion from '@/hooks/useRegion';
import useRoundsHistory from '@/hooks/useRoundsHistory';
import { DEFAULT_PAGE_SIZE } from '@/config/app';
import { colors } from '@/theme/palette';
import { stashRound } from '@/utils/editRoundStore';
import { formatMoney, plural, scrollToId, shortId } from '@/utils/format';
import { REGION_LIST, REGIONS } from '@/utils/regions';

// Oculto a la vista pero no a los lectores de pantalla
const srOnly = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' };

/**
 * Vista principal (Readme §3.3): <Tabs> por región — República Dominicana y Cuba —
 * con el botón de apuesta, el banco (USD y CUP) y el historial de rondas paginado
 * (GET /api/rounds/history) desde donde se edita o se anula cada ronda.
 */
export default function DashboardPage() {
  const { search, onSearch, createOpen, openCreate, closeCreate, notifyLateRound, roundsVersion } = useOutletContext();
  const { refresh: refreshBank, moved, loading: bankLoading } = useBank();
  const { push } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();

  const [regionCode, setRegion] = useRegion();
  const region = REGIONS[regionCode];

  /* ───────────── Filtros y paginación del historial ─────────────
   * La región del filtro sigue a la pestaña: al cambiar de pestaña vuelve a ser la de la pestaña.
   * La página se reinicia sola cuando cambia cualquier filtro o el tamaño de página (la "firma" cambia). */
  const [regionPick, setRegionPick] = useState({ tab: regionCode, value: regionCode });
  const historyRegion = regionPick.tab === regionCode ? regionPick.value : regionCode;
  const [currencyFilter, setCurrencyFilter] = useState('ALL');
  const [voidedOnly, setVoidedOnly] = useState(false);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const searched = useDebounced(search.trim(), 300); // se busca al dejar de escribir
  const signature = [historyRegion, currencyFilter, voidedOnly, pageSize, searched].join('|');
  const [pageState, setPageState] = useState({ signature, page: 0 });
  const page = pageState.signature === signature ? pageState.page : 0;
  const setPage = (next) => setPageState({ signature, page: next });

  const [reloads, setReloadKey] = useState(0);
  const reloadKey = `${reloads}-${roundsVersion}`;
  const [toast, setToast] = useState({ open: false, severity: 'success', message: '' });
  const [voidState, setVoidState] = useState({ open: false, round: null });
  const [phoneState, setPhoneState] = useState({ open: false, round: null, entry: null });

  const history = useRoundsHistory({
    region: historyRegion === 'ALL' ? undefined : historyRegion,
    currency: currencyFilter === 'ALL' ? undefined : currencyFilter,
    voided: voidedOnly,
    search: searched,
    limit: pageSize,
    offset: page * pageSize,
    reloadKey,
  });

  // Si al anular la última ronda de la última página esta se queda vacía, se vuelve a la última que existe
  useEffect(() => {
    if (history.loading || history.error || page === 0) return;
    const last = Math.max(0, Math.ceil(history.total / pageSize) - 1);
    if (page > last) setPageState({ signature, page: last });
  }, [history.loading, history.error, history.total, page, pageSize, signature]);

  // Aviso que deja la pantalla de edición al volver aquí (router state) y salto a #historial / #banco
  useEffect(() => {
    const flash = location.state?.flash;
    if (!flash) return;
    setToast({ open: true, severity: flash.severity ?? 'success', message: flash.message });
    navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true, state: null });
  }, [location, navigate]);

  useEffect(() => {
    const id = location.hash.replace('#', '');
    if (!id) return undefined;
    const timer = setTimeout(() => scrollToId(id), 150);
    return () => clearTimeout(timer);
  }, [location.hash]);

  const reloadHistory = () => setReloadKey((key) => key + 1);
  // Una pelea que se guardó después de salir de su diálogo también cambia el banco
  useEffect(() => {
    if (roundsVersion) refreshBank();
  }, [roundsVersion, refreshBank]);

  const refreshAll = () => {
    refreshBank();
    reloadHistory();
  };

  const showToast = (severity, message) => setToast({ open: true, severity, message });

  const handleFilters = (patch) => {
    if ('region' in patch) setRegionPick({ tab: regionCode, value: patch.region });
    if ('currency' in patch) setCurrencyFilter(patch.currency);
    if ('voided' in patch) setVoidedOnly(patch.voided);
  };

  // "Distribuir" terminó bien: cierra el diálogo, actualiza el banco y añade la ronda al historial
  const handleDistributed = async ({ response, calculation, confirmed }) => {
    closeCreate();
    setVoidedOnly(false);
    setPage(0);
    refreshAll();

    if (response.replayed) {
      // Reintento con la misma Idempotency-Key: el backend devolvió la ronda que ya existía
      push({ title: 'Distribución ya registrada', body: 'La ronda ya existía: no se creó otra ni se repitieron los mensajes.' });
      if (!confirmed) showToast('info', 'Esa distribución ya estaba registrada (reintento): no se creó otra ronda ni se repitieron los mensajes.');
      return;
    }

    push({
      title: `Ronda distribuida · ${region.label}`,
      body: `${plural(response.queued, 'mensaje en cola', 'mensajes en cola')} de WhatsApp. Banco +${formatMoney(calculation.bankProfit, calculation.currency)}.`,
    });
    // En el teléfono ya lo dice la confirmación, y el aviso taparía su botón
    if (!confirmed) showToast('success', `Ronda distribuida. Se encolaron ${plural(response.queued, 'mensaje', 'mensajes')} de WhatsApp.`);
  };

  const handleEdit = (round) => {
    stashRound(round); // no existe GET /api/rounds/:id: la pantalla recibe la ronda desde aquí
    navigate(`/rondas/${encodeURIComponent(round.id)}/editar`, { state: { round } });
  };

  const handleVoided = ({ round, target, alreadyVoided }) => {
    setVoidState((state) => ({ ...state, open: false }));
    refreshAll();
    const label = `#${shortId(target.id)}`;
    if (alreadyVoided) {
      showToast('info', `La ronda ${label} ya estaba anulada: ahora no se revirtió nada.`);
      return;
    }
    const bankCut = formatMoney(round?.bankProfit ?? target.bankProfit, target.currency);
    push({ title: `Ronda ${label} anulada`, body: `Se revirtieron ${bankCut} del banco en ${target.currency}.` });
    showToast('success', `Ronda ${label} anulada. Se revirtieron ${bankCut} del banco en ${target.currency}.`);
  };

  const handleResend = async (round, entryIds) => {
    try {
      const { requeued } = await resendRound(round.id, entryIds);
      if (requeued > 0) showToast('success', `${plural(requeued, 'mensaje vuelve', 'mensajes vuelven')} a la cola de WhatsApp.`);
      else showToast('info', 'No quedaban mensajes fallidos que reenviar.');
    } catch (error) {
      showToast('error', getErrorMessage(error, 'No se pudieron reenviar los mensajes.'));
    }
    reloadHistory();
  };

  const handlePhoneFixed = ({ entry, sendable }) => {
    reloadHistory();
    if (!sendable) return; // el diálogo sigue abierto y explica que el número no sirve
    setPhoneState((state) => ({ ...state, open: false }));
    showToast('success', `Teléfono de ${entry.name} corregido: su mensaje vuelve a la cola.`);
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
        <Stack spacing={3.5} sx={{ minWidth: 0 }}>
          <Stack spacing={2}>
            <Stack
              direction="row"
              sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}
            >
              {/* Sin título a la vista, el panel sería la única pantalla sin <h1> para los lectores de pantalla */}
              <Typography variant="h4" component="h1" sx={srOnly}>
                Panel del operador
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
                    '@media (max-width:359px)': { px: 1, fontSize: '0.8125rem' },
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

            {/* Sin columna derecha al lado, el botón de la tarjeta quedaría debajo de todo el historial */}
            <NewFightButton onClick={openCreate} sx={{ display: { lg: 'none' } }} />
          </Stack>

          <HistoryTable
            rounds={history.rounds}
            total={history.total}
            loading={history.loading || searched !== search.trim()} // recién escrito: todavía no se buscó
            error={history.error}
            onRetry={reloadHistory}
            region={region}
            filters={{ region: historyRegion, currency: currencyFilter, voided: voidedOnly }}
            onFiltersChange={handleFilters}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            query={search}
            onQueryChange={onSearch}
            onEdit={handleEdit}
            onVoid={(round) => setVoidState({ open: true, round })}
            onResend={handleResend}
            onFixPhone={(round, entry) => setPhoneState({ open: true, round, entry })}
          />
        </Stack>
      </Fade>

      {/* Columna derecha */}
      <Fade in appear timeout={700}>
        <Stack spacing={3} sx={{ minWidth: 0 }}>
          <BetSummaryCard region={region} moved={moved} loading={bankLoading} onNewFight={openCreate} />
          <TotalAssetCard region={region} reloadKey={reloadKey} />
        </Stack>
      </Fade>

      <CreateRoundDialog
        open={createOpen}
        onClose={closeCreate}
        region={region}
        onDistributed={handleDistributed}
        onLateAnswer={notifyLateRound}
      />

      <VoidRoundDialog
        open={voidState.open}
        round={voidState.round}
        onClose={() => setVoidState((state) => ({ ...state, open: false }))}
        onVoided={handleVoided}
        onUncertain={refreshAll}
      />

      <CorrectPhoneDialog
        key={phoneState.entry?.id}
        open={phoneState.open}
        round={phoneState.round}
        entry={phoneState.entry}
        onClose={() => setPhoneState((state) => ({ ...state, open: false }))}
        onFixed={handlePhoneFixed}
      />

      <Snackbar
        open={toast.open}
        autoHideDuration={7000}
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
