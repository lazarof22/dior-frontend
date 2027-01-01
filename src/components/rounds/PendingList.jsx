import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { colors } from '@/theme/palette';
import { plural } from '@/utils/format';
import { ISSUE_TEXT } from './PasteListBox';
import { SECTION_TITLE, TOUCH } from './phoneStyles';

const card = { border: `1px solid ${colors.red}`, borderRadius: '16px', px: 1.75, py: 1.5, backgroundColor: alpha(colors.red, 0.09) };
const sideBySide = { ...card, display: 'flex', alignItems: 'center', gap: 1.5 };

function Text({ why, title, detail }) {
  return (
    <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
      <Typography variant="body2" sx={{ color: colors.redSoft, fontWeight: 700 }}>
        {why}
      </Typography>
      <Typography sx={{ fontWeight: 700, fontSize: '1.0625rem' }}>{title}</Typography>
      {detail && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {detail}
        </Typography>
      )}
    </Box>
  );
}

/** Qué dice y qué hace cada pendiente que se resuelve con un solo botón. */
function describe(item, { onContact, onRow, onField }) {
  if (item.type === 'contact') {
    const detail = item.ids.length === 1 ? '1 apuesta' : `En ${item.ids.length} apuestas`;
    return { why: 'No está en la agenda', title: item.name, detail, action: 'Agregar', label: `Agregar a ${item.name}`, run: () => onContact(item) };
  }
  if (item.type === 'row') {
    const [why, detail] = item.alone ? [item.message, item.name] : ['Faltan datos', item.message];
    return { why, title: item.label, detail, action: 'Completar', label: `Completar: ${item.label}`, run: () => onRow(item.ids) };
  }
  const rate = item.type === 'rate';
  return {
    why: rate ? 'Falta el cambio' : 'Revisa el número de pelea',
    title: rate ? 'Cambio (CUP por 1 USD)' : 'Pelea n.º',
    detail: item.message,
    action: 'Escribir',
    label: rate ? 'Escribir el cambio' : 'Escribir el número de pelea',
    run: () => onField(item.type),
  };
}

/**
 * «Falta resolver N cosas» (ver `pendingItems`). `onContact(item)`, `onRow(ids)`, `onFix(issue)`, `onDiscard(issue)`
 * y `onField(type)` (cambio o número de pelea).
 */
export default function PendingList({ ref, items, disabled, onContact, onRow, onFix, onDiscard, onField }) {
  if (items.length === 0) return null;
  return (
    <Box ref={ref} tabIndex={-1} component="section" data-testid="pending-list" sx={{ mt: 3, scrollMarginTop: 8 }}>
      <Typography component="h3" sx={SECTION_TITLE}>
        Falta resolver {plural(items.length, 'cosa', 'cosas')}
      </Typography>
      <Stack spacing={1.25}>
        {items.map((item) => {
          if (item.type === 'issue') {
            const { issue } = item;
            return (
              <Box key={item.id} sx={card}>
                <Text why={`Línea ${issue.line}: no se entendió`} title={issue.raw} detail={ISSUE_TEXT[issue.reason] ?? 'no se pudo leer'} />
                <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 1.25, flexWrap: 'wrap' }}>
                  <Button variant="contained" disabled={disabled} onClick={() => onFix(issue)} aria-label={`Corregir la línea ${issue.line}`} sx={TOUCH}>
                    Corregir
                  </Button>
                  <Button variant="outlined" disabled={disabled} onClick={() => onDiscard(issue)} aria-label={`Descartar la línea ${issue.line}`} sx={TOUCH}>
                    Descartar
                  </Button>
                </Stack>
              </Box>
            );
          }
          const view = describe(item, { onContact, onRow, onField });
          return (
            <Box key={item.id} sx={sideBySide}>
              <Text why={view.why} title={view.title} detail={view.detail} />
              <Button variant="contained" disabled={disabled} onClick={view.run} aria-label={view.label} sx={{ ...TOUCH, flexShrink: 0, px: 1.75 }}>
                {view.action}
              </Button>
            </Box>
          );
        })}
      </Stack>
    </Box>
  );
}
