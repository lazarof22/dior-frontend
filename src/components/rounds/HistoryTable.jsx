import { useEffect, useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import InboxRounded from '@mui/icons-material/InboxRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import GlassCard from '@/components/common/GlassCard';
import { SideDot } from '@/components/common/SideSelector';
import { colors } from '@/theme/palette';
import { formatDate, formatMoney, formatTime } from '@/utils/format';

const STATUS_TABS = [
  { value: 'ALL', label: 'Todas' },
  { value: 'COMPLETED', label: 'Completadas' },
  { value: 'CANCELLED', label: 'Canceladas' },
];

const PAGE_SIZES = [
  { value: 5, label: '5 por página' },
  { value: 10, label: '10 por página' },
  { value: 25, label: '25 por página' },
  { value: 0, label: 'Ver todo' },
];

const STATUS_CHIP = {
  COMPLETED: { label: 'Completada', bg: colors.emeraldDeep, fg: colors.mintText },
  CANCELLED: { label: 'Cancelada', bg: colors.redDeep, fg: colors.redSoft },
};

const hide = { display: { xs: 'none', md: 'table-cell' } };

/**
 * Historial de rondas liquidadas de la región (Readme §3.3 · GET /api/rounds/history).
 * Incluye tabs de estado, tamaño de página, buscador (viene del topbar) y estados de carga / error / vacío.
 */
export default function HistoryTable({ rows, region, loading, error, onRetry, query = '' }) {
  const [status, setStatus] = useState('ALL');
  const [pageSize, setPageSize] = useState(5);
  const [page, setPage] = useState(0);
  const [menuAnchor, setMenuAnchor] = useState(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (status !== 'ALL' && r.status !== status) return false;
      if (!q) return true;
      const haystack = [
        r.id,
        formatDate(r.date),
        region.sideLabels[r.winner] ?? r.winner,
        STATUS_CHIP[r.status]?.label,
        formatMoney(r.totalBet, r.currency),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [rows, status, query, region]);

  // Al cambiar filtros o de región volvemos a la primera página
  useEffect(() => setPage(0), [status, query, pageSize, region.code]);

  const effectiveSize = pageSize === 0 ? Math.max(filtered.length, 1) : pageSize;
  const pageRows = filtered.slice(page * effectiveSize, page * effectiveSize + effectiveSize);
  const sizeLabel = PAGE_SIZES.find((p) => p.value === pageSize)?.label;

  return (
    <Box id="historial" component="section" aria-labelledby="historial-title" sx={{ scrollMarginTop: 24 }}>
      <Typography id="historial-title" variant="h5" component="h2" sx={{ mb: 1.5 }}>
        Historial de Apuestas
      </Typography>

      <Stack
        direction="row"
        sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5, mb: 2 }}
      >
        <Tabs
          value={status}
          onChange={(_, value) => setStatus(value)}
          variant="scrollable"
          scrollButtons={false}
          aria-label="Filtrar historial por estado"
        >
          {STATUS_TABS.map((t) => (
            <Tab key={t.value} value={t.value} label={t.label} disableRipple sx={{ minWidth: 0, px: 0, mr: 3 }} />
          ))}
        </Tabs>

        <Button
          variant="outlined"
          color="primary"
          size="small"
          onClick={(e) => setMenuAnchor(e.currentTarget)}
          aria-haspopup="menu"
          endIcon={<KeyboardArrowDownRounded />}
          sx={{ height: 38, px: 2.25 }}
        >
          {sizeLabel}
        </Button>
        <Menu
          anchorEl={menuAnchor}
          open={Boolean(menuAnchor)}
          onClose={() => setMenuAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          {PAGE_SIZES.map((p) => (
            <MenuItem
              key={p.value}
              selected={p.value === pageSize}
              onClick={() => {
                setPageSize(p.value);
                setMenuAnchor(null);
              }}
            >
              {p.label}
            </MenuItem>
          ))}
        </Menu>
      </Stack>

      <GlassCard elevation={0} sx={{ borderRadius: '24px' }}>
        <TableContainer>
          <Table
            aria-label={`Historial de rondas de ${region.label}`}
            sx={{
              // En móvil se ven 4 columnas (Fecha · Apostado · Ganador · Estado) y deben caber sin scroll lateral
              minWidth: { xs: 0, md: 520 },
              '& .MuiTableCell-root': { px: { xs: 0.75, sm: 1.5 }, whiteSpace: 'nowrap' },
              '& .MuiTableCell-root:first-of-type': { pl: { xs: 1.75, sm: 2.5 } },
            }}
          >
            <TableHead>
              <TableRow sx={{ backgroundColor: alpha(colors.surfaceRaised, 0.7) }}>
                <TableCell>Fecha</TableCell>
                <TableCell sx={hide}>Ronda</TableCell>
                <TableCell align="center">Apostado</TableCell>
                <TableCell align="center">Ganador</TableCell>
                <TableCell align="center" sx={hide}>
                  Banco 5%
                </TableCell>
                <TableCell align="center">Estado</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {loading &&
                Array.from({ length: 4 }, (_, i) => (
                  <TableRow key={`sk-${i}`}>
                    <TableCell>
                      <Skeleton width={70} />
                    </TableCell>
                    <TableCell sx={hide}>
                      <Skeleton width={90} />
                    </TableCell>
                    <TableCell align="center">
                      <Skeleton width={80} sx={{ mx: 'auto' }} />
                    </TableCell>
                    <TableCell align="center">
                      <Skeleton width={70} sx={{ mx: 'auto' }} />
                    </TableCell>
                    <TableCell align="center" sx={hide}>
                      <Skeleton width={60} sx={{ mx: 'auto' }} />
                    </TableCell>
                    <TableCell align="center">
                      <Skeleton variant="rounded" width={92} height={26} sx={{ mx: 'auto', borderRadius: 999 }} />
                    </TableCell>
                  </TableRow>
                ))}

              {!loading && error && (
                <TableRow>
                  <TableCell colSpan={6}>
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

              {!loading && !error && filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 6 }}>
                    <InboxRounded sx={{ fontSize: 40, color: colors.textDisabled }} />
                    <Typography sx={{ mt: 1, fontWeight: 600 }}>
                      {rows.length === 0 ? `Todavía no hay rondas liquidadas en ${region.label}` : 'Ninguna ronda coincide con el filtro'}
                    </Typography>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                      {rows.length === 0 ? 'Crea una apuesta y distribúyela para verla aquí.' : 'Prueba con otra búsqueda o cambia de pestaña.'}
                    </Typography>
                  </TableCell>
                </TableRow>
              )}

              {!loading &&
                !error &&
                pageRows.map((r) => {
                  const chip = STATUS_CHIP[r.status] ?? STATUS_CHIP.COMPLETED;
                  const [winnerFirst, ...winnerTail] = String(region.sideLabels[r.winner] ?? r.winner ?? '').split(' ');
                  const winnerRest = winnerTail.join(' ');
                  return (
                    <TableRow key={r.id} hover sx={{ '&:nth-of-type(even)': { backgroundColor: alpha('#FFFFFF', 0.02) } }}>
                      <TableCell>
                        <Typography sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{formatDate(r.date)}</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          {formatTime(r.date)}
                        </Typography>
                      </TableCell>
                      <TableCell sx={hide}>
                        <Typography sx={{ fontWeight: 800 }}>{r.id}</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          {r.bettorsCount} {r.bettorsCount === 1 ? 'apostador' : 'apostadores'}
                        </Typography>
                      </TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                        {/* En CUP el sufijo puede bajar de línea si la tabla va justa (1,250,000 CUP) */}
                        <Box component="span" sx={{ whiteSpace: 'normal' }}>
                          {formatMoney(r.totalBet, r.currency)}
                        </Box>
                      </TableCell>
                      <TableCell align="center">
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'center' }}>
                          <SideDot side={r.winner} size={9} />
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
                      </TableCell>
                      <TableCell align="center" sx={{ ...hide, fontWeight: 700, color: r.bankProfit ? colors.mint : colors.textDisabled, fontVariantNumeric: 'tabular-nums' }}>
                        <Box component="span" sx={{ whiteSpace: 'normal' }}>
                          {formatMoney(r.bankProfit, r.currency)}
                        </Box>
                      </TableCell>
                      <TableCell align="center">
                        <Chip
                          size="small"
                          label={chip.label}
                          sx={{
                            height: 26,
                            px: { xs: 0, sm: 0.5 },
                            fontSize: { xs: '0.75rem', sm: '0.8125rem' },
                            color: chip.fg,
                            backgroundColor: chip.bg,
                            boxShadow: `0 0 14px ${alpha(chip.fg, 0.18)}`,
                          }}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
            </TableBody>
          </Table>
        </TableContainer>

        {!loading && !error && filtered.length > effectiveSize && (
          <TablePagination
            component="div"
            count={filtered.length}
            page={page}
            onPageChange={(_, next) => setPage(next)}
            rowsPerPage={effectiveSize}
            rowsPerPageOptions={[]}
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
          />
        )}
      </GlassCard>
    </Box>
  );
}
