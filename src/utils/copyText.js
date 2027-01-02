/**
 * Copia un texto al portapapeles. Sin `navigator.clipboard` (conexión sin https, navegadores viejos) usa la copia
 * antigua desde un campo escondido. → false si no se pudo.
 */
export async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* sin permiso: se intenta la copia antigua */
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  Object.assign(area.style, { position: 'fixed', top: 0, opacity: 0 });
  document.body.appendChild(area);
  area.focus();
  area.select();
  try {
    return document.execCommand?.('copy') === true;
  } catch {
    return false;
  } finally {
    area.remove();
  }
}
