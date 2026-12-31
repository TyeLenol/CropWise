import {defineConfig, type Plugin} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'fs';
import path from 'path';
import {createHash} from 'crypto';

/** Files the app needs to open without a connection. Photos are kept as they are seen. */
const PUBLIC_SHELL = ['agronex_link.png', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'favicon-32x32.png'];

/** Writes the list of built files into the service worker, with a version that changes when any of them does. */
function offlineFiles(): Plugin {
  let out = 'dist';
  return {
    name: 'offline-files',
    apply: 'build',
    configResolved(config) { out = path.resolve(config.root, config.build.outDir); },
    closeBundle() {
      const assets = fs.readdirSync(path.join(out, 'assets')).map(f => `assets/${f}`);
      const files = [...assets, ...PUBLIC_SHELL].sort();
      const hash = createHash('sha256');
      for (const f of ['index.html', 'service-worker.js', ...files]) hash.update(f).update(fs.readFileSync(path.join(out, f)));
      const worker = path.join(out, 'service-worker.js');
      const list = ['/app', ...files.map(f => `/${f}`)].map(f => JSON.stringify(f)).join(', ');
      fs.writeFileSync(worker, fs.readFileSync(worker, 'utf-8').replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('/* __FILES__ */', list));
    }
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    offlineFiles(),
    {
      name: 'landing-page-router',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const url = req.url ? req.url.split('?')[0] : '';
          if (url === '/' || url === '/landing') {
            const landingPath = path.resolve(__dirname, 'public/landing.html');
            if (fs.existsSync(landingPath)) {
              res.setHeader('Content-Type', 'text/html; charset=utf-8');
              res.end(fs.readFileSync(landingPath, 'utf-8'));
              return;
            }
          }
          if (url === '/app' || url === '/app/') {
            const indexPath = path.resolve(__dirname, 'index.html');
            server.transformIndexHtml(url, fs.readFileSync(indexPath, 'utf-8')).then(html => {
              res.setHeader('Content-Type', 'text/html; charset=utf-8');
              res.end(html);
            }).catch(next);
            return;
          }
          next();
        });
      }
    }
  ],
  base: '/',
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    proxy: {'/api': {target: 'http://127.0.0.1:8000', changeOrigin: true}}
  },
  build: {outDir: 'dist', emptyOutDir: true}
});
