import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import { CURRENCIES } from '@/config/app';
import { colors } from '@/theme/palette';
import { hasStrayText, parseRate, rateText, readLastRate, saveLastRate } from '@/utils/exchange';
import { formatRate } from '@/utils/format';
import { currencyOf, dollarBettors } from '@/utils/messageCurrency';
import usePhone from '@/hooks/usePhone';
import { TOUCH } from './phoneStyles';

/** «Koki apostó en dólares.» / «Apostaron en dólares: Koki, Bao, Mario y 3 más.» */
function whoBet(people) {
  if (people.length === 1) return `${people[0].name} apostó en dólares.`;
  const names = people.slice(0, 3).map((person) => person.name).join(', ');
  return `Apostaron en dólares: ${names}${people.length > 3 ? ` y ${people.length - 3} más` : ''}. Después puedes cambiar la de cada uno.`;
}

function Option({ title, detail, onClick }) {
  return (
    <ButtonBase
      onClick={onClick}
      sx={{
        width: '100%',
        justifyContent: 'space-between',
        gap: 1,
        p: 1.75,
        textAlign: 'left',
        borderRadius: '16px',
        backgroundColor: alpha('#FFFFFF', 0.04),
        border: `1px solid ${alpha('#FFFFFF', 0.1)}`,
        '&:hover, &.Mui-focusVisible': { borderColor: colors.mint, backgroundColor: alpha(colors.mint, 0.08) },
      }}
    >
      <Box component="span">
        <Typography component="span" sx={{ display: 'block', fontWeight: 700 }}>
          {title}
        </Typography>
        <Typography component="span" variant="body2" sx={{ color: 'text.secondary' }}>
          {detail}
        </Typography>
      </Box>
      <ChevronRightRounded sx={{ color: colors.mint }} />
    </ButtonBase>
  );
}

function Question({ people, currency, rate = null, editing = false, onAnswer, onCancel }) {
  // Con la moneda ya elegida solo falta el cambio
  const [askingRate, setAskingRate] = useState(Boolean(currency));
  const [text, setText] = useState(() => (rate == null ? readLastRate() : rateText(rate)));
  const [submitted, setSubmitted] = useState(false);
  const parsed = parseRate(text);
  const showError = !parsed.ok && (submitted || hasStrayText(text));
  const touch = usePhone() ? TOUCH : undefined;

  const submit = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setSubmitted(true);
    if (!parsed.ok) return;
    saveLastRate(parsed.text);
    onAnswer({ currency: 'CUP', rate: parsed.value });
  };

  return (
    <Box component="form" noValidate onSubmit={submit}>
      <DialogTitle id="message-currency-title">{editing ? 'Cambio de los mensajes' : '¿En qué moneda va el mensaje?'}</DialogTitle>
      <DialogContent sx={{ overflowWrap: 'anywhere' }}>
        <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
          {people.length > 0 && `${whoBet(people)} `}
          Solo cambia el texto: las cuentas quedan igual.
        </Typography>
        {askingRate ? (
          <TextField
            label="Cambio (CUP por 1 USD)"
            fullWidth
            required
            autoFocus
            value={text}
            onChange={(event) => setText(event.target.value)}
            error={showError}
            helperText={parsed.ok ? `1 USD = ${formatRate(parsed.value)} CUP` : showError ? parsed.error : 'Para escribir en pesos lo que se apostó en dólares.'}
            sx={{ mt: 0.5 }}
            slotProps={{ htmlInput: { inputMode: 'decimal', autoComplete: 'off' } }}
          />
        ) : (
          <Stack spacing={1.25}>
            <Option title="En dólares" detail="USD" onClick={() => onAnswer({ currency: 'USD' })} />
            <Option
              title="En moneda nacional"
              detail={rate == null ? 'CUP. Falta definir el cambio.' : `CUP, a ${formatRate(rate)} por dólar`}
              onClick={() => (rate == null ? setAskingRate(true) : onAnswer({ currency: 'CUP', rate }))}
            />
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button color="inherit" onClick={onCancel} sx={touch}>
          Cancelar
        </Button>
        {askingRate && (
          <Button type="submit" variant="contained" sx={touch}>
            Continuar
          </Button>
        )}
      </DialogActions>
    </Box>
  );
}

/** La pregunta pendiente de `useMessageCurrency`; sin pregunta no muestra nada. */
export function MessageCurrencyDialog({ question }) {
  return (
    question && (
      <Dialog open onClose={question.onCancel} fullWidth maxWidth="xs" aria-labelledby="message-currency-title">
        <Question {...question} />
      </Dialog>
    )
  );
}

/**
 * En la vista previa: la moneda del mensaje de cada uno de los que apostaron en dólares. `bare` = dentro de una hoja
 * que ya pone el marco, el título y el desplazamiento.
 */
export function MessageCurrencyPicker({ request, disabled = false, onChoose, onEditRate, bare = false }) {
  const people = dollarBettors(request);
  if (people.length === 0) return null;
  const showsRate = request.currency === 'USD' && request.exchangeRate != null;

  return (
    <Box
      component="section"
      aria-label="Moneda de los mensajes"
      sx={bare ? undefined : { mt: 3, p: { xs: 2, sm: 2.5 }, borderRadius: '20px', backgroundColor: alpha('#FFFFFF', 0.03), border: `1px solid ${alpha('#FFFFFF', 0.08)}` }}
    >
      {!bare && (
        <Typography variant="subtitle1" component="h4" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
          Moneda de los mensajes
        </Typography>
      )}
      <Typography variant="caption" component="div" sx={{ mb: 1.5, color: 'text.secondary' }}>
        De quienes apostaron en dólares. Solo cambia el texto: las cuentas quedan igual.
        {showsRate && (
          <>
            {' '}
            <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
              1 USD = {formatRate(request.exchangeRate)} CUP
            </Box>{' '}
            <Button size="small" variant="text" disabled={disabled} onClick={onEditRate} sx={{ minWidth: 0, p: 0, px: 0.5, fontSize: 'inherit', verticalAlign: 'baseline', ...(bare && TOUCH) }}>
              Cambiar
            </Button>
          </>
        )}
      </Typography>
      <Box sx={{ display: 'grid', columnGap: 3, rowGap: 1, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, ...(!bare && { maxHeight: 280, overflowY: 'auto' }) }}>
        {people.map((person) => (
          <Stack key={person.id} direction="row" spacing={1.5} sx={{ alignItems: 'center', justifyContent: 'space-between', minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 600 }}>
              {person.name}
            </Typography>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={currencyOf(request, person.id)}
              disabled={disabled}
              onChange={(_, next) => next && onChoose(person, next)}
              aria-label={`Moneda del mensaje de ${person.name}`}
            >
              {CURRENCIES.map((code) => (
                <ToggleButton key={code} value={code} sx={{ px: 1.75, py: 0.5 }}>
                  {code}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Stack>
        ))}
      </Box>
    </Box>
  );
}
