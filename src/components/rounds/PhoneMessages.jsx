import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import ExemptMark from '@/components/common/ExemptMark';
import { colors } from '@/theme/palette';
import { formatSigned, plural } from '@/utils/format';
import { VIRADO_LABEL } from '@/utils/virado';
import BottomSheet, { DoneButton } from './BottomSheet';
import PhoneMessageCurrency from './PhoneMessageCurrency';
import { ChatBackdrop, WhatsAppBubble } from './WhatsAppPreview';
import personRows from './phonePeople';
import { LINK_BUTTON, SECTION_TITLE, TOUCH } from './phoneStyles';

const VISIBLE = 6;
const FILTERS = [
  { value: 'all', label: 'Todos', match: () => true },
  { value: 'won', label: 'Ganan', match: (person) => person.net > 0 },
  { value: 'lost', label: 'Pierden', match: (person) => person.net < 0 },
];
const signed = (net, currency) => formatSigned(net, net > 0 ? '+' : net < 0 ? '-' : '', currency);

/**
 * Los mensajes en el teléfono: una persona por renglón, seis a la vista; al tocarla se lee su mensaje exacto.
 * «N mensajes» no cuenta a quien no tiene un teléfono que sirva. `onChooseCurrency` y `onEditRate` cambian la
 * moneda de los mensajes como en computadora.
 */
export default function PhoneMessages({ result, disabled, onChooseCurrency, onEditRate }) {
  const { messages, calculation, request } = result;
  const [filter, setFilter] = useState('all');
  const [showAll, setShowAll] = useState(false);
  const [opened, setOpened] = useState(null); // id de la persona cuyo mensaje se está leyendo

  const people = personRows(messages, calculation.operations);
  const shown = people.filter(FILTERS.find((item) => item.value === filter).match);
  const visible = showAll ? shown : shown.slice(0, VISIBLE);
  const person = people.find((item) => item.id === opened);

  return (
    <Box component="section" sx={{ mt: 3 }}>
      <Stack direction="row" useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
        <Typography component="h3" sx={{ ...SECTION_TITLE, mb: 0 }}>
          {plural(messages.length, 'mensaje', 'mensajes')}
        </Typography>
        <PhoneMessageCurrency request={request} disabled={disabled} onChooseCurrency={onChooseCurrency} onEditRate={onEditRate} />
      </Stack>
      <Typography variant="body2" sx={{ mb: 1.25, color: 'text.secondary' }}>
        Uno por persona. Toca un nombre para leerlo.
      </Typography>

      <ToggleButtonGroup
        exclusive
        fullWidth
        value={filter}
        onChange={(_, next) => {
          if (!next) return;
          setFilter(next);
          setShowAll(false);
        }}
        aria-label="Filtrar mensajes"
      >
        {FILTERS.map((item) => (
          <ToggleButton key={item.value} value={item.value} sx={{ ...TOUCH, px: 0.5 }}>
            {filter === item.value && <span aria-hidden="true">✓</span>}
            {item.label} {people.filter(item.match).length}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      <Box component="ul" aria-label="Mensajes" sx={{ listStyle: 'none', p: 0, m: 0, mt: 0.75 }}>
        {visible.map((item) => (
          <Box component="li" key={item.id} sx={{ '& + li': { borderTop: `1px solid ${alpha('#FFFFFF', 0.12)}` } }}>
            <ButtonBase
              onClick={() => setOpened(item.id)}
              sx={{
                width: '100%',
                minHeight: 52,
                py: 0.875,
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) auto auto',
                alignItems: 'center',
                gap: 1,
                textAlign: 'left',
                '&.Mui-focusVisible': { outline: `3px solid ${colors.mintText}`, outlineOffset: -3 },
              }}
            >
              <Box component="span" sx={{ minWidth: 0, overflowWrap: 'anywhere', fontSize: '1rem' }}>
                {item.name}
                {item.exempt && <ExemptMark sx={{ ml: 0.75 }} />}
                {item.against.length > 0 && (
                  <Box component="span" sx={{ display: 'block', fontSize: 13, color: 'text.secondary' }}>
                    Contra {item.against.join(', ')}
                  </Box>
                )}
                {item.virado && (
                  <Box component="span" sx={{ display: 'block', fontSize: 13, color: 'warning.main' }}>
                    {VIRADO_LABEL}
                  </Box>
                )}
                {!item.message && (
                  <Box component="span" sx={{ display: 'block', fontSize: 13, color: 'warning.main' }}>
                    Su teléfono no sirve: no le llega
                  </Box>
                )}
              </Box>
              <Typography component="span" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', textAlign: 'right', color: item.net < 0 ? colors.redSoft : colors.mintText }}>
                {signed(item.net, calculation.currency)}
              </Typography>
              <ChevronRightRounded aria-hidden="true" sx={{ color: 'text.secondary' }} />
            </ButtonBase>
          </Box>
        ))}
      </Box>
      {shown.length === 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>
          {messages.length === 0 ? 'No se enviará ningún mensaje.' : 'Nadie en este grupo.'}
        </Typography>
      )}
      {shown.length > VISIBLE && (
        <Button onClick={() => setShowAll((value) => !value)} sx={{ ...LINK_BUTTON, px: 0 }}>
          {showAll ? 'Ver menos' : `Ver los ${shown.length}`}
        </Button>
      )}

      {person && (
        <BottomSheet title={`Mensaje para ${person.name}`} onClose={() => setOpened(null)} actions={<DoneButton onClick={() => setOpened(null)} />}>
          {person.message ? (
            <ChatBackdrop>
              <WhatsAppBubble message={person.message} />
            </ChatBackdrop>
          ) : (
            <Typography>Su teléfono no sirve: no le llega el mensaje.</Typography>
          )}
        </BottomSheet>
      )}

    </Box>
  );
}
