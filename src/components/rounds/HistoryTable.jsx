import { useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import Link from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import InputBase from '@mui/material/InputBase';
import SearchRounded from '@mui/icons-material/SearchRounded';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import BlockRounded from '@mui/icons-material/BlockRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import ImageRounded from '@mui/icons-material/ImageRounded';
import InboxRounded from '@mui/icons-material/InboxRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import GlassCard from '@/components/common/GlassCard';
import { SideDot } from '@/components/common/SideSelector';
import RoundEntries from './RoundEntries';
import { currencyLabel } from './SettlementView';
import { API_URL, BANK_RATE, HISTORY_PAGE_SIZES } from '@/config/app';
import { colors } from '@/theme/palette';
import { formatDate, formatDateTime, formatMoney, formatRate, formatTime, plural, shortId } from '@/utils/format';
import { REGIONS } from '@/utils/regions';

const STATUS_CHIP = {
  ACTIVE: { label: 'Completada', bg: colors.emeraldDeep, fg: colors.mintText },
  VOIDED: { label: 'Anulada', bg: colors.redDeep, fg: colors.redSoft },
};

/*
 * Las columnas se muestran según el ANCHO DE LA TARJETA (container query), no el de la pantalla: con la
 * columna derecha del dashboard la tabla puede quedarse en ~540 px aunque la pantalla sea de 1280 px.
 *   < 600 px  → Fecha · Apostado · Ganador · Estado   (Editar / Anular van dentro del detalle)
 *   ≥ 600 px  → + Editar / Anular en la fila
 *   ≥ 820 px  → + Ronda · Banco 5 %
 */
const CONTAINER = 'historial';
const showFrom = (px) => ({ display: 'none', [`@container ${CONTAINER} (min-width: ${px}px)`]: { display: 'table-cell' } });
const ACTIONS_FROM = 600;
const EXTRA_FROM = 820;
const colActions = showFrom(ACTIONS_FROM);
const colExtra = showFrom(EXTRA_FROM);
const onlyNarrow = { [`@container ${CONTAINER} (min-width: ${EXTRA_FROM}px)`]: { display: 'none' } };

const REGION_FILTERS = [
  { value: 'ALL', label: 'Todas' },
  { value: 'RD', label: 'RD' },
  { value: 'CUBA', label: 'Cuba' },
];
const CURRENCY_FILTERS = [
  { value: 'ALL', label: 'Todas' },
  { value: 'USD', label: 'USD' },
  { value: 'CUP', label: 'CUP' },
];

/** La foto puede venir como ruta relativa del backend o como URL completa. */
const photoHref = (url) => {
  if (!url) return null;
  if (/^(https?:)?\/\//i.test(url) || url.startsWith('data:') || url.startsWith('blob:')) return url;
  return url.startsWith('/') ? `${API_URL}${url}` : url;
};

const sideLabel = (round, fallback) => {
  const region = REGIONS[round.region] ?? fallback;
  return region.sideLabels[round.winner] ?? round.winner ?? '';
};

const rowStatus = (round) => (round.voided ? STATUS_CHIP.VOIDED : STATUS_CHIP.ACTIVE);

/** Texto en el que busca el buscador (solo las rondas de la página cargada). */
const haystack = (round, fallback) =>
  [
    round.id,
    round.fightNumber ? `pelea ${round.fightNumber}` : '',
    formatDate(round.date),
    (REGIONS[round.region] ?? fallback).label,
    sideLabel(round, fallback),
    rowStatus(round).label,
    round.currency,
    formatMoney(round.totalBet, round.currency),
    ...round.operations.flatMap((op) => [op.name, op.phone]),
  ]
    .join(' ')
    .toLowerCase();

function FilterGroup({ label, value, options, onChange }) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <Typography variant="overline" sx={{ color: 'text.secondary', lineHeight: 1 }}>
        {label}
      </Typography>
      <ToggleButtonGroup exclusive size="small" value={value} onChange={(_, next) => next && onChange(next)} aria-label={`Filtrar por ${label.toLowerCase()}`}>
        {options.map((option) => (
          <ToggleButton key={option.value} value={option.value} sx={{ px: 1.5, py: 0.5, fontSize: '0.8125rem' }}>
            {option.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Stack>
  );
}

function RoundActions({ round, onEdit, onVoid, full = false }) {
  if (round.voided) return null;
  const label = `ronda ${shortId(round.id)}`;
  if (full) {
    return (
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Button size="small" variant="outlined" startIcon={<EditRounded />} onClick={() => onEdit?.(round)}>
          Editar ronda
        </Button>
        <Button size="small" variant="outlined" color="error" startIcon={<BlockRounded />} onClick={() => onVoid?.(round)}>
          Anular ronda
        </Button>
      </Stack>
    );
  }
  return (
    <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'center' }}>
      <Tooltip title="Editar ronda">
        <IconButton size="small" aria-label={`Editar ${label}`} onClick={() => onEdit?.(round)} sx={{ color: colors.mint }}>
          <EditRounded fontSize="small" />
        </IconButton>
      </Tooltip>
      <Tooltip title="Anular ronda">
        <IconButton size="small" aria-label={`Anular ${label}`} onClick={() => onVoid?.(round)} sx={{ color: colors.redSoft }}>
          <BlockRounded fontSize="small" />
        </IconButton>
      </Tooltip>
    </Stack>
  );
}

/** Detalle desplegable de una ronda: datos de la ronda, motivo de anulación, jugadas y acciones. */
function RoundDetails({ round, region, onEdit, onVoid, onResend, onFixPhone }) {
  const regionOfRound = REGIONS[round.region] ?? region;
  const photo = photoHref(round.photoUrl);

  return (
    <Box
      data-testid="round-details"
      // width: 0 + minWidth: 100% → no aporta ancho intrínseco: la tabla no se ensancha por un UUID o un nombre largo
      sx={{ width: 0, minWidth: '100%', whiteSpace: 'normal', px: { xs: 1.5, sm: 2.5 }, py: 2, backgroundColor: alpha('#000000', 0.16), borderTop: `1px solid ${alpha('#FFFFFF', 0.06)}` }}
    >
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center', mb: 1.5 }}>
        {round.fightNumber && <Chip size="small" color="primary" variant="outlined" label={`Pelea ${round.fightNumber}`} />}
        <Chip size="small" variant="outlined" label={regionOfRound.label} />
        <Chip size="small" variant="outlined" label={`Moneda: ${currencyLabel(round)}`} data-testid="round-currency" />
        {round.editedAt && <Chip size="small" color="warning" variant="outlined" label={`Editada ${formatDateTime(round.editedAt)}`} />}
        <Chip
          size="small"
          variant="outlined"
          label={`Ronda #${shortId(round.id)}`}
          title={round.id}
          sx={{ maxWidth: '100%', '& .MuiChip-label': { overflow: 'hidden', textOverflow: 'ellipsis' } }}
        />
        {photo && (
          <Link href={photo} target="_blank" rel="noopener noreferrer" underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: 13, fontWeight: 600 }}>
            <ImageRounded fontSize="small" />
            Ver foto de la apuesta
          </Link>
        )}
      </Stack>

      {round.voided && (
        <Alert severity="warning" variant="outlined" sx={{ mb: 1.5 }} data-testid="voided-info">
          <strong>Ronda anulada</strong>
          {round.voidedAt ? ` el ${formatDateTime(round.voidedAt)}` : ''}. Motivo: {round.voidedReason ? `«${round.voidedReason}»` : 'sin motivo indicado'}.
          {' '}El banco ya no cuenta esta ronda.
        </Alert>
      )}

      <Typography variant="caption" sx={{ display: 'block', mb: 1.5, color: 'text.secondary' }}>
        Pagado a ganadores: {formatMoney(round.totalPaid, round.currency)} · Ganancia del banco ({Math.round(BANK_RATE * 100)}%):{' '}
        {formatMoney(round.bankProfit, round.currency)} · Margen neto: {formatMoney(round.netMargin, round.currency)}
      </Typography>

      <RoundEntries round={round} region={regionOfRound} onResend={onResend} onFixPhone={onFixPhone} />

      {!round.voided && (
        <Box sx={{ mt: 2, display: 'block', [`@container ${CONTAINER} (min-width: ${ACTIONS_FROM}px)`]: { display: 'none' } }}>
          <RoundActions round={round} onEdit={onEdit} onVoid={onVoid} full />
        </Box>
      )}
    </Box>
  );
}

