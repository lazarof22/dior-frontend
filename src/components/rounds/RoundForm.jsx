import { useEffect, useMemo, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import FormControl from '@mui/material/FormControl';
import FormHelperText from '@mui/material/FormHelperText';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import InputLabel from '@mui/material/InputLabel';
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { colors } from '@/theme/palette';
import AddRounded from '@mui/icons-material/AddRounded';
import CalculateRounded from '@mui/icons-material/CalculateRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import PersonAddAlt1Rounded from '@mui/icons-material/PersonAddAlt1Rounded';
import PersonRounded from '@mui/icons-material/PersonRounded';
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded';
import PasteListBox, { EMPTY_LIST, ListIssues, ListWarnings } from './PasteListBox';
import BettorDialog from '@/components/bettors/BettorDialog';
import BettorField from '@/components/bettors/BettorField';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import InlineSelect from '@/components/common/InlineSelect';
import PhoneField from '@/components/common/PhoneField';
import SideSelector, { SideDot } from '@/components/common/SideSelector';
import { getErrorMessage } from '@/api/axiosClient';
import { updateBettor } from '@/api/bettors.api';
import { CURRENCIES, DEFAULT_CURRENCY, MAX_ENTRIES, MAX_FIGHT_NUMBER } from '@/config/app';
import { nameKey } from '@/utils/bettorName';
import { amountInCup, hasStrayText, parseAmount, parseRate, readLastRate, saveLastRate } from '@/utils/exchange';
import { formatMoney, formatRate, formatTyped, plural } from '@/utils/format';
import { composePhone, defaultCountry, parsePhone, phoneError } from '@/utils/phoneInput';
import { REGION_LIST, SIDE_KEYS } from '@/utils/regions';
import { VIRADO_LABEL, viradoFlags } from '@/utils/virado';

const CURRENCY_OPTIONS = CURRENCIES.map((code) => ({ value: code, label: code }));

let rowSeq = 0;
const newRow = (side, data = {}) => ({
  id: ++rowSeq,
  name: '',
  phone: { country: null, number: '' }, // sin país elegido, el de la región
  amount: '',
  currency: DEFAULT_CURRENCY,
  side,
  bettor: null, // apostador de la agenda; null = todavía sin elegir
  manual: false, // true = nombre y teléfono escritos en la fila (rondas anteriores a la agenda)
  ...data,
});
/** Fila de una ronda guardada: el teléfono se separa en país y número, y se recuerda tal como estaba. */
const savedRow = (row, region) => {
  const { phone, ...data } = row;
  // Con apostador se conserva el teléfono con que salió: si la agenda cambió después, no es un participante nuevo
  if (row.bettorId) return newRow(row.side, { ...data, bettor: { id: row.bettorId, name: row.name, phone } });
  return newRow(row.side, { ...data, manual: true, savedPhone: phone.trim(), savedRegion: region, phone: parsePhone(phone, region) });
};
/** Fila leída de la lista pegada. `source` es la línea original, para comparar. */
const listRow = (pair, side, person, currency) =>
  newRow(side, {
    name: person.bettor?.name ?? person.name,
    bettor: person.bettor,
    suggestions: person.suggestions,
    amount: String(person.amount),
    currency,
    source: `Línea ${pair.line}: ${pair.raw}`,
  });
const isBlank = (row) => !row.name.trim() && !row.amount.trim();
/** Filas de un borrador: las mismas, con id nuevo para no chocar con las que se agreguen después. */
const draftRow = (row) => ({ ...row, id: ++rowSeq });
function withCurrentBettor(row, bettors) {
  const current = row.bettor && bettors?.find((bettor) => bettor.id === row.bettor.id);
  return !current || (current.name === row.bettor.name && current.phone === row.bettor.phone) ? row : { ...row, name: current.name, bettor: current };
}
const lineOf = (source) => source.slice(0, source.indexOf(':'));

/**
 * Líneas de la lista que conviene mirar dos veces: las que repiten otra y las que enfrentan a alguien consigo mismo.
 * Se calcula con las filas como están ahora, así el aviso se va al corregirlas. → [{ source, text }]
 */
function doubtfulLines(rows) {
  const lines = new Map();
  for (const row of rows) {
    if (!row.source || !nameKey(row.name)) continue;
    lines.set(row.source, [...(lines.get(row.source) ?? []), row]);
  }
  const seen = new Map();
  const doubtful = [];
  for (const [source, own] of lines) {
    if (own.length < 2) continue;
    if (own.every((row) => nameKey(row.name) === nameKey(own[0].name))) doubtful.push({ source, text: 'los dos lados son de la misma persona' });
    const bets = JSON.stringify(own.map((row) => [row.side, nameKey(row.name), row.amount.trim(), row.currency]).sort());
    if (seen.has(bets)) doubtful.push({ source, text: `es igual a la ${lineOf(seen.get(bets)).toLowerCase()}` });
    else seen.set(bets, source);
  }
  return doubtful;
}
/** Vacío = que lo ponga el backend; si no, un entero de 1 a 9999. */
const fightNumberError = (text) =>
  !text || (Number(text) >= 1 && Number(text) <= MAX_FIGHT_NUMBER) ? undefined : `De 1 a ${MAX_FIGHT_NUMBER}`;
const rowPhone = (row, region) => ({ ...row.phone, country: row.phone.country ?? defaultCountry(region) });
const opposite = (side) => (side === 'AZUL' ? 'BLANCO' : 'AZUL');

const validateRow = (row, region) => {
  const errors = {};
  if (row.manual) {
    if (row.name.trim().length < 2) errors.name = 'Escribe el nombre';
    // Un teléfono guardado que nadie tocó no se vuelve a juzgar: no debe impedir editar lo demás
    const phone = row.savedPhone ? undefined : phoneError(rowPhone(row, region));
    if (phone) errors.phone = phone;
  } else if (!row.bettor) {
    errors.name = row.name.trim() ? 'No está en la agenda' : 'Elige un apostador';
  }
  const amount = parseAmount(row.amount, row.currency);
  if (!amount.ok) errors.amount = amount.error;
  return errors;
};

/** Salidas para un nombre que no está en la agenda: elegir un parecido, reactivarlo o agregarlo. */
function UnknownBettor({ row, disabled, onPick, onAdd }) {
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ order: 3, gridColumn: '1 / -1', alignItems: 'center', flexWrap: 'wrap' }}>
      {(row.suggestions ?? []).map((bettor) => (
        <Chip
          key={bettor.id}
          size="small"
          clickable
          disabled={disabled}
          label={bettor.active ? `Es ${bettor.name}` : `Reactivar a ${bettor.name}`}
          onClick={() => onPick(bettor)}
        />
      ))}
      <Chip
        size="small"
        color="primary"
        variant="outlined"
        clickable
        disabled={disabled}
        icon={<PersonAddAlt1Rounded />}
        label={`Agregar a «${row.name.trim()}»`}
        onClick={() => onAdd(row.name.trim())}
      />
    </Stack>
  );
}

