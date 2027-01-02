import { useCallback, useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Step from '@mui/material/Step';
import StepLabel from '@mui/material/StepLabel';
import Stepper from '@mui/material/Stepper';
import Typography from '@mui/material/Typography';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import GlassCard from '@/components/common/GlassCard';
import EditPreviewPanel from '@/components/rounds/EditPreviewPanel';
import ExpiredPhotoDialog from '@/components/rounds/ExpiredPhotoDialog';
import useExpiredPhoto from '@/components/rounds/useExpiredPhoto';
import { MessageCurrencyDialog, MessageCurrencyPicker } from '@/components/rounds/MessageCurrency';
import PhoneConfirmStep from '@/components/rounds/PhoneConfirmStep';
import PhoneHeader from '@/components/rounds/PhoneHeader';
import { TOUCH } from '@/components/rounds/phoneStyles';
import RoundForm from '@/components/rounds/RoundForm';
import { currencyLabel } from '@/components/rounds/SettlementView';
import { findRound, previewRoundEdit, updateRound } from '@/api/rounds.api';
import { getErrorCode, getErrorMessage, getErrorStatus, hasNoResponse } from '@/api/axiosClient';
import { useBank } from '@/context/BankContext';
import useAgenda from '@/hooks/useAgenda';
import useMessageCurrency from '@/hooks/useMessageCurrency';
import usePhone from '@/hooks/usePhone';
import { useNotifications } from '@/context/NotificationsContext';
import { clearStashedRound, readStashedRound, stashRound } from '@/utils/editRoundStore';
import { DEFAULT_CURRENCY } from '@/config/app';
import { amountText, rateText } from '@/utils/exchange';
import { formatDateTime, plural, shortId } from '@/utils/format';
import { choicesOf } from '@/utils/messageCurrency';
import { DEFAULT_REGION, REGIONS } from '@/utils/regions';

const UNPAIRED = 'Esta pelea se guardó sin parejas: revisa contra quién va cada apuesta antes de guardar.';
const STALE_MESSAGE = 'La ronda cambió mientras la editabas: recarga la ronda para ver la última versión y vuelve a aplicar tus cambios.';
const PREVIEW_CHANGED =
  'No se guardó nada: mientras revisabas se guardó otra pelea y los mensajes ya no eran los que viste. Aquí están los nuevos; revísalos y vuelve a confirmar.';
const VOIDED_MESSAGE = 'La ronda ya está anulada.';
const MAYBE_SAVED = 'No llegó la respuesta del intento anterior: puede que tu corrección ya esté guardada.';
const UNCHECKED = 'No se pudo comprobar si la ronda cambió: estos datos pueden no ser los últimos. Revisa tu conexión y recarga la página.';

const PHONE_STEPS = [
  { id: 'review', label: 'Revisar' },
  { id: 'send', label: 'Confirmar' },
];
/** La cabecera y el pie quedan fijos y llegan a los bordes de la pantalla (la página tiene 16 px de margen). */
const PHONE_HEADER = { position: 'sticky', top: 0, zIndex: 3, mx: -2, backgroundColor: '#0E1A20' };
const PHONE_FOOTER = { position: 'sticky', bottom: 0, zIndex: 3, mt: 'auto', mx: -2, mb: -2 };
/** Lo que se enfoca o se trae a la vista no debe quedar tapado por la cabecera ni por el pie. */
const PHONE_WORKSPACE = {
  minHeight: '100dvh',
  '& input, & textarea, & [role="radio"], & [data-testid="pending-list"]': { scrollMarginTop: 128, scrollMarginBottom: 180 },
};
const PHONE_CARD = { p: 0, overflow: 'visible', background: 'none', border: 0, borderRadius: 0, boxShadow: 'none', backdropFilter: 'none' };

const titleOf = (round, id) => (round?.fightNumber ? `Editar pelea ${round.fightNumber}` : `Editar ronda #${shortId(id)}`);

/** El historial de una región, de donde se llegó a editar. */
const historyOf = (region) => ({ pathname: '/', search: `?region=${region}`, hash: '#historial' });

/** Valores iniciales del editor a partir de la ronda: lo que escribió el operador y en qué moneda, no el monto convertido. */
const toInitial = (round) => ({
  currency: round.currency,
  rate: round.currency === 'CUP' && round.exchangeRate ? rateText(round.exchangeRate) : '',
  winner: round.winner,
  fightNumber: round.fightNumber,
  rows: round.operations.map((op) => ({
    bettorId: op.bettorId,
    name: op.name,
    phone: op.phone,
    amount: amountText(op.rawAmount, op.rawCurrency ?? DEFAULT_CURRENCY),
    currency: op.rawCurrency ?? DEFAULT_CURRENCY,
    side: op.side,
    pair: op.pair,
    commissionExempt: op.commissionExempt,
  })),
});

/**
 * La ronda a editar. El backend no tiene GET /api/rounds/:id, así que al abrir se busca en el historial: la copia
 * del estado del router (la fila) o de sessionStorage (pestaña recargada) puede ser anterior a lo último guardado.
 * Esa copia se usa solo si la búsqueda falla (`unchecked`). `reload()` la vuelve a buscar.
 */
function useEditableRound(id, routeRound) {
  const [known] = useState(() => [routeRound, readStashedRound(id)].find((round) => round && String(round.id) === String(id)));
  const [state, setState] = useState({ status: 'loading', round: null, version: 0 });

  useEffect(() => {
    let ignore = false;
    findRound(id)
      .then((found) => {
        if (ignore) return;
        if (found) stashRound(found.round);
        setState(found ? { status: 'ready', round: found.round, version: 0 } : { status: 'notfound', round: null, version: 0 });
      })
      .catch((error) => {
        if (ignore) return;
        if (known) setState({ status: 'ready', round: known, version: 0, unchecked: true });
        else setState({ status: 'error', round: null, version: 0, message: getErrorMessage(error, 'No se pudo cargar la ronda.') });
      });
    return () => {
      ignore = true;
    };
  }, [id, known]);

  const reload = useCallback(async () => {
    const found = await findRound(id);
    if (!found) throw new Error('La ronda ya no aparece en el historial.');
    stashRound(found.round);
    setState((prev) => ({ status: 'ready', round: found.round, version: prev.version + 1 }));
    return found.round;
  }, [id]);

  return { ...state, reload };
}

function BackToHistory({ region, touch }) {
  return (
    <Button
      component={RouterLink}
      to={historyOf(region)}
      startIcon={<ArrowBackRounded />}
      color="inherit"
      sx={{ alignSelf: 'flex-start', ...(touch && TOUCH) }}
    >
      Volver al historial
    </Button>
  );
}

/** Mensaje del intento de guardar según el código de error documentado (409 REVISION_MISMATCH / ROUND_VOIDED, 404, 400…). */
function describeSaveError(error) {
  const code = getErrorCode(error);
  const status = getErrorStatus(error);
  if (code === 'REVISION_MISMATCH') return { kind: 'stale', message: getErrorMessage(error, STALE_MESSAGE) };
  if (code === 'ROUND_VOIDED') return { kind: 'voided', message: VOIDED_MESSAGE };
  if (status === 404) return { kind: 'missing', message: 'La ronda ya no existe.' };
  return { kind: 'error', message: getErrorMessage(error, 'No se pudo guardar la edición. Inténtalo de nuevo.') };
}

/**
 * Editor y vista previa de una ronda concreta. Vive con `key={version}`: al recargar la ronda se vuelve a
 * montar con los datos nuevos (formulario, región, paso y vista previa vuelven a cero).
 */
function EditorWorkspace({ round, onReload, onMaybeSaved }) {
  const navigate = useNavigate();
  const { refresh: refreshBank } = useBank();
  const { push } = useNotifications();

  const [regionCode, setRegionCode] = useState(REGIONS[round.region] ? round.region : DEFAULT_REGION);
  const region = REGIONS[regionCode];
  const [preview, setPreview] = useState(null); // { request, data }
  const [confirming, setConfirming] = useState(false);
  const [saveError, setSaveError] = useState(null); // { kind, message }
  const [reloading, setReloading] = useState(false);
  const unansweredRef = useRef(false); // se mandó a guardar y no se supo cómo terminó
  const previewRef = useRef(null);
  const [updating, setUpdating] = useState(false);
  const messageCurrency = useMessageCurrency(choicesOf(round));
  const photo = useExpiredPhoto();
  const [initial] = useState(() => toInitial(round)); // el editor solo la lee al montarse
  // En el teléfono son dos pasos (Revisar, Confirmar) sobre el mismo editor: girar la pantalla no pierde nada
  const compact = usePhone();
  const [footer, setFooter] = useState(null); // nodo del pie fijo del teléfono
  const [moved, setMoved] = useState(false); // ya se cambió de paso: el foco va al título del nuevo
  const [stale, setStale] = useState(false); // se cambió algo después de la vista previa
  const [changed, setChanged] = useState(false); // salir perdería cambios
  const [leaving, setLeaving] = useState(null); // teléfono: la pregunta antes de salir
  const [reason, setReason] = useState(''); // en el teléfono se conserva al volver a Revisar
  const topRef = useRef(null);
  // Las rondas anteriores a la agenda no admiten apostadores asociados: se editan escribiendo nombre y teléfono
  const agenda = useAgenda(Boolean(round.fightDate));

  const step = preview ? 1 : 0;

  // En el teléfono, cada paso y cada aviso se ven desde arriba
  useEffect(() => {
    if (compact && moved) topRef.current?.scrollIntoView?.({ block: 'start' });
  }, [compact, moved, step]);
  useEffect(() => {
    if (compact && saveError) topRef.current?.scrollIntoView?.({ block: 'start' });
  }, [compact, saveError]);

  /** La ronda cambió después de un guardado sin respuesta: se traen los datos actuales y se avisa. */
  const showMaybeSaved = async () => {
    try {
      await onReload();
      refreshBank();
      onMaybeSaved(`${MAYBE_SAVED} Estos son los datos actuales de la ronda: revísalos antes de volver a cambiar algo.`);
    } catch {
      setSaveError({ kind: 'stale', message: `${MAYBE_SAVED} Recarga la ronda y revísala antes de volver a cambiar algo.` });
    }
  };
  const changedElsewhere = (data) => data.revision !== null && data.revision !== round.revision;

  const handlePreview = async (typed) => {
    setSaveError(null);
    const request = await messageCurrency.prepare(typed);
    if (!request) return;
    const data = await previewRoundEdit(round.id, request);
    if (unansweredRef.current && changedElsewhere(data)) return showMaybeSaved();
    setPreview({ request, data });
    setMoved(true);
    setStale(false);
    setTimeout(() => previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  };

  /** En computadora el motivo se va con la vista previa, como siempre. */
  const closePreview = () => {
    setPreview(null);
    if (!compact) setReason('');
  };

  /** Rehace la vista previa con otra moneda de mensaje; null = se canceló. */
  const refreshPreview = async (pending, notice = null) => {
    const request = await pending;
    if (!request) return;
    setChanged(true);
    setUpdating(true);
    setSaveError(null);
    try {
      const data = await previewRoundEdit(round.id, request);
      if (unansweredRef.current && changedElsewhere(data)) {
        await showMaybeSaved();
        return;
      }
      setPreview({ request, data });
      // Si lo que cambió es esta misma ronda, volver a confirmar no serviría: hay que recargarla
      setSaveError(changedElsewhere(data) ? { kind: 'stale', message: STALE_MESSAGE } : notice);
    } catch (error) {
      if (notice) closePreview(); // los textos que se ven ya no valen
      const problem = describeSaveError(error);
      setSaveError(notice ? { ...problem, message: `No se guardó nada, y no se pudieron traer los mensajes nuevos. ${problem.message}` } : problem);
    } finally {
      setUpdating(false);
    }
  };

  const handleConfirm = async ({ reason }) => {
    setConfirming(true);
    setSaveError(null);
    try {
      // Solo si va a salir algún mensaje: con la foto vencida se pide otra (subirla no cambia la revisión)
      if (preview.data.messages.resend.length > 0 && !(await photo.ask(round))) return;
      // expectedRevision = la revisión con la que se cargó esta pantalla: si otra pestaña editó antes, el servidor responde 409
      const result = await updateRound(round.id, { ...preview.request, previewToken: preview.data.previewToken, expectedRevision: round.revision, reason });
      clearStashedRound(round.id);
      refreshBank();

      const label = `#${shortId(round.id)}`;
      const resent = result.messages.resend.length;
      const detail = resent > 0 ? `Se reenviaron ${plural(result.queued, 'mensaje', 'mensajes')} de corrección.` : 'No hizo falta reenviar mensajes.';
      push({ title: `Ronda ${label} editada`, body: detail });
      navigate(
        { pathname: '/', search: `?region=${result.round.region ?? preview.request.region}`, hash: '#historial' },
        { replace: true, state: { flash: { severity: 'success', message: `Ronda ${label} editada (revisión ${result.round.revision ?? '—'}). ${detail}` } } },
      );
    } catch (error) {
      const code = getErrorCode(error);
      const status = getErrorStatus(error);
      if (hasNoResponse(error) || status === 408 || status >= 500) unansweredRef.current = true;
      if (code === 'PREVIEW_CHANGED') await refreshPreview(preview.request, { kind: 'error', message: PREVIEW_CHANGED });
      else if (code === 'REVISION_MISMATCH' && unansweredRef.current) await showMaybeSaved();
      else setSaveError(describeSaveError(error));
    } finally {
      setConfirming(false);
    }
  };

  const backToForm = () => {
    closePreview();
    setSaveError(null);
  };

  const chooseMessageCurrency = (person, currency) => refreshPreview(messageCurrency.choose(preview.request, person, currency));
  const editMessageRate = () => refreshPreview(messageCurrency.editRate(preview.request));

  const leave = () => navigate(historyOf(round.region));
  const handleClose = () => {
    if (!changed && !reason) return leave();
    setLeaving(
      unansweredRef.current
        ? 'El último intento quedó sin respuesta: puede que ya esté guardado. Revísalo en el historial antes de volver a cambiar algo.'
        : 'Si sales ahora, se pierde lo que cambiaste.',
    );
  };

  const handleReload = async () => {
    setReloading(true);
    try {
      await onReload();
    } catch (error) {
      setSaveError({ kind: 'error', message: getErrorMessage(error, 'No se pudo recargar la ronda.') });
      setReloading(false);
    }
  };

  const alertNode =
    saveError &&
    (saveError.kind === 'stale' ? (
      <Alert
        severity="warning"
        data-testid="revision-mismatch"
        action={
          <Button color="inherit" size="small" startIcon={<RefreshRounded />} onClick={handleReload} loading={reloading} sx={compact ? TOUCH : undefined}>
            Recargar ronda
          </Button>
        }
      >
        {saveError.message}
      </Alert>
    ) : saveError.kind === 'voided' || saveError.kind === 'missing' ? (
      <Alert
        severity="error"
        data-testid="round-voided"
        action={
          <Button component={RouterLink} to={historyOf(round.region)} color="inherit" size="small" sx={compact ? TOUCH : undefined}>
            Volver al historial
          </Button>
        }
      >
        {saveError.message}
      </Alert>
    ) : (
      <Alert severity="error">{saveError.message}</Alert>
    ));

  const phone = compact
    ? {
        step: preview ? 'send' : 'review',
        moved,
        stale,
        footer,
        alert: alertNode && <Box sx={{ mb: 2 }}>{alertNode}</Box>,
        submitLabel: 'Vista previa',
        staleText: 'Cambiaste la pelea: vuelve a ver la vista previa.',
        savedWinner: round.winner,
        send: (form, { openWinner }) => (
          <PhoneConfirmStep
            form={form}
            phone={{ moved, footer }}
            openWinner={openWinner}
            preview={preview}
            fightNumber={preview.request.fightNumber ?? round.fightNumber}
            confirming={confirming}
            updating={updating}
            alert={alertNode}
            reason={reason}
            onReason={setReason}
            onChooseCurrency={chooseMessageCurrency}
            onEditRate={editMessageRate}
            onConfirm={handleConfirm}
          />
        ),
      }
    : undefined;

  return (
    <Stack ref={topRef} spacing={compact ? 2 : 3} useFlexGap={compact} sx={compact ? PHONE_WORKSPACE : undefined}>
      {compact ? (
        <PhoneHeader
          titleId="edit-round-title"
          titleComponent="h1"
          title={titleOf(round, round.id)}
          subtitle={[REGIONS[round.region]?.label, `Creada ${formatDateTime(round.date)}`, round.editedAt && `Editada ${formatDateTime(round.editedAt)}`].filter(Boolean).join(' · ')}
          steps={PHONE_STEPS}
          step={phone.step}
          closeLabel="Volver al historial"
          disabled={confirming || updating}
          onBack={backToForm}
          onClose={handleClose}
          sx={PHONE_HEADER}
        />
      ) : (
        <Stepper activeStep={step} sx={{ px: { xs: 0, sm: 1 } }}>
          <Step completed={step > 0}>
            <StepLabel>Apuestas</StepLabel>
          </Step>
          <Step>
            <StepLabel>Vista previa y confirmación</StepLabel>
          </Step>
        </Stepper>
      )}

      {/* El aviso de guardado también se ve en el paso 1 (p. ej. al volver a editar tras un 409) */}
      {!compact && step === 0 && alertNode}

      {/* Las parejas de una ronda de antes las arma el editor: son una propuesta */}
      {step === 0 && round.operations.some((op) => op.pair == null) && (
        <Alert severity="info" variant="outlined">
          {UNPAIRED}
        </Alert>
      )}

      {/* El editor sigue montado (oculto) en el paso 2: al "Volver a editar" conserva todo lo escrito */}
      {/* overflow: clip recorta igual que hidden, pero deja que el pie del formulario se fije a la pantalla */}
      <GlassCard elevation={0} sx={compact ? PHONE_CARD : { p: { xs: 2, sm: 3 }, overflow: 'clip', display: step === 0 ? 'block' : 'none' }}>
        <RoundForm
          footerSx={{ bottom: 0, mx: { xs: -2, sm: -3 }, mb: { xs: -2, sm: -3 }, px: { xs: 2, sm: 3 } }}
          phone={phone}
          disabled={compact ? confirming || updating : undefined}
          region={region}
          onRegionChange={setRegionCode}
          initial={initial}
          agenda={agenda}
          title="Apuestas de la ronda"
          subtitle="Corrige la región, la moneda y el cambio, el color ganador o las apuestas (se agregan y quitan de a dos) y mira la vista previa antes de guardar."
          submitLabel="Vista previa"
          submitIcon={<VisibilityRounded />}
          describeError={(error) => describeSaveError(error).message}
          onSubmit={handlePreview}
          onChange={() => {
            setChanged(true);
            if (preview) setStale(true);
            backToForm();
          }}
        />
      </GlassCard>

      {!compact && preview && (
        <GlassCard ref={previewRef} elevation={0} sx={{ p: { xs: 2, sm: 3 }, scrollMarginTop: 16 }}>
          <EditPreviewPanel
            preview={preview.data}
            fightNumber={preview.request.fightNumber ?? round.fightNumber}
            region={region}
            reason={reason}
            onReason={setReason}
            confirming={confirming}
            updating={updating}
            messageCurrency={
              <MessageCurrencyPicker request={preview.request} disabled={confirming || updating} onChoose={chooseMessageCurrency} onEditRate={editMessageRate} />
            }
            alert={alertNode}
            onBack={backToForm}
            onConfirm={handleConfirm}
          />
        </GlassCard>
      )}
      {compact && <Box ref={setFooter} sx={PHONE_FOOTER} />}
      <ConfirmDialog
        open={Boolean(leaving)}
        title="¿Salir sin guardar los cambios?"
        confirmLabel="Salir"
        cancelLabel="Seguir editando"
        onConfirm={leave}
        onCancel={() => setLeaving(null)}
      >
        {leaving}
      </ConfirmDialog>
      <MessageCurrencyDialog question={messageCurrency.question} />
      <ExpiredPhotoDialog question={photo.question} />
    </Stack>
  );
}

/**
 * Pantalla "Editar ronda" (/rondas/:id/editar), en dos pasos:
 *   1. el mismo editor de "Nueva pelea", precargado con la ronda (región, moneda, cambio, ganador y todos los
 *      apostadores, con agregar y quitar) → "Vista previa" (POST …/edit/preview, no guarda nada);
 *   2. la vista previa (banco antes → después, a quién se reenvía WhatsApp y por qué) y la confirmación
 *      explícita → "Confirmar edición" (PUT con `expectedRevision`).
 * En el teléfono son los mismos dos pasos, «Revisar» y «Confirmar», con la cabecera y el pie fijos.
 */
export default function EditRoundPage({ id }) {
  const location = useLocation();
  const { status, round, version, message, unchecked, reload } = useEditableRound(id, location.state?.round);
  const [maybeSaved, setMaybeSaved] = useState(null); // queda aquí porque recargar vuelve a montar el editor
  const backRegion = round?.region ?? DEFAULT_REGION;
  const compact = usePhone();
  const editing = status === 'ready' && !round.voided;
  const ownHeader = compact && editing; // el editor del teléfono trae su cabecera
  const maybeSavedRef = useRef(null);
  useEffect(() => {
    if (compact && maybeSaved) maybeSavedRef.current?.scrollIntoView?.({ block: 'start' });
  }, [compact, maybeSaved]);

  return (
    <Stack spacing={3} sx={{ maxWidth: 1040, minWidth: 0 }}>
      {!ownHeader && <BackToHistory region={backRegion} touch={compact} />}

      {!ownHeader && (
        <Box component="header">
          <Typography variant="overline" sx={{ display: 'block', color: 'primary.main' }}>
            {REGIONS[round?.region]?.label ?? 'Ronda'}
          </Typography>
          <Typography variant="h4" component="h1">
            {titleOf(round, id)}
          </Typography>
          {round && (
            <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 1.25, flexWrap: 'wrap' }}>
              <Chip size="small" variant="outlined" label={`Moneda: ${currencyLabel(round)}`} />
              <Chip size="small" variant="outlined" label={`Creada ${formatDateTime(round.date)}`} />
              {round.editedAt && <Chip size="small" color="warning" variant="outlined" label={`Editada ${formatDateTime(round.editedAt)}`} />}
            </Stack>
          )}
        </Box>
      )}

      {status === 'loading' && (
        <GlassCard elevation={0} sx={{ p: 3 }}>
          <Skeleton width={220} height={32} />
          <Skeleton variant="rounded" height={120} sx={{ mt: 2, borderRadius: '20px' }} />
          <Skeleton variant="rounded" height={120} sx={{ mt: 1.5, borderRadius: '20px' }} />
        </GlassCard>
      )}

      {status === 'error' && <Alert severity="error">{message}</Alert>}

      {status === 'notfound' && (
        <Alert severity="warning" data-testid="round-notfound">
          No se encontró la ronda <strong>{id}</strong> en el historial. Puede que no exista o que se haya anulado hace tiempo.
        </Alert>
      )}

      {status === 'ready' && round.voided && (
        <Alert severity="warning" data-testid="round-voided">
          <strong>{VOIDED_MESSAGE}</strong> Una ronda anulada no se puede editar
          {round.voidedReason ? ` (motivo: «${round.voidedReason}»)` : ''}.
        </Alert>
      )}

      {unchecked && <Alert severity="warning">{UNCHECKED}</Alert>}

      {maybeSaved && (
        <Alert ref={maybeSavedRef} severity="warning" data-testid="maybe-saved">
          {maybeSaved}
        </Alert>
      )}

      {editing && <EditorWorkspace key={version} round={round} onReload={reload} onMaybeSaved={setMaybeSaved} />}
    </Stack>
  );
}
