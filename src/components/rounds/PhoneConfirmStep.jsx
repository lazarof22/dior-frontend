import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import ExemptMark from '@/components/common/ExemptMark';
import { colors } from '@/theme/palette';
import { samePhone } from '@/utils/format';
import { opponentsOf } from '@/utils/pairs';
import { reasonLabel } from '@/utils/whatsappMessages';
import BottomSheet, { DoneButton } from './BottomSheet';
import { BankImpact, bubblesFor, ConfirmationCheck, EditCounts, ReasonChips, ReasonField, RemovedList, UnchangedCount, useConfirmation } from './EditPreviewPanel';
import FightNumberTaken from './FightNumberTaken';
import PhoneFooter, { WinnerBar } from './PhoneFooter';
import PhoneMessageCurrency from './PhoneMessageCurrency';
import { DetailSheet, Result, SolvencyAlert, UnreachableAlerts } from './PhoneSendStep';
import useStepFocus from './useStepFocus';
import { ChatBackdrop, WhatsAppBubble } from './WhatsAppPreview';
import { LINK_BUTTON, MAIN_BUTTON, SECTION_TITLE, TOUCH } from './phoneStyles';

const VISIBLE = 6;

const unique = (names) => [...new Set(names)];
const namesOf = (operations) => unique(operations.map((op) => op.name));

/**
 * Quiénes quedan igual. El servidor solo dice cuántos son: se nombran únicamente si los teléfonos de las jugadas
 * que no se reenvían dan esa misma cuenta; si no, queda solo el número.
 */
function unchangedNames(operations, { resend, unchanged }) {
  const rest = operations.filter((op) => !resend.some((item) => samePhone(item.phone, op.phone)));
  return new Set(rest.map((op) => op.phone.replace(/\D/g, ''))).size === unchanged ? namesOf(rest) : [];
}

