import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded';
import TrendingDownRounded from '@mui/icons-material/TrendingDownRounded';
import TrendingUpRounded from '@mui/icons-material/TrendingUpRounded';
import WhatsApp from '@mui/icons-material/WhatsApp';
import ExemptMark from '@/components/common/ExemptMark';
import { SideDot } from '@/components/common/SideSelector';
import { BANK_RATE } from '@/config/app';
import { colors } from '@/theme/palette';
import { formatMoney, formatRate, formatSigned, initials } from '@/utils/format';
import { hasExemptWinner, opponentsOf, pairRule } from '@/utils/pairs';

export const pct = (rate) => `${Math.round(rate * 100)}%`;

export function StatTile({ label, value, color, sx }) {
  return (
    <Box
      sx={{
        minWidth: 0,
        p: { xs: 1.25, sm: 1.75 },
        borderRadius: '16px',
        backgroundColor: alpha('#FFFFFF', 0.035),
        border: `1px solid ${alpha('#FFFFFF', 0.07)}`,
        ...sx,
      }}
    >
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      {/* En móvil el importe baja a 16 px y, si aun así no cabe (millones de CUP), se parte en vez de salirse del recuadro */}
      <Typography sx={{ fontSize: { xs: 16, sm: 19 }, fontWeight: 800, color, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>{value}</Typography>
    </Box>
  );
}

/** "Moneda: USD" / "Moneda: CUP · Cambio 1 USD = 1,250.5 CUP" */
export function currencyLabel({ currency, exchangeRate }) {
  return currency === 'CUP' && exchangeRate ? `CUP · 1 USD = ${formatRate(exchangeRate)} CUP` : currency;
}

/**
 * Liquidación de una ronda tal como la devuelve el backend (`calculate` o `edit/preview`):
 * cabecera con ganador y moneda, totales, aviso de solvencia, la regla, lista de jugadas (contra quién va, monto
 * escrito vs monto real, GANÓ / PERDIÓ / "Se viró") y Ganancia del Banco. Los importes están en la moneda de la ronda.
 * Lo usan la previsualización de "Nueva pelea" y la de "Editar ronda".
 */
export default function SettlementView({ settlement, region, title, subtitle, headingLevel = 'h3' }) {
  const { operations, bankProfit, totalBet, totalNet, totalLost, netMargin, solvencyWarning, winner, currency, exchangeRate } = settlement;
  const money = (value) => formatMoney(value, currency);
  const winners = operations.filter((o) => o.won).length;
  const isCup = currency === 'CUP';
  const opponents = opponentsOf(operations);

  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap', mb: 2 }}>
        <Box>
          <Typography variant="h6" component={headingLevel}>
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {subtitle}
            </Typography>
          )}
        </Box>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <Chip label={`Moneda: ${currencyLabel({ currency, exchangeRate })}`} variant="outlined" sx={{ fontWeight: 700 }} />
          <Chip
            icon={<SideDot side={winner} size={9} />}
            label={`Ganador: ${region.sideLabels[winner] ?? winner}`}
            variant="outlined"
            sx={{ fontWeight: 700 }}
          />
        </Stack>
      </Stack>

      {/* Totales: en móvil "Total apostado" ocupa la fila completa y los otros dos van en pareja */}
      <Box
        sx={{
          display: 'grid',
          gap: 1.5,
          mb: 2,
          gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))' },
        }}
      >
        <StatTile label="Total apostado" value={money(totalBet)} sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }} />
        {/* Con alguien que cobra el 100 %, el total ya no es el 95 % */}
        <StatTile label={hasExemptWinner(operations) ? 'Ganancias netas' : `Ganancias netas (${pct(1 - BANK_RATE)})`} value={money(totalNet)} color={colors.mintText} />
        <StatTile label="Pérdidas" value={money(totalLost)} color={colors.redSoft} />
      </Box>

      {/* La ronda paga más de lo que recauda: se avisa, pero no se bloquea nada */}
      {solvencyWarning && (
        <Alert severity="warning" sx={{ mb: 2 }} data-testid="solvency-warning">
          <strong>Esta ronda paga más de lo que recauda.</strong> Margen neto: {formatSigned(netMargin, netMargin < 0 ? '-' : '+', currency)}.
          Revisa los montos y el color ganador antes de continuar; no se bloquea nada.
        </Alert>
      )}

      {opponents.size > 0 && (
        <Typography variant="body2" sx={{ mb: 1.5, color: 'text.secondary' }}>
          {pairRule(operations)}
        </Typography>
      )}

      {/* minmax(0, 1fr): evita que una fila ancha ensanche la columna y se salga del diálogo en móvil */}
      <List disablePadding aria-label="Operaciones calculadas" sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'minmax(0, 1fr)' }}>
        {operations.map((op) => (
          <ListItem
            key={op.id}
            disableGutters
            sx={{
              display: 'grid',
              alignItems: 'center',
              columnGap: 1.5,
              rowGap: 1.25,
              minWidth: 0,
              px: 1.5,
              py: 1.25,
              // móvil: avatar + datos arriba, monto y badge debajo · escritorio: todo en una fila
              gridTemplateColumns: { xs: '40px minmax(0, 1fr)', sm: '40px minmax(0, 1fr) auto' },
              borderRadius: '16px',
              backgroundColor: alpha('#FFFFFF', 0.03),
              border: `1px solid ${alpha(op.won ? colors.green : colors.red, 0.16)}`,
            }}
          >
            <Avatar
              sx={{
                width: 40,
                height: 40,
                fontSize: 14,
                color: op.side === 'AZUL' ? '#FFFFFF' : '#0A0A0A',
                backgroundColor: op.side === 'AZUL' ? colors.blue : colors.white,
              }}
            >
              {initials(op.name)}
            </Avatar>

            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
                <Typography noWrap sx={{ fontWeight: 700 }}>
                  {op.name}
                </Typography>
                {op.commissionExempt && <ExemptMark />}
                {op.virado && (
                  <Chip
                    size="small"
                    color="warning"
                    variant="outlined"
                    icon={<SwapHorizRounded />}
                    label="Se viró"
                    title="Apostó a los dos bandos: recibe un solo mensaje"
                    sx={{ height: 22, flexShrink: 0 }}
                  />
                )}
                {!op.sendable && (
                  <Chip
                    size="small"
                    variant="outlined"
                    icon={<WhatsApp />}
                    label="Sin WhatsApp"
                    title="Este teléfono no recibirá mensaje"
                    sx={{ height: 22, flexShrink: 0, color: 'text.secondary' }}
                  />
                )}
              </Stack>
              <Typography variant="caption" noWrap sx={{ display: 'block', color: 'text.secondary' }}>
                {op.phone} · {region.sideLabels[op.side] ?? op.side}
              </Typography>
              {opponents.has(op.id) && (
                <Typography variant="caption" sx={{ display: 'block', fontWeight: 600, overflowWrap: 'anywhere' }}>
                  Contra {opponents.get(op.id).name} · apostó {money(opponents.get(op.id).amount)}
                </Typography>
              )}
            </Box>

            <Box
              sx={{
                gridColumn: { xs: '1 / -1', sm: 'auto' },
                display: 'flex',
                // En móvil, con importes enormes (31,262,500.00 CUP) el chip baja de línea en vez de salirse del diálogo
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                columnGap: 2,
                rowGap: 1,
              }}
            >
              {/* Monto real en la moneda de la ronda; con CUP, debajo lo que escribió el operador (USD) */}
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: { xs: 'row', sm: 'column' },
                  flexWrap: 'wrap',
                  alignItems: { xs: 'baseline', sm: 'flex-end' },
                  columnGap: 0.75,
                  textAlign: 'right',
                }}
              >
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  Apostó
                </Typography>
                <Typography data-testid="op-amount" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {money(op.amount)}
                </Typography>
                {isCup && op.rawCurrency !== 'CUP' && (
                  <Typography data-testid="op-typed" variant="caption" sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
                    (escribió {formatMoney(op.rawAmount)})
                  </Typography>
                )}
              </Box>

              {op.won ? (
                <Chip
                  icon={<TrendingUpRounded />}
                  label={`GANÓ ${formatSigned(op.net, '+', currency)}`}
                  sx={{ minWidth: { sm: 132 }, maxWidth: '100%', fontWeight: 800, color: colors.mintText, backgroundColor: alpha(colors.green, 0.16), '& .MuiChip-icon': { color: 'inherit' } }}
                />
              ) : (
                <Chip
                  icon={<TrendingDownRounded />}
                  label={`PERDIÓ ${formatSigned(op.loss, '-', currency)}`}
                  sx={{ minWidth: { sm: 132 }, maxWidth: '100%', fontWeight: 800, color: colors.redSoft, backgroundColor: alpha(colors.red, 0.16), '& .MuiChip-icon': { color: 'inherit' } }}
                />
              )}
            </Box>
          </ListItem>
        ))}
      </List>

      {/* Ganancia del banco */}
      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          mt: 2,
          p: 2.5,
          borderRadius: '20px',
          background: `linear-gradient(135deg, ${alpha(colors.mint, 0.2)}, ${alpha(colors.mint, 0.04)})`,
          border: `1px solid ${alpha(colors.mint, 0.4)}`,
          boxShadow: `0 16px 40px -22px ${alpha(colors.mint, 0.7)}`,
        }}
      >
        <Box>
          <Typography variant="overline" sx={{ color: colors.mint }}>
            Ganancia del Banco ({pct(BANK_RATE)})
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            De lo que perdieron los contrarios de {winners} {winners === 1 ? 'ganador' : 'ganadores'}
          </Typography>
        </Box>
        <Typography sx={{ fontSize: { xs: 26, sm: 32 }, fontWeight: 800, color: colors.mint, fontVariantNumeric: 'tabular-nums' }}>
          {money(bankProfit)}
        </Typography>
      </Stack>
    </Box>
  );
}