function RoundRow({ round, region, showRegion, open, onToggle, onEdit, onVoid, onResend, onFixPhone }) {
  const status = rowStatus(round);
  const [winnerFirst, ...winnerTail] = sideLabel(round, region).split(' ');
  const winnerRest = winnerTail.join(' ');
  const detailsId = `ronda-${round.id}-detalle`;
  const muted = round.voided;
  const mutedSx = muted ? { color: 'text.secondary' } : null;

  return (
    <>
      <TableRow
        hover
        data-testid="history-row"
        data-round-id={round.id}
        onClick={onToggle}
        sx={{ cursor: 'pointer', '& > .MuiTableCell-root': { borderBottom: open ? 'none' : undefined } }}
      >
        <TableCell padding="none" sx={{ width: 40 }}>
          <IconButton
            size="small"
            sx={{ p: { xs: 0.5, sm: 0.625 } }}
            aria-label={`${open ? 'Ocultar' : 'Ver'} las jugadas de la ronda ${shortId(round.id)}`}
            aria-expanded={open}
            aria-controls={detailsId}
            onClick={(event) => {
              event.stopPropagation();
              onToggle();
            }}
          >
            <KeyboardArrowDownRounded fontSize="small" sx={{ transition: 'transform .2s', transform: open ? 'rotate(180deg)' : 'none' }} />
          </IconButton>
        </TableCell>

        <TableCell>
          <Typography sx={{ fontWeight: 600, fontSize: { xs: '0.8125rem', sm: '0.875rem' }, fontVariantNumeric: 'tabular-nums', ...mutedSx }}>
            {formatDate(round.date)}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {/* Con la tabla angosta no se ve la columna de la ronda: el número va aquí */}
            {round.fightNumber && (
              <Box component="span" sx={onlyNarrow}>
                Pelea {round.fightNumber} ·{' '}
              </Box>
            )}
            {formatTime(round.date)}
          </Typography>
        </TableCell>

        <TableCell sx={colExtra}>
          <Typography sx={{ fontWeight: 800 }} title={round.id}>
            {round.fightNumber ? `Pelea ${round.fightNumber}` : `#${shortId(round.id)}`}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {plural(round.bettorsCount, 'apuesta', 'apuestas')}
          </Typography>
        </TableCell>

        <TableCell
          align="center"
          sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', [`@container ${CONTAINER} (max-width: 449px)`]: { fontSize: '0.75rem' }, ...mutedSx }}
        >
          {/* En CUP el sufijo puede bajar de línea si la tabla va justa (1,250,000.00 CUP) */}
          <Box component="span" sx={{ whiteSpace: 'normal', textDecoration: muted ? 'line-through' : 'none' }}>
            {formatMoney(round.totalBet, round.currency)}
          </Box>
          <Typography component="div" variant="caption" data-testid="round-rate" sx={{ color: 'text.secondary', fontWeight: 500, whiteSpace: 'normal' }}>
            {round.currency === 'CUP' && round.exchangeRate ? `CUP · cambio ${formatRate(round.exchangeRate)}` : round.currency}
          </Typography>
        </TableCell>

        <TableCell align="center">
          <Stack direction="row" spacing={{ xs: 0.5, sm: 1 }} sx={{ alignItems: 'center', justifyContent: 'center' }}>
            <SideDot side={round.winner} size={9} />
            <Typography sx={{ fontWeight: 600 }}>
              {/* En móvil basta el color: "Azul" / "Blanco" (la posición Arriba/Abajo aparece desde sm) */}
              {winnerFirst}
              {winnerRest && (
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                  {` ${winnerRest}`}
                </Box>
              )}
            </Typography>
          </Stack>
          {showRegion && (
            <Typography variant="caption" sx={{ display: 'block', textAlign: 'center', color: 'text.secondary' }}>
              {round.region === 'RD' ? 'RD' : (REGIONS[round.region]?.label ?? round.region)}
            </Typography>
          )}
        </TableCell>

        <TableCell align="center" sx={{ ...colExtra, fontWeight: 700, color: round.bankProfit && !muted ? colors.mint : colors.textDisabled, fontVariantNumeric: 'tabular-nums' }}>
          <Box component="span" sx={{ whiteSpace: 'normal', textDecoration: muted ? 'line-through' : 'none' }}>
            {formatMoney(round.bankProfit, round.currency)}
          </Box>
        </TableCell>

        <TableCell align="center">
          <Stack spacing={0.5} sx={{ alignItems: 'center' }}>
            <Chip
              size="small"
              label={status.label}
              sx={{
                height: 26,
                px: { xs: 0, sm: 0.5 },
                fontSize: { xs: '0.6875rem', sm: '0.8125rem' },
                '& .MuiChip-label': { px: { xs: 0.75, sm: 1 } },
                color: status.fg,
                backgroundColor: status.bg,
                boxShadow: `0 0 14px ${alpha(status.fg, 0.18)}`,
              }}
            />
            {round.editedAt && !round.voided && (
              <Tooltip title={`Revisión ${round.revision ?? '—'} · editada ${formatDateTime(round.editedAt)}`}>
                <Chip
                  size="small"
                  variant="outlined"
                  color="warning"
                  label="Editada"
                  data-testid="edited-chip"
                  sx={{ height: 20, fontSize: '0.6875rem', fontWeight: 700 }}
                />
              </Tooltip>
            )}
          </Stack>
        </TableCell>

        <TableCell align="center" sx={colActions} onClick={(event) => event.stopPropagation()}>
          <RoundActions round={round} onEdit={onEdit} onVoid={onVoid} />
        </TableCell>
      </TableRow>

      <TableRow>
        <TableCell colSpan={8} sx={{ p: 0, borderBottom: open ? undefined : 'none' }}>
          <Collapse in={open} timeout="auto" unmountOnExit id={detailsId}>
            <RoundDetails round={round} region={region} onEdit={onEdit} onVoid={onVoid} onResend={onResend} onFixPhone={onFixPhone} />
          </Collapse>
        </TableCell>
      </TableRow>
    </>
  );
}

