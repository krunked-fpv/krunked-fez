import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

function fezAssetsMiddleware(): Plugin {
  const assetsRoot = path.resolve(__dirname, '.fez-assets');
  const mimeTypes: Record<string, string> = {
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.ogg': 'audio/ogg',
    '.wav': 'audio/wav',
    '.bin': 'application/octet-stream',
    '.txt': 'text/plain; charset=utf-8',
  };

  return {
    name: 'krunked-fez-local-assets',
    configureServer(server) {
      server.middlewares.use('/fez-assets', (req, res, next) => {
        if (!req.url || !fs.existsSync(assetsRoot)) {
          next();
          return;
        }
        const cleanUrl = decodeURIComponent(req.url.split('?')[0] ?? '');
        const resolved = path.resolve(assetsRoot, `.${cleanUrl}`);
        if (!resolved.startsWith(assetsRoot) || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }
        const ext = path.extname(resolved).toLowerCase();
        res.setHeader('Content-Type', mimeTypes[ext] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-cache');
        fs.createReadStream(resolved).pipe(res);
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [fezAssetsMiddleware()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
});
