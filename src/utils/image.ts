/**
 * Prepara la foto scattata dall'utente per l'upload:
 *  - ridimensiona il lato lungo a max 1600 px (una foto da smartphone passa da
 *    ~5 MB a ~300 KB);
 *  - ricodifica in JPEG, che rimuove anche i metadati EXIF (posizione GPS,
 *    modello del telefono) prima che la foto lasci il dispositivo;
 *  - rispetta l'orientamento EXIF (foto verticali non ruotate).
 */
const MAX_SIDE = 1600;
const QUALITY = 0.85;
const MAX_INPUT_BYTES = 25 * 1024 * 1024;

export class ImagePrepareError extends Error {}

export async function prepareImageForUpload(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) {
    throw new ImagePrepareError('Il file selezionato non è un’immagine.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new ImagePrepareError('La foto è troppo grande (max 25 MB).');
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // Tipicamente HEIC su browser che non lo decodificano.
    throw new ImagePrepareError('Formato non supportato da questo browser: usa una foto JPG o PNG.');
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ImagePrepareError('Impossibile elaborare la foto su questo dispositivo.');
  ctx.fillStyle = '#ffffff'; // PNG trasparenti → sfondo bianco invece che nero
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
  if (!blob) throw new ImagePrepareError('Impossibile elaborare la foto su questo dispositivo.');
  return blob;
}
