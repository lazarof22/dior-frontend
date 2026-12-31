import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormHelperText from '@mui/material/FormHelperText';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import PersonRemoveRounded from '@mui/icons-material/PersonRemoveRounded';
import WhatsApp from '@mui/icons-material/WhatsApp';
import FightNumberTaken from './FightNumberTaken';
import SettlementView from './SettlementView';
import { ChatBackdrop, WhatsAppBubble } from './WhatsAppPreview';
import { CURRENCIES, REASON_MAX } from '@/config/app';
import { colors } from '@/theme/palette';
import { formatMoney, formatSigned, plural, round2, samePhone } from '@/utils/format';
import { reasonLabel } from '@/utils/whatsappMessages';

const RESEND_STEP = 10; // teléfonos que se pintan de una vez

/** Banco antes → después de la edición, una fila por moneda (nunca se suman entre sí). */
export function BankImpact({ bank }) {
  // delta = después − antes (es lo mismo que informa `bank.delta`; así no depende de su forma)
  const rows = CURRENCIES.map((code) => {
    const before = bank.before.balances[code];
    const after = bank.after.balances[code];
    return { code, before, after, delta: round2(after - before) };
  });

  return (
    <Box
      component="section"
      aria-label="Impacto en el banco"
      sx={{ mt: 3, p: { xs: 2, sm: 2.5 }, borderRadius: '20px', backgroundColor: alpha('#FFFFFF', 0.03), border: `1px solid ${alpha('#FFFFFF', 0.08)}` }}
    >
      <Typography variant="subtitle1" component="h4" sx={{ fontWeight: 800 }}>
        Banco: antes y después de la edición
      </Typography>
      <Typography variant="caption" sx={{ display: 'block', mb: 1.5, color: 'text.secondary' }}>
        Banco acumulado en cada moneda. Solo cambia la moneda de esta ronda (o las dos, si cambias de moneda).
      </Typography>

      <Stack spacing={1}>
        {rows.map(({ code, before, after, delta }) => (
          <Box
            key={code}
            data-testid={`bank-impact-${code}`}
            sx={{
              display: 'grid',
              alignItems: 'center',
              columnGap: 1.5,
              rowGap: 0.5,
              px: 1.5,
              py: 1.25,
              borderRadius: '14px',
              backgroundColor: alpha('#FFFFFF', 0.035),
              border: `1px solid ${alpha(delta === 0 ? '#FFFFFF' : delta > 0 ? colors.green : colors.red, delta === 0 ? 0.06 : 0.25)}`,
              gridTemplateColumns: { xs: '44px minmax(0, 1fr)', sm: '44px minmax(0, 1fr) auto' },
            }}
          >
            <Typography sx={{ fontWeight: 800, color: 'text.secondary' }}>{code}</Typography>
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', fontVariantNumeric: 'tabular-nums' }}>
              <Typography component="span" data-testid="bank-before" sx={{ color: 'text.secondary' }}>
                {formatMoney(before, code)}
              </Typography>
              <ArrowForwardRounded sx={{ fontSize: 18, color: 'text.disabled' }} />
              <Typography component="span" data-testid="bank-after" sx={{ fontWeight: 800 }}>
                {formatMoney(after, code)}
              </Typography>
            </Stack>
            <Box sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }}>
              {delta === 0 ? (
                <Chip size="small" variant="outlined" label="Sin cambios" data-testid="bank-delta" />
              ) : (
                <Chip
                  size="small"
                  data-testid="bank-delta"
                  label={formatSigned(delta, delta > 0 ? '+' : '-', code)}
                  sx={{
                    fontWeight: 800,
                    color: delta > 0 ? colors.mintText : colors.redSoft,
                    backgroundColor: alpha(delta > 0 ? colors.green : colors.red, 0.16),
                  }}
                />
              )}
            </Box>
          </Box>
        ))}
      </Stack>
    </Box>
  );
}

/** El texto exacto de las correcciones que van a ese teléfono. */
export const bubblesFor = (previews, phone) => previews.filter((message) => samePhone(message.phone, phone));

/** «2 teléfonos reciben corrección (2 mensajes) · 1 teléfono queda igual» */
export function EditCounts({ messages: { resend, unchanged, removed }, previews }) {
  const totalBubbles = resend.reduce((total, item) => total + bubblesFor(previews, item.phone).length, 0);
  return (
    <>
      {plural(resend.length, 'teléfono recibe', 'teléfonos reciben')} corrección
      {totalBubbles > 0 ? ` (${plural(totalBubbles, 'mensaje', 'mensajes')})` : ''} · {plural(unchanged, 'teléfono queda', 'teléfonos quedan')} igual
      {removed.length > 0 ? ` · ${plural(removed.length, 'teléfono sale', 'teléfonos salen')} de la ronda` : ''}
    </>
  );
}

