import express, { Express } from 'express';
import cors from 'cors';
import { AppDatabase } from './db';
import { createAuthRouter } from './routes/auth';
import { createProductsRouter } from './routes/products';

export function createApp(appDb: AppDatabase): Express {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '10mb' }));
  app.use('/uploads', express.static(appDb.uploadsDir));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'calzado-inventario-api',
      geminiEnabled: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.use('/api', createAuthRouter(appDb));
  app.use('/api', createProductsRouter(appDb));

  return app;
}