/**
 * Una fila del formulario dinámico: Apostador · Monto (con su moneda) · Lado apostado. El apostador se elige de la
 * agenda, que pone el teléfono; en una fila `manual` se escriben el nombre y el teléfono.
 * En una ronda en CUP, debajo de un monto en dólares aparece la conversión (≈ 25,010.00 CUP) como simple
 * ayuda visual: la cifra oficial la calcula el backend.
 * Si el mismo teléfono apuesta a los dos lados, la fila lleva la etiqueta "Se vira (Ambos bandos)".
 */
function BettorRow({ index, row, bettors, region, cup, virado, errors, showErrors, canRemove, disabled, autoFocus, onChange, onRemove, onPick, onAdd }) {
  // Un monto con algo que no es un número se señala en el momento: antes se descartaba y «20/16» quedaba en 2016
  const err = (key) => (showErrors || (key === 'amount' && hasStrayText(row.amount)) ? errors[key] : undefined);
  const conversion = cup != null ? `${row.currency === 'CUP' ? '=' : '≈'} ${formatMoney(cup, 'CUP')}` : undefined;
  const unknown = !row.manual && !row.bettor && row.name.trim() !== '' && (showErrors || Boolean(row.source));

  return (
    <Box
      role="group"
      aria-label={`Apostador ${index + 1}`}
      sx={{
        display: 'grid',
        gap: { xs: 1.25, md: 1.5 },
        p: { xs: 1.5, md: 1.5 },
        alignItems: 'start',
        // Al saltar de campo en campo, el pie fijo no debe tapar el que se está escribiendo
        '& input': { scrollMarginBlock: '32px 170px' },
        borderRadius: '20px',
        backgroundColor: alpha('#FFFFFF', 0.03),
        border: `1px solid ${alpha('#FFFFFF', 0.07)}`,
        gridTemplateColumns: {
          // en el teléfono, todo a lo ancho: a medias, el nombre del apostador no se llegaba a leer
          xs: 'minmax(0, 1fr)',
          // el monto lleva debajo la conversión a CUP: necesita algo más de ancho
          md: row.manual ? 'minmax(0,1.05fr) minmax(0,1.2fr) minmax(0,1.05fr) auto' : 'minmax(0,1.7fr) minmax(0,1fr) auto',
        },
      }}
    >
      {row.manual ? (
        <>
          <TextField
            label={`${index + 1}. Nombre`}
            size="small"
            autoFocus={autoFocus}
            value={row.name}
            disabled={disabled}
            onChange={(e) => onChange({ name: e.target.value })}
            error={Boolean(err('name'))}
            helperText={err('name')}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <PersonRounded fontSize="small" />
                  </InputAdornment>
                ),
              },
              htmlInput: { maxLength: 60, autoComplete: 'off' },
            }}
          />

          <PhoneField
            size="small"
            sx={{ order: { xs: 1, md: 0 }, gridColumn: { xs: '1 / -1', md: 'auto' } }}
            value={rowPhone(row, region.code)}
            disabled={disabled}
            countryLabel={`País del teléfono del apostador ${index + 1}`}
            onChange={(phone) => onChange({ phone, savedPhone: undefined })}
            error={Boolean(err('phone'))}
            helperText={err('phone')}
          />
        </>
      ) : (
        <BettorField
          label={`${index + 1}. Apostador`}
          name={row.name}
          bettor={row.bettor}
          bettors={bettors}
          disabled={disabled}
          autoFocus={autoFocus}
          onChange={onChange}
          onAdd={onAdd}
          error={unknown || Boolean(err('name'))}
          helperText={row.bettor ? row.bettor.phone : unknown ? errors.name : err('name')}
        />
      )}

      <TextField
        label="Monto"
        size="small"
        value={row.amount}
        disabled={disabled}
        onChange={(e) => onChange({ amount: e.target.value })}
        error={Boolean(err('amount'))}
        helperText={err('amount') ?? conversion}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start" sx={{ mr: 0.5 }}>
                <InlineSelect
                  value={row.currency}
                  disabled={disabled}
                  label={`Moneda del monto del apostador ${index + 1}`}
                  options={CURRENCY_OPTIONS}
                  onChange={(currency) => onChange({ currency })}
                />
              </InputAdornment>
            ),
          },
          htmlInput: { inputMode: 'decimal', autoComplete: 'off' },
          formHelperText: { sx: { color: err('amount') ? undefined : 'success.light', fontWeight: err('amount') ? undefined : 600 } },
        }}
      />

      <Stack direction="row" spacing={0.5} sx={{ order: { xs: 2, md: 0 }, gridColumn: { xs: '1 / -1', md: 'auto' }, alignItems: 'center', justifyContent: { xs: 'space-between', md: 'flex-end' } }}>
        <SideSelector value={row.side} onChange={(side) => onChange({ side })} region={region} disabled={disabled} orientation="horizontal" sx={{ flex: { xs: 1, md: 'none' }, '& .MuiToggleButton-root': { flex: { xs: 1, md: 'none' }, height: 40, px: 1.25 } }} />
        <Tooltip title={canRemove ? 'Quitar apostador' : 'Debe haber al menos un apostador'}>
          <span>
            <IconButton
              aria-label={`Quitar apostador ${index + 1}`}
              onClick={onRemove}
              disabled={disabled || !canRemove}
              sx={{ color: 'text.secondary', '&:hover': { color: 'error.main' } }}
            >
              <DeleteOutlineRounded />
            </IconButton>
          </span>
        </Tooltip>
      </Stack>

      {unknown && <UnknownBettor row={row} disabled={disabled} onPick={onPick} onAdd={onAdd} />}

      {virado && (
        <Box sx={{ order: 3, gridColumn: '1 / -1' }}>
          <Chip size="small" color="warning" variant="outlined" icon={<SwapHorizRounded />} label={VIRADO_LABEL} />
        </Box>
      )}
    </Box>
  );
}

