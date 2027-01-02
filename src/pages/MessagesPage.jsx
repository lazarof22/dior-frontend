import { useCallback, useEffect, useRef, useState } from 'react';
import { useBlocker, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import IconButton from '@mui/material/IconButton';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { alpha, useTheme } from '@mui/material/styles';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import SaveRounded from '@mui/icons-material/SaveRounded';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import GlassCard from '@/components/common/GlassCard';
import MessageCard from '@/components/messages/MessageCard';
import MessageEditor from '@/components/messages/MessageEditor';
import SampleBubble from '@/components/messages/SampleBubble';
import { MESSAGES } from '@/components/messages/messageKinds';
import { getErrorMessage, getErrorStatus } from '@/api/axiosClient';
import { getMessageTemplates, saveMessageTemplates } from '@/api/messageTemplates.api';
import usePhone from '@/hooks/usePhone';
import useTemplatePreview from '@/hooks/useTemplatePreview';
import useVisibleViewport from '@/hooks/useVisibleViewport';
import { colors } from '@/theme/palette';
import { REGIONS } from '@/utils/regions';
import { inWords } from '@/utils/templateTokens';

/** El parámetro de la dirección que dice qué mensaje se edita: así «atrás» vuelve a la entrada. */
const PARAM = 'texto';
const REGION_TABS = [REGIONS.CUBA, REGIONS.RD];
/** Parte de lo visible que puede ocupar la burbuja fija del teléfono; con poco alto (teclado abierto), menos. */
const BUBBLE_SHARE = 0.38;
const SHORT_BUBBLE_SHARE = 0.3;
const SHORT_HEIGHT = 500;

const messageOf = (search, fallback) => {
  const id = new URLSearchParams(search).get(PARAM);
  return MESSAGES.some((message) => message.id === id) ? id : fallback;
};
const pick = (texts, parts) => Object.fromEntries(parts.map((part) => [part.key, texts[part.key]]));
const differ = (a, b) => Object.keys(a).some((name) => a[name] !== b[name]);

/** El motivo de un rechazo al guardar: el servidor lo escribe para el operador. */
const saveProblem = (error) =>
  (getErrorStatus(error) === 400 && error.response.data?.error?.message) || getErrorMessage(error, 'No se pudieron guardar los textos. Inténtalo de nuevo.');

function RetryAlert({ severity = 'warning', onRetry, children }) {
  return (
    <Alert
      severity={severity}
      variant="outlined"
      action={
        <Button color="inherit" onClick={onRetry} sx={{ minHeight: 44 }}>
          Reintentar
        </Button>
      }
    >
      {children}
    </Alert>
  );
}

/** La burbuja del mensaje que se edita, con lo que hay escrito. */
function EditedBubble({ message, preview, sx }) {
  const wrong = message.parts.find((part) => preview.errors[part.key]);
  const which = message.parts.length > 1 && wrong ? `«${wrong.title}»` : 'lo marcado';
  return (
    <Box component="section" aria-label="Así se verá" sx={{ minWidth: 0, position: 'sticky', top: 0 }}>
      {preview.failed ? (
        <RetryAlert onRetry={preview.retry}>No se pudo actualizar el ejemplo.</RetryAlert>
      ) : (
        <SampleBubble caption={preview.captions[message.id]} fallback={wrong ? `Corrige ${which} para ver cómo queda.` : undefined} sx={sx} />
      )}
    </Box>
  );
}

/** Lo que se hizo o falta hacer y «Guardar», el único botón de color. */
function SaveBar({ dirty, saved, saving, error, onSave }) {
  return (
    <>
      {error && (
        <Alert severity="error" sx={{ mb: 1, maxHeight: 120, overflowY: 'auto' }}>
          {error}
        </Alert>
      )}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Typography variant="body2" role="status" sx={{ flex: 1, minWidth: 0, lineHeight: 1.3, color: saved ? colors.mintText : dirty ? 'warning.main' : 'text.secondary' }}>
          {saved ? 'Cambios guardados. Se usan en las peleas nuevas.' : dirty ? 'Tienes cambios sin guardar.' : ''}
        </Typography>
        <Button
          variant="contained"
          size="large"
          startIcon={<SaveRounded />}
          loading={saving}
          loadingPosition="start"
          disabled={!dirty}
          onClick={onSave}
          sx={{ minHeight: 48, minWidth: 140, flexShrink: 0 }}
        >
          Guardar
        </Button>
      </Box>
    </>
  );
}

/**
 * El editor a pantalla completa (teléfono y pantallas medianas): volver y título arriba, la burbuja siempre a la
 * vista, el texto en el medio y «Guardar» abajo. Ocupa lo que se ve de verdad, también con el teclado abierto.
 */
function FullScreenEditor({ message, regionLabel, preview, onClose, footer, children }) {
  const viewport = useVisibleViewport();
  const short = Boolean(viewport) && viewport.height < SHORT_HEIGHT;
  const share = short ? SHORT_BUBBLE_SHARE : BUBBLE_SHARE;
  const height = viewport?.height;

  // Al abrirse el teclado la pantalla se achica: el texto que se escribe no debe quedar fuera
  useEffect(() => {
    if (document.activeElement?.tagName === 'TEXTAREA') document.activeElement.scrollIntoView?.({ block: 'nearest' });
  }, [height]);
  return (
    <Dialog
      open
      fullScreen
      onClose={onClose}
      aria-labelledby="message-title message-region"
      slotProps={{
        paper: {
          style: viewport ? { position: 'fixed', top: viewport.top, left: 0, height: viewport.height } : { height: '100dvh' },
          sx: { display: 'flex', flexDirection: 'column', overflow: 'hidden', backgroundImage: 'none', backgroundColor: '#0B151B' },
        },
      }}
    >
      <Box sx={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 0.5, px: 1, py: short ? 0.25 : 0.75 }}>
        <IconButton aria-label="Volver" onClick={onClose} sx={{ width: 44, height: 44 }}>
          <ArrowBackRounded />
        </IconButton>
        <Box sx={{ minWidth: 0, ...(short && { display: 'flex', alignItems: 'baseline', gap: 1 }) }}>
          <Typography id="message-title" component="h2" sx={{ fontSize: '1.1875rem', fontWeight: 700, lineHeight: 1.2 }}>
            {message.title}
          </Typography>
          <Typography id="message-region" variant="body2" noWrap sx={{ color: 'text.secondary' }}>
            {regionLabel}
          </Typography>
        </Box>
      </Box>
      <Box
        data-testid="pinned-bubble"
        style={{ maxHeight: viewport ? Math.round(viewport.height * share) : `${share * 100}dvh` }}
        sx={{ flexShrink: 0, overflowY: 'auto', width: '100%', maxWidth: 720, alignSelf: 'center', px: 1.5, pb: 1 }}
      >
        <EditedBubble message={message} preview={preview} />
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', borderTop: `1px solid ${alpha('#FFFFFF', 0.12)}` }}>
        <Box sx={{ maxWidth: 720, mx: 'auto', px: 1.5, py: 1.5 }}>{children}</Box>
      </Box>
      <Box
        sx={{
          flexShrink: 0,
          px: 1.5,
          pt: short ? 0.75 : 1.25,
          pb: short ? 0.75 : 'max(12px, env(safe-area-inset-bottom))',
          backgroundColor: '#0E1A20',
          borderTop: `1px solid ${alpha(colors.mint, 0.22)}`,
        }}
      >
        <Box sx={{ maxWidth: 720, mx: 'auto' }}>{footer}</Box>
      </Box>
    </Dialog>
  );
}

