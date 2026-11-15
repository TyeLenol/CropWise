import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'fs';
import path from 'path';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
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
