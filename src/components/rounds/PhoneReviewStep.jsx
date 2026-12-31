import { useRef } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { MAX_ENTRIES } from '@/config/app';
import { formatMoney, plural } from '@/utils/format';
import FightFields from './FightFields';
import PairList from './PairList';
import { ListWarnings } from './PasteListBox';
import PendingList from './PendingList';
import PhoneFooter, { WinnerBar } from './PhoneFooter';
import WinnerCards from './WinnerCards';
import useStepFocus from './useStepFocus';
import { betLines } from './roundRows';
import { LINK_BUTTON, MAIN_BUTTON, SECTION_TITLE, TOUCH, TOUCH_CONTROLS } from './phoneStyles';

/** Quién dijo que ganó: lo guardado (`saved`), la lista, el operador o todavía nadie. */
function WinnerHint({ form, saved }) {
  const { winner, winnerFromList, winnerName, roosterOf, listBox } = form;
  return (
    <Typography variant="body2" role="status" sx={{ mt: 1, color: 'text.secondary' }}>
      {!winner ? (
        <>
          {listBox.read && (
            <Box component="strong" sx={{ color: 'warning.main' }}>
              La lista no dice quién ganó.
            </Box>
          )}{' '}
          Toca el {roosterOf('AZUL') ? 'gallo' : 'lado'} que ganó.
        </>
      ) : winner === saved ? (
        `Se guardó que ganó ${winnerName(winner)}. Si está mal, toca el otro.`
      ) : winnerFromList ? (
        `La lista dice que ganó ${winnerName(winner)}. Si está mal, toca el otro.`
      ) : (
        'Lo elegiste tú. Vale para todas las apuestas.'
      )}
    </Typography>
  );
}

/**
 * Paso 2 en el teléfono: el ganador primero, lo que falta resolver, los datos de la pelea y un renglón por pareja.
 * `pending` sale de `pendingItems`; las hojas las abre quien lo usa (`onSheet({ type, … })`). Al editar, además, se
 * cambia la región (`onRegionChange`).
 */
export default function PhoneReviewStep({ form, phone, pending, onSheet, onRegionChange }) {
  const { agenda, region, busy, loading, apiError, rows, doubtful, emptySide, winner, totals, needsRate, rateParsed, loadByHand, addRow, handleSubmit } = form;
  const heading = useStepFocus(phone.moved);
  const pendingRef = useRef(null);
  const fieldsRef = useRef(null);
  const lines = betLines(rows);
  const paired = lines.every((line) => line.rows.every(Boolean)); // con un lado suelto ya no se cuentan parejas

  const showPending = () => {
    pendingRef.current.focus({ preventScroll: true });
    pendingRef.current.scrollIntoView?.({ block: 'start' });
  };
  const focusField = (type) => fieldsRef.current?.querySelector(`input[inputmode="${type === 'rate' ? 'decimal' : 'numeric'}"]`)?.focus();

  let main = { label: phone.submitLabel ?? 'Calcular', run: handleSubmit };
  if (pending.length > 0) main = { label: `Resolver ${plural(pending.length, 'pendiente', 'pendientes')}`, run: showPending };
  else if (!winner) main = { label: 'Elegir quién ganó', run: () => onSheet({ type: 'winner' }) };

  return (
    <Box>
      {phone.alert}
      <Typography ref={heading} tabIndex={-1} component="h3" sx={SECTION_TITLE}>
        ¿Quién ganó?
      </Typography>
      <WinnerCards form={form} />
      <WinnerHint form={form} saved={phone.savedWinner} />

      {agenda?.error && (
        <Alert
          severity="error"
          sx={{ mt: 2 }}
          action={
            <Button color="inherit" onClick={agenda.reload} sx={TOUCH}>
              Reintentar
            </Button>
          }
        >
          {agenda.error}
        </Alert>
      )}

      <PendingList
        ref={pendingRef}
        items={pending}
        disabled={busy}
        onContact={(item) => onSheet({ type: 'contact', id: item.id })}
        onRow={(ids) => onSheet({ type: 'bet', ids, check: true })}
        onFix={(issue) => onSheet({ type: 'bet', ids: loadByHand(issue), check: true })}
        onDiscard={(issue) => onSheet({ type: 'discard', issue })}
        onField={focusField}
      />

      {(doubtful.length > 0 || emptySide) && (
        <Stack spacing={1.5} sx={{ mt: 3 }}>
          <ListWarnings lines={doubtful} />
          {emptySide && (
            <Alert severity="info" variant="outlined">
              Nadie apostó por <strong>{region.sideLabels[emptySide]}</strong>. Puedes calcular igualmente, pero no habrá contrapartida.
            </Alert>
          )}
        </Stack>
      )}

      <Box component="section" aria-label="Datos de la pelea" ref={fieldsRef} sx={{ mt: 3 }}>
        <Stack spacing={1.25} useFlexGap sx={{ pt: 0.75, ...TOUCH_CONTROLS }}>
          <FightFields form={form} onRegionChange={onRegionChange} />
        </Stack>
      </Box>

      <Box component="section" sx={{ mt: 3 }}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Typography component="h3" sx={{ ...SECTION_TITLE, mb: 0, minWidth: 0, overflowWrap: 'anywhere' }}>
            {paired ? plural(lines.length, 'pareja', 'parejas') : plural(rows.length, 'apuesta', 'apuestas')} · {totals.all}
            {needsRate && rateParsed.ok ? ` ≈ ${formatMoney(totals.cup, 'CUP')}` : ''}
          </Typography>
          <Button
            aria-label="Agregar apuesta"
            disabled={busy || rows.length >= MAX_ENTRIES}
            onClick={() => onSheet({ type: 'bet', ids: [addRow()], added: true })}
            sx={{ ...LINK_BUTTON, flexShrink: 0, px: 1 }}
          >
            ＋ Agregar
          </Button>
        </Stack>
        <Typography variant="body2" sx={{ mb: 1.25, color: 'text.secondary' }}>
          Toca una para corregirla.
        </Typography>
        <PairList form={form} onEdit={(ids) => onSheet({ type: 'bet', ids })} />
      </Box>

      <PhoneFooter node={phone.footer}>
        {apiError && (
          <Alert severity="error" sx={{ mb: 1, maxHeight: 120, overflowY: 'auto' }}>
            {apiError}
          </Alert>
        )}
        {phone.stale && (
          <Typography variant="body2" role="status" sx={{ mb: 0.75, textAlign: 'center', color: 'warning.main', fontWeight: 700 }}>
            {phone.staleText ?? 'Cambiaste la pelea: vuelve a calcular.'}
          </Typography>
        )}
        <WinnerBar form={form} onChange={() => onSheet({ type: 'winner' })} />
        <Button fullWidth variant="contained" size="large" loading={loading} loadingPosition="start" disabled={busy && !loading} onClick={main.run} sx={MAIN_BUTTON}>
          {main.label}
        </Button>
      </PhoneFooter>
    </Box>
  );
}
