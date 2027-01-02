import { useId } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import ExemptMark from '@/components/common/ExemptMark';
import { SideDot } from '@/components/common/SideSelector';
import { colors } from '@/theme/palette';
import { SIDE_KEYS } from '@/utils/regions';
import { VIRADO_LABEL } from '@/utils/virado';
import { betLines } from './roundRows';

const COLUMNS = 'minmax(0, 1fr) auto minmax(0, 1fr)';

function Line({ line, form, mixed, repeated, onEdit }) {
  const { rows, rowErrors, virados, exempts, winner, region } = form;
  const noteId = useId();
  const [up, down] = line.rows;
  const present = line.rows.filter(Boolean);
  const amount = (row) => `${row.amount.trim() || '—'}${mixed && row.amount.trim() ? ` ${row.currency}` : ''}`;
  const spoken = (row) => [row.name.trim(), row.amount.trim()].filter(Boolean).join(' ') || `apuesta ${rows.indexOf(row) + 1}, sin datos`;
  const badAmount = present.some((row) => row.amount.trim() && rowErrors[row.id].amount);
  const problemOf = (row) => {
    if (rowErrors[row.id].pair) return rowErrors[row.id].pair;
    if (!row.manual && !row.bettor && row.name.trim()) return 'No está en la agenda';
    return Object.keys(rowErrors[row.id]).length > 0 ? 'Faltan datos' : null;
  };
  const winnerRow = present.find((row) => row.side === winner);
  const description = [
    ...present.map((row) => `${row.name.trim() || 'Sin nombre'}: ${region.sideLabels[row.side]}`),
    winnerRow?.name.trim() && `Ganó ${winnerRow.name.trim()}`,
    ...present.map((row) => problemOf(row) && `${row.name.trim() || 'Sin nombre'}: ${problemOf(row).toLowerCase()}`),
    ...present.map((row) => exempts[rows.indexOf(row)] && `${row.name.trim()}: sin 5%`),
    repeated && 'Línea repetida',
  ]
    .filter(Boolean)
    .join('. ');

  const person = (row, align) => {
    if (!row) return <span />;
    const won = winner === row.side;
    const problem = problemOf(row);
    return (
      <Box component="span" sx={{ textAlign: align, minWidth: 0, overflowWrap: 'anywhere', color: won ? colors.mintText : undefined, fontWeight: won ? 700 : 400 }}>
        {won && <span aria-hidden="true">✓ </span>}
        {row.name.trim() || 'Sin nombre'}
        {exempts[rows.indexOf(row)] && <ExemptMark sx={{ ml: 0.75 }} />}
        {problem && (
          <Box component="span" sx={{ display: 'block', fontSize: 13, fontWeight: 700, color: colors.redSoft }}>
            {problem}
          </Box>
        )}
        {virados[rows.indexOf(row)] && (
          <Box component="span" sx={{ display: 'block', fontSize: 13, color: 'warning.main' }}>
            {VIRADO_LABEL}
          </Box>
        )}
      </Box>
    );
  };

  return (
    <Box component="li" sx={{ '& + li': { borderTop: `1px solid ${alpha('#FFFFFF', 0.12)}` } }}>
      <ButtonBase
        onClick={() => onEdit(present.map((row) => row.id))}
        aria-label={`Editar ${present.map(spoken).join(' contra ')}`}
        aria-describedby={description ? noteId : undefined}
        sx={{
          width: '100%',
          minHeight: 52,
          py: 0.875,
          display: 'grid',
          gridTemplateColumns: COLUMNS,
          alignItems: 'center',
          gap: 1,
          textAlign: 'left',
          fontSize: '1rem',
          '&.Mui-focusVisible': { outline: `3px solid ${colors.mintText}`, outlineOffset: -3 },
        }}
      >
        {person(up, 'left')}
        <Box
          component="span"
          sx={{
            minWidth: 68,
            maxWidth: 130,
            px: 1,
            py: 0.625,
            borderRadius: '10px',
            textAlign: 'center',
            fontWeight: 800,
            fontVariantNumeric: 'tabular-nums',
            overflowWrap: 'anywhere',
            backgroundColor: repeated ? alpha(colors.amber, 0.18) : colors.surfaceRaised,
            color: badAmount ? colors.redSoft : repeated ? colors.amber : undefined,
          }}
        >
          {repeated && <span aria-hidden="true">⚠ </span>}
          {present.map(amount).join(' – ')}
        </Box>
        {person(down, 'right')}
      </ButtonBase>
      {description && (
        <span id={noteId} hidden>
          {description}
        </span>
      )}
    </Box>
  );
}

/** Las apuestas de la pelea, tocables para corregirlas: `onEdit(ids)`. `form` viene de `useRoundForm`. */
export default function PairList({ form, onEdit }) {
  const { rows, region, doubtful } = form;
  const mixed = new Set(rows.map((row) => row.currency)).size > 1;
  const repeated = new Set(doubtful.map((item) => item.source));

  return (
    <>
      <Box aria-hidden="true" sx={{ display: 'flex', justifyContent: 'space-between', color: 'text.secondary', mb: 0.5 }}>
        {SIDE_KEYS.map((side) => (
          <Typography key={side} variant="body2" component="span">
            <SideDot side={side} size={11} sx={{ mr: 1, ml: 0.5 }} />
            {region.sideLabels[side]}
          </Typography>
        ))}
      </Box>
      <Box component="ul" aria-label="Apuestas de la pelea" sx={{ listStyle: 'none', p: 0, m: 0 }}>
        {betLines(rows).map((line) => (
          <Line key={line.id} line={line} form={form} mixed={mixed} repeated={line.rows.some((row) => row && repeated.has(row.source))} onEdit={onEdit} />
        ))}
      </Box>
    </>
  );
}
