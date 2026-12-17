import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import SendRounded from '@mui/icons-material/SendRounded';
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded';
import TrendingDownRounded from '@mui/icons-material/TrendingDownRounded';
import TrendingUpRounded from '@mui/icons-material/TrendingUpRounded';
import { SideDot } from '@/components/common/SideSelector';
import PhotoDropzone from './PhotoDropzone';
import WhatsAppPreview from './WhatsAppPreview';
import { PHOTO_REQUIRED } from '@/config/app';
import { colors } from '@/theme/palette';
import { formatMoney, formatSigned, initials } from '@/utils/format';
import { buildRecipients } from '@/utils/whatsappMessages';

function StatTile({ label, value, color, sx }) {
  return (
    <Box
      sx={{
        minWidth: 0,
        p: 1.75,
        borderRadius: '16px',
        backgroundColor: alpha('#FFFFFF', 0.035),
        border: `1px solid ${alpha('#FFFFFF', 0.07)}`,
        ...sx,
      }}
    >
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography sx={{ fontSize: 19, fontWeight: 800, color, fontVariantNumeric: 'tabular-nums' }}>{value}</Typography>
    </Box>
  );
}

/**
 * Previsualización y distribución masiva (Readme §3.5 y v3 §3.3):
 * lista de operaciones (badge verde GANÓ / rojo PERDIÓ), Ganancia del Banco (5%),
 * vista previa de los 3 mensajes de WhatsApp, selector de foto y botón primario "Distribuir"
 * (POST /api/rounds/distribute). Los importes se muestran en la moneda de la ronda (CUP o USD).
 */
export default function ResultsPreview({ calculation, region, onDistribute, distributing = false, error = null }) {
  const [photo, setPhoto] = useState(null);
  const { operations, bankProfit, totalBet, totalNet, totalLost, winner, currency, amountCheck } = calculation;
  const money = (value) => formatMoney(value, currency);
  const winners = operations.filter((o) => o.won).length;
  const recipientCount = buildRecipients(calculation).length;
  const canDistribute = !distributing && (!PHOTO_REQUIRED || Boolean(photo));

  return (
    <Box
      sx={{
        p: { xs: 2, sm: 3 },
        borderRadius: '24px',
        backgroundColor: alpha('#FFFFFF', 0.025),
        border: `1px solid ${alpha('#FFFFFF', 0.08)}`,
      }}
    >
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap', mb: 2 }}>
        <Box>
          <Typography variant="h6" component="h3">
            Previsualización de operaciones
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Revisa los resultados antes de enviar los mensajes por WhatsApp.
          </Typography>
        </Box>
        <Chip
          icon={<SideDot side={winner} size={9} />}
          label={`Ganador: ${region.sideLabels[winner] ?? winner}`}
          variant="outlined"
          sx={{ fontWeight: 700 }}
        />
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
        <StatTile label="Ganancias netas (95%)" value={money(totalNet)} color={colors.mintText} />
        <StatTile label="Pérdidas" value={money(totalLost)} color={colors.redSoft} />
      </Box>

      {/* Control de unidades: lo devuelto por el servidor debe coincidir con lo escrito (CUP en miles) */}
      {amountCheck && !amountCheck.ok && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          El total que devolvió el servidor ({money(amountCheck.received)}) no coincide con lo ingresado (
          {money(amountCheck.expected)}). Revisa la conversión de {currency === 'CUP' ? 'CUP (miles)' : 'la moneda'} antes de distribuir.
        </Alert>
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
              border: `1px solid ${alpha(op.viradoOnly ? colors.amber : op.won ? colors.green : colors.red, 0.16)}`,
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
                {op.virado && (
                  <Chip
                    size="small"
                    color="warning"
                    variant="outlined"
                    icon={<SwapHorizRounded />}
                    label="Se vira"
                    title="Se vira (Ambos bandos)"
                    sx={{ height: 22, flexShrink: 0 }}
                  />
                )}
              </Stack>
              <Typography variant="caption" noWrap sx={{ display: 'block', color: 'text.secondary' }}>
                {op.phone} · {region.sideLabels[op.side] ?? op.side}
              </Typography>
            </Box>

            <Box
              sx={{
                gridColumn: { xs: '1 / -1', sm: 'auto' },
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 2,
              }}
            >
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: { xs: 'row', sm: 'column' },
                  alignItems: { xs: 'baseline', sm: 'flex-end' },
                  gap: { xs: 0.75, sm: 0 },
                  textAlign: 'right',
                }}
              >
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  Apostó
                </Typography>
                <Typography sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{money(op.amount)}</Typography>
              </Box>

              {op.viradoOnly ? (
                <Chip
                  icon={<SwapHorizRounded />}
                  label="SE VIRA"
                  sx={{ minWidth: { sm: 132 }, fontWeight: 800, color: colors.amber, backgroundColor: alpha(colors.amber, 0.16), '& .MuiChip-icon': { color: 'inherit' } }}
                />
              ) : op.won ? (
                <Chip
                  icon={<TrendingUpRounded />}
                  label={`GANÓ ${formatSigned(op.net, '+', currency)}`}
                  sx={{ minWidth: { sm: 132 }, fontWeight: 800, color: colors.mintText, backgroundColor: alpha(colors.green, 0.16), '& .MuiChip-icon': { color: 'inherit' } }}
                />
              ) : (
                <Chip
                  icon={<TrendingDownRounded />}
                  label={`PERDIÓ ${formatSigned(op.lost, '-', currency)}`}
                  sx={{ minWidth: { sm: 132 }, fontWeight: 800, color: colors.redSoft, backgroundColor: alpha(colors.red, 0.16), '& .MuiChip-icon': { color: 'inherit' } }}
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
            Ganancia del Banco (5%)
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Retenido de {winners} {winners === 1 ? 'ganador' : 'ganadores'} en esta apuesta
          </Typography>
        </Box>
        <Typography sx={{ fontSize: { xs: 26, sm: 32 }, fontWeight: 800, color: colors.mint, fontVariantNumeric: 'tabular-nums' }}>
          {money(bankProfit)}
        </Typography>
      </Stack>

      {/* Vista previa de los 3 formatos de mensaje de WhatsApp */}
      <WhatsAppPreview calculation={calculation} region={region} />

      {/* Foto + distribuir */}
      <Box sx={{ mt: 3 }}>
        <PhotoDropzone file={photo} onChange={setPhoto} required={PHOTO_REQUIRED} disabled={distributing} />
      </Box>

      {error && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {error}
        </Alert>
      )}

      <Button
        fullWidth
        variant="contained"
        color="primary"
        size="large"
        loading={distributing}
        loadingPosition="start"
        startIcon={<SendRounded />}
        disabled={!canDistribute && !distributing}
        onClick={() => onDistribute?.(photo)}
        sx={{ mt: 2.5, height: 54, fontSize: '1.05rem' }}
      >
        Distribuir
      </Button>
      <Typography variant="caption" sx={{ display: 'block', mt: 1.25, textAlign: 'center', color: 'text.secondary' }}>
        {PHOTO_REQUIRED && !photo
          ? 'Adjunta la foto de la apuesta para habilitar el botón.'
          : `Se enviará un mensaje de WhatsApp a ${recipientCount} ${recipientCount === 1 ? 'apostador' : 'apostadores'}, se limpiará el formulario y se sumará el 5% al banco.`}
      </Typography>
    </Box>
  );
}
