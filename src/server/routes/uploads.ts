import { Router, type Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { z } from 'zod';
import { pool } from '../db.js';
import { AppError } from '../lib/errors.js';
import { parseInput, uuidSchema } from '../lib/schemas.js';
import {
  serializeCatalogItem,
  serializeProfile,
  type CatalogRow,
  type ProfileRow,
} from '../lib/serializers.js';
import {
  MAX_IMAGE_BYTES,
  imageFolderForLogo,
  imageFolderForProduct,
  uploadImageToStorage,
} from '../lib/storage.js';
import { authenticate, requireBarbershopId, requireRole } from '../middleware/auth.js';

// memoryStorage mantém o arquivo em memória (sem gravar em disco), compatível com Vercel Serverless.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
    fields: 10,
    parts: 12,
  },
});

function getUploadedFile(req: Request): Express.Multer.File {
  const file = req.file;
  if (!file) {
    throw new AppError(400, 'Selecione uma imagem para enviar.');
  }
  return file;
}

function toImageUpload(file: Express.Multer.File) {
  return {
    buffer: file.buffer,
    mimetype: file.mimetype,
    size: file.size,
    originalname: file.originalname,
  };
}

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Muitos uploads em pouco tempo. Aguarde alguns minutos e tente novamente.' },
});

const emptyBodySchema = z.object({}).strict();

const productIdFieldsSchema = z
  .object({
    productId: uuidSchema.optional(),
    product_id: uuidSchema.optional(),
  })
  .strict();

function parseProductId(req: Request): string | null {
  const body = parseInput(productIdFieldsSchema, req.body ?? {});
  const query = parseInput(productIdFieldsSchema, req.query ?? {});

  const bodyId = body.productId ?? body.product_id ?? null;
  const queryId = query.productId ?? query.product_id ?? null;

  if (bodyId && queryId && bodyId !== queryId) {
    throw new AppError(400, 'productId divergente entre corpo e query string.');
  }

  return bodyId ?? queryId;
}

export const uploadsRouter = Router();

uploadsRouter.use(authenticate, requireRole('BARBERSHOP'), uploadLimiter);

uploadsRouter.post('/logo', upload.single('file'), async (req, res) => {
  const barbershopId = requireBarbershopId(req);
  parseInput(emptyBodySchema, req.body ?? {});
  const file = getUploadedFile(req);

  const stored = await uploadImageToStorage(
    toImageUpload(file),
    imageFolderForLogo(barbershopId),
  );

  const updatedResult = await pool.query<ProfileRow>(
    `UPDATE barbershops
     SET logo_url = $1
     WHERE id = $2
     RETURNING id, name, slug, logo_url, phone_whatsapp, instagram`,
    [stored.url, barbershopId],
  );

  const profile = updatedResult.rows[0];
  if (!profile) {
    throw new AppError(404, 'Barbearia não encontrada.');
  }

  res.status(201).json({
    url: stored.url,
    path: stored.path,
    profile: serializeProfile(profile),
  });
});

uploadsRouter.post('/product-image', upload.single('file'), async (req, res) => {
  const barbershopId = requireBarbershopId(req);
  const file = getUploadedFile(req);
  const productId = parseProductId(req);

  if (!productId) {
    const stored = await uploadImageToStorage(
      toImageUpload(file),
      imageFolderForProduct(barbershopId),
    );
    res.status(201).json({ url: stored.url, path: stored.path });
    return;
  }

  const productResult = await pool.query<{ id: string }>(
    'SELECT id FROM products WHERE id = $1 AND barbershop_id = $2 LIMIT 1',
    [productId, barbershopId],
  );
  if (productResult.rowCount === 0) {
    throw new AppError(404, 'Produto não encontrado.');
  }

  const stored = await uploadImageToStorage(
    toImageUpload(file),
    imageFolderForProduct(barbershopId, productId),
  );

  const updatedResult = await pool.query<CatalogRow>(
    `UPDATE products
     SET image_url = $1
     WHERE id = $2 AND barbershop_id = $3
     RETURNING id, name, price_cents, image_url`,
    [stored.url, productId, barbershopId],
  );

  res.status(201).json({
    url: stored.url,
    path: stored.path,
    product: serializeCatalogItem(updatedResult.rows[0]!),
  });
});
