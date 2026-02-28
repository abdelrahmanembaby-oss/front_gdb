import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { visualizer } from "rollup-plugin-visualizer";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    visualizer({
      open: false,
      filename: "stats.html",
      gzipSize: true,
      brotliSize: true,
    }),
  ],
  server: {
    port: 5173,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@components": path.resolve(__dirname, "./src/components"),
      "@utils": path.resolve(__dirname, "./src/utils"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "heroui-vendor": ["@heroui/react"],
          "react-vendor": ["react", "react-dom", "react-router-dom"],
          "map-vendor": ["maplibre-gl", "@vis.gl/react-maplibre"],
          "monaco-vendor": ["@monaco-editor/react"],
          "syntax-vendor": ["react-syntax-highlighter", "refractor", "prismjs"],
          "markdown-vendor": [
            "react-markdown",
            "remark-gfm",
            "rehype-raw",
            "unified",
            "micromark",
            "parse5",
          ],
          "framer-motion-vendor": ["framer-motion"],
        },
      },
    },
    chunkSizeWarningLimit: 600,
  },
});
