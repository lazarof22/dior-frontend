import { useEffect, useMemo, useRef, useState } from 'react';
import { getErrorMessage } from '@/api/axiosClient';
import { updateBettor } from '@/api/bettors.api';
import { DEFAULT_CURRENCY, MAX_ENTRIES } from '@/config/app';
import { nameKey } from '@/utils/bettorName';
import { amountInCup, parseAmount, parseRate, readLastRate, saveLastRate } from '@/utils/exchange';
import { formatTyped } from '@/utils/format';
import { composePhone } from '@/utils/phoneInput';
import { viradoFlags } from '@/utils/virado';
import { EMPTY_LIST } from './PasteListBox';
import {
  doubtfulLines,
  draftRow,
  fightNumberError,
  isBlank,
  listRow,
  newPair,
  newPairId,
  newRow,
  NO_OPPONENT,
  opposite,
  pairNumbers,
  pairUp,
  rowPhone,
  savedRow,
  unpairedIds,
  validateRow,
  withCurrentBettor,
  withMates,
} from './roundRows';

/**
 * Todo lo que sabe el editor de una pelea, sin nada de cómo se ve: filas, ganador, moneda y cambio, la lista pegada,
 * el borrador y el envío al cálculo. Lo usan la vista de computadora y la del teléfono (`RoundForm`): una sola
 * fuente de verdad. Las propiedades son las de `RoundForm`.
 */