/** Las correcciones: un teléfono por renglón (se toca para leer su mensaje exacto), quién queda igual y quién sale. */
function Corrections({ messages, previews, operations, currency }) {
  const { resend, unchanged, removed } = messages;
  const [showAll, setShowAll] = useState(false);
  const [opened, setOpened] = useState(null); // teléfono cuyo mensaje se está leyendo
  const opponents = opponentsOf(operations);
  const corrections = resend.map((item) => {
    const bubbles = bubblesFor(previews, item.phone);
    // Los nombres que trae el mensaje; si no vino, los de sus jugadas
    const names = bubbles.length > 0 ? unique(bubbles.flatMap((message) => message.names)) : namesOf(operations.filter((op) => samePhone(op.phone, item.phone)));
    const against = unique(operations.filter((op) => samePhone(op.phone, item.phone)).map((op) => opponents.get(op.id)?.name).filter(Boolean));
    const exempt = operations.some((op) => op.commissionExempt && samePhone(op.phone, item.phone));
    return { ...item, bubbles, against, exempt, title: names.join(', ') || item.phone };
  });
  const visible = showAll ? corrections : corrections.slice(0, VISIBLE);
  const reading = corrections.find((item) => item.phone === opened);
  const same = unchangedNames(operations, messages);

  return (
    <Box component="section" aria-label="Mensajes de WhatsApp de la edición" sx={{ mt: 3 }}>
      <Stack direction="row" useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
        <Typography component="h3" sx={{ ...SECTION_TITLE, mb: 0 }}>
          Mensajes de WhatsApp
        </Typography>
        {currency}
      </Stack>
      <Typography variant="body2" role="status" data-testid="edit-message-counts" sx={{ color: 'text.secondary' }}>
        <EditCounts messages={messages} previews={previews} />
      </Typography>

      <Typography component="h4" sx={{ mt: 2, fontWeight: 700, color: colors.mintText }}>
        Se reenviarán ({resend.length})
      </Typography>
      {resend.length === 0 ? (
        <Typography variant="body2" data-testid="resend-empty" sx={{ color: 'text.secondary' }}>
          Ningún teléfono recibe mensaje: los cambios no alteran lo que ya se envió.
        </Typography>
      ) : (
        <>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Toca uno para leer su mensaje.
          </Typography>
          <Box component="ul" aria-label="Teléfonos que reciben corrección" sx={{ listStyle: 'none', p: 0, m: 0, mt: 0.5 }}>
            {visible.map((item) => (
              <Box component="li" key={item.phone} data-testid="resend-item" sx={{ '& + li': { borderTop: `1px solid ${alpha('#FFFFFF', 0.12)}` } }}>
                <ButtonBase
                  onClick={() => setOpened(item.phone)}
                  sx={{
                    width: '100%',
                    minHeight: 52,
                    py: 0.875,
                    justifyContent: 'space-between',
                    gap: 1,
                    textAlign: 'left',
                    '&.Mui-focusVisible': { outline: `3px solid ${colors.mintText}`, outlineOffset: -3 },
                  }}
                >
                  <Box component="span" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                    <Box component="span" sx={{ display: 'block', fontSize: '1rem', fontWeight: 700 }}>
                      {item.title}
                      {item.exempt && <ExemptMark sx={{ ml: 0.75 }} />}
                    </Box>
                    {item.against.length > 0 && (
                      <Box component="span" sx={{ display: 'block', fontSize: 13 }}>
                        Contra {item.against.join(', ')}
                      </Box>
                    )}
                    <Box component="span" sx={{ display: 'block', fontSize: 13, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
                      {item.phone}
                    </Box>
                    <Box component="span" sx={{ display: 'block', fontSize: 13, color: 'warning.main' }}>
                      {item.reasons.map(reasonLabel).join(' · ') || 'Cambió su mensaje'}
                    </Box>
                  </Box>
                  <ChevronRightRounded aria-hidden="true" sx={{ color: 'text.secondary', flexShrink: 0 }} />
                </ButtonBase>
              </Box>
            ))}
          </Box>
          {resend.length > VISIBLE && (
            <Button onClick={() => setShowAll((value) => !value)} sx={{ ...LINK_BUTTON, px: 0 }}>
              {showAll ? 'Ver menos' : `Ver los ${resend.length}`}
            </Button>
          )}
        </>
      )}

      <UnchangedCount unchanged={unchanged} />
      {same.length > 0 && (
        <Typography variant="body2" data-testid="unchanged-list" sx={{ mt: 0.5, color: 'text.secondary', overflowWrap: 'anywhere' }}>
          Quedan igual: {same.join(', ')}.
        </Typography>
      )}
      <RemovedList removed={removed} />

      {reading && (
        <BottomSheet title={`Mensaje para ${reading.title}`} onClose={() => setOpened(null)} actions={<DoneButton onClick={() => setOpened(null)} />}>
          <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', mb: 1.25 }}>
            <ReasonChips reasons={reading.reasons} />
          </Stack>
          {reading.bubbles.length > 0 ? (
            <ChatBackdrop>
              <Stack spacing={1.5}>
                {reading.bubbles.map((message) => (
                  <WhatsAppBubble key={message.key} message={message} />
                ))}
              </Stack>
            </ChatBackdrop>
          ) : (
            <Typography sx={{ color: 'text.secondary' }}>No llegó el texto de este mensaje.</Typography>
          )}
        </BottomSheet>
      )}
    </Box>
  );
}

/**
 * Último paso de «Editar pelea» en el teléfono: cómo quedaría (resultado, banco y correcciones), el motivo, la
 * casilla y el botón fijo, que dice lo que falta. Todavía no se guardó nada.
 *
 * `preview` = { request, data } de `edit/preview`; `alert` es el aviso del último intento de guardar y `phone` el de
 * `PhoneRoundForm`. El motivo (`reason`) lo guarda quien lo usa, para que no se pierda al volver a Revisar.
 */
export default function PhoneConfirmStep({ form, phone, openWinner, preview, fightNumber, confirming, updating, alert, reason, onReason, onChooseCurrency, onEditRate, onConfirm }) {
  const heading = useStepFocus(phone.moved);
  const [confirmed, setConfirmed] = useConfirmation(preview.data);
  const [detail, setDetail] = useState(false);
  const { settlement, bank, messages, previews, fightNumberTaken } = preview.data;
  const busy = confirming || updating;

  let hint = null;
  if (updating) hint = 'Actualizando los mensajes…';
  else if (!confirmed) hint = 'Marca la casilla para confirmar';

  return (
    <Box data-testid="edit-preview">
      {updating && <LinearProgress aria-label="Actualizando los mensajes" sx={{ mb: 1.5 }} />}
      {alert && <Box sx={{ mb: 2 }}>{alert}</Box>}

      <Typography variant="body2" sx={{ mb: 1, color: 'text.secondary' }}>
        Así quedaría la pelea si confirmas. Todavía no se guardó nada.
      </Typography>
      <Result form={form} result={{ calculation: settlement }} headingRef={heading} onDetail={() => setDetail(true)} />
      <SolvencyAlert calculation={settlement} />
      {fightNumberTaken && <FightNumberTaken fightNumber={fightNumber} when="ese día" />}
      <UnreachableAlerts calculation={settlement} />

      <BankImpact bank={bank} />
      <Corrections
        messages={messages}
        previews={previews}
        operations={settlement.operations}
        currency={<PhoneMessageCurrency request={preview.request} disabled={busy} onChooseCurrency={onChooseCurrency} onEditRate={onEditRate} />}
      />

      <Box sx={{ mt: 1 }}>
        <ReasonField reason={reason} onChange={onReason} disabled={confirming} />
      </Box>
      <Box sx={{ mt: 2, p: 1.5, borderRadius: '16px', backgroundColor: alpha(colors.amber, 0.06), border: `1px solid ${alpha(colors.amber, 0.35)}`, '& .MuiFormControlLabel-root': TOUCH }}>
        <ConfirmationCheck checked={confirmed} onChange={setConfirmed} disabled={busy} resend={messages.resend.length} />
      </Box>

      {detail && <DetailSheet calculation={settlement} region={form.region} title={fightNumber ? `Pelea ${fightNumber}` : 'Previsualización de operaciones'} onClose={() => setDetail(false)} />}

      <PhoneFooter node={phone.footer}>
        {hint && (
          <Typography id="confirm-hint" variant="body2" role="status" sx={{ mb: 0.75, textAlign: 'center', fontWeight: 700, color: 'text.secondary' }}>
            {hint}
          </Typography>
        )}
        <WinnerBar form={form} onChange={openWinner} />
        <Button
          fullWidth
          variant="contained"
          size="large"
          disabled={!confirmed || updating}
          loading={confirming}
          loadingPosition="start"
          aria-describedby={hint ? 'confirm-hint' : undefined}
          onClick={() => onConfirm({ reason })}
          sx={MAIN_BUTTON}
        >
          Confirmar edición
        </Button>
      </PhoneFooter>
    </Box>
  );
}
