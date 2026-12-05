import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const api = process.env.APTLY_API ?? "http://127.0.0.1:8787";
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { "/api": api, "/mcp": api } },
  build: { outDir: "dist", sourcemap: false },
});
