import { useState } from 'react';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import BetSheet from './BetSheet';
import BottomSheet from './BottomSheet';
import ContactSheet from './ContactSheet';
import FormDialogs from './FormDialogs';
import PhoneListStep from './PhoneListStep';
import PhoneReviewStep from './PhoneReviewStep';
import WinnerCards from './WinnerCards';
import pendingItems from './phonePending';
import { isBlank } from './roundRows';
import { LINK_BUTTON, MAIN_BUTTON } from './phoneStyles';

/**
 * La vista del teléfono del editor de una pelea, sobre el mismo `useRoundForm` que la de computadora. Pinta el paso
 * `phone.step` y guarda la hoja que esté abierta.
 *
 * `phone` = { step: 'list' | 'review' | 'send', go(step), moved, stale, alert, footer (nodo del pie fijo),
 *   send(form, { openWinner }) → el último paso, que arma quien tiene el cálculo,
 *   submitLabel?, staleText?, savedWinner? (solo al editar, que no tiene paso 'list' ni usa `go`) }
 */
export default function PhoneRoundForm({ form, phone, onRegionChange }) {
  const { rows, issues, loading, busy, winner, winnerName, closeIssue, removeRow, touch, formRef } = form;
  const [sheet, setSheet] = useState(null);
  const pending = pendingItems(form);
  const close = () => setSheet(null);
  const openWinner = () => setSheet({ type: 'winner' });

  const closeBet = () => {
    // Una apuesta recién agregada en la que no se escribió nada no se queda a medias
    if (sheet.added) rows.filter((row) => sheet.ids.includes(row.id) && isBlank(row)).forEach((row) => removeRow(row.id));
    close();
  };
  const contact = sheet?.type === 'contact' ? pending.find((item) => item.id === sheet.id) : null;
  const hasBet = sheet?.type === 'bet' && rows.some((row) => sheet.ids.includes(row.id));
  const discard = sheet?.type === 'discard' && issues.includes(sheet.issue) ? sheet.issue : null;

  return (
    <Stack ref={formRef}>
      {loading && <LinearProgress aria-label="Calculando ronda" sx={{ mb: 1.5 }} />}

      {phone.step === 'list' && <PhoneListStep form={form} phone={phone} />}
      {phone.step === 'review' && <PhoneReviewStep form={form} phone={phone} pending={pending} onSheet={setSheet} onRegionChange={onRegionChange} />}
      {phone.step === 'send' && phone.send(form, { openWinner })}

      {sheet?.type === 'winner' && (
        <BottomSheet title="¿Quién ganó?" onClose={close}>
          <WinnerCards form={form} onChosen={close} />
          <Typography variant="body2" sx={{ mt: 1.5, color: 'text.secondary' }}>
            Se cambian todas las apuestas y los mensajes a la vez.
            {winner ? ` Ahora ganó ${winnerName(winner)}.` : ''}
          </Typography>
        </BottomSheet>
      )}
      {hasBet && <BetSheet form={form} ids={sheet.ids} check={sheet.check} onClose={closeBet} />}
      {contact && <ContactSheet form={form} contact={contact} onClose={close} />}
      {discard && (
        <BottomSheet
          title={`¿Descartar la línea ${discard.line}?`}
          onClose={close}
          actions={
            <>
              <Button
                fullWidth
                variant="contained"
                size="large"
                disabled={busy}
                onClick={() => {
                  closeIssue(discard);
                  touch();
                  close();
                }}
                sx={MAIN_BUTTON}
              >
                Sí, descartar
              </Button>
              <Button fullWidth onClick={close} sx={{ mt: 0.75, ...LINK_BUTTON }}>
                No, volver
              </Button>
            </>
          }
        >
          <Typography sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}>«{discard.raw}» no entra en la pelea: nadie cobra ni paga por ella.</Typography>
        </BottomSheet>
      )}
      <FormDialogs form={form} />
    </Stack>
  );
}
