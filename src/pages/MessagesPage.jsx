import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import RestoreRounded from '@mui/icons-material/RestoreRounded';
import SaveRounded from '@mui/icons-material/SaveRounded';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import GlassCard from '@/components/common/GlassCard';
import { TOUCH } from '@/components/rounds/phoneStyles';
import { ChatBackdrop, ChatBubble } from '@/components/rounds/WhatsAppPreview';
import { getErrorMessage, getErrorStatus } from '@/api/axiosClient';
import { getMessageTemplates, previewMessageTemplates, saveMessageTemplates, TEMPLATE_KINDS } from '@/api/messageTemplates.api';
import useDebounced from '@/hooks/useDebounced';
import usePhone from '@/hooks/usePhone';
import { colors } from '@/theme/palette';
import { REGIONS } from '@/utils/regions';

const PREVIEW_DELAY = 300;
const REGION_TABS = [REGIONS.CUBA, REGIONS.RD];
const KIND_LABELS = { win: 'Cuando gana', loss: 'Cuando pierde', both: 'Cuando apostó a los dos lados' };

/** El motivo de un rechazo al guardar: el servidor lo escribe para el operador y nombra los campos tal cual. */
const saveProblem = (error) =>
  (getErrorStatus(error) === 400 && error.response.data?.error?.message) || getErrorMessage(error, 'No se pudieron guardar los textos. Inténtalo de nuevo.');

/** La vista previa de los textos, pedida al servidor al dejar de escribir; las respuestas viejas se ignoran. */
function usePreview(region, texts) {
  const wanted = useDebounced(texts ? JSON.stringify([region, texts]) : null, PREVIEW_DELAY);
  const [state, setState] = useState({ region: null, captions: {}, errors: {}, failed: false });
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    if (!wanted) return;
    const [code, draft] = JSON.parse(wanted);
    const request = (latest.current += 1);
    previewMessageTemplates(code, draft)
      .then((result) => request === latest.current && setState({ region: code, ...result, failed: false }))
      .catch(() => request === latest.current && setState({ region: code, captions: {}, errors: {}, failed: true }));
  }, [wanted, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const own = state.region === region;
  return { captions: own ? state.captions : {}, errors: own ? state.errors : {}, failed: own && state.failed, retry };
}

function Preview({ kind, preview }) {
  const caption = preview.captions[kind];
  return (
    <Box component="section" aria-label="Vista previa de WhatsApp" sx={{ minWidth: 0 }}>
      <Typography variant="subtitle2" component="h2" sx={{ mb: 1, color: 'text.secondary' }}>
        Así se verá en WhatsApp (con datos de ejemplo)
      </Typography>
      <ChatBackdrop>
        {preview.failed ? (
          <Alert
            severity="warning"
            variant="outlined"
            action={
              <Button color="inherit" onClick={preview.retry} sx={TOUCH}>
                Reintentar
              </Button>
            }
          >
            No se pudo actualizar la vista previa.
          </Alert>
        ) : caption ? (
          <ChatBubble text={caption} textTestId="message-preview" />
        ) : (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {preview.errors[kind] ? 'Corrige el texto para ver cómo queda.' : 'Preparando la vista previa…'}
          </Typography>
        )}
      </ChatBackdrop>
    </Box>
  );
}