/** Por qué se le reenvía a un teléfono. */
export function ReasonChips({ reasons }) {
  return (
    <>
      {reasons.length === 0 && <Chip size="small" variant="outlined" label="Cambió su mensaje" />}
      {reasons.map((reason) => (
        <Chip key={reason} size="small" color="warning" variant="outlined" label={reasonLabel(reason)} data-reason={reason} />
      ))}
    </>
  );
}

export function UnchangedCount({ unchanged }) {
  return (
    <Typography variant="body2" data-testid="unchanged-count" sx={{ mt: 1.5, color: 'text.secondary' }}>
      <CheckCircleRounded sx={{ fontSize: 16, mr: 0.75, verticalAlign: 'text-bottom', color: 'success.main' }} />
      <strong>{unchanged}</strong> {unchanged === 1 ? 'teléfono no cambia y no recibirá nada' : 'teléfonos no cambian y no recibirán nada'}.
    </Typography>
  );
}

/** Quienes salen de la ronda. */
export function RemovedList({ removed }) {
  if (removed.length === 0) return null;
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="overline" component="h5" sx={{ display: 'block', color: colors.redSoft, lineHeight: 1.6 }}>
        Salen de la ronda ({removed.length})
      </Typography>
      <Stack spacing={0.75} data-testid="removed-list">
        {removed.map((item) => (
          <Stack key={item.phone} direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <PersonRemoveRounded fontSize="small" sx={{ color: colors.redSoft }} />
            <Typography sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{item.phone}</Typography>
            {item.bettorNames.length > 0 && (
              <Typography variant="body2" sx={{ color: 'text.secondary', minWidth: 0, overflowWrap: 'anywhere' }}>
                {item.bettorNames.join(', ')}
              </Typography>
            )}
          </Stack>
        ))}
      </Stack>
      <Typography variant="caption" sx={{ display: 'block', mt: 0.75, color: 'text.secondary' }}>
        No reciben ningún mensaje de corrección (ya recibieron el original).
      </Typography>
    </Box>
  );
}

/** A quién se le reenvía (con el motivo de cada reenvío), cuántos teléfonos quedan igual y quién sale de la ronda. */
function MessagesImpact({ messages, previews }) {
  const { resend, unchanged, removed } = messages;
  const [limit, setLimit] = useState(RESEND_STEP);


  return (
    <Box
      component="section"
      aria-label="Mensajes de WhatsApp de la edición"
      sx={{ mt: 3, p: { xs: 2, sm: 2.5 }, borderRadius: '20px', backgroundColor: alpha('#FFFFFF', 0.03), border: `1px solid ${alpha('#FFFFFF', 0.08)}` }}
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 1.5 }}>
        <WhatsApp sx={{ color: 'success.main' }} />
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" component="h4" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
            Mensajes de WhatsApp
          </Typography>
          <Typography variant="caption" data-testid="edit-message-counts" role="status" sx={{ color: 'text.secondary' }}>
            <EditCounts messages={messages} previews={previews} />
          </Typography>
        </Box>
      </Stack>

      {/* Reenvíos */}
      <Typography variant="overline" component="h5" sx={{ display: 'block', color: colors.mint, lineHeight: 1.6 }}>
        Se reenviarán ({resend.length})
      </Typography>
      {resend.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }} data-testid="resend-empty">
          Ningún teléfono recibe mensaje: los cambios no alteran lo que ya se envió.
        </Typography>
      ) : (
        <Stack spacing={1.5} sx={{ mb: 1 }}>
          {resend.slice(0, limit).map((item) => {
            const bubbles = bubblesFor(previews, item.phone);
            const names = [...new Set(bubbles.flatMap((message) => message.names))];
            return (
              <Box key={item.phone} data-testid="resend-item" sx={{ p: 1.5, borderRadius: '16px', backgroundColor: alpha('#FFFFFF', 0.03), border: `1px solid ${alpha(colors.mint, 0.2)}` }}>
                <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 1 }}>
                  <Typography sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{item.phone}</Typography>
                  {names.length > 0 && (
                    <Typography variant="body2" sx={{ color: 'text.secondary', minWidth: 0, overflowWrap: 'anywhere' }}>
                      {names.join(', ')}
                    </Typography>
                  )}
                </Stack>
                <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', mb: bubbles.length ? 1.25 : 0 }}>
                  <ReasonChips reasons={item.reasons} />
                </Stack>
                {bubbles.length > 0 && (
                  <ChatBackdrop>
                    <Stack spacing={1.5}>
                      {bubbles.map((message) => (
                        <WhatsAppBubble key={message.key} message={message} />
                      ))}
                    </Stack>
                  </ChatBackdrop>
                )}
              </Box>
            );
          })}
          {resend.length > limit && (
            <Box sx={{ textAlign: 'center' }}>
              <Button size="small" onClick={() => setLimit((n) => n + RESEND_STEP * 3)}>
                Ver más teléfonos ({resend.length - limit} restantes)
              </Button>
            </Box>
          )}
        </Stack>
      )}

      {/* Sin cambios */}
      <UnchangedCount unchanged={unchanged} />

      {/* Quienes salen */}
      <RemovedList removed={removed} />
    </Box>
  );
}

