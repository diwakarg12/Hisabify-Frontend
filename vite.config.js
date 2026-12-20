import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import swPlugin from './pwa/swPlugin.js';

export default defineConfig({
  // swPlugin (#10) writes dist/sw.js with the list of built files (build only).
  plugins: [react(), tailwindcss(), swPlugin()],
  base: '/',
  build: {
    rollupOptions: {
      output: {
        // Libraries change less often than app code: in their own chunks,
        // returning users keep them cached across deploys (#9). MUI is left to
        // Rollup's automatic split, so a page loads only the MUI parts it uses.
        manualChunks(id) {
          // Rollup's CommonJS helper is needed by the entry: keep it in the
          // always-loaded chunk (else it lands in "qr" and that loads at start).
          if (id.includes('commonjsHelpers')) return 'react';
          if (!id.includes('node_modules')) return undefined;
          if (
            /node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@reduxjs|redux|redux-thunk|react-redux|immer|reselect|use-sync-external-store)\//.test(
              id,
            )
          )
            return 'react';
          if (id.includes('node_modules/html5-qrcode/')) return 'qr';
          return undefined;
        },
      },
    },
  },
  server: {
    host: true,
    allowedHosts: true,
    proxy: {
      // All API calls are /api/... (same as production, where a Vercel
      // rewrite forwards them to the API project). No page path starts with /api.
      '/api': 'http://localhost:3000',
    },
  },
});