/**
 * Editor de una pelea: número, moneda (USD | CUP), tipo de cambio (solo CUP), apostadores dinámicos, color
 * ganador y el botón que lanza el cálculo. Es el ÚNICO editor: lo usan "Nueva pelea" (preview) y
 * "Editar ronda" (edit/preview), que solo cambian `initial`, el texto del botón y `onSubmit`.
 *
 *  - `agenda` ({ bettors, error, reload, upsert }, ver useAgenda): los apostadores se eligen de ahí y no se puede
 *    calcular con un nombre sin resolver. Sin ella (rondas anteriores) se escriben nombre y teléfono.
 *  - `withList` añade el cuadro para pegar la lista de WhatsApp. Las líneas que no se entienden quedan a la
 *    vista y bloquean el cálculo hasta que se cargan a mano o se descartan.
 *  - La ronda se liquida en una sola moneda, pero cada monto lleva la suya. Escribir un monto en pesos pasa
 *    la ronda a CUP (y no deja volver a USD mientras haya pesos: cambiarían de valor). El cambio (CUP por
 *    1 USD) se pide solo si queda algún monto en dólares; la conversión que se muestra es ayuda visual.
 *  - `onSubmit(request)` recibe { region, winner, currency, exchangeRate?, fightNumber?, bettors } ya validado y puede
 *    lanzar un error: el formulario lo muestra con `describeError`.
 *  - `onChange()` avisa que el formulario cambió → los resultados anteriores quedan obsoletos.
 *  - `onDraft(draft | null)` entrega lo que hay cargado cada vez que cambia (null = vacío) y `draft` lo recupera.
 *  - `onRegionChange` (solo en edición) añade el selector de región.
 *  - Los totales, el color ganador y el botón van en un pie fijo. Sus márgenes son los de un DialogContent;
 *    `footerSx` los ajusta cuando el formulario vive en otro contenedor.
 */
