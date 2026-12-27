import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { HOST, IS_PROD, PORT } from './server/config/env.ts';
import { catalogRoutes } from './server/routes/catalogRoutes.ts';
import { healthRoutes } from './server/routes/healthRoutes.ts';
import { preferenceRoutes } from './server/routes/preferenceRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '128kb' }));

// Rute API backend terstruktur
app.use('/api/health', healthRoutes);
app.use('/api/preferences/cookie', preferenceRoutes);
app.use('/api/catalog', catalogRoutes);

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

async function startServer() {
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`SuaraEtiket server berjalan di http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  });

  server.on('error', (err) => {
    console.error('Server gagal mendengarkan pada port:', err);
    process.exit(1);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server SuaraEtiket:', err);
  process.exit(1);
});
