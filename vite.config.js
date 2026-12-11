import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Served from https://atriaybagur.github.io/vibe-snake/ — must match the repo name.
  base: "/vibe-snake/",
});
