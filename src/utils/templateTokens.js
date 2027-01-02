/**
 * Los datos dentro de un texto de mensaje (`{monto}`): dónde están, cómo se borran enteros y cómo se dicen en
 * palabras. `fields` = los del servidor ({ key, label }).
 */
const TOKEN = /\{([^{}\n]*)\}/g;

/** El texto en trozos: [{ text, start, end, key?, unknown? }]; `key` en un dato conocido, `unknown` en otras llaves. */
export function templatePieces(text, fields) {
  const known = new Set(fields.map((item) => item.key));
  const pieces = [];
  let at = 0;
  for (const match of text.matchAll(TOKEN)) {
    const [token, name] = match;
    if (match.index > at) pieces.push({ text: text.slice(at, match.index), start: at, end: match.index });
    at = match.index + token.length;
    pieces.push({ text: token, start: match.index, end: at, ...(known.has(name) ? { key: name } : { unknown: true }) });
  }
  if (at < text.length) pieces.push({ text: text.slice(at), start: at, end: text.length });
  return pieces;
}

/** El tramo [start, end) ampliado a los datos enteros que toca. */
export function wholeRange(text, fields, start, end) {
  return templatePieces(text, fields)
    .filter((piece) => piece.key && piece.start < end && piece.end > start)
    .reduce(([from, to], piece) => [Math.min(from, piece.start), Math.max(to, piece.end)], [start, end]);
}

/**
 * Para los teclados que borran sin avisar (Android): si `after` es `before` con un tramo borrado que dejó un dato a
 * medias, se va el dato entero. → { value, caret } o null si no hay nada que arreglar.
 */
export function repairDeletion(before, after, fields) {
  const size = before.length - after.length;
  if (size <= 0) return null;
  let from = 0;
  while (from < after.length && before[from] === after[from]) from += 1;
  if (before.slice(from + size) !== after.slice(from)) return null; // además se escribió algo
  // Con letras repetidas el tramo borrado puede ser varios: vale cualquiera que no parta ningún dato
  for (let start = from; start >= 0; start -= 1) {
    const [wide, until] = wholeRange(before, fields, start, start + size);
    if (wide === start && until === start + size) return null;
    if (start === 0 || before[start - 1] !== before[start + size - 1]) break;
  }
  const [start, end] = wholeRange(before, fields, from, from + size);
  return { value: before.slice(0, start) + before.slice(end), caret: start };
}

/** El nombre de un dato sin su aclaración entre paréntesis: para los botones y las etiquetas. */
export const shortLabel = (label) => label.replace(/\s*\([^()]*\)$/, '');

/** Un error del servidor en palabras: `{monto}` se dice «Lo que gana o pierde», y sin repetirlo. */
export function inWords(message, fields) {
  if (!message) return message;
  const said = message.replace(TOKEN, (token, name) => {
    const known = fields.find((item) => item.key === name);
    return known ? `«${shortLabel(known.label)}»` : token;
  });
  return fields.reduce((text, item) => {
    const name = shortLabel(item.label);
    return text.replace(`«${name}»: es ${name.toLocaleLowerCase('es')}.`, `«${name}».`);
  }, said);
}
