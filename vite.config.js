import { defineConfig } from "vite";

export default defineConfig({
  server: {
    proxy: { "/api": { target: "http://127.0.0.1:4173", ws: true } },
  },
  build: { rollupOptions: { output: { manualChunks: { three: ["three"] } } } },
});