function SkeletonRows() {
  return Array.from({ length: 4 }, (_, i) => (
    <TableRow key={`sk-${i}`}>
      <TableCell padding="none" />
      <TableCell>
        <Skeleton width={56} />
      </TableCell>
      <TableCell sx={colExtra}>
        <Skeleton width={90} />
      </TableCell>
      <TableCell align="center">
        <Skeleton width={80} sx={{ mx: 'auto' }} />
      </TableCell>
      <TableCell align="center">
        <Skeleton width={60} sx={{ mx: 'auto' }} />
      </TableCell>
      <TableCell align="center" sx={colExtra}>
        <Skeleton width={60} sx={{ mx: 'auto' }} />
      </TableCell>
      <TableCell align="center">
        <Skeleton variant="rounded" width={86} height={26} sx={{ mx: 'auto', borderRadius: 999 }} />
      </TableCell>
      <TableCell align="center" sx={colActions}>
        <Skeleton variant="rounded" width={56} height={24} sx={{ mx: 'auto' }} />
      </TableCell>
    </TableRow>
  ));
}

/**
 * Historial de rondas (GET /api/rounds/history) con paginación REAL (limit/offset en el servidor),
 * filtros por región y moneda, "Ver anuladas" y cada ronda desplegable con sus jugadas. Desde la fila se
 * puede Editar (pantalla /rondas/:id/editar) o Anular (diálogo con motivo) una ronda activa, y desde sus
 * jugadas reenviar los mensajes fallidos o corregir un teléfono.
 *
 *  - `filters` = { region: 'ALL' | 'RD' | 'CUBA', currency: 'ALL' | 'USD' | 'CUP', voided: boolean }
 *  - `query` (el buscador; `onQueryChange` avisa lo escrito) filtra solo las rondas de la página cargada.
 */
