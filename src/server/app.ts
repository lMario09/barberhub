import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './env.js';
import { AppError } from './lib/errors.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { adminRouter } from './routes/admin.js';
import { appointmentsRouter } from './routes/appointments.js';
import { authRouter } from './routes/auth.js';
import { createCatalogRouter } from './routes/catalog.js';
import { haircutsRouter } from './routes/haircuts.js';
import { profileRouter } from './routes/profile.js';
import { publicRouter } from './routes/public.js';
import { reportsRouter } from './routes/reports.js';
import { schedulesRouter } from './routes/schedules.js';
import { uploadsRouter } from './routes/uploads.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(helmet());

  const normalizeOrigin = (origin: string) => origin.trim().replace(/\/+$/, '');
  const productionOrigin = 'https://barberhub-psi.vercel.app';
  const allowedOrigins = [
    ...env.WEB_ORIGIN.split(',').map(normalizeOrigin),
    productionOrigin,
  ].filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        // Requisições sem Origin (curl, health checks, mesma origem via proxy) são permitidas.
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = normalizeOrigin(origin);
        if (allowedOrigins.includes(normalized)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, 'Origem não permitida.'));
      },
    }),
  );

  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/public', publicRouter);
  app.use('/api/barbershop/services', createCatalogRouter('services'));
  app.use('/api/barbershop/products', createCatalogRouter('products'));
  app.use('/api/barbershop/schedules', schedulesRouter);
  app.use('/api/barbershop/appointments', appointmentsRouter);
  app.use('/api/barbershop/haircuts', haircutsRouter);
  app.use('/api/barbershop/reports', reportsRouter);
  app.use('/api/barbershop/profile', profileRouter);
  app.use('/api/barbershop/uploads', uploadsRouter);
  app.use('/api/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