export default function RoundForm({
  region,
  onRegionChange,
  initial,
  agenda,
  withList = false,
  disabled = false,
  title = 'Apostadores de la pelea',
  subtitle = 'Una fila por cada apuesta: apostador, monto (en USD o CUP) y lado apostado.',
  submitLabel = 'Realizar Cálculos',
  submitIcon = <CalculateRounded />,
  describeError,
  onSubmit,
  onChange,
  draft,
  onDraft,
  footerSx,
}) {
  const [storedRows, setRows] = useState(() =>
    draft
      ? draft.rows.map(draftRow)
      : initial?.rows?.length
      ? initial.rows.map((row) => savedRow(row, region.code))
      : SIDE_KEYS.map((side) => newRow(side, { manual: !agenda })),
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
  const [adding, setAdding] = useState({ open: false, name: '' }); // nombre que se está agregando a la agenda
  const issuesRef = useRef(null);

  // El botón está siempre a la vista, pero el dato que falta puede no estarlo: se lleva al operador hasta él
  useEffect(() => {
    if (!attempts) return;
    const field = formRef.current?.querySelector('input[aria-invalid="true"]:not([aria-hidden])');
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

  const rowErrors = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, validateRow(r, region.code)])), [rows, region.code]);
  // Lo que viaja: el número completo, o el guardado tal cual si nadie lo tocó (reescribirlo contaría como un
  // cambio y reenviaría su mensaje). Si cambia la región va completo: un número local pasaría a ser de otro país.
  const phones = useMemo(() => rows.map((r) => (!r.manual ? (r.bettor?.phone ?? '') : r.savedPhone && r.savedRegion === region.code ? r.savedPhone : composePhone(rowPhone(r, region.code)))), [rows, region.code]);
  // Filas cuyo teléfono apuesta a los dos lados → "Se vira (Ambos bandos)"
  const virados = useMemo(() => viradoFlags(rows.map((r, i) => ({ side: r.side, phone: phones[i] }))), [rows, phones]);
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
  // Se precarga el último cambio usado (solo ayuda: sigue siendo obligatorio y editable si hay dólares)
  const suggestRate = () => {
    if (!rate.trim()) setRate(readLastRate());
  };
  const updateRow = (id, patch) => {
    if (patch.currency === 'CUP' || (patch.currency && isCup)) suggestRate();
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    if (rows.find((r) => r.id === id)?.source) setListCorrected(true);
    touch();
  };
  const addRow = () => {
    const last = rows[rows.length - 1];
    const added = newRow(opposite(last?.side ?? 'AZUL'), { manual: !agenda, ...(last ? { currency: last.currency } : {}) });
    setRows((rs) => [...rs, added]);
    setAddedId(added.id);
    touch();
  };
  const removeRow = (id) => {
    setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.id !== id) : rs));
    if (rows.find((r) => r.id === id)?.source) setListCorrected(true);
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
    const fromList = list.pairs.flatMap((pair) => [listRow(pair, 'AZUL', pair.up, listCurrency), listRow(pair, 'BLANCO', pair.down, listCurrency)]);
    setRows((rs) => {
      const next = [...rs.filter((r) => !r.source && !isBlank(r)), ...fromList];
      return next.length > 0 ? next : rs;
    });
    setIssues(list.issues.map((issue) => ({ ...issue, currency: listCurrency })));
    // El ganador que propuso una lista anterior no vale para esta
    if (list.winner || winnerFromList) setWinner(list.winner ?? '');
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
    const pair = SIDE_KEYS.map((side) => newRow(side, { source, currency: issue.currency }));
    setRows((rs) => [...rs.filter((r) => r.source || !isBlank(r)), ...pair]);
    setAddedId(pair[0].id);
    closeIssue(issue);
    touch();
  };

  const chooseCurrency = (next) => {
    if (!next || next === currency) return;
    setChosenCurrency(next);
    if (next === 'CUP') suggestRate();
    touch();
  };

  const emptySide = SIDE_KEYS.find((side) => totals.count[side] === 0);

  const handleSubmit = async () => {
    setAttempts((n) => n + 1);
    setApiError(null);
    const hasRowErrors = Object.values(rowErrors).some((e) => Object.keys(e).length > 0);
    if (hasRowErrors || !winner || (needsRate && !rateParsed.ok) || issues.length > 0 || fightNumberError(fightNumber)) return;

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
      })),
    };

    setLoading(true);
    try {
      await onSubmit(request);
      if (needsRate) saveLastRate(rateParsed.text);
    } catch (error) {
      setApiError((describeError ?? ((e) => getErrorMessage(e, 'No se pudo calcular la ronda.')))(error));
    } finally {
      setLoading(false);
    }
  };

  const busy = disabled || loading;

  return (
    // useFlexGap: el pie usa márgenes propios para llegar a los bordes
    <Stack ref={formRef} spacing={2.5} useFlexGap>
      {loading && <LinearProgress aria-label="Calculando ronda" />}

      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap' }}>
        <Box>
          <Typography variant="h6" component="h3">
            {title}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {subtitle}
          </Typography>
        </Box>
        <Chip label={plural(rows.length, 'apuesta', 'apuestas')} variant="outlined" />
      </Stack>

      {agenda?.error && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={agenda.reload}>
              Reintentar
            </Button>
          }
        >
          {agenda.error}
        </Alert>
      )}

      {withList && <PasteListBox value={listBox} onChange={(patch) => setListBox((box) => ({ ...box, ...patch }))} disabled={busy} onRead={handleList} />}
      <ListIssues ref={issuesRef} issues={issues} blocking={submitted} disabled={busy} onAddRows={loadByHand} onDiscard={closeIssue} />
      <ListWarnings lines={doubtful} />
      <ConfirmDialog
        open={Boolean(replacing)}
        title="¿Reemplazar las filas de la lista?"
        confirmLabel="Reemplazar"
        cancelLabel="Conservar mis filas"
        onConfirm={() => answerReplace(true)}
        onCancel={() => answerReplace(false)}
      >
        Ya corregiste filas de esta lista. Si la vuelves a leer, esas correcciones se pierden.
      </ConfirmDialog>

      {/* Número de pelea, región (solo al editar), moneda y tipo de cambio */}
      <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
        {agenda && (
          <TextField
            label="Pelea n.º"
            size="small"
            placeholder="Automático"
            value={fightNumber}
            disabled={busy}
            onChange={(e) => {
              setFightNumber(e.target.value.replace(/\D/g, ''));
              touch();
            }}
            error={Boolean(fightNumberError(fightNumber))}
            helperText={fightNumberError(fightNumber)}
            sx={{ width: 130 }}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { inputMode: 'numeric', maxLength: 4, autoComplete: 'off' } }}
          />
        )}

        {onRegionChange && (
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minHeight: 40 }}>
            <Typography variant="overline" sx={{ color: 'text.secondary', lineHeight: 1 }}>
              Región
            </Typography>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={region.code}
              onChange={(_, next) => {
                if (!next || next === region.code) return;
                onRegionChange(next);
                touch();
              }}
              disabled={busy}
              aria-label="Región de la ronda"
            >
              {REGION_LIST.map((r) => (
                <ToggleButton key={r.code} value={r.code} sx={{ px: 2, py: 0.75 }}>
                  {r.code === 'RD' ? 'Rep. Dominicana' : r.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Stack>
        )}

        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minHeight: 40 }}>
          <Typography variant="overline" sx={{ color: 'text.secondary', lineHeight: 1 }}>
            Moneda
          </Typography>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={currency}
            onChange={(_, next) => chooseCurrency(next)}
            disabled={busy}
            aria-label="Moneda de la apuesta"
          >
            {CURRENCIES.map((code) => (
              // Con montos en pesos la ronda no puede volver a USD: esos montos cambiarían de valor
              <ToggleButton key={code} value={code} disabled={busy || (code === 'USD' && hasPesos)} sx={{ px: 2.25, py: 0.75 }}>
                {code}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Stack>

        {needsRate && (
          <TextField
            label="Cambio (CUP por 1 USD)"
            size="small"
            required
            value={rate}
            disabled={busy}
            onChange={(e) => {
              setRate(e.target.value);
              touch();
            }}
            error={showRateError}
            helperText={showRateError ? rateParsed.error : rateParsed.ok ? `1 USD = ${formatRate(rateParsed.value)} CUP` : 'Obligatorio con CUP'}
            sx={{ width: { xs: '100%', sm: 270 } }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <Typography component="span" sx={{ fontSize: 12.5, fontWeight: 800, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                      1 USD =
                    </Typography>
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <Typography component="span" sx={{ fontSize: 12.5, fontWeight: 700, color: 'text.secondary' }}>
                      CUP
                    </Typography>
                  </InputAdornment>
                ),
              },
              htmlInput: { inputMode: 'decimal', autoComplete: 'off' },
            }}
          />
        )}
      </Stack>

      {isCup && (
        <Typography variant="caption" role="status" sx={{ color: 'text.secondary' }}>
          {hasPesos
            ? `Los montos en CUP van en miles: 20 son 20,000 CUP. Hay montos en pesos: la ronda se liquida en CUP${needsRate ? ' y los montos en USD se convierten con el cambio' : ''}.`
            : 'Los montos en USD se convierten a CUP con el cambio. Si alguien apostó en pesos, elige CUP en su monto.'}
        </Typography>
      )}

      <Stack spacing={1.5}>
        {rows.map((row, index) => (
          <Box key={row.id}>
            {row.source && row.source !== rows[index - 1]?.source && (
              <Typography variant="caption" sx={{ display: 'block', mb: 0.5, ml: 1.5, color: 'text.secondary', overflowWrap: 'anywhere' }}>
                {row.source}
              </Typography>
            )}
            <BettorRow
              index={index}
              row={row}
              bettors={agenda?.bettors ?? []}
              region={region}
              cup={converted[index]}
              virado={virados[index]}
              errors={rowErrors[row.id]}
              showErrors={submitted}
              canRemove={rows.length > 1}
              disabled={busy}
              autoFocus={row.id === addedId}
              onChange={(patch) => updateRow(row.id, patch)}
              onRemove={() => removeRow(row.id)}
              onPick={(bettor) => pickSuggestion(row.name, bettor)}
              onAdd={(name) => setAdding({ open: true, name })}
            />
          </Box>
        ))}
      </Stack>

      <Box>
        <Button
          variant="outlined"
          color="primary"
          startIcon={<AddRounded />}
          onClick={addRow}
          disabled={busy || rows.length >= MAX_ENTRIES}
        >
          Agregar apuesta
        </Button>
      </Box>

      {emptySide && (
        <Alert severity="info" variant="outlined">
          Nadie apostó por <strong>{region.sideLabels[emptySide]}</strong>. Puedes calcular igualmente, pero no habrá contrapartida.
        </Alert>
      )}

      {/* Pie fijo: con muchos apostadores, el total y el botón no se pierden al bajar */}
      <Box
        data-testid="form-footer"
        sx={[
          {
            position: 'sticky',
            bottom: '-20px',
            zIndex: 3,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 1.25,
            mx: -3,
            mb: '-20px',
            px: 3,
            py: 1.75,
            backgroundColor: '#0E1A20',
            borderTop: `1px solid ${alpha(colors.mint, 0.22)}`,
            boxShadow: `0 -18px 30px -18px ${alpha('#000000', 0.7)}`,
          },
          footerSx,
        ]}
      >
        {apiError && <Alert severity="error" sx={{ width: '100%' }}>{apiError}</Alert>}
      {/* Totales en vivo de lo escrito; si hay dólares que convertir y el cambio es válido, también el total en CUP */}
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Chip
          label={`Total: ${totals.all}${needsRate && rateParsed.ok ? ` ≈ ${formatMoney(totals.cup, 'CUP')}` : ''}`}
          sx={{ maxWidth: '100%', height: 'auto', minHeight: 32, fontWeight: 700, '& .MuiChip-label': { py: 0.5, whiteSpace: 'normal' } }}
        />
        {SIDE_KEYS.map((side) => (
          <Chip
            key={side}
            variant="outlined"
            icon={<SideDot side={side} size={9} />}
            label={`${totals[side]} · ${totals.count[side]}`}
            title={region.sideLabels[side]}
            aria-label={`${region.sideLabels[side]}: ${totals[side]} · ${totals.count[side]}`}
          />
        ))}
      </Stack>

      {/* Ganador + calcular */}
      <Stack
        direction="row"
        spacing={1.5}
        sx={{
          alignItems: 'flex-start', ml: { md: 'auto' }, width: { xs: '100%', md: 'auto' },
        }}
      >
        <FormControl size="small" sx={{ minWidth: { xs: 0, sm: 172 }, flex: { xs: 1, md: 'none' } }} error={submitted && !winner} disabled={busy}>
          <InputLabel id="winner-label">Color ganador</InputLabel>
          <Select
            labelId="winner-label"
            label="Color ganador"
            value={winner}
            renderValue={(side) => (
              <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <SideDot side={side} size={9} sx={{ ml: 0.5 }} />
                {region.sideLabels[side]}
              </Box>
            )}
            onChange={(e) => {
              setWinner(e.target.value);
              setWinnerFromList(false);
              touch();
            }}
          >
            {SIDE_KEYS.map((side) => (
              <MenuItem key={side} value={side} sx={{ gap: 1.25 }}>
                <SideDot side={side} />
                {side} · {region.sideLabels[side]}{roosterOf(side) && ` · ${roosterOf(side)}`}
              </MenuItem>
            ))}
          </Select>
          {submitted && !winner && <FormHelperText>Elige el color ganador</FormHelperText>}
          {winner && (winnerFromList || roosterOf(winner)) && (
            <FormHelperText sx={{ overflowWrap: 'anywhere' }}>
              {roosterOf(winner) && `Ganó ${roosterOf(winner)}. `}
              {winnerFromList && 'Según la lista. Si está mal, cámbialo aquí: vale para todos.'}
            </FormHelperText>
          )}
        </FormControl>

        <Button
          variant="contained"
          color="primary"
          size="large"
          loading={loading}
          loadingPosition="start"
          startIcon={submitIcon}
          onClick={handleSubmit}
          disabled={disabled}
          sx={{ height: 44, whiteSpace: 'nowrap', px: { xs: 2, sm: 2.5 }, '& .MuiButton-startIcon': { display: { xs: 'none', sm: 'inherit' } } }}
        >
          {submitLabel}
        </Button>
      </Stack>

      </Box>

      {agenda && (
        <BettorDialog
          open={adding.open}
          initialName={adding.name}
          regionCode={region.code}
          onClose={() => setAdding((state) => ({ ...state, open: false }))}
          onSaved={handleBettorAdded}
        />
      )}
    </Stack>
  );
}