/** Lo confirmado vale para lo que se vio: si la vista previa cambia, hay que volver a marcarlo. → [confirmed, setConfirmed] */
export function useConfirmation(preview) {
  const [confirmed, setConfirmed] = useState(false);
  const [seen, setSeen] = useState(preview);
  if (seen !== preview) {
    setSeen(preview);
    setConfirmed(false);
  }
  return [confirmed, setConfirmed];
}

/** La casilla que habilita «Confirmar edición». */
export function ConfirmationCheck({ checked, onChange, disabled, resend }) {
  return (
    <FormControlLabel
      control={<Checkbox checked={checked} onChange={(event) => onChange(event.target.checked)} disabled={disabled} />}
      label={
        resend > 0
          ? `Revisé los cambios y confirmo la edición: se reenviarán mensajes de corrección a ${plural(resend, 'teléfono', 'teléfonos')}.`
          : 'Revisé los cambios y confirmo la edición.'
      }
      sx={{ alignItems: 'flex-start', m: 0, '& .MuiCheckbox-root': { pt: 0.5 } }}
    />
  );
}

export function ReasonField({ reason, onChange, disabled }) {
  return (
    // El contenedor deja espacio arriba: así la etiqueta flotante del campo no se recorta ni pisa el texto
    <Box sx={{ pt: 2 }}>
      <TextField
        label="Motivo de la edición (opcional)"
        placeholder="Ej.: se corrigió el monto de Ana"
        value={reason}
        onChange={(event) => onChange(event.target.value.slice(0, REASON_MAX))}
        disabled={disabled}
        fullWidth
        slotProps={{
          inputLabel: { shrink: true },
          htmlInput: { maxLength: REASON_MAX, 'aria-describedby': 'edit-reason-helper' },
        }}
      />
      <FormHelperText id="edit-reason-helper" component="div" sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, mx: 1.75 }}>
        <span>Queda guardado con la ronda.</span>
        <span data-testid="edit-reason-counter">
          {reason.length}/{REASON_MAX}
        </span>
      </FormHelperText>
    </Box>
  );
}

/**
 * Paso 2 de "Editar ronda": la vista previa que devuelve POST /api/rounds/:id/edit/preview (todavía no se
 * guardó nada) y la confirmación explícita. Muestra el nuevo cálculo (con aviso de solvencia), el banco
 * antes → después por moneda, a quién se reenvía WhatsApp y por qué, cuántos teléfonos quedan igual y
 * quién sale de la ronda. "Confirmar edición" solo se habilita al marcar la casilla; el motivo es opcional.
 *
 * `messageCurrency` es el selector de moneda de los mensajes; `updating` = se está rehaciendo la vista previa.
 * `alert` es el aviso del intento de guardado (revisión vencida, ronda anulada, error del servidor).
 * El motivo (`reason`) lo guarda quien lo usa: girar el teléfono cambia de vista y no debe perderlo.
 * Es la vista de computadora; la del teléfono es `PhoneConfirmStep`, con las mismas piezas.
 */
export default function EditPreviewPanel({ preview, fightNumber, region, messageCurrency, updating = false, confirming, alert, reason = '', onReason, onBack, onConfirm }) {
  const [confirmed, setConfirmed] = useConfirmation(preview);
  const { settlement, bank, messages, previews } = preview;

  return (
    <Box data-testid="edit-preview">
      <SettlementView
        settlement={settlement}
        region={region}
        title="Vista previa de la edición"
        subtitle="Así quedaría la ronda si confirmas. Todavía no se guardó nada."
        headingLevel="h2"
      />

      {preview.fightNumberTaken && <FightNumberTaken fightNumber={fightNumber} when="ese día" />}
      <BankImpact bank={bank} />
      {messageCurrency}
      <MessagesImpact messages={messages} previews={previews} />

      {/* Confirmación */}
      <Box
        sx={{
          mt: 3,
          p: { xs: 2, sm: 2.5 },
          borderRadius: '20px',
          backgroundColor: alpha(colors.amber, 0.06),
          border: `1px solid ${alpha(colors.amber, 0.35)}`,
        }}
      >
        <ConfirmationCheck checked={confirmed} onChange={setConfirmed} disabled={confirming || updating} resend={messages.resend.length} />

        <ReasonField reason={reason} onChange={onReason} disabled={confirming} />

        {alert && <Box sx={{ mt: 2 }}>{alert}</Box>}

        <Stack direction={{ xs: 'column-reverse', sm: 'row' }} spacing={1.5} sx={{ mt: 2.5, justifyContent: 'flex-end' }}>
          <Button color="inherit" variant="outlined" onClick={onBack} disabled={confirming || updating}>
            Volver a editar
          </Button>
          <Button variant="contained" color="primary" size="large" disabled={!confirmed || updating} loading={confirming} onClick={() => onConfirm({ reason })} sx={{ height: 44 }}>
            Confirmar edición
          </Button>
        </Stack>
      </Box>
    </Box>
  );
}
