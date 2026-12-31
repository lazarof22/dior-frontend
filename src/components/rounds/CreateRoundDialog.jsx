import { useCallback, useEffect, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Step from '@mui/material/Step';
import StepLabel from '@mui/material/StepLabel';
import Stepper from '@mui/material/Stepper';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import CreateRoundPanel from './CreateRoundPanel';
import PhoneDone from './PhoneDone';
import PhoneHeader from './PhoneHeader';
import PhoneSendStep from './PhoneSendStep';
import { isBlank } from './roundRows';
import usePhotoPair from './usePhotoPair';
import { MessageCurrencyDialog, MessageCurrencyPicker } from './MessageCurrency';
import ResultsPreview from './ResultsPreview';
import { distributeRound, newIdempotencyKey, previewRound } from '@/api/rounds.api';
import { getErrorCode, getErrorMessage, getErrorStatus, hasNoResponse } from '@/api/axiosClient';
import useMessageCurrency from '@/hooks/useMessageCurrency';
import { abandonAttempt, beginAttempt, clearDraft, mayBeSaved, readDraft } from '@/utils/fightDraft';
import { formatMoney } from '@/utils/format';

const NO_RESPONSE =
  'No se recibió respuesta del servidor. Revisa tu conexión a internet. Si la ronda ya se había creado, no pasa nada: ' +
  'pulsa «Distribuir» otra vez y se reconocerá el reintento (no se duplica la ronda ni se repiten los mensajes de WhatsApp).';
const UNANSWERED = {
  message: 'No llegó respuesta del servidor. Revisa tu conexión y toca «Reintentar»: si ya se había guardado, no se repite ni se manda dos veces.',
  hint: 'Sin respuesta. No se perdió nada.',
};
const PREVIEW_CHANGED =
  'No se guardó nada: mientras revisabas se guardó otro cambio y los mensajes ya no eran los que viste. Aquí están los nuevos; revísalos y pulsa «Distribuir» otra vez.';
const VOIDED_BEFORE = 'La pelea del intento anterior se guardó y después se anuló. Para guardar esta, pulsa «Distribuir» otra vez.';
const OTHER_FIGHT = 'Esta pelea todavía no se guardó. Revisa los mensajes y pulsa «Distribuir».';

/** En qué paso del teléfono se abre: con apuestas o líneas ya cargadas, en Revisar. */
const draftStep = (draft) => (draft && (draft.rows.some((row) => !isBlank(row)) || draft.issues.length > 0) ? 'review' : 'list');

/** true si la pelea guardada tiene el mismo ganador y las mismas apuestas que el cálculo. */
function sameFight(round, calculation) {
  const content = ({ winner, currency, operations }) => JSON.stringify([winner, currency, operations.map((op) => [op.bettorId, op.side, op.amount])]);
  return content(round) === content(calculation);
}

/** "Koki, Mario, Bao, Yuli y 3 más". */
function whoBets({ operations }) {
  const names = [...new Set(operations.map((op) => op.name))];
  return names.length > 4 ? `${names.slice(0, 4).join(', ')} y ${names.length - 4} más` : names.join(', ');
}

/** Cómo terminó un envío del que ya se había salido: `saved` = true, false o null (no se sabe). */
function lateAnswer(saved, fight) {
  const label = `La pelea que quedó enviándose${saved && fight.fightNumber ? ` (Pelea ${fight.fightNumber})` : ''}`;
  if (saved) return { saved, message: `${label} se guardó.` };
  if (saved === false) return { saved, message: `${label} no se guardó (${whoBets(fight)}). Cárgala de nuevo.` };
  return { saved, message: `No sabemos si la pelea que quedó enviándose se guardó (${whoBets(fight)}). Búscala en el historial antes de cargarla de nuevo.` };
}

/** El reintento encontró una pelea ya guardada que puede no ser la de la pantalla: decide el operador. */
function AlreadySaved({ round, onSame, onOther, touch = false }) {
  const label = round.fightNumber ? `Pelea ${round.fightNumber}` : 'pelea';
  return (
    <Alert severity="warning" data-testid="already-saved" sx={{ mt: 2 }}>
      El intento que quedó sin respuesta sí se había guardado: <strong>{label}</strong> de {whoBets(round)}, {formatMoney(round.totalBet, round.currency)} apostados.
      Lo que ves en pantalla no se guardó: si cambiaste algo después de ese intento, corrígelo editando la pelea guardada. ¿Es la misma pelea?
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1.5 }}>
        <Button size="small" variant="contained" onClick={onSame} sx={touch ? { minHeight: 44 } : undefined}>
          Es la misma
        </Button>
        <Button size="small" variant="outlined" color="inherit" onClick={onOther} sx={touch ? { minHeight: 44 } : undefined}>
          Es otra pelea
        </Button>
      </Box>
    </Alert>
  );
}

