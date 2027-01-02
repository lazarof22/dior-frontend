import axiosClient from './axiosClient';

/**
 * Textos de los mensajes de WhatsApp. Cada región (`CUBA`, `RD`) tiene cinco: `win` y `loss` (una sola apuesta),
 * `many` (dos o más) y los renglones `lineWin` y `lineLoss`, que `many` repite por cada apuesta. Los campos que se
 * pueden usar, sus nombres, sus ejemplos y cuáles son los más usados (`common`) los dice el servidor.
 */
export const TEMPLATE_KINDS = ['win', 'loss', 'many', 'lineWin', 'lineLoss'];

const toTexts = (data) => Object.fromEntries(TEMPLATE_KINDS.map((kind) => [kind, String(data?.[kind] ?? '')]));
const byRegion = (data) => ({ CUBA: toTexts(data?.CUBA), RD: toTexts(data?.RD) });

/** GET /api/message-templates → { templates, defaults, fields: [{ key, label, group, example, kinds, common }], maxLength, lineMaxLength } */
export async function getMessageTemplates() {
  const { data } = await axiosClient.get('/api/message-templates');
  return {
    templates: byRegion(data?.templates),
    defaults: byRegion(data?.defaults),
    fields: data?.fields ?? [],
    maxLength: data?.maxLength ?? 600,
    lineMaxLength: data?.lineMaxLength ?? 200,
  };
}

/** PUT /api/message-templates/:region: guarda los cinco o ninguno (400 VALIDATION_ERROR). → los textos guardados */
export async function saveMessageTemplates(region, texts) {
  const { data } = await axiosClient.put(`/api/message-templates/${region}`, texts);
  return toTexts(data?.templates);
}

/**
 * POST /api/message-templates/preview (no guarda nada) → { captions: { win, loss, many }, errors: uno por cada texto }
 * (null si no hay).
 */
export async function previewMessageTemplates(region, texts) {
  const { data } = await axiosClient.post('/api/message-templates/preview', { region, ...texts });
  return { captions: data?.captions ?? {}, errors: data?.errors ?? {} };
}
