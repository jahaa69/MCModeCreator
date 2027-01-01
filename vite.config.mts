import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// CSP stricte uniquement pour le build (le serveur de dev Vite a besoin de scripts inline)
const csp = (): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace(
      '<head>',
      `<head>\n    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https: wss:; object-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'" />`,
    ),
});

export default defineConfig({
  plugins: [react(), csp()],
  base: './',
  server: { port: 5173, strictPort: true },
  build: { outDir: 'dist', chunkSizeWarningLimit: 4000 },
});
