import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { enrichPlugin } from "./enrich-server.js";

export default defineConfig({
  plugins: [react(), enrichPlugin()],
});
