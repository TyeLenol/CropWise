import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
// Vite dev uses root /; FastAPI mounts the production bundle at /app-assets/.
export default defineConfig(({command})=>({
  plugins: [react(),tailwindcss()],
  base: command === 'serve' ? '/' : '/app-assets/',
  server: {port: 5173,strictPort: true,proxy:{'/api':{target:'http://127.0.0.1:8000',changeOrigin:true}}},
  build: {outDir:'dist',emptyOutDir:true}
}));