export default function HistoryTable({
  rounds,
  total,
  loading,
  error,
  onRetry,
  region,
  filters,
  onFiltersChange,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  query = '',
  onQueryChange,
  onEdit,
  onVoid,
  onResend,
  onFixPhone,
}) {
  const [openIds, setOpenIds] = useState(() => new Set());
  const toggle = (id) =>
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const q = query.trim().toLowerCase();
  const visible = useMemo(() => (q ? rounds.filter((round) => haystack(round, region).includes(q)) : rounds), [rounds, q, region]);

  const lastPage = Math.max(0, Math.ceil(total / pageSize) - 1);
  const hasFilters = filters.region !== 'ALL' || filters.currency !== 'ALL' || filters.voided;
  const showRegion = filters.region === 'ALL';

  return (
    <Box id="historial" component="section" aria-labelledby="historial-title" sx={{ scrollMarginTop: 24 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 2, mb: 1.5 }}>
        <Typography id="historial-title" variant="h5" component="h2">
          Historial de Apuestas
        </Typography>
        <InputBase
          value={query}
          onChange={(e) => onQueryChange?.(e.target.value)}
          placeholder="Buscar nombre o teléfono…"
          slotProps={{ input: { 'aria-label': 'Buscar en el historial' } }}
          startAdornment={<SearchRounded sx={{ mr: 1, fontSize: 20, color: 'text.secondary' }} />}
          sx={{ order: 3, flex: { xs: '1 0 100%', sm: '0 1 260px' }, ml: { sm: 'auto' }, mt: { xs: 1.25, sm: 0 }, height: 40, px: 1.75, borderRadius: 999, fontSize: '0.875rem', backgroundColor: alpha('#FFFFFF', 0.045), border: `1px solid ${alpha('#FFFFFF', 0.09)}` }}
        />
        {!loading && !error && (
          <Typography variant="body2" data-testid="history-total" sx={{ color: 'text.secondary' }}>
            {filters.voided ? plural(total, 'ronda anulada', 'rondas anuladas') : plural(total, 'ronda', 'rondas')}
          </Typography>
        )}
      </Stack>

      {/* Filtros */}
      <Stack direction="row" useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 1.5, rowGap: 1.25, mb: 2 }}>
        <FilterGroup label="Región" value={filters.region} options={REGION_FILTERS} onChange={(value) => onFiltersChange({ region: value })} />
        <FilterGroup label="Moneda" value={filters.currency} options={CURRENCY_FILTERS} onChange={(value) => onFiltersChange({ currency: value })} />
        <FormControlLabel
          sx={{ m: 0 }}
          control={<Switch size="small" checked={filters.voided} onChange={(event) => onFiltersChange({ voided: event.target.checked })} />}
          label={<Typography sx={{ fontSize: '0.875rem', fontWeight: 600 }}>Ver anuladas</Typography>}
        />
      </Stack>

      {q && (
        <Typography variant="caption" role="status" sx={{ display: 'block', mb: 1, color: 'text.secondary' }}>
          Buscando «{query.trim()}» solo entre las {plural(rounds.length, 'ronda', 'rondas')} de esta página.
        </Typography>
      )}

      <GlassCard elevation={0} aria-busy={loading} sx={{ borderRadius: '24px', containerType: 'inline-size', containerName: CONTAINER }}>
        {/* Al cambiar de página o de filtro las filas anteriores se atenúan hasta que llegan las nuevas */}
        {loading && rounds.length > 0 && (
          <LinearProgress aria-label="Cargando rondas" sx={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1, height: 3 }} />
        )}
        <TableContainer sx={{ opacity: loading && rounds.length > 0 ? 0.55 : 1, transition: 'opacity .15s' }}>
          <Table
            aria-label="Historial de rondas"
            sx={{
              '& .MuiTableCell-root': { px: { xs: 0.5, sm: 1.5 }, whiteSpace: 'nowrap' },
              '& .MuiTableCell-root:first-of-type': { pl: { xs: 0.5, sm: 1 }, pr: 0 },
              '& .MuiTableCell-root:nth-of-type(2)': { pl: { xs: 0.5, sm: 1 } },
            }}
          >
            <TableHead>
              <TableRow sx={{ backgroundColor: alpha(colors.surfaceRaised, 0.7) }}>
                <TableCell padding="none" sx={{ width: 40 }}>
                  <Box component="span" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' }}>
                    Detalle
                  </Box>
                </TableCell>
                <TableCell>Fecha</TableCell>
                <TableCell sx={colExtra}>Ronda</TableCell>
                <TableCell align="center">Apostado</TableCell>
                <TableCell align="center">Ganador</TableCell>
                <TableCell align="center" sx={colExtra}>
                  Banco {Math.round(BANK_RATE * 100)}%
                </TableCell>
                <TableCell align="center">Estado</TableCell>
                <TableCell align="center" sx={colActions}>
                  Acciones
                </TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {loading && rounds.length === 0 && <SkeletonRows />}

              {!loading && error && (
                <TableRow>
                  <TableCell colSpan={8} sx={{ whiteSpace: 'normal' }}>
                    <Alert
                      severity="error"
                      variant="outlined"
                      action={
                        onRetry && (
                          <Button color="inherit" size="small" onClick={onRetry}>
                            Reintentar
                          </Button>
                        )
                      }
                    >
                      {error}
                    </Alert>
                  </TableCell>
                </TableRow>
              )}

              {!loading && !error && visible.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} align="center" sx={{ py: 6, whiteSpace: 'normal' }}>
                    <InboxRounded sx={{ fontSize: 40, color: colors.textDisabled }} />
                    <Typography sx={{ mt: 1, fontWeight: 600 }}>
                      {rounds.length > 0
                        ? 'Ninguna ronda de esta página coincide con la búsqueda'
                        : filters.voided
                          ? 'No hay rondas anuladas con estos filtros'
                          : hasFilters
                            ? 'Ninguna ronda coincide con los filtros'
                            : `Todavía no hay rondas liquidadas en ${region.label}`}
                    </Typography>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                      {rounds.length > 0
                        ? 'Borra la búsqueda o pasa a otra página.'
                        : hasFilters
                          ? 'Cambia la región o la moneda, o quita "Ver anuladas".'
                          : 'Crea una apuesta y distribúyela para verla aquí.'}
                    </Typography>
                  </TableCell>
                </TableRow>
              )}

              {!error &&
                visible.map((round) => (
                  <RoundRow
                    key={round.id}
                    round={round}
                    region={region}
                    showRegion={showRegion}
                    open={openIds.has(round.id)}
                    onToggle={() => toggle(round.id)}
                    onEdit={onEdit}
                    onVoid={onVoid}
                    onResend={onResend}
                    onFixPhone={onFixPhone}
                  />
                ))}
            </TableBody>
          </Table>
        </TableContainer>

        {!error && total > 0 && (
          <TablePagination
            component="div"
            count={total}
            page={Math.min(page, lastPage)}
            onPageChange={(_, next) => onPageChange(next)}
            rowsPerPage={pageSize}
            rowsPerPageOptions={HISTORY_PAGE_SIZES}
            onRowsPerPageChange={(event) => onPageSizeChange(Number(event.target.value))}
            labelRowsPerPage="Por página"
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
            getItemAriaLabel={(type) => ({ first: 'Primera página', last: 'Última página', next: 'Página siguiente', previous: 'Página anterior' })[type]}
            sx={{ '& .MuiTablePagination-toolbar': { flexWrap: 'wrap', justifyContent: 'center', px: { xs: 1, sm: 2 } } }}
          />
        )}
      </GlassCard>
    </Box>
  );
}
