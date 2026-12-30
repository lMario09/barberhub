import { Router, type Request } from 'express';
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
  const file = Array.isArray(req.files) ? req.files[0] : undefined;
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

const productIdBodySchema = z.object({ productId: uuidSchema });

export const uploadsRouter = Router();

uploadsRouter.use(authenticate, requireRole('BARBERSHOP'));

uploadsRouter.post('/logo', upload.any(), async (req, res) => {
  const barbershopId = requireBarbershopId(req);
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

uploadsRouter.post('/product-image', upload.any(), async (req, res) => {
  const barbershopId = requireBarbershopId(req);
  const file = getUploadedFile(req);

  const rawProductId =
    (typeof req.body?.productId === 'string' && req.body.productId) ||
    (typeof req.body?.product_id === 'string' && req.body.product_id) ||
    (typeof req.query.productId === 'string' && req.query.productId) ||
    (typeof req.query.product_id === 'string' && req.query.product_id) ||
    '';

  const productId = rawProductId
    ? parseInput(productIdBodySchema, { productId: rawProductId }).productId
    : null;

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
