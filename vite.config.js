
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "/",
  server: {
    host: true,
    allowedHosts: true,
    proxy: {
      '/auth': 'http://localhost:3000',
      '/profile': 'http://localhost:3000',
      // Regex key: only /group/... API calls, not the /group-expense/:id page.
      '^/group/': 'http://localhost:3000',
      '/invite': 'http://localhost:3000',
      '/expense': 'http://localhost:3000',
      '/message': 'http://localhost:3000',
      '/notification': 'http://localhost:3000',
      // The API and the page share /lend-borrow: page loads (HTML) stay with
      // Vite, API calls go to the server.
      '/lend-borrow': {
        target: 'http://localhost:3000',
        bypass: (req) => (req.headers.accept || '').includes('text/html') ? req.url : undefined,
      },
    },
  },
});
