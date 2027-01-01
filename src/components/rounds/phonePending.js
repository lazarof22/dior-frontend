import { nameKey } from '@/utils/bettorName';
import { fightNumberError, NO_OPPONENT, withMates } from './roundRows';

/**
 * Lo que impide calcular, para listarlo en el teléfono (el ganador va aparte). Sale de las mismas validaciones que
 * usa el formulario: un contacto que no está en la agenda cuenta una vez aunque tenga varias apuestas; el resto de
 * lo que falte, una vez por renglón.
 * → [{ type: 'contact' | 'issue' | 'row' | 'rate' | 'number', id, … }]
 */
export default function pendingItems({ rows, rowErrors, issues, needsRate, rateParsed, fightNumber }) {
  const contacts = new Map();
  const incomplete = new Map();
  rows.forEach((row, index) => {
    const errors = { ...rowErrors[row.id] };
    if (!row.manual && !row.bettor && row.name.trim()) {
      const name = nameKey(row.name);
      const contact = contacts.get(name) ?? { type: 'contact', id: `contact-${name}`, name: row.name.trim(), ids: [], suggestions: [] };
      contact.ids.push(row.id);
      for (const bettor of row.suggestions ?? []) {
        if (!contact.suggestions.some((known) => known.id === bettor.id)) contact.suggestions.push(bettor);
      }
      contacts.set(name, contact);
      delete errors.name;
    }
    const [message] = Object.values(errors);
    if (!message) return;
    const line = `pair-${row.pair}`;
    if (!incomplete.has(line)) {
      const ids = withMates(rows, [row.id]).map((other) => other.id);
      const alone = message === NO_OPPONENT ? { alone: true, name: row.name.trim() } : {};
      incomplete.set(line, { type: 'row', id: line, ids, label: row.source ?? `Apuesta ${index + 1}`, message, ...alone });
    }
  });

  const numberError = fightNumberError(fightNumber);
  return [
    ...contacts.values(),
    ...issues.map((issue) => ({ type: 'issue', id: `issue-${issue.line}`, issue })),
    ...incomplete.values(),
    ...(needsRate && !rateParsed.ok ? [{ type: 'rate', id: 'rate', message: rateParsed.error }] : []),
    ...(numberError ? [{ type: 'number', id: 'number', message: numberError }] : []),
  ];
}
