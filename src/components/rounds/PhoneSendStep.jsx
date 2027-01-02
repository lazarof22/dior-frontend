import { useEffect, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import BettorDialog from '@/components/bettors/BettorDialog';
import { SideDot } from '@/components/common/SideSelector';
import { BANK_RATE, PHOTO_REQUIRED } from '@/config/app';
import { colors } from '@/theme/palette';
import { formatMoney, plural } from '@/utils/format';
import { opponentsOf, pairRule } from '@/utils/pairs';
import { unsendableOperations } from '@/utils/whatsappMessages';
import BottomSheet, { DoneButton } from './BottomSheet';
import FightNumberTaken from './FightNumberTaken';
import PhoneFooter, { WinnerBar } from './PhoneFooter';
import PhoneMessages from './PhoneMessages';
import PhotoPair from './PhotoPair';
import SettlementView, { currencyLabel, pct } from './SettlementView';
import useStepFocus from './useStepFocus';
import { LINK_BUTTON, MAIN_BUTTON, STEP_TITLE, TOUCH } from './phoneStyles';

function Figure({ label, value, color }) {
  return (
    // Un importe no se parte: si los tres no caben en una fila, el que sobra baja entero
    <Box sx={{ flex: '1 0 auto', maxWidth: '100%' }}>
      <Typography variant="body2" component="span" sx={{ display: 'block', color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography component="span" sx={{ display: 'block', fontWeight: 800, color, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>
        {value}
      </Typography>
    </Box>
  );
}

/** El resultado de la pelea: ganador, apostado, banco, lo que ganan los ganadores y la regla. */
export function Result({ form, result, headingRef, onDetail }) {
  const { calculation, roosters } = result;
  const { winner, currency, totalBet, bankProfit, totalNet } = calculation;
  const name = roosters?.[winner === 'AZUL' ? 'up' : 'down'] ?? form.region.sideLabels[winner] ?? winner;
  const money = (value) => formatMoney(value, currency);

  return (
    <Box sx={{ backgroundColor: colors.surfaceRaised, borderRadius: '20px', px: 2, py: 1.75 }}>
      <Typography ref={headingRef} tabIndex={-1} component="h3" sx={{ fontSize: '1.375rem', fontWeight: 800, lineHeight: 1.2, overflowWrap: 'anywhere', ...STEP_TITLE }}>
        <SideDot side={winner} size={13} sx={{ mr: 1.25, ml: 0.5 }} />
        Ganó {name}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
        Moneda: {currencyLabel(calculation)}
      </Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1.5, rowGap: 1, mt: 1.5, pt: 1.5, borderTop: `1px solid ${alpha('#FFFFFF', 0.12)}` }}>
        <Figure label="Apostado" value={money(totalBet)} />
        <Figure label={`Banco ${pct(BANK_RATE)}`} value={money(bankProfit)} color={colors.mintText} />
        <Figure label="Ganan los ganadores" value={money(totalNet)} />
      </Box>
      {opponentsOf(calculation.operations).size > 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>
          {pairRule(calculation.operations)}
        </Typography>
      )}
      <Button onClick={onDetail} sx={{ ...LINK_BUTTON, px: 0, mt: 0.5 }}>
        Ver el detalle por apuesta
      </Button>
    </Box>
  );
}

/** La pelea paga más de lo que entra: se avisa, pero no se bloquea. */
export function SolvencyAlert({ calculation }) {
  if (!calculation.solvencyWarning) return null;
  return (
    <Alert severity="warning" data-testid="solvency-warning" sx={{ mt: 1.5 }}>
      <strong>Se paga más de lo que entra:</strong> faltan {formatMoney(Math.abs(calculation.netMargin), calculation.currency)}. Revisa el ganador y los montos.
    </Alert>
  );
}

/** A quién no le llega el mensaje porque su teléfono no sirve. `action(jugada)` es lo que se puede hacer ahí mismo. */
export function UnreachableAlerts({ calculation, action }) {
  const unreachable = [...new Map(unsendableOperations(calculation).map((op) => [op.bettorId ?? op.id, op])).values()];
  return unreachable.map((op) => (
    <Alert key={op.id} severity="warning" variant="outlined" sx={{ mt: 1.5, '& .MuiAlert-message': { minWidth: 0, overflowWrap: 'anywhere' } }}>
      <strong>Su teléfono no sirve: {op.name}</strong> ({op.phone}). La apuesta cuenta igual, pero no le llega el mensaje.
      {action?.(op)}
    </Alert>
  ));
}

/** El detalle de la liquidación, apuesta por apuesta, en una hoja. */
export function DetailSheet({ calculation, region, title, onClose }) {
  return (
    <BottomSheet title="Detalle por apuesta" onClose={onClose} actions={<DoneButton onClick={onClose} />}>
      <SettlementView settlement={calculation} region={region} title={title} />
    </BottomSheet>
  );
}

/**
 * Paso 3 en el teléfono: resultado, foto y mensajes, con el botón que dice lo que falta.
 *
 * `result` es el cálculo vigente (sin él no se llega aquí), `pair` las fotos (`usePhotoPair`), `error` el aviso del
 * último intento (`retry` = { message, hint } si no se sabe si se guardó: se reintenta con la misma clave), `notice` una decisión
 * pendiente (mientras esté, no se distribuye) y `phone` el de `PhoneRoundForm`.
 */
export default function PhoneSendStep({ form, phone, openWinner, result, pair, distributing, updating, error, retry, notice, onChooseCurrency, onEditRate, onDistribute }) {
  const heading = useStepFocus(phone.moved);
  const topRef = useRef(null);
  const photoRef = useRef(null);
  const [detail, setDetail] = useState(false);
  const [fixing, setFixing] = useState(null); // apostador cuyo teléfono se corrige
  const { calculation, messages, fightNumber, fightNumberTaken } = result;
  const photo = pair.file;
  const busy = distributing || updating || Boolean(notice);

  // Lo que responde un envío se ve arriba, aunque se haya pulsado con la pantalla abajo
  useEffect(() => {
    if (error || notice) topRef.current?.scrollIntoView?.({ block: 'start' });
  }, [error, notice]);

  const agendaBettor = (id) => form.rows.find((row) => row.bettor?.id === id)?.bettor;
  const addPhoto = () => {
    photoRef.current.scrollIntoView?.({ block: 'center' });
    if (pair.failed) return; // ya hay dos: se decide cuál cambiar o quitar
    photoRef.current.querySelector('input[type="file"]')?.click();
  };

  const missingPhoto = PHOTO_REQUIRED && !photo;
  const retrying = !missingPhoto && retry && Boolean(error);
  let label = `Distribuir · ${plural(messages.length, 'mensaje', 'mensajes')}`;
  let hint = null;
  if (missingPhoto) {
    label = pair.joining ? 'Uniendo las fotos…' : 'Agregar la foto';
    hint = pair.joining ? null : 'Falta la foto para poder distribuir';
    if (pair.failed) {
      label = 'Revisar las fotos';
      hint = 'No se pudieron unir las fotos: cambia o quita una';
    }
  } else if (retrying) {
    label = 'Reintentar';
    hint = retry.hint;
  }
  const handleMain = () => (missingPhoto ? addPhoto() : onDistribute(photo));

  return (
    <Box>
      <Box ref={topRef} sx={{ scrollMarginTop: 8 }}>
        {updating && <LinearProgress aria-label="Actualizando los mensajes" sx={{ mb: 1.5 }} />}
        {error && (
          <Alert severity="error" data-testid="distribute-error" sx={{ mb: 2 }}>
            {retry ? (
              <>
                <strong>No se pudo confirmar la pelea.</strong> {retry.message}
              </>
            ) : (
              error
            )}
          </Alert>
        )}
        {notice && <Box sx={{ mb: 2 }}>{notice}</Box>}
      </Box>

      <Result form={form} result={result} headingRef={heading} onDetail={() => setDetail(true)} />

      <SolvencyAlert calculation={calculation} />
      {fightNumberTaken && <FightNumberTaken fightNumber={fightNumber} when="hoy" />}

      <UnreachableAlerts
        calculation={calculation}
        action={(op) =>
          agendaBettor(op.bettorId) && (
            <Box sx={{ mt: 1 }}>
              <Button variant="contained" disabled={busy} onClick={() => setFixing(agendaBettor(op.bettorId))} aria-label={`Corregir teléfono de ${op.name}`} sx={TOUCH}>
                Corregir teléfono
              </Button>
            </Box>
          )
        }
      />

      <Box ref={photoRef} sx={{ mt: 3 }}>
        <PhotoPair compact pair={pair} required={PHOTO_REQUIRED} disabled={distributing || Boolean(notice)} />
      </Box>

      <PhoneMessages result={result} disabled={busy} onChooseCurrency={onChooseCurrency} onEditRate={onEditRate} />

      {detail && <DetailSheet calculation={calculation} region={form.region} title={fightNumber ? `Pelea ${fightNumber}` : 'Previsualización de operaciones'} onClose={() => setDetail(false)} />}
      <BettorDialog
        open={Boolean(fixing)}
        bettor={fixing}
        regionCode={form.region.code}
        onClose={() => setFixing(null)}
        onSaved={(bettor) => {
          setFixing(null);
          form.replaceBettor(bettor);
        }}
      />

      <PhoneFooter node={phone.footer}>
        {hint && (
          <Typography variant="body2" role="status" sx={{ mb: 0.75, textAlign: 'center', fontWeight: 700, color: retrying ? 'warning.main' : 'text.secondary' }}>
            {hint}
          </Typography>
        )}
        <WinnerBar form={form} onChange={openWinner} />
        <Button fullWidth variant="contained" size="large" loading={distributing} loadingPosition="start" disabled={(busy || (missingPhoto && pair.joining)) && !distributing} onClick={handleMain} sx={MAIN_BUTTON}>
          {label}
        </Button>
      </PhoneFooter>
    </Box>
  );
}
