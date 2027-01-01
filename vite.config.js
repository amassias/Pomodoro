import process from "node:process";
import { defineConfig, loadEnv } from "vite";
import radio from "./api/youtube/radio.js";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "YOUTUBE_");
  if (env.YOUTUBE_API_KEY) process.env.YOUTUBE_API_KEY = env.YOUTUBE_API_KEY;
  return {
    plugins: [
      react(),
      {
        // The entry imports App lazily. Announce it and the main font in the
        // page head so they download alongside the entry, not after it.
        name: "preload-app",
        transformIndexHtml: {
          order: "post",
          handler(html, { bundle }) {
            if (!bundle) return;
            const files = Object.values(bundle);
            const app = files.find((file) => file.type === "chunk" && file.name === "App");
            const font = files.find((file) => /outfit-latin-wght.*\.woff2$/.test(file.fileName));
            return [
              app && { tag: "link", attrs: { rel: "modulepreload", crossorigin: true, href: `/${app.fileName}` }, injectTo: "head" },
              font && { tag: "link", attrs: { rel: "preload", as: "font", type: "font/woff2", crossorigin: true, href: `/${font.fileName}` }, injectTo: "head" },
            ].filter(Boolean);
          },
        },
      },
      {
        name: "radio-api",
        configureServer(server) {
          server.middlewares.use("/api/youtube/radio", (req, res) =>
            radio(req, res),
          );
        },
      },
    ],
    test: { setupFiles: ["./src/test/setup.js"] },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            tasks: ["./src/features/tasks/TaskList.css"],
            react: ["react", "react-dom"],
            supabase: ["@supabase/supabase-js"],
          },
        },
      },
    },
  };
});
