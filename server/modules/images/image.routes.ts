import express, { Router } from 'express';
import { currentUserId, requireSession } from '../../middleware/session';
import { getImage, MAX_IMAGE_BYTES, saveImage } from './image.service';

export const imageRouter = Router();

/**
 * Upload di una foto: corpo binario (non multipart) con Content-Type
 * image/jpeg | image/png | image/webp. Non essendo un content type "semplice",
 * un form cross-site non può inviarlo senza preflight CORS → nessun rischio CSRF.
 */
imageRouter.post(
  '/',
  requireSession,
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: MAX_IMAGE_BYTES }),
  async (req, res) => {
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    res.status(201).json(await saveImage(currentUserId(req), body));
  },
);

/**
 * Lettura pubblica tramite ID (UUID non indovinabile), così funziona anche nei
 * tag <img> e può essere messa in cache: il contenuto di un ID non cambia mai.
 */
imageRouter.get('/:id', async (req, res) => {
  const image = await getImage(req.params.id);
  res.setHeader('Content-Type', image.mimeType);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Content-Security-Policy', "default-src 'none'");
  res.send(Buffer.from(image.data));
});