export default function useRoundForm({ region, initial, agenda, disabled = false, describeError, onSubmit, onChange, draft, onDraft }) {
  const [storedRows, setRows] = useState(() =>
    draft
      ? pairUp(draft.rows.map(draftRow))
      : initial?.rows?.length
      ? pairUp(initial.rows.map((row) => savedRow(row, region.code)))
      : newPair({ manual: !agenda }),
  );
  const [winner, setWinner] = useState(draft?.winner ?? initial?.winner ?? '');
  const [chosenCurrency, setChosenCurrency] = useState(draft?.chosenCurrency ?? initial?.currency ?? DEFAULT_CURRENCY);
  const [rate, setRate] = useState(() => draft?.rate ?? initial?.rate ?? (initial?.currency === 'CUP' ? readLastRate() : ''));
  const [attempts, setAttempts] = useState(0); // veces que se pulsó calcular con lo que hay escrito
  const submitted = attempts > 0;
  const [addedId, setAddedId] = useState(null); // la fila recién agregada recibe el cursor
  const formRef = useRef(null);
  const [fightNumber, setFightNumber] = useState(draft?.fightNumber ?? (initial?.fightNumber ? String(initial.fightNumber) : ''));
  const [issues, setIssues] = useState(draft?.issues ?? []); // líneas de la lista que no se entendieron
  const [winnerFromList, setWinnerFromList] = useState(draft?.winnerFromList ?? false);
  const [listBox, setListBox] = useState(draft?.listBox ?? EMPTY_LIST); // lo escrito en el cuadro de la lista
  const [listCorrected, setListCorrected] = useState(draft?.listCorrected ?? false); // leerla otra vez perdería correcciones
  const [replacing, setReplacing] = useState(null); // pregunta pendiente antes de reemplazar esas filas
  const [adding, setAdding] = useState({ open: false, name: '' }); // nombre que se está agregando a la agenda (`typed`: si se escribió otro para el alta)
  const issuesRef = useRef(null);

  // El botón está siempre a la vista, pero el dato que falta puede no estarlo: se lleva al operador hasta él
  useEffect(() => {
    if (!attempts) return;
    const field = formRef.current?.querySelector('input[aria-invalid="true"]:not([aria-hidden]), [data-alone]');
    if (field) field.focus();
    else issuesRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  }, [attempts]);

  // Un borrador puede traer datos viejos: valen el nombre y el teléfono que la agenda tiene ahora
  const known = agenda?.bettors;
  const rows = useMemo(() => (draft ? storedRows.map((row) => withCurrentBettor(row, known)) : storedRows), [draft, storedRows, known]);

  useEffect(() => {
    const empty = rows.every(isBlank) && issues.length === 0 && !listBox.text.trim();
    onDraft?.(empty ? null : { rows, winner, chosenCurrency, rate, fightNumber, issues, winnerFromList, listBox, listCorrected });
  }, [onDraft, rows, winner, chosenCurrency, rate, fightNumber, issues, winnerFromList, listBox, listCorrected]);

  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState(null);

  // Con algún monto en pesos la ronda es en CUP; sin ninguno, vuelve a ser la que eligió el operador
  const hasPesos = rows.some((r) => r.currency === 'CUP');
  const currency = hasPesos ? 'CUP' : chosenCurrency;
  const isCup = currency === 'CUP';
  const needsRate = isCup && rows.some((r) => r.currency !== 'CUP');
  const rateParsed = useMemo(() => parseRate(rate), [rate]);
  const showRateError = needsRate && !rateParsed.ok && (submitted || rate.trim() !== '');

  // Quién cobra el 100 %: manda la agenda de hoy; al editar, quien ya estaba en la pelea conserva lo guardado
  const savedExempts = useMemo(
    () => new Map((initial?.rows ?? []).filter((row) => row.bettorId).map((row) => [row.bettorId, row.commissionExempt === true])),
    [initial],
  );
  const exempts = useMemo(
    () =>
      rows.map(({ bettor, manual }) => {
        if (manual || !bettor) return false;
        return savedExempts.get(bettor.id) ?? (known?.find((item) => item.id === bettor.id) ?? bettor).commissionExempt === true;
      }),
    [rows, known, savedExempts],
  );

  // Sin contrario no hay cuánto ganar: va primero, antes que lo que falte en la fila
  const rowErrors = useMemo(() => {
    const alone = unpairedIds(rows);
    return Object.fromEntries(rows.map((r) => [r.id, { ...(alone.has(r.id) ? { pair: NO_OPPONENT } : {}), ...validateRow(r, region.code) }]));
  }, [rows, region.code]);
  // Lo que viaja: el número completo, o el guardado tal cual si nadie lo tocó (reescribirlo contaría como un
  // cambio y reenviaría su mensaje). Si cambia la región va completo: un número local pasaría a ser de otro país.
  const phones = useMemo(() => rows.map((r) => (!r.manual ? (r.bettor?.phone ?? '') : r.savedPhone && r.savedRegion === region.code ? r.savedPhone : composePhone(rowPhone(r, region.code)))), [rows, region.code]);
  // Filas de una persona que apuesta a los dos lados → "Se vira (Ambos bandos)"
  const virados = useMemo(() => viradoFlags(rows.map((r, i) => ({ side: r.side, name: r.name, phone: phones[i] }))), [rows, phones]);
  // Lo escrito y, en una ronda en CUP, su monto real en pesos fila por fila (así suma el backend)
  const parsed = useMemo(() => rows.map((r) => parseAmount(r.amount, r.currency)), [rows]);
  const converted = useMemo(
    () => (isCup ? parsed.map((amount, i) => amountInCup(amount, rows[i].currency, rateParsed)) : parsed.map(() => null)),
    [rows, parsed, rateParsed, isCup],
  );

  const totals = useMemo(() => {
    // Lo escrito se suma por moneda (en centavos): dólares y pesos nunca se mezclan sin convertir
    const cents = { all: { USD: 0, CUP: 0 }, AZUL: { USD: 0, CUP: 0 }, BLANCO: { USD: 0, CUP: 0 } };
    const count = { AZUL: 0, BLANCO: 0 };
    let cupCents = 0;
    rows.forEach((r, i) => {
      const typed = parsed[i].ok ? parsed[i].cents : 0;
      cents.all[r.currency] += typed;
      cents[r.side][r.currency] += typed;
      count[r.side] += 1;
      if (converted[i] != null) cupCents += Math.round(converted[i] * 100);
    });
    const text = ({ USD, CUP }) => formatTyped({ USD: USD / 100, CUP: CUP / 100 });
    return { count, cup: cupCents / 100, all: text(cents.all), AZUL: text(cents.AZUL), BLANCO: text(cents.BLANCO) };
  }, [rows, parsed, converted]);

  const doubtful = useMemo(() => doubtfulLines(rows), [rows]);

  const touch = () => onChange?.();
  /** Gallo de ese lado, si la lista cargada los nombra. */
  const roosterOf = (side) => listBox.read?.roosters?.[side === 'AZUL' ? 'up' : 'down'];
  /** Cómo se nombra un lado: su gallo o, si la lista no lo nombra, el lado. */
  const winnerName = (side) => roosterOf(side) ?? region.sideLabels[side];
  // Se precarga el último cambio usado (solo ayuda: sigue siendo obligatorio y editable si hay dólares)
  const suggestRate = () => {
    if (!rate.trim()) setRate(readLastRate());
  };
  /** Tocar una pareja que vino de la lista es corregirla: leer la lista otra vez lo perdería. */
  const noteCorrected = (id) => {
    if (withMates(rows, [id]).some((r) => r.source)) setListCorrected(true);
  };
  const updateRow = (id, patch) => {
    if (patch.currency === 'CUP' || (patch.currency && isCup)) suggestRate();
    setRows((rs) => {
      const pair = rs.find((r) => r.id === id)?.pair;
      return rs.map((r) => {
        if (r.id === id) return { ...r, ...patch };
        // Cambiar de lado a uno cambia al otro: siempre van enfrentados
        return patch.side && r.pair === pair ? { ...r, side: opposite(patch.side) } : r;
      });
    });
    noteCorrected(id);
    touch();
  };
  /** Agrega una pareja; devuelve los ids de sus dos filas. */
  const addRow = () => {
    const last = rows[rows.length - 1];
    const added = newPair({ manual: !agenda, ...(last ? { currency: last.currency } : {}) });
    setRows((rs) => [...rs, ...added]);
    setAddedId(added[0].id);
    touch();
    return added.map((r) => r.id);
  };
  /** Solo a una fila que quedó sola se le puede agregar su contrario. */
  const canAddOpponent = (row) => rows.length < MAX_ENTRIES && withMates(rows, [row.id]).length === 1;
  const addOpponent = (id) => {
    const row = rows.find((r) => r.id === id);
    const added = newRow(opposite(row.side), { pair: row.pair, manual: row.manual, currency: row.currency });
    setRows((rs) => rs.flatMap((r) => (r.id === id ? [r, added] : [r])));
    setAddedId(added.id);
    noteCorrected(id);
    touch();
  };
  /** Si quitar esta fila (y su pareja) deja alguna apuesta. */
  const canRemove = (id) => {
    const own = withMates(rows, [id]).length;
    return own > 0 && rows.length > own;
  };
  /** Se quita la pareja entera; siempre queda al menos una. */
  const removeRow = (id) => {
    if (!canRemove(id)) return;
    setRows((rs) => {
      const pair = rs.find((r) => r.id === id)?.pair;
      return rs.filter((r) => r.pair !== pair);
    });
    noteCorrected(id);
    touch();
  };
  /** Un apostador que se corrigió en la agenda (su teléfono): vale para todas sus filas. */
  const replaceBettor = (bettor) => {
    agenda.upsert(bettor);
    setRows((rs) => rs.map((r) => (r.bettor?.id === bettor.id ? { ...r, name: bettor.name, bettor } : r)));
    touch();
  };

  /** Un nombre resuelto vale para todas las filas que lo repiten: en la lista, la misma persona sale varias veces. */
  const resolveName = (name, bettor) => {
    const key = nameKey(name);
    setRows((rs) => rs.map((r) => (!r.manual && !r.bettor && nameKey(r.name) === key ? { ...r, name: bettor.name, bettor } : r)));
    if (rows.some((r) => r.source)) setListCorrected(true);
    touch();
  };
  const pickSuggestion = async (name, bettor) => {
    try {
      const chosen = bettor.active ? bettor : await updateBettor(bettor.id, { active: true });
      if (!bettor.active) agenda.upsert(chosen);
      resolveName(name, chosen);
    } catch (error) {
      setApiError(getErrorMessage(error, 'No se pudo reactivar el apostador.'));
    }
  };
  const handleBettorAdded = (bettor) => {
    agenda.upsert(bettor);
    resolveName(adding.name, bettor);
    setAdding((state) => ({ ...state, open: false }));
  };

  /**
   * Las filas de una lista anterior se reemplazan; las cargadas a mano se conservan. Si se había corregido alguna de
   * la lista, pregunta antes. Resuelve en false si se prefirió conservarlas.
   */
  const handleList = async (list, listCurrency) => {
    if (listCorrected && !(await new Promise((answer) => setReplacing({ answer })))) return false;
    if (listCurrency === 'CUP') suggestRate();
    const fromList = list.pairs.flatMap((line) => {
      const pairId = newPairId();
      return [listRow(line, 'AZUL', line.up, listCurrency, pairId), listRow(line, 'BLANCO', line.down, listCurrency, pairId)];
    });
    setRows((rs) => {
      // Lo cargado a mano se conserva de a parejas: con un lado escrito, queda entera
      const byHand = new Set(rs.filter((r) => !r.source && !isBlank(r)).map((r) => r.pair));
      const fromBefore = new Set(rs.filter((r) => r.source).map((r) => r.pair));
      const next = [...rs.filter((r) => byHand.has(r.pair) && !fromBefore.has(r.pair)), ...fromList];
      return next.length > 0 ? next : rs;
    });
    setIssues(list.issues.map((issue) => ({ ...issue, currency: listCurrency })));
    // El ganador de antes, propuesto o elegido a mano, no vale para esta lista
    setWinner(list.winner ?? '');
    setWinnerFromList(Boolean(list.winner));
    setListCorrected(false);
    setAttempts(0);
    touch();
    return true;
  };
  const answerReplace = (answer) => {
    replacing.answer(answer);
    setReplacing(null);
  };
  const closeIssue = (issue) => {
    setIssues((list) => list.filter((item) => item !== issue));
    setListCorrected(true);
  };
  const loadByHand = (issue) => {
    const source = `Línea ${issue.line}: ${issue.raw}`;
    const added = newPair({ source, currency: issue.currency });
    setRows((rs) => {
      const used = new Set(rs.filter((r) => r.source || !isBlank(r)).map((r) => r.pair));
      return [...rs.filter((r) => used.has(r.pair)), ...added];
    });
    setAddedId(added[0].id);
    closeIssue(issue);
    touch();
    return added.map((r) => r.id);
  };

  const chooseWinner = (side) => {
    setWinner(side);
    setWinnerFromList(false);
    touch();
  };
  const changeFightNumber = (text) => {
    setFightNumber(text.replace(/\D/g, ''));
    touch();
  };
  const changeRate = (text) => {
    setRate(text);
    touch();
  };
  const changeListBox = (patch) => setListBox((box) => ({ ...box, ...patch }));

  const chooseCurrency = (next) => {
    if (!next || next === currency) return;
    setChosenCurrency(next);
    if (next === 'CUP') suggestRate();
    touch();
  };

  const handleSubmit = async () => {
    setAttempts((n) => n + 1);
    setApiError(null);
    const hasRowErrors = Object.values(rowErrors).some((e) => Object.keys(e).length > 0);
    if (hasRowErrors || !winner || (needsRate && !rateParsed.ok) || issues.length > 0 || fightNumberError(fightNumber)) return;

    const numbers = pairNumbers(rows);
    const request = {
      region: region.code,
      winner,
      currency,
      // El cambio solo viaja si hay dólares que convertir a CUP: con USD el backend lo rechaza
      ...(needsRate ? { exchangeRate: rateParsed.value } : {}),
      ...(fightNumber ? { fightNumber: Number(fightNumber) } : {}),
      bettors: rows.map((r, i) => ({
        ...(r.bettor ? { bettorId: r.bettor.id } : {}),
        name: r.name.trim(),
        phone: phones[i],
        amount: parsed[i].value, // monto real en `currency`: los pesos ya multiplicados por mil
        currency: r.currency,
        side: r.side,
        pair: numbers[i],
      })),
    };

    setLoading(true);
    try {
      await onSubmit(request, { roosters: listBox.read?.roosters ?? null });
      if (needsRate) saveLastRate(rateParsed.text);
    } catch (error) {
      setApiError((describeError ?? ((e) => getErrorMessage(e, 'No se pudo calcular la ronda.')))(error));
    } finally {
      setLoading(false);
    }
  };

  const busy = disabled || loading;

  return {
    agenda, region, busy, loading, apiError,
    rows, rowErrors, phones, virados, exempts, parsed, converted, totals, doubtful,
    winner, winnerFromList, roosterOf, winnerName, chooseWinner,
    currency, isCup, hasPesos, needsRate, rate, rateParsed, showRateError, chooseCurrency, changeRate,
    fightNumber, changeFightNumber,
    listBox, changeListBox, issues, closeIssue, loadByHand, handleList, replacing, answerReplace,
    submitted, addedId, adding, setAdding, handleBettorAdded, replaceBettor,
    updateRow, addRow, canAddOpponent, addOpponent, canRemove, removeRow, resolveName, pickSuggestion,
    handleSubmit, touch, formRef, issuesRef,
  };
}
