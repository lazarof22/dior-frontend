import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import BettorField from '@/components/bettors/BettorField';
import { colors } from '@/theme/palette';
import BottomSheet from './BottomSheet';
import { MAIN_BUTTON, TOUCH_CONTROLS } from './phoneStyles';

/**
 * Un nombre que no está en la agenda: primero los parecidos, después buscarlo o agregarlo. Lo que se elija vale
 * para todas sus apuestas. Nunca elige solo.
 */
export default function ContactSheet({ form, contact, onClose }) {
  const { agenda, resolveName, pickSuggestion, setAdding, busy } = form;
  const [typed, setTyped] = useState('');
  const add = () => setAdding({ open: true, name: contact.name });

  return (
    <BottomSheet title={contact.name} onClose={onClose}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        Está en la lista, pero no en la agenda.
      </Typography>

      {contact.suggestions.length > 0 && (
        <>
          <Typography component="h3" sx={{ mt: 2, fontWeight: 700 }}>
            ¿Es esta persona?
          </Typography>
          {contact.suggestions.map((bettor) => (
            <ButtonBase
              key={bettor.id}
              disabled={busy}
              onClick={() => {
                pickSuggestion(contact.name, bettor);
                onClose();
              }}
              sx={{
                display: 'block',
                width: '100%',
                minHeight: 56,
                mt: 1,
                px: 1.75,
                py: 1,
                textAlign: 'left',
                borderRadius: '14px',
                border: `1px solid ${alpha('#FFFFFF', 0.16)}`,
                '&.Mui-focusVisible': { borderColor: colors.mint, outline: `3px solid ${colors.mintText}` },
              }}
            >
              <Typography component="span" sx={{ display: 'block', fontWeight: 700 }}>
                {bettor.name}
              </Typography>
              <Typography component="span" variant="body2" sx={{ color: 'text.secondary' }}>
                {bettor.phone} · {bettor.active ? 'ya está en la agenda' : 'está desactivado: se reactiva'}
              </Typography>
            </ButtonBase>
          ))}
          <Typography component="h3" sx={{ mt: 2.5, fontWeight: 700 }}>
            Si no, búscalo o agrégalo
          </Typography>
        </>
      )}

      <Box sx={{ mt: 2, ...TOUCH_CONTROLS }}>
        <BettorField
          label="Buscar en la agenda"
          name={typed}
          bettor={null}
          bettors={agenda?.bettors ?? []}
          disabled={busy}
          onChange={({ name, bettor }) => {
            setTyped(name);
            if (!bettor) return;
            resolveName(contact.name, bettor);
            onClose();
          }}
          onAdd={(name) => setAdding({ open: true, name: contact.name, typed: name })}
        />
      </Box>
      <Button fullWidth variant="contained" size="large" disabled={busy} onClick={add} sx={{ mt: 2, ...MAIN_BUTTON, overflowWrap: 'anywhere' }}>
        Agregar a «{contact.name}»
      </Button>
    </BottomSheet>
  );
}
