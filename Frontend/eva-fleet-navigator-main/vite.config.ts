import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  // In development the API is proxied so the browser talks to one origin (cookies + SignalR just work).
  const apiTarget = env.VITE_DEV_API_PROXY || "http://localhost:5017";
  return {
    server: {
      host: "::",
      port: 8080,
      // Testing on a phone over HTTPS through a Microsoft dev tunnel (see SETUP_GUIDE.md §12),
      // or a temporary public demo link through a Cloudflare quick tunnel (§15).
      allowedHosts: [".devtunnels.ms", ".trycloudflare.com"],
      hmr: {
        overlay: false,
      },
      proxy: {
        "/api": { target: apiTarget, changeOrigin: true },
        "/hubs": { target: apiTarget, changeOrigin: true, ws: true },
        "/health": { target: apiTarget, changeOrigin: true },
      },
    },
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
      dedupe: ["react", "react-dom", "react/jsx-runtime"],
    },
  };
});
