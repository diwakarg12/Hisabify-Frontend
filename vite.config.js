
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
      // All API calls are /api/... (same as production, where a Vercel
      // rewrite forwards them to the API project). No page path starts with /api.
      '/api': 'http://localhost:3000',
    },
  },
});
