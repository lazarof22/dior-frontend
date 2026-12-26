/**
 * Dos fotos de la pelea en una sola imagen, una arriba de la otra: del mismo ancho y sin recortar nada, porque
 * los carteles vienen escritos en la foto. WhatsApp la manda como cualquier foto, con el texto debajo.
 */

const MAX_EDGE = 1280; // lado mayor de una foto común, como la guarda el backend
const MIN_WIDTH = 720; // con menos ancho no se leen los carteles…
const MAX_HEIGHT = 2560; // …salvo que la imagen quede más alta que esto

/** Medidas de la imagen unida: { width, height, heights: [arriba, abajo] }. No agranda más que la foto más ancha. */
export function pairLayout(top, bottom) {
  const ratio = top.height / top.width + bottom.height / bottom.width;
  const wanted = Math.max(MAX_EDGE / Math.max(ratio, 1), Math.min(MIN_WIDTH, MAX_HEIGHT / ratio));
  const width = Math.max(1, Math.round(Math.min(wanted, Math.max(top.width, bottom.width))));
  const heights = [top, bottom].map((photo) => Math.max(1, Math.round((photo.height * width) / photo.width)));
  return { width, height: heights[0] + heights[1], heights };
}

/** Une dos archivos de imagen en un JPEG. Falla si alguno no se puede leer. */
export async function joinPhotos(top, bottom) {
  const images = await Promise.all([top, bottom].map((file) => createImageBitmap(file, { imageOrientation: 'from-image' })));
  try {
    const { width, height, heights } = pairLayout(...images);
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.fillStyle = '#FFFFFF'; // un PNG transparente queda sobre blanco, no sobre negro
    context.fillRect(0, 0, width, height);
    context.drawImage(images[0], 0, 0, width, heights[0]);
    context.drawImage(images[1], 0, heights[0], width, heights[1]);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) throw new Error('El navegador no pudo crear la imagen.');
    // El nombre y la fecha dependen solo de las dos fotos: reintentar lo mismo se reconoce como el mismo envío
    return new File([blob], `${top.name}+${bottom.name}.jpg`, {
      type: 'image/jpeg',
      lastModified: Math.max(top.lastModified, bottom.lastModified),
    });
  } finally {
    images.forEach((image) => image.close());
  }
}
