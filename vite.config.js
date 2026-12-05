import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "frontend",
    emptyOutDir: false,
    lib: {
      entry: "src/main.jsx",
      formats: ["es"],
      fileName: () => "react-bundle.js"
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true
      }
    }
  },
  define: {
    "process.env.NODE_ENV": JSON.stringify("production")
  }
});