/** Los botones de los campos, por grupo; en el teléfono, un grupo a la vez. `onInsert(campo)`. */
function FieldButtons({ fields, phone, disabled, onInsert }) {
  const groups = useMemo(() => [...new Set(fields.map((item) => item.group))], [fields]);
  const [chosen, setChosen] = useState(null);
  const group = groups.includes(chosen) ? chosen : groups[0];
  const shown = phone ? [group] : groups;

  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2" sx={{ mb: 0.75, color: 'text.secondary' }}>
        Toca un campo para ponerlo donde está el cursor.
      </Typography>
      {phone && (
        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          value={group}
          onChange={(_, next) => next && setChosen(next)}
          aria-label="Grupo de campos"
          // Letra y aire justos: con 360 px de ancho «Acumulados» tiene que entrar sin tocar los bordes
          sx={{ mb: 1, '& .MuiToggleButton-root': { ...TOUCH, minWidth: 0, px: 0.25, lineHeight: 1.2, fontSize: '0.6875rem', letterSpacing: 0 } }}
        >
          {groups.map((name) => (
            <ToggleButton key={name} value={name}>
              {name}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      )}
      <Stack spacing={1.25}>
        {shown.map((name) => (
          <Box key={name} role="group" aria-label={name}>
            {!phone && (
              <Typography variant="overline" sx={{ display: 'block', color: 'text.secondary' }}>
                {name}
              </Typography>
            )}
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
              {fields
                .filter((item) => item.group === name)
                .map(({ key: id, label, example }) => (
                  <Button
                    key={id}
                    variant="outlined"
                    color="inherit"
                    disabled={disabled}
                    aria-label={`Insertar ${label}`}
                    title={example}
                    // Sin quitarle el foco al texto: en el teléfono no se cierra ni se abre el teclado
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => onInsert(id)}
                    sx={{
                      ...TOUCH,
                      flex: '1 1 140px',
                      maxWidth: { sm: 220 },
                      minWidth: 0,
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      justifyContent: 'center',
                      textAlign: 'left',
                      borderRadius: '12px',
                      px: 1.25,
                      py: 0.5,
                      lineHeight: 1.25,
                      borderColor: alpha(colors.mint, 0.35),
                    }}
                  >
                    <Box component="span" sx={{ fontSize: '0.8125rem', overflowWrap: 'anywhere' }}>
                      {label}
                    </Box>
                    <Typography component="span" noWrap sx={{ width: '100%', fontSize: 11.5, color: 'text.secondary' }}>
                      {example}
                    </Typography>
                  </Button>
                ))}
            </Box>
          </Box>
        ))}
      </Stack>
    </Box>
  );
}

/**
 * Pantalla «Mensajes» (/mensajes): los textos de WhatsApp de cada región, con los campos que da el servidor y la
 * vista previa al momento. Nada se guarda hasta tocar «Guardar»; salir con cambios pregunta antes.
 */
export default function MessagesPage() {
  const phone = usePhone();
  const [data, setData] = useState(null); // { templates, defaults, fields, maxLength }
  const [loadError, setLoadError] = useState(null);
  const [drafts, setDrafts] = useState(null); // lo que está escrito, por región
  const [region, setRegion] = useState(REGIONS.CUBA.code);
  const [kind, setKind] = useState('win');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [nextRegion, setNextRegion] = useState(null); // pestaña pedida con cambios sin guardar
  const inputRef = useRef(null);
  const caretKnown = useRef(false); // el operador ya puso el cursor en este texto
  const pendingCaret = useRef(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const next = await getMessageTemplates();
      setData(next);
      setDrafts(next.templates);
    } catch (error) {
      setLoadError(getErrorMessage(error, 'No se pudieron cargar los textos.'));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const texts = drafts?.[region];
  const dirty = Boolean(data) && TEMPLATE_KINDS.some((item) => texts[item] !== data.templates[region][item]);
  const preview = usePreview(region, texts);

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // El cursor queda detrás de lo insertado
  useLayoutEffect(() => {
    const at = pendingCaret.current;
    if (at == null || !inputRef.current) return;
    pendingCaret.current = null;
    inputRef.current.setSelectionRange(at, at);
    if (!phone) inputRef.current.focus();
  });

  const write = (text) => {
    setDrafts((current) => ({ ...current, [region]: { ...current[region], [kind]: text } }));
    setSaved(false);
    setSaveError(null);
  };
  const insert = (name) => {
    const text = texts[kind];
    const input = inputRef.current;
    const start = caretKnown.current ? input.selectionStart : text.length;
    const end = caretKnown.current ? input.selectionEnd : text.length;
    const token = `{${name}}`;
    pendingCaret.current = start + token.length;
    caretKnown.current = true;
    write(text.slice(0, start) + token + text.slice(end));
  };
  const chooseKind = (next) => {
    if (!next || next === kind) return;
    caretKnown.current = false;
    setKind(next);
  };

  const showRegion = (code) => {
    caretKnown.current = false;
    setRegion(code);
    setSaved(false);
    setSaveError(null);
  };
  const handleRegion = (_, code) => (dirty ? setNextRegion(code) : showRegion(code));

  const leaving = blocker.state === 'blocked';
  const discard = () => {
    if (leaving) {
      blocker.proceed();
      return;
    }
    setDrafts(data.templates);
    showRegion(nextRegion);
    setNextRegion(null);
  };
  const keep = () => {
    if (leaving) blocker.reset();
    setNextRegion(null);
  };

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const next = await saveMessageTemplates(region, texts);
      setData((current) => ({ ...current, templates: { ...current.templates, [region]: next } }));
      setDrafts((current) => ({ ...current, [region]: next }));
      setSaved(true);
    } catch (error) {
      setSaveError(saveProblem(error));
      preview.retry(); // deja cada error junto a su texto
    } finally {
      setSaving(false);
    }
  };

  const touch = phone ? TOUCH : undefined;
  const error = preview.errors[kind];

  return (
    <Stack spacing={phone ? 2 : 3} sx={{ minWidth: 0, maxWidth: 1200 }}>
      <Box component="header">
        <Typography variant="h4" component="h1">
          Mensajes
        </Typography>
        <Typography variant="body2" sx={{ mt: 0.5, color: 'text.secondary' }}>
          Lo que llega por WhatsApp después de cada pelea. Cada región tiene sus textos; los cambios valen para las peleas nuevas.
        </Typography>
      </Box>

      {loadError && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" onClick={load} sx={TOUCH}>
              Reintentar
            </Button>
          }
        >
          {loadError}
        </Alert>
      )}
      {!data && !loadError && <Skeleton variant="rounded" height={360} sx={{ borderRadius: '24px' }} />}

      {data && (
        <GlassCard elevation={0} component="section" aria-label="Textos de los mensajes" sx={{ p: { xs: 1.5, sm: 3 }, overflow: 'visible' }}>
          <Tabs value={region} onChange={handleRegion} variant="fullWidth" aria-label="Región" sx={{ mb: 2 }}>
            {REGION_TABS.map((item) => (
              <Tab key={item.code} value={item.code} label={item.label} disabled={saving} sx={{ minWidth: 0, px: 0.5 }} />
            ))}
          </Tabs>

          <ToggleButtonGroup
            exclusive
            fullWidth
            value={kind}
            onChange={(_, next) => chooseKind(next)}
            aria-label="Texto que quieres editar"
            sx={{ mb: 2, '& .MuiToggleButton-root': { ...TOUCH, minWidth: 0, px: 0.75, lineHeight: 1.2, fontSize: { xs: '0.75rem', sm: '0.875rem' } } }}
          >
            {TEMPLATE_KINDS.map((item) => (
              <ToggleButton key={item} value={item} aria-label={preview.errors[item] ? `${KIND_LABELS[item]} (con error)` : KIND_LABELS[item]}>
                {preview.errors[item] ? '⚠ ' : ''}
                {KIND_LABELS[item]}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>

          <Box sx={{ display: 'grid', gap: 2.5, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.4fr) minmax(0, 1fr)' } }}>
            <Stack spacing={2} sx={{ minWidth: 0 }}>
              <Box>
                <TextField
                  key={`${region}-${kind}`}
                  label={KIND_LABELS[kind]}
                  multiline
                  fullWidth
                  minRows={4}
                  value={texts[kind]}
                  inputRef={inputRef}
                  onFocus={() => {
                    caretKnown.current = true;
                  }}
                  onChange={(event) => write(event.target.value)}
                  error={Boolean(error)}
                  helperText={error ?? `${texts[kind].length}/${data.maxLength} caracteres`}
                  slotProps={{ htmlInput: { readOnly: saving } }}
                />
                <Button
                  startIcon={<RestoreRounded />}
                  color="inherit"
                  disabled={saving || texts[kind] === data.defaults[region][kind]}
                  onClick={() => {
                    caretKnown.current = false;
                    write(data.defaults[region][kind]);
                  }}
                  sx={{ mt: 0.5, ...touch }}
                >
                  Volver al original
                </Button>
              </Box>
              <FieldButtons fields={data.fields.filter((item) => item.kinds.includes(kind))} phone={phone} disabled={saving} onInsert={insert} />
            </Stack>

            <Box sx={{ minWidth: 0, position: { lg: 'sticky' }, top: { lg: 24 } }}>
              <Preview kind={kind} preview={preview} />
            </Box>
          </Box>

          {/* Fijo abajo: guardar queda a mano aunque se esté mirando los campos */}
          <Box
            sx={{
              position: 'sticky',
              bottom: 0,
              zIndex: 2,
              mt: 2.5,
              mx: { xs: -1.5, sm: -3 },
              mb: { xs: -1.5, sm: -3 },
              px: { xs: 1.5, sm: 3 },
              py: 1.5,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 1.5,
              backgroundColor: '#0E1A20',
              borderTop: `1px solid ${alpha(colors.mint, 0.22)}`,
              borderRadius: '0 0 28px 28px',
            }}
          >
            {saveError && (
              <Alert severity="error" sx={{ width: '100%' }}>
                {saveError}
              </Alert>
            )}
            <Typography variant="body2" role="status" sx={{ mr: 'auto', minWidth: 0, color: saved ? colors.mintText : dirty ? 'warning.main' : 'text.secondary' }}>
              {saved ? 'Cambios guardados. Se usan en las peleas nuevas.' : dirty ? 'Tienes cambios sin guardar.' : ''}
            </Typography>
            <Button variant="contained" startIcon={<SaveRounded />} loading={saving} loadingPosition="start" disabled={!dirty} onClick={save} sx={touch}>
              Guardar
            </Button>
          </Box>
        </GlassCard>
      )}

      <ConfirmDialog
        open={leaving || Boolean(nextRegion)}
        title="¿Salir sin guardar los cambios?"
        confirmLabel="Salir sin guardar"
        cancelLabel="Seguir editando"
        onConfirm={discard}
        onCancel={keep}
      >
        Si sales ahora, se pierde lo que cambiaste en los textos de {REGIONS[region].label}.
      </ConfirmDialog>
    </Stack>
  );
}
