import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { resumableUploadUrl } from "./src/lib/storage-upload-url.ts";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const { VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY } = loadEnv(mode, process.cwd());
  if (VITE_SUPABASE_PUBLISHABLE_KEY) {
    const key = VITE_SUPABASE_PUBLISHABLE_KEY;
    let isAnon = key.startsWith("sb_publishable_");
    if (key.startsWith("eyJ")) {
      try {
        isAnon = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString("utf8")).role === "anon";
      } catch {
        isAnon = false;
      }
    }
    if (!isAnon) throw new Error("VITE_SUPABASE_PUBLISHABLE_KEY requires a Supabase publishable or legacy anon key");
  }
  const supabase = VITE_SUPABASE_URL ? new URL(VITE_SUPABASE_URL) : undefined;
  if (supabase && !["https:", "http:"].includes(supabase.protocol)) {
    throw new Error("VITE_SUPABASE_URL must be an HTTP or HTTPS URL");
  }
  const connect = supabase
    ? " " + [...new Set([supabase.origin, supabase.origin.replace(/^http/, "ws"), new URL(resumableUploadUrl(supabase.href)).origin])].join(" ")
    : "";
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' https: data: blob:",
    "connect-src 'self'" + connect,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");
  return {
    server: {
      host: "127.0.0.1",
      port: 8081,
      strictPort: true,
    },
    plugins: [react(), {
      name: "wheelsup-content-security-policy",
      apply: "build",
      transformIndexHtml() {
        return [{
          tag: "meta",
          attrs: { "http-equiv": "Content-Security-Policy", content: policy },
          injectTo: "head-prepend",
        }];
      },
    }],
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: "react", test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom)[\\/]/ },
              { name: "supabase", test: /[\\/]node_modules[\\/]@supabase[\\/]/ },
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./src"),
      },
    },
  };
});
