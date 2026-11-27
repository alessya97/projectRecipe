import { AppError, notFound } from '../../lib/errors';
import { prisma, type Db } from '../../lib/prisma';

/** Il browser ridimensiona già la foto (~1600 px): 5 MB è un margine ampio. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_URL_PREFIX = '/api/images/';
/** Foto caricate ma mai salvate in una ricetta (form annullato) vengono rimosse dopo 24 h. */
const ORPHAN_TTL_MS = 24 * 60 * 60 * 1000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Il tipo si ricava dai primi byte, non dall'header Content-Type (che il client può falsificare). */
export function detectImageType(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

/** "/api/images/<uuid>" → uuid; qualsiasi altro URL → null. */
export function imageIdFromUrl(url: string | null | undefined): string | null {
  if (!url?.startsWith(IMAGE_URL_PREFIX)) return null;
  const id = url.slice(IMAGE_URL_PREFIX.length);
  return UUID.test(id) ? id : null;
}

export async function saveImage(userId: string, data: Buffer) {
  if (!data.length) throw new AppError(400, 'EMPTY_IMAGE', 'Nessuna immagine ricevuta.');
  if (data.length > MAX_IMAGE_BYTES) throw new AppError(413, 'IMAGE_TOO_LARGE', 'La foto supera i 5 MB.');
  const mimeType = detectImageType(data);
  if (!mimeType) throw new AppError(415, 'UNSUPPORTED_IMAGE', 'Formato non supportato: usa JPEG, PNG o WebP.');

  await deleteOrphanImages(userId);
  const image = await prisma.recipeImage.create({
    data: { userId, mimeType, size: data.length, data: new Uint8Array(data) },
    select: { id: true },
  });
  return { id: image.id, url: `${IMAGE_URL_PREFIX}${image.id}` };
}

export async function getImage(id: string) {
  if (!UUID.test(id)) throw notFound('Immagine');
  const image = await prisma.recipeImage.findUnique({ where: { id }, select: { mimeType: true, data: true } });
  if (!image) throw notFound('Immagine');
  return image;
}

/** Elimina le foto dell'utente non più usate da nessuna ricetta (dopo modifica o eliminazione). */
export async function deleteImagesIfUnused(db: Db, userId: string, urls: (string | null | undefined)[]) {
  const ids = [...new Set(urls.map(imageIdFromUrl).filter((id): id is string => id !== null))];
  if (!ids.length) return;
  const stillUsed = await db.recipe.findMany({
    where: { userId, imageUrl: { in: ids.map((id) => `${IMAGE_URL_PREFIX}${id}`) } },
    select: { imageUrl: true },
  });
  const used = new Set(stillUsed.map((r) => imageIdFromUrl(r.imageUrl)));
  const unused = ids.filter((id) => !used.has(id));
  if (unused.length) await db.recipeImage.deleteMany({ where: { userId, id: { in: unused } } });
}

async function deleteOrphanImages(userId: string) {
  const old = await prisma.recipeImage.findMany({
    where: { userId, createdAt: { lt: new Date(Date.now() - ORPHAN_TTL_MS) } },
    select: { id: true },
  });
  await deleteImagesIfUnused(
    prisma,
    userId,
    old.map((i) => `${IMAGE_URL_PREFIX}${i.id}`),
  );
}