/**
 * Diálogo "Nueva pelea": paso 1 = CreateRoundPanel (lista pegada, formulario y cálculo),
 * paso 2 = ResultsPreview (previsualización + mensajes de WhatsApp + foto + Distribuir).
 * En el teléfono son tres pasos (Lista, Revisar, Enviar) sobre lo mismo, y al distribuir la confirmación queda a la
 * vista hasta que el operador sale de ella, aunque el padre ya lo haya cerrado.
 * Con algo cargado, cerrar pregunta antes de descartarlo.
 *
 * Si se sale con un envío en camino, `onLateAnswer({ saved, message })` dice después cómo terminó
 * (`saved` = true, false o null si no se sabe).
 * Al distribuir con éxito llama a `onDistributed({ response, calculation, confirmed })`
 * (`confirmed`: ya se le confirmó al operador en pantalla);
 * el padre cierra el diálogo y refresca banco e historial.
 */
export default function CreateRoundDialog({ open, onClose, region, onDistributed, onLateAnswer }) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));

  const [result, setResult] = useState(null); // { calculation, fightNumber, messages, request }
  const [distributing, setDistributing] = useState(false);
  const [updating, setUpdating] = useState(false); // rehaciendo los textos con otra moneda
  const [error, setError] = useState(null);
  const [alreadySaved, setAlreadySaved] = useState(null); // { response, attempt }: reintento que quizá no guardó lo que se ve
  const [confirmingClose, setConfirmingClose] = useState(false);
  const [retry, setRetry] = useState(null); // teléfono: { message, hint } si el último envío quedó sin saberse si se guardó
  const photos = usePhotoPair(); // fuera de la vista previa: en el teléfono no se pierden al volver a Revisar
  const [step, setStep] = useState(null); // teléfono: 'list' | 'review' | 'send'
  const [moved, setMoved] = useState(false); // ya se cambió de paso: el foco va al título del nuevo
  const [stale, setStale] = useState(false); // se cambió algo después de calcular
  const [done, setDone] = useState(null); // teléfono: la pelea distribuida, hasta salir de la confirmación
  const [again, setAgain] = useState(false); // «Cargar otra pelea»: sigue abierto aunque quien lo abrió ya lo cerró
  const [footer, setFooter] = useState(null); // nodo del pie fijo del teléfono
  const contentRef = useRef(null);
  const messageCurrency = useMessageCurrency();
  const resultsRef = useRef(null);
  const loadedRef = useRef(false); // hay algo en el formulario que se perdería
  const sessionRef = useRef(0); // cambia al cerrar: lo que llegue de una apertura anterior se ignora
  const sendingRef = useRef(false); // un doble clic no manda dos pedidos

  const handleLoaded = useCallback((loaded) => {
    loadedRef.current = loaded;
  }, []);

  const dialogOpen = again || (done ? !done.left : open);
  if (fullScreen && dialogOpen && step === null) setStep(result ? 'send' : draftStep(readDraft(region.code)));
  const phoneStep = step === 'send' && !result ? 'review' : step;

  const goTo = (next) => {
    setStep(next);
    setMoved(true);
    // En computadora el paso solo se anota: moverse sería perder de vista lo que se está editando
    if (fullScreen && contentRef.current) contentRef.current.scrollTop = 0;
  };
  /** El cálculo dejó de valer. En computadora las fotos se van con la vista previa, como siempre. */
  const dropResult = () => {
    setResult(null);
    if (!fullScreen) photos.reset();
  };

  /** Sale de la confirmación del teléfono. */
  const closeDone = () => {
    setDone((state) => ({ ...state, left: true }));
    setAgain(false);
    onClose();
  };
  const startAnother = () => {
    setDone(null);
    setAgain(true);
    loadedRef.current = false;
    resetState();
    goTo('list');
  };

  const handleClose = () => {
    if (distributing) return;
    if (done) closeDone();
    else if (loadedRef.current) setConfirmingClose(true);
    else {
      setAgain(false);
      onClose();
    }
  };
  const handleDiscard = () => {
    abandonAttempt();
    clearDraft(region.code);
    setConfirmingClose(false);
    setAgain(false);
    onClose();
  };

  const showResults = () => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const handleCalculated = (next, list) => {
    if (result) showResults(); // recalcular sin cambios: la lista ya está desplegada
    setResult({ ...next, roosters: list?.roosters ?? null });
    setError(null);
    setRetry(null);
    setStale(false);
    goTo('send');
  };

  /** Vuelve a pedir los textos con lo elegido; null = se canceló. `notice` queda a la vista con los nuevos. */
  const refreshMessages = async (pending, notice = null) => {
    const session = sessionRef.current;
    const request = await pending;
    if (!request || session !== sessionRef.current) return;
    setUpdating(true);
    setError(null);
    setRetry(null);
    try {
      const next = { ...(await previewRound(request)), request };
      if (session !== sessionRef.current) return;
      setResult((current) => ({ ...next, roosters: current?.roosters ?? null }));
      setError(notice);
    } catch (e) {
      if (session !== sessionRef.current) return;
      const message = getErrorMessage(e, 'No se pudieron actualizar los mensajes. Inténtalo de nuevo.');
      // Los textos que se ven ya no valen: hay que volver a calcular
      if (notice) {
        dropResult();
        setStep('review');
      }
      setError(notice ? `No se guardó la pelea, y no se pudieron traer los mensajes nuevos: vuelve a calcular. ${message}` : message);
    } finally {
      if (session === sessionRef.current) setUpdating(false);
    }
  };

  /** La pelea quedó guardada: no hay nada que recuperar, y la próxima lleva otra clave. */
  const finish = async (response, attempt) => {
    attempt.end();
    clearDraft(region.code);
    if (fullScreen) {
      setAlreadySaved(null);
      // En un reintento manda lo que quedó guardado
      const calculation = response.replayed ? response.round : result.calculation;
      setDone({ response, calculation, fightNumber: response.round.fightNumber ?? result.fightNumber, roosters: result.roosters });
    }
    await onDistributed?.({ response, calculation: result.calculation, confirmed: fullScreen });
  };

  const handleDistribute = async (photo) => {
    if (!result || done || sendingRef.current) return;
    sendingRef.current = true;
    const session = sessionRef.current;
    setDistributing(true);
    setError(null);
    setRetry(null);
    const attempt = beginAttempt(JSON.stringify([result.request, photo?.name, photo?.size, photo?.lastModified]), newIdempotencyKey);

    try {
      const response = await distributeRound({ ...result.request, previewToken: result.previewToken, photo, idempotencyKey: attempt.key });
      // Se salió con el envío en camino: no se toca lo que se esté cargando ahora. La clave queda anotada, así que
      // volver a distribuir encuentra esta pelea en vez de repetirla.
      const same = !response.replayed || sameFight(response.round, result.calculation);
      if (session !== sessionRef.current) {
        onLateAnswer?.(same ? lateAnswer(true, response.round) : lateAnswer(false, result.calculation));
        return;
      }
      // Ya estaba guardada: solo es la de la pantalla si se había mandado esto mismo y el contenido coincide
      if (response.replayed && !(attempt.repeated && same)) setAlreadySaved({ response, attempt });
      else await finish(response, attempt);
    } catch (e) {
      // Un rechazo (4xx) dice que ESTE envío no se guardó. Sin respuesta, con el tiempo agotado (también 408) o un 5xx
      // no se sabe, y la clave se conserva pase lo que pase hasta averiguarlo.
      const status = getErrorStatus(e);
      const code = getErrorCode(e);
      if (code === 'ROUND_VOIDED') attempt.end();
      const refused = status >= 400 && status < 500 && status !== 408;
      if (refused && code !== 'ROUND_VOIDED') attempt.rejected();
      if (session !== sessionRef.current) {
        onLateAnswer?.(lateAnswer(refused ? false : null, result.calculation));
        return;
      }
      const message = getErrorMessage(e, 'No se pudo distribuir la ronda. Inténtalo de nuevo.');
      if (hasNoResponse(e) || status === 408) setRetry(UNANSWERED);
      else if (status >= 500) setRetry({ message: `${message} Toca «Reintentar»: no se duplica la pelea ni se repiten los mensajes.`, hint: 'El servidor falló. No se perdió nada.' });
      if (code === 'ROUND_VOIDED') setError(VOIDED_BEFORE);
      else if (code === 'PREVIEW_CHANGED') refreshMessages(result.request, PREVIEW_CHANGED); // sin esperarla: se puede cerrar
      else if (hasNoResponse(e) || status === 408) setError(NO_RESPONSE);
      else if (status >= 500) setError(`${message} Puedes volver a pulsar «Distribuir»: reintentar no duplica la ronda.`);
      else setError(message);
    } finally {
      sendingRef.current = false;
      if (session === sessionRef.current) setDistributing(false);
    }
  };

  const handleOtherFight = () => {
    alreadySaved.attempt.end();
    setAlreadySaved(null);
    refreshMessages(result.request, OTHER_FIGHT); // la que ya se guardó cambia el número y los saldos de esta
  };

  // Salir de la página cuenta como cerrar
  useEffect(
    () => () => {
      sessionRef.current += 1;
    },
    [],
  );

  // Con un envío sin respuesta, cerrar la pestaña perdería la clave que impide guardar la pelea dos veces
  useEffect(() => {
    if (!dialogOpen) return undefined;
    const warn = (event) => mayBeSaved() && event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dialogOpen]);

  /** Sin cálculo ni fotos: como recién abierto. */
  const resetState = () => {
    setResult(null);
    setError(null);
    setRetry(null);
    setStale(false);
    setAlreadySaved(null);
    photos.reset();
    messageCurrency.reset();
  };

  // Al terminar la animación de cierre, el diálogo vuelve a su estado inicial (formulario limpio)
  const resetAfterClose = () => {
    sessionRef.current += 1;
    resetState();
    setDistributing(false);
    setUpdating(false);
    setStep(null);
    setMoved(false);
    setDone(null);
  };

  const busy = distributing || updating || Boolean(alreadySaved);
  const notice = alreadySaved && <AlreadySaved touch={fullScreen} round={alreadySaved.response.round} onSame={() => finish(alreadySaved.response, alreadySaved.attempt)} onOther={handleOtherFight} />;
  const chooseMessageCurrency = (person, currency) => refreshMessages(messageCurrency.choose(result.request, person, currency));
  const editMessageRate = () => refreshMessages(messageCurrency.editRate(result.request));
  const errorAlert = !result && error && (
    <Alert severity="error" data-testid="distribute-error" sx={fullScreen ? { mb: 2 } : { mt: 2 }}>
      {error}
    </Alert>
  );

  const phone = fullScreen
    ? {
        step: phoneStep,
        go: goTo,
        moved,
        stale,
        footer,
        alert: errorAlert,
        send: (form, { openWinner }) => (
          <PhoneSendStep
            form={form}
            phone={{ moved, footer }}
            openWinner={openWinner}
            result={result}
            pair={photos}
            distributing={distributing}
            updating={updating}
            error={error}
            retry={retry}
            notice={notice}
            onChooseCurrency={chooseMessageCurrency}
            onEditRate={editMessageRate}
            onDistribute={handleDistribute}
          />
        ),
      }
    : undefined;

  return (
    <Dialog
      open={dialogOpen}
      onClose={handleClose}
      fullScreen={fullScreen}
      fullWidth
      maxWidth="md"
      scroll="paper"
      aria-labelledby="create-round-title"
      slotProps={{ transition: { onExited: resetAfterClose } }}
    >
      {fullScreen ? (
        <PhoneHeader
          titleId="create-round-title"
          title={done ? 'Pelea distribuida' : 'Nueva pelea'}
          subtitle={[region.label, !done && result?.fightNumber && `Pelea ${result.fightNumber}`].filter(Boolean).join(' · ')}
          step={done ? null : phoneStep}
          disabled={distributing}
          onBack={() => goTo(phoneStep === 'send' ? 'review' : 'list')}
          onClose={handleClose}
        />
      ) : (
        <>
          <DialogTitle component="div" sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, pb: 1 }}>
            <Box>
              <Typography variant="overline" sx={{ display: 'block', color: 'primary.main' }}>
                {region.label}
              </Typography>
              <Typography id="create-round-title" variant="h5" component="h2">
                {done ? 'Pelea distribuida' : 'Nueva pelea'}
              </Typography>
            </Box>
            <IconButton aria-label="Cerrar" onClick={handleClose} disabled={distributing} edge="end">
              <CloseRounded />
            </IconButton>
          </DialogTitle>

          <Stepper activeStep={done ? 2 : result ? 1 : 0} sx={{ px: 3, pb: 1.5 }}>
            <Step>
              <StepLabel>Apuestas</StepLabel>
            </Step>
            <Step>
              <StepLabel>Resultados y distribución</StepLabel>
            </Step>
          </Stepper>
        </>
      )}

      <DialogContent ref={contentRef} sx={fullScreen ? { px: 2, pb: 3, overflowX: 'hidden', '&.MuiDialogContent-root': { pt: 2 } } : { pt: 2 }}>
        {done ? (
          <PhoneDone done={done} region={region} footer={footer} onAgain={startAnother} onLeave={closeDone} />
        ) : (
          <CreateRoundPanel
            region={region}
            phone={phone}
            disabled={busy}
            prepare={messageCurrency.prepare}
            onCalculated={handleCalculated}
            onLoaded={handleLoaded}
            onStartOver={() => {
              photos.reset();
              setStale(false);
              goTo('list');
            }}
            onChange={() => {
              // Si editan el formulario, el cálculo anterior queda obsoleto
              if (result) dropResult();
              if (step === 'send') {
                setStale(Boolean(result));
                goTo('review');
              }
              setAlreadySaved(null);
              setError(null);
              setRetry(null);
            }}
          />
        )}
        {!fullScreen && errorAlert}

        {/* Ya distribuida no se vuelve a ofrecer, aunque se gire el teléfono: saldría como otra pelea */}
        {!fullScreen && !done && (
          <>
            {/* onEntered: mientras se despliega, el navegador descarta el desplazamiento */}
            <Collapse in={Boolean(result)} timeout={400} unmountOnExit onEntered={showResults}>
              <Box ref={resultsRef} sx={{ pt: 5.5, scrollMarginTop: '-20px' }}>
                {result && (
                  <ResultsPreview
                    calculation={result.calculation}
                    pair={photos}
                    fightNumber={result.fightNumber}
                    fightNumberTaken={result.fightNumberTaken}
                    messages={result.messages}
                    region={region}
                    distributing={distributing}
                    error={error}
                    notice={notice}
                    updating={updating}
                    messageCurrency={
                      <MessageCurrencyPicker
                        request={result.request}
                        disabled={distributing || updating || Boolean(alreadySaved)}
                        onChoose={chooseMessageCurrency}
                        onEditRate={editMessageRate}
                      />
                    }
                    onDistribute={handleDistribute}
                  />
                )}
              </Box>
            </Collapse>
          </>
        )}
      </DialogContent>
      {/* La confirmación del teléfono sigue usando el pie aunque se gire la pantalla */}
      {(fullScreen || done) && <Box ref={setFooter} sx={{ flexShrink: 0 }} />}
      <MessageCurrencyDialog question={messageCurrency.question} />
      <ConfirmDialog
        open={confirmingClose}
        title="¿Cerrar y descartar la pelea?"
        confirmLabel="Descartar"
        cancelLabel="Seguir cargando"
        onConfirm={handleDiscard}
        onCancel={() => setConfirmingClose(false)}
      >
        {mayBeSaved()
          ? 'El último envío quedó sin respuesta: puede que ya esté guardada. Búscala en el historial antes de cargarla de nuevo.'
          : 'Todavía no se guardó: si cierras, se pierde lo que cargaste.'}
      </ConfirmDialog>
    </Dialog>
  );
}
