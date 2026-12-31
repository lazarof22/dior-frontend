import { useRef } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { SideDot } from '@/components/common/SideSelector';
import { colors } from '@/theme/palette';
import { plural } from '@/utils/format';
import { SIDE_KEYS } from '@/utils/regions';

const STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * «¿Quién ganó?» como grupo de dos opciones: lado, gallo (si la lista lo nombra), apuestas y total. Elegir cambia el
 * ganador de toda la pelea sin mover a nadie. `form` viene de `useRoundForm`; `onChosen()` avisa un toque (no las flechas).
 */
export default function WinnerCards({ form, onChosen }) {
  const { region, winner, totals, roosterOf, chooseWinner, busy } = form;
  const cards = useRef({});
  const choose = (side) => {
    if (side !== winner) chooseWinner(side);
  };

  const handleKeyDown = (side) => (event) => {
    if (!STEP[event.key]) return;
    event.preventDefault();
    const next = SIDE_KEYS[(SIDE_KEYS.indexOf(side) + STEP[event.key] + SIDE_KEYS.length) % SIDE_KEYS.length];
    cards.current[next].focus();
    choose(next);
  };

  return (
    <Box role="radiogroup" aria-label="Quién ganó" sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.25 }}>
      {SIDE_KEYS.map((side, index) => {
        const checked = winner === side;
        const rooster = roosterOf(side);
        return (
          <ButtonBase
            key={side}
            ref={(node) => {
              cards.current[side] = node;
            }}
            role="radio"
            aria-checked={checked}
            tabIndex={checked || (!winner && index === 0) ? 0 : -1}
            disabled={busy}
            onKeyDown={handleKeyDown(side)}
            onClick={() => {
              choose(side);
              onChosen?.();
            }}
            sx={{
              flexDirection: 'column',
              alignItems: 'flex-start',
              justifyContent: 'flex-start',
              textAlign: 'left',
              minHeight: 116,
              minWidth: 0,
              p: 1.5,
              borderRadius: '18px',
              border: `2px solid ${checked ? colors.mint : alpha('#FFFFFF', 0.14)}`,
              backgroundColor: checked ? alpha(colors.mint, 0.14) : alpha('#FFFFFF', 0.04),
              '&.Mui-focusVisible': { outline: `3px solid ${colors.mintText}`, outlineOffset: 2 },
            }}
          >
            {rooster && (
              <Typography component="span" variant="body2" sx={{ color: 'text.secondary' }}>
                <SideDot side={side} size={11} sx={{ mr: 1, ml: 0.5 }} />
                {region.sideLabels[side]}
              </Typography>
            )}
            <Typography component="span" sx={{ fontSize: '1.125rem', fontWeight: 800, lineHeight: 1.2, mt: 0.75, overflowWrap: 'anywhere' }}>
              {!rooster && <SideDot side={side} size={11} sx={{ mr: 1, ml: 0.5 }} />}
              {rooster ?? region.sideLabels[side]}
            </Typography>
            <Typography component="span" variant="body2" sx={{ color: 'text.secondary', mt: 0.25, overflowWrap: 'anywhere' }}>
              {plural(totals.count[side], 'apuesta', 'apuestas')} · {totals[side]}
            </Typography>
            <Typography component="span" variant="body2" sx={{ mt: 'auto', pt: 0.75, fontWeight: 800, color: checked ? colors.mint : 'text.secondary' }}>
              {checked ? '✓ GANÓ' : 'Tocar si ganó'}
            </Typography>
          </ButtonBase>
        );
      })}
    </Box>
  );
}
