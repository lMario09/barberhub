import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './env.js';
import { AppError } from './lib/errors.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { rejectTenantOverride } from './middleware/tenant.js';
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

  let supabaseOrigin: string | null = null;
  if (env.SUPABASE_URL) {
    try {
      supabaseOrigin = new URL(env.SUPABASE_URL).origin;
    } catch {
      supabaseOrigin = null;
    }
  }

  const contentSecurityPolicy = {
    directives: {
      defaultSrc: ["'none'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: [
        "'self'",
        'data:',
        'blob:',
        supabaseOrigin ?? 'https://*.supabase.co',
      ].filter(Boolean),
      fontSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      ...(env.NODE_ENV === 'production' ? { upgradeInsecureRequests: [] } : {}),
    },
  };

  app.use(
    helmet({
      contentSecurityPolicy,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-site' },
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      hsts:
        env.NODE_ENV === 'production'
          ? { maxAge: 31536000, includeSubDomains: true, preload: false }
          : false,
    }),
  );

  // Cabeçalhos adicionais para respostas JSON da API.
  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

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
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: false,
      maxAge: 600,
    }),
  );

  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/public', publicRouter);
  app.use('/api/barbershop', rejectTenantOverride);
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