/**
 * Pantalla «Mensajes» (/mensajes): primero los tres mensajes de cada región tal como llegan; «Cambiar» abre uno
 * (en el teléfono a pantalla completa; en computadora, al lado). Nada se guarda hasta tocar «Guardar» y salir con
 * cambios pregunta antes.
 */
export default function MessagesPage() {
  const theme = useTheme();
  const phone = usePhone();
  const wide = useMediaQuery(theme.breakpoints.up('lg'), { noSsr: true }) && !phone;
  const navigate = useNavigate();
  const location = useLocation();
  const [, setSearchParams] = useSearchParams();

  const [data, setData] = useState(null); // { templates, defaults, fields, maxLength, lineMaxLength }
  const [loadError, setLoadError] = useState(null);
  const [region, setRegion] = useState(REGIONS.CUBA.code);
  const [draft, setDraft] = useState(null); // { id: 'región:mensaje', parts } de lo que se está escribiendo
  const [undo, setUndo] = useState(null); // lo que había antes de «Volver al original»
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [nextRegion, setNextRegion] = useState(null); // pestaña pedida con cambios sin guardar
  const panelRef = useRef(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setData(await getMessageTemplates());
    } catch (error) {
      setLoadError(getErrorMessage(error, 'No se pudieron cargar los textos.'));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const fallback = wide ? MESSAGES[0].id : null; // en computadora siempre hay uno al lado
  const openId = messageOf(location.search, fallback);
  const message = data ? MESSAGES.find((item) => item.id === openId) : null;
  const editing = `${region}:${openId}`;
  const stored = data?.templates[region];
  const original = message ? pick(stored, message.parts) : null;
  const parts = message ? (draft?.id === editing ? draft.parts : original) : null;
  const dirty = Boolean(message) && differ(parts, original);

  const samples = useTemplatePreview(region, stored ?? null); // las tarjetas: lo guardado
  const preview = useTemplatePreview(region, message ? { ...stored, ...parts } : null); // el editor: lo escrito

  // Otro mensaje u otra región: nada de lo anterior se arrastra
  useEffect(() => {
    setUndo(null);
    setSaved(false);
    setSaveError(null);
    panelRef.current?.scrollTo?.({ top: 0 });
  }, [editing]);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && (currentLocation.pathname !== nextLocation.pathname || messageOf(currentLocation.search, fallback) !== messageOf(nextLocation.search, fallback)),
  );
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const write = (next) => {
    setDraft({ id: editing, parts: next });
    setSaved(false);
    setSaveError(null);
  };
  const change = (name, text) => {
    write({ ...parts, [name]: text });
    setUndo(null);
  };
  const originals = message ? pick(data.defaults[region], message.parts) : null;
  const revert = () => {
    setUndo(parts);
    write(originals);
  };
  const undoRevert = () => {
    write(undo);
    setUndo(null);
  };

  const openMessage = (id) => {
    if (id !== openId) setSearchParams({ [PARAM]: id }, { replace: wide, state: { fromOverview: true } });
  };
  const close = () => (location.state?.fromOverview ? navigate(-1) : setSearchParams({}, { replace: true }));

  const handleRegion = (_, code) => (dirty ? setNextRegion(code) : setRegion(code));
  const leaving = blocker.state === 'blocked';
  const discard = () => {
    setDraft(null);
    setUndo(null);
    if (leaving) blocker.proceed();
    else setRegion(nextRegion);
    setNextRegion(null);
  };
  const keep = () => {
    if (leaving) blocker.reset();
    setNextRegion(null);
  };

  /** Manda los cinco textos de la región: los de este mensaje como están escritos y los demás como se guardaron. */
  const save = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const next = await saveMessageTemplates(region, { ...stored, ...parts });
      setData((current) => ({ ...current, templates: { ...current.templates, [region]: next } }));
      setDraft(null);
      setUndo(null);
      setSaved(true);
    } catch (error) {
      setSaveError(inWords(saveProblem(error), data.fields));
      preview.retry(); // deja cada error junto a su parte
    } finally {
      setSaving(false);
    }
  };

  const cards = data && (
    <Stack spacing={1.5} sx={{ minWidth: 0 }}>
      <Tabs value={region} onChange={handleRegion} variant="fullWidth" aria-label="Región">
        {REGION_TABS.map((item) => (
          <Tab key={item.code} value={item.code} label={item.label} disabled={saving} sx={{ minWidth: 0, minHeight: 48, px: 0.5, lineHeight: 1.2 }} />
        ))}
      </Tabs>
      {samples.failed && <RetryAlert onRetry={samples.retry}>No se pudieron cargar los ejemplos.</RetryAlert>}
      {MESSAGES.map((item) => (
        <MessageCard
          key={item.id}
          message={item}
          caption={samples.captions[item.id]}
          failed={samples.failed}
          selected={wide ? item.id === openId : undefined}
          disabled={saving}
          onEdit={() => openMessage(item.id)}
        />
      ))}
    </Stack>
  );
  const editor = message && (
    <MessageEditor
      key={editing}
      message={message}
      texts={parts}
      fields={data.fields}
      errors={preview.errors}
      maxLength={data.maxLength}
      lineMaxLength={data.lineMaxLength}
      wide={wide}
      saving={saving}
      canRevert={differ(parts, originals)}
      canUndo={Boolean(undo)}
      onChange={change}
      onRevert={revert}
      onUndo={undoRevert}
    />
  );
  const saveBar = <SaveBar dirty={dirty} saved={saved} saving={saving} error={saveError} onSave={save} />;

  return (
    <Stack spacing={2} sx={{ minWidth: 0, maxWidth: wide ? 1200 : 720 }}>
      <Box component="header">
        <Typography variant="h4" component="h1">
          Mensajes
        </Typography>
        <Typography variant="body2" sx={{ mt: 0.5, color: 'text.secondary' }}>
          Así llegan por WhatsApp después de cada pelea. Los cambios valen para las peleas nuevas.
        </Typography>
      </Box>

      {loadError && (
        <RetryAlert severity="error" onRetry={load}>
          {loadError}
        </RetryAlert>
      )}
      {!data && !loadError && <Skeleton variant="rounded" height={360} sx={{ borderRadius: '24px' }} />}

      {data && !wide && cards}
      {data && wide && (
        <Box sx={{ display: 'grid', gap: 3, alignItems: 'start', gridTemplateColumns: 'minmax(0, 340px) minmax(0, 1fr)' }}>
          {cards}
          {message && (
            // Entero a la vista mientras se recorre la lista: dentro se desplaza el texto y «Guardar» queda abajo
            <GlassCard
              elevation={0}
              component="section"
              aria-label={`Cambiar: ${message.title}, ${REGIONS[region].label}`}
              sx={{ position: 'sticky', top: 24, maxHeight: 'calc(100vh - 48px)', display: 'flex', flexDirection: 'column', p: 3 }}
            >
              <Typography variant="h5" component="h2">
                {message.title}
              </Typography>
              <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
                {REGIONS[region].label}
              </Typography>
              <Box ref={panelRef} sx={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overflowX: 'hidden', mx: -0.5, px: 0.5 }}>
                <Box sx={{ display: 'grid', gap: 2.5, alignItems: 'start', gridTemplateColumns: 'minmax(0, 1.1fr) minmax(0, 1fr)' }}>
                  <Box sx={{ minWidth: 0, py: 0.25 }}>{editor}</Box>
                  <EditedBubble message={message} preview={preview} sx={{ maxHeight: 'calc(100vh - 300px)', overflowY: 'auto' }} />
                </Box>
              </Box>
              <Box sx={{ mt: 2, pt: 2, borderTop: `1px solid ${alpha(colors.mint, 0.22)}` }}>{saveBar}</Box>
            </GlassCard>
          )}
        </Box>
      )}

      {!wide && message && (
        <FullScreenEditor message={message} regionLabel={REGIONS[region].label} preview={preview} onClose={close} footer={saveBar}>
          {editor}
        </FullScreenEditor>
      )}

      <ConfirmDialog
        open={leaving || Boolean(nextRegion)}
        title="¿Salir sin guardar los cambios?"
        confirmLabel="Salir sin guardar"
        cancelLabel="Seguir editando"
        onConfirm={discard}
        onCancel={keep}
      >
        Si sales ahora, se pierde lo que cambiaste en este mensaje de {REGIONS[region].label}.
      </ConfirmDialog>
    </Stack>
  );
}
