import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink, useOutletContext } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import GlassCard from '@/components/common/GlassCard';
import { SideDot } from '@/components/common/SideSelector';
import { getErrorMessage } from '@/api/axiosClient';
import { getBettorHistory } from '@/api/bettors.api';
import { BETTORS_PATH, CURRENCIES } from '@/config/app';
import { colors } from '@/theme/palette';
import { formatDay, formatMoney, formatSigned } from '@/utils/format';
import { DEFAULT_REGION, REGIONS } from '@/utils/regions';

const PAGE = 20;
const netColor = (value) => (value > 0 ? colors.green : value < 0 ? colors.redSoft : colors.textSecondary);
const signed = (value, currency) => (value === 0 ? formatMoney(0, currency) : formatSigned(value, value > 0 ? '+' : '-', currency));

function BalanceCard({ currency, balance }) {
  const figures = [
    ['today', 'Hoy'],
    ['week', 'Esta semana'],
    ['total', 'Total'],
  ];
  return (
    <GlassCard elevation={0} component="section" aria-label={`Saldo en ${currency}`} data-testid={`balance-${currency}`} sx={{ p: { xs: 2, sm: 2.5 } }}>
      <Typography variant="overline" sx={{ color: 'text.secondary' }}>
        Saldo en {currency}
      </Typography>
      <Box sx={{ mt: 0.5, display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        {figures.map(([key, label]) => (
          <Box key={key} sx={{ minWidth: 0 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {label}
            </Typography>
            <Typography sx={{ fontSize: { xs: '0.9375rem', sm: '1.125rem' }, fontWeight: 800, color: netColor(balance[key]), fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>
              {signed(balance[key], currency)}
            </Typography>
          </Box>
        ))}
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
      <Typography sx={{ fontWeight: 800, color: netColor(fight.net), textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{signed(fight.net, fight.currency)}</Typography>
    </Stack>
  );
}

/**
 * Historial de un apostador (/apostadores/:id): saldo de hoy, de la semana (desde el lunes) y total, con USD y
 * CUP por separado, y sus peleas de la más nueva a la más vieja. Las anuladas no cuentan.
 */
export default function BettorPage({ id }) {
  const { openBettor, agendaVersion } = useOutletContext();
  const [data, setData] = useState(null); // { bettor, balances, fights, total }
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
              <Typography sx={{ py: 3, textAlign: 'center', color: 'text.secondary' }}>Todavía no tiene peleas.</Typography>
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
        </>
      )}
    </Stack>
  );
}
