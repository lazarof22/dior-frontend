import { useEffect, useLayoutEffect, useRef } from 'react';
import Box from '@mui/material/Box';
import { alpha } from '@mui/material/styles';
import { colors } from '@/theme/palette';
import { repairDeletion, templatePieces, wholeRange } from '@/utils/templateTokens';

/** La capa de atrás y el campo se dibujan igual, letra por letra: así los resaltados quedan debajo de su dato. */
const TEXT = {
  boxSizing: 'border-box',
  width: '100%',
  margin: 0,
  padding: '12px 14px',
  border: 0,
  fontFamily: 'inherit',
  fontSize: '1rem', // con menos, el iPhone acerca la pantalla al tocar
  fontWeight: 400,
  lineHeight: 1.75,
  letterSpacing: 'normal',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
  overflowWrap: 'anywhere',
};

/**
 * El texto de un mensaje con sus datos resaltados. Es un `textarea` de verdad (teclado, selección y deshacer del
 * navegador) sobre una capa que pinta el fondo de cada dato. Borrar un dato lo borra entero. `line`: sin saltos.
 * `inputRef` recibe el `textarea`; `pendingCaretRef` (ref) dice dónde dejar el cursor tras un cambio hecho desde fuera.
 */
export default function TemplateInput({ value, fields, line = false, onChange, inputRef, pendingCaretRef, onFocus, ...props }) {
  const own = useRef(null);
  // Lo que el aviso del navegador necesita saber al momento, sin volver a suscribirse
  const latest = useRef({});
  useEffect(() => {
    latest.current = { fields, onChange, pendingCaretRef };
  });

  useEffect(() => {
    const input = own.current;
    const beforeInput = (event) => {
      const type = event.inputType ?? '';
      const { selectionStart: from, selectionEnd: to, value: text } = input;
      let [start, end] = [from, to];
      if (start === end) {
        if (!type.startsWith('delete')) return;
        if (type.endsWith('Backward')) start = Math.max(0, start - 1);
        else end = Math.min(text.length, end + 1);
      }
      const [wide, until] = wholeRange(text, latest.current.fields, start, end);
      if (wide === from && until === to) return;
      if (wide === start && until === end) return;

      input.setSelectionRange(wide, until);
      if (!type.startsWith('delete') && type !== 'insertText') return; // pegar reemplaza la selección ya ampliada
      event.preventDefault();
      const typed = type === 'insertText' ? (event.data ?? '') : '';
      // Por el navegador, «deshacer» sigue funcionando; si no puede, se cambia el texto a mano
      if (document.execCommand?.(typed ? 'insertText' : 'delete', false, typed)) return;
      latest.current.pendingCaretRef.current = wide + typed.length;
      latest.current.onChange(text.slice(0, wide) + typed + text.slice(until));
    };
    input.addEventListener('beforeinput', beforeInput);
    return () => input.removeEventListener('beforeinput', beforeInput);
  }, []);

  useLayoutEffect(() => {
    const at = pendingCaretRef.current;
    if (at == null) return;
    pendingCaretRef.current = null;
    own.current.setSelectionRange(at, at);
  });

  const handleChange = (event) => {
    const typed = line ? event.target.value.replace(/\n+/g, ' ') : event.target.value;
    const repaired = repairDeletion(value, typed, fields);
    if (repaired) pendingCaretRef.current = repaired.caret;
    onChange(repaired ? repaired.value : typed);
  };

  return (
    <Box sx={{ position: 'relative' }}>
      <Box data-testid="template-highlight" aria-hidden="true" sx={{ ...TEXT, minHeight: line ? '3.25rem' : '7rem', color: 'transparent', pointerEvents: 'none' }}>
        {templatePieces(value, fields).map((piece) =>
          piece.key || piece.unknown ? (
            <Box
              component="mark"
              key={piece.start}
              sx={{
                // Sin relleno ni bordes que ocupen lugar: las letras no pueden moverse respecto del campo
                color: 'transparent',
                borderRadius: '5px',
                backgroundColor: alpha(piece.unknown ? colors.red : colors.mint, 0.3),
                boxShadow: `0 0 0 1px ${alpha(piece.unknown ? colors.redSoft : colors.mint, 0.75)}`,
              }}
            >
              {piece.text}
            </Box>
          ) : (
            piece.text
          ),
        )}
        {'\u200b'}
      </Box>
      <Box
        component="textarea"
        ref={(node) => {
          own.current = node;
          inputRef.current = node;
        }}
        value={value}
        rows={1}
        onChange={handleChange}
        onFocus={onFocus}
        onKeyDown={(event) => line && event.key === 'Enter' && event.preventDefault()}
        autoComplete="off"
        sx={{
          ...TEXT,
          position: 'absolute',
          inset: 0,
          height: '100%',
          resize: 'none',
          overflow: 'hidden',
          outline: 'none',
          color: 'text.primary',
          caretColor: colors.mint,
          background: 'transparent',
        }}
        {...props}
      />
    </Box>
  );
}
