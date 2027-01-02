import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink, useOutletContext } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import ExemptMark from '@/components/common/ExemptMark';
import GlassCard from '@/components/common/GlassCard';
import { SideDot } from '@/components/common/SideSelector';
import { getErrorMessage } from '@/api/axiosClient';
import { getBettorHistory } from '@/api/bettors.api';
import { BETTORS_PATH, CURRENCIES } from '@/config/app';
import { formatNet, netColor } from '@/utils/balance';
import { formatDay, formatMoney } from '@/utils/format';
import { DEFAULT_REGION, REGIONS } from '@/utils/regions';

const PAGE = 20;

/** La semana en curso manda (es lo que dice el mensaje); hoy y el total van más chicos, debajo. */
function BalanceCard({ currency, balance }) {
  const figure = (key, label, fontSize) => (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography sx={{ fontSize, fontWeight: 800, color: netColor(balance[key]), fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>
        {formatNet(balance[key], currency)}
      </Typography>
    </Box>
  );
  const secondary = { xs: '0.9375rem', sm: '1.0625rem' };
  return (
    <GlassCard elevation={0} component="section" aria-label={`Saldo en ${currency}`} data-testid={`balance-${currency}`} sx={{ p: { xs: 2, sm: 2.5 } }}>
      <Typography variant="overline" sx={{ color: 'text.secondary' }}>
        Saldo en {currency}
      </Typography>
      <Box data-testid="balance-main" sx={{ mt: 0.5 }}>
        {figure('week', 'Esta semana', { xs: '1.625rem', sm: '2rem' })}
      </Box>
      <Box sx={{ mt: 1.25, pt: 1, display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', borderTop: `1px solid ${alpha('#FFFFFF', 0.08)}` }}>
        {figure('today', 'Hoy', secondary)}
        {figure('total', 'Total', secondary)}
      </Box>
    </GlassCard>
  );
}

function FightRow({ fight }) {
  const region = REGIONS[fight.region] ?? REGIONS[DEFAULT_REGION];
  return (
    <Stack
      direction="row"
      spacing={2}
      data-testid="fight-row"
      sx={{ alignItems: 'center', px: 1.5, py: 1.25, borderRadius: '16px', backgroundColor: alpha('#FFFFFF', 0.03), border: `1px solid ${alpha(netColor(fight.net), 0.18)}` }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}>
          <Typography sx={{ fontWeight: 700 }}>Pelea {fight.number}</Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {formatDay(fight.date)} · {region.label}
          </Typography>
        </Stack>
        {fight.bets.map((bet) => (
          <Stack key={bet.id} direction="row" spacing={1} sx={{ mt: 0.25, alignItems: 'center' }}>
            <SideDot side={bet.side} size={8} sx={{ ml: 0.5 }} />
            <Typography variant="body2" sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
              {region.sideLabels[bet.side]} · apostó {formatMoney(bet.amount, fight.currency)} · {bet.won ? 'ganó' : 'perdió'}
              {fight.bets.length > 1 && ` ${formatMoney(Math.abs(bet.net), fight.currency)}`}
            </Typography>
          </Stack>
        ))}
      </Box>
      <Typography sx={{ fontWeight: 800, color: netColor(fight.net), textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{formatNet(fight.net, fight.currency)}</Typography>
    </Stack>
  );
}

/** Semanas cuyas peleas ya se borraron, plegadas: una línea por semana. El total de arriba ya las incluye. */
function PreviousWeeks({ weeks }) {
  const [open, setOpen] = useState(false);
  return (
    <GlassCard elevation={0} component="section" aria-label="Semanas anteriores" sx={{ p: { xs: 1, sm: 1.5 } }}>
      <Button
        fullWidth
        color="inherit"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        endIcon={<KeyboardArrowDownRounded sx={{ transition: 'transform .2s', transform: open ? 'rotate(180deg)' : 'none' }} />}
        sx={{ justifyContent: 'space-between', fontWeight: 700 }}
      >
        Semanas anteriores ({weeks.length})
      </Button>
      <Collapse in={open} unmountOnExit>
        <Box sx={{ px: 1, pb: 1 }}>
          <Typography variant="body2" sx={{ mb: 1, color: 'text.secondary' }}>
            Ya están incluidas en el total.
          </Typography>
          {weeks.map((week) => {
            const moved = CURRENCIES.filter((code) => week[code] !== 0);
            return (
              <Stack
                key={week.start}
                direction="row"
                useFlexGap
                data-testid="week-row"
                sx={{ alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 2, py: 0.75, borderTop: `1px solid ${alpha('#FFFFFF', 0.06)}` }}
              >
                <Typography variant="body2" sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
                  {formatDay(week.start)} al {formatDay(week.end)}
                </Typography>
                <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'flex-end', columnGap: 1.5, ml: 'auto' }}>
                  {(moved.length > 0 ? moved : [CURRENCIES[0]]).map((code) => (
                    <Typography key={code} variant="body2" sx={{ fontWeight: 800, color: netColor(week[code]), fontVariantNumeric: 'tabular-nums' }}>
                      {formatNet(week[code], code)}
                    </Typography>
                  ))}
                </Stack>
              </Stack>
            );
          })}
        </Box>
      </Collapse>
    </GlassCard>
  );
}

/**
 * Historial de un apostador (/apostadores/:id): la semana en curso (desde el lunes) primero, con hoy y el total, USD y
 * CUP por separado; sus peleas de la más nueva a la más vieja y, plegadas al final, las semanas ya resumidas.
 * Las anuladas no cuentan.
 */
export default function BettorPage({ id }) {
  const { openBettor, agendaVersion } = useOutletContext();
  const [data, setData] = useState(null); // { bettor, balances, fights, total, summarizedWeeks }
  const [error, setError] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await getBettorHistory(id, { limit: PAGE }));
      setError(null);
    } catch (e) {
      setError(getErrorMessage(e, 'No se pudo cargar el historial.'));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load, agendaVersion]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const next = await getBettorHistory(id, { limit: PAGE, offset: data.fights.length });
      setData((prev) => {
        const known = new Set(prev.fights.map((fight) => fight.roundId)); // una pelea nueva corre las páginas
        return { ...next, fights: [...prev.fights, ...next.fights.filter((fight) => !known.has(fight.roundId))] };
      });
      setError(null);
    } catch (e) {
      setError(getErrorMessage(e, 'No se pudieron cargar más peleas.'));
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <Stack spacing={3} sx={{ maxWidth: 1040, minWidth: 0 }}>
      <Button component={RouterLink} to={BETTORS_PATH} startIcon={<ArrowBackRounded />} color="inherit" sx={{ alignSelf: 'flex-start' }}>
        Volver a apostadores
      </Button>

      {error && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={load}>
              Reintentar
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      {!data && !error && <Skeleton variant="rounded" height={220} sx={{ borderRadius: '24px' }} />}

      {data && (
        <>
          <Stack component="header" direction="row" spacing={2} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                <Typography variant="h4" component="h1" sx={{ overflowWrap: 'anywhere' }}>
                  {data.bettor.name}
                </Typography>
                {data.bettor.commissionExempt && <ExemptMark />}
                {!data.bettor.active && <Chip size="small" variant="outlined" label="Desactivado" />}
              </Stack>
              <Typography sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>{data.bettor.phone}</Typography>
            </Box>
            <Button variant="outlined" startIcon={<EditRounded />} onClick={() => openBettor(data.bettor)}>
              Editar
            </Button>
          </Stack>

          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
            {CURRENCIES.map((code) => (
              <BalanceCard key={code} currency={code} balance={data.balances[code]} />
            ))}
          </Box>

          <GlassCard elevation={0} component="section" aria-labelledby="fights-title" sx={{ p: { xs: 2, sm: 3 } }}>
            <Typography id="fights-title" variant="h6" component="h2">
              Peleas
            </Typography>
            <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
              Las anuladas no aparecen ni cuentan en el saldo.
            </Typography>
            {data.fights.length === 0 ? (
              <Typography sx={{ py: 3, textAlign: 'center', color: 'text.secondary' }}>
                {data.summarizedWeeks.length > 0 ? 'No tiene peleas de las últimas semanas.' : 'Todavía no tiene peleas.'}
              </Typography>
            ) : (
              <Stack spacing={1}>
                {data.fights.map((fight) => (
                  <FightRow key={fight.roundId} fight={fight} />
                ))}
              </Stack>
            )}
            {data.fights.length < data.total && (
              <Box sx={{ mt: 2, textAlign: 'center' }}>
                <Button onClick={loadMore} loading={loadingMore}>
                  Ver más peleas ({data.total - data.fights.length} restantes)
                </Button>
              </Box>
            )}
          </GlassCard>

          {data.summarizedWeeks.length > 0 && <PreviousWeeks weeks={data.summarizedWeeks} />}
        </>
      )}
    </Stack>
  );
}
