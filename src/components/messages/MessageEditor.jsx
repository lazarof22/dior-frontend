import { useEffect, useId, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import EditRounded from '@mui/icons-material/EditRounded';
import RestoreRounded from '@mui/icons-material/RestoreRounded';
import DataPicker from './DataPicker';
import TemplateInput from './TemplateInput';
import { colors } from '@/theme/palette';
import { inWords, shortLabel, templatePieces } from '@/utils/templateTokens';

/** El texto de una parte dicho en palabras: cada dato como una etiqueta con su nombre, sin llaves. */
function Summary({ text, fields }) {
  return templatePieces(text, fields).map((piece) =>
    piece.key ? (
      <Box
        component="span"
        key={piece.start}
        sx={{ px: 0.5, borderRadius: '6px', color: colors.mintText, backgroundColor: alpha(colors.mint, 0.14), boxDecorationBreak: 'clone' }}
      >
        {shortLabel(fields.find((item) => item.key === piece.key).label)}
      </Box>
    ) : (
      piece.text
    ),
  );
}

/** La parte que se está escribiendo: su campo, el aviso de lo que falla y los datos que admite. */
function Writing({ part, value, fields, error, maxLength, wide, saving, reveal, onChange }) {
  const id = useId();
  const boxRef = useRef(null);
  const inputRef = useRef(null);
  const pendingCaretRef = useRef(null);
  const touched = useRef(false); // ya se puso el cursor en este texto; si no, lo nuevo va al final
  const offered = fields.filter((item) => item.kinds.includes(part.key));
  const nearLimit = value.length > maxLength * 0.8; // antes, el contador solo estorba
  const help = error ?? (nearLimit ? `${value.length} de ${maxLength} letras` : null);

  // Abierta con un toque desde la lista de partes: que se vea entera
  useEffect(() => {
    if (reveal) boxRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [reveal]);

  const insert = (name, { focus = false } = {}) => {
    const input = inputRef.current;
    const start = touched.current ? input.selectionStart : value.length;
    const end = touched.current ? input.selectionEnd : value.length;
    const token = `{${name}}`;
    touched.current = true;
    if (focus) input.focus();
    // Con el foco en el texto, lo inserta el navegador y así se puede deshacer
    if (document.activeElement === input) {
      input.setSelectionRange(start, end);
      if (document.execCommand?.('insertText', false, token)) return;
    }
    pendingCaretRef.current = start + token.length;
    onChange(value.slice(0, start) + token + value.slice(end));
    if (wide) input.focus();
  };

  return (
    <Box ref={boxRef}>
      <Typography component="label" htmlFor={id} sx={{ display: 'block', mb: 0.5, fontWeight: 700 }}>
        {part.title}
      </Typography>
      <Box
        sx={{
          borderRadius: '14px',
          backgroundColor: alpha('#FFFFFF', 0.04),
          border: `1px solid ${error ? colors.redSoft : alpha('#FFFFFF', 0.22)}`,
          '&:focus-within': { borderColor: error ? colors.redSoft : colors.mint, boxShadow: `0 0 0 1px ${error ? colors.redSoft : colors.mint}` },
        }}
      >
        <TemplateInput
          id={id}
          value={value}
          fields={fields}
          line={part.line}
          inputRef={inputRef}
          pendingCaretRef={pendingCaretRef}
          onFocus={() => {
            touched.current = true;
          }}
          onChange={onChange}
          readOnly={saving}
          aria-invalid={Boolean(error)}
          aria-describedby={help ? `${id}-help` : undefined}
        />
      </Box>
      {help && (
        <Typography
          id={`${id}-help`}
          variant="body2"
          role={error ? 'alert' : undefined}
          sx={{ mt: 0.5, color: error ? colors.redSoft : value.length > maxLength ? 'warning.main' : 'text.secondary' }}
        >
          {help}
        </Typography>
      )}
      <Box sx={{ height: 10 }} />
      <DataPicker fields={offered} wide={wide} disabled={saving} onInsert={insert} />
    </Box>
  );
}

/** Una parte que no se está escribiendo: se lee en palabras y con un toque se pasa a ella. */
function Resting({ part, value, fields, error, onOpen }) {
  const id = useId();
  return (
    <ButtonBase
      onClick={onOpen}
      aria-label={`Editar «${part.title}»`}
      aria-describedby={id}
      sx={{
        width: '100%',
        minHeight: 56,
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        px: 1.5,
        py: 1,
        borderRadius: '14px',
        textAlign: 'left',
        backgroundColor: alpha('#FFFFFF', 0.03),
        border: `1px solid ${error ? colors.redSoft : alpha('#FFFFFF', 0.1)}`,
        '&.Mui-focusVisible': { outline: `3px solid ${colors.mintText}` },
      }}
    >
      <Box component="span" id={id} sx={{ flex: 1, minWidth: 0 }}>
        <Box component="span" sx={{ display: 'block', fontSize: '0.875rem', fontWeight: 700 }}>
          {part.title}
        </Box>
        {error && (
          <Box component="span" sx={{ display: 'block', mb: 0.5, fontSize: '0.875rem', color: colors.redSoft }}>
            {error}
          </Box>
        )}
        <Box component="span" sx={{ display: 'block', fontSize: '0.875rem', lineHeight: 1.7, color: 'text.secondary', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          <Summary text={value} fields={fields} />
        </Box>
      </Box>
      <EditRounded aria-hidden="true" fontSize="small" sx={{ color: colors.mint, flexShrink: 0 }} />
    </ButtonBase>
  );
}

/**
 * Los textos de un mensaje (`message`, de `MESSAGES`). Con varias partes («Varias apuestas») se escribe una a la vez
 * y las otras quedan a la vista; en el teléfono abre con las tres a la vista, para elegir. `texts` = lo escrito;
 * `errors` = los del servidor. «Volver al original» se aplica al momento y se puede deshacer (`onRevert`, `onUndo`).
 */
export default function MessageEditor({ message, texts, fields, errors, maxLength, lineMaxLength, wide, saving, canRevert, canUndo, onChange, onRevert, onUndo }) {
  const first = wide || message.parts.length === 1 ? message.parts[0].key : null;
  const [active, setActive] = useState(first);
  const [tapped, setTapped] = useState(false);

  return (
    <Box>
      {message.note && (
        <Box sx={{ mb: 1.25 }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {message.note}
          </Typography>
          {!active && (
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              Toca la parte que quieras cambiar.
            </Typography>
          )}
        </Box>
      )}
      <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: 'minmax(0, 1fr)' }}>
        {message.parts.map((part) => {
          const props = { part, value: texts[part.key], fields, error: inWords(errors[part.key], fields) ?? null };
          return part.key === active ? (
            <Writing
              key={part.key}
              {...props}
              maxLength={part.line ? lineMaxLength : maxLength}
              wide={wide}
              saving={saving}
              reveal={tapped}
              onChange={(text) => onChange(part.key, text)}
            />
          ) : (
            <Resting
              key={part.key}
              {...props}
              onOpen={() => {
                setActive(part.key);
                setTapped(true);
              }}
            />
          );
        })}
      </Box>
      <Box sx={{ mt: 2, display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1.5 }}>
        <Button color="inherit" startIcon={<RestoreRounded />} disabled={saving || !canRevert} onClick={onRevert} sx={{ minHeight: 44, px: 1 }}>
          Volver al original
        </Button>
        {canUndo && (
          <Box role="status" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              Se puso el original.
            </Typography>
            <Button onClick={onUndo} disabled={saving} sx={{ minHeight: 44, color: colors.mintText }}>
              Deshacer
            </Button>
          </Box>
        )}
      </Box>
    </Box>
  );
}
