import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import FormControl from '@mui/material/FormControl';
import FormHelperText from '@mui/material/FormHelperText';
import InputLabel from '@mui/material/InputLabel';
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { colors } from '@/theme/palette';
import AddRounded from '@mui/icons-material/AddRounded';
import CalculateRounded from '@mui/icons-material/CalculateRounded';
import PasteListBox, { ListIssues, ListWarnings } from './PasteListBox';
import BettorRow from './BettorRow';
import FightFields from './FightFields';
import FormDialogs from './FormDialogs';
import PhoneRoundForm from './PhoneRoundForm';
import useRoundForm from './useRoundForm';
import { SideDot } from '@/components/common/SideSelector';
import { MAX_ENTRIES } from '@/config/app';
import { formatMoney, plural } from '@/utils/format';
import { SIDE_KEYS } from '@/utils/regions';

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
 *  - La lógica vive en `useRoundForm`. Con `phone` (pantalla de teléfono) se pinta su vista, `PhoneRoundForm`.
 *  - Los totales, el color ganador y el botón van en un pie fijo. Sus márgenes son los de un DialogContent;
 *    `footerSx` los ajusta cuando el formulario vive en otro contenedor.
 */
export default function RoundForm(props) {
  const {
    region,
    onRegionChange,
    agenda,
    withList = false,
    disabled = false,
    title = 'Apostadores de la pelea',
    subtitle = 'Las apuestas van de a dos, una contra otra: apostador, monto (en USD o CUP) y lado apostado.',
    submitLabel = 'Realizar Cálculos',
    submitIcon = <CalculateRounded />,
    footerSx,
    phone,
  } = props;
  const form = useRoundForm(props);

  // La vista cambia con el ancho de la pantalla; lo cargado, no: vive en `form`
  if (phone) return <PhoneRoundForm form={form} phone={phone} onRegionChange={onRegionChange} />;

  const {
    busy, loading, apiError, rows, rowErrors, virados, exempts, converted, totals, doubtful,
    winner, winnerFromList, roosterOf, chooseWinner, needsRate, rateParsed, submitted, addedId, setAdding,
    listBox, changeListBox, issues, closeIssue, loadByHand, handleList,
    updateRow, addRow, canAddOpponent, addOpponent, canRemove, removeRow, pickSuggestion, handleSubmit, formRef, issuesRef,
  } = form;

  // Las dos filas de una pareja van seguidas: cada tramo es una
  const pairs = [];
  rows.forEach((row, index) => {
    const last = pairs[pairs.length - 1];
    if (last?.[0].row.pair === row.pair) last.push({ row, index });
    else pairs.push([{ row, index }]);
  });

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

      {withList && <PasteListBox value={listBox} onChange={changeListBox} disabled={busy} onRead={handleList} />}
      <ListIssues ref={issuesRef} issues={issues} blocking={submitted} disabled={busy} onAddRows={loadByHand} onDiscard={closeIssue} />
      <ListWarnings lines={doubtful} />

      <FightFields form={form} onRegionChange={onRegionChange} />

      <Stack spacing={1.5}>
        {pairs.map((own, pairIndex) => (
          // Las dos apuestas enfrentadas se leen como un bloque
          <Box
            key={own[0].row.pair}
            role="group"
            aria-label={`Pareja ${pairIndex + 1}`}
            sx={{ p: 0.75, borderRadius: '26px', border: `1px solid ${alpha(colors.mint, 0.25)}`, backgroundColor: alpha(colors.mint, 0.03) }}
          >
            {own[0].row.source && (
              <Typography variant="caption" sx={{ display: 'block', mt: 0.25, mb: 0.5, ml: 1, color: 'text.secondary', overflowWrap: 'anywhere' }}>
                {own[0].row.source}
              </Typography>
            )}
            <Stack spacing={0.75}>
              {own.map(({ row, index }) => (
                <BettorRow
                  key={row.id}
                  index={index}
                  row={row}
                  bettors={agenda?.bettors ?? []}
                  region={region}
                  cup={converted[index]}
                  virado={virados[index]}
                  exempt={exempts[index]}
                  errors={rowErrors[row.id]}
                  showErrors={submitted}
                  canRemove={canRemove(row.id)}
                  disabled={busy}
                  autoFocus={row.id === addedId}
                  onChange={(patch) => updateRow(row.id, patch)}
                  onRemove={() => removeRow(row.id)}
                  onAddOpponent={canAddOpponent(row) ? () => addOpponent(row.id) : undefined}
                  onPick={(bettor) => pickSuggestion(row.name, bettor)}
                  onAdd={(name) => setAdding({ open: true, name })}
                />
              ))}
            </Stack>
          </Box>
        ))}
      </Stack>

      <Box>
        <Button
          variant="outlined"
          color="primary"
          startIcon={<AddRounded />}
          onClick={addRow}
          disabled={busy || rows.length + 2 > MAX_ENTRIES}
        >
          Agregar apuesta
        </Button>
      </Box>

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
            onChange={(e) => chooseWinner(e.target.value)}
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

      <FormDialogs form={form} />
    </Stack>
  );
}
