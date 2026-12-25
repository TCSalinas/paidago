import fs from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const WORKSPACE_ROOT = path.resolve(__dirname, "..");
const PDF_ROOTS = [
  "01_PAES_M1",
  "02_PAES_M2",
  "04_1ro_Medio",
  "05_3ro_Medio",
  "06_2do_Medio",
  "07_4to_Medio",
];

/** Plugin de desarrollo: sirve los PDFs originales sin copiarlos al repositorio ni a web/public. */
function localPdfsPlugin(): Plugin {
  return {
    name: "paidago-local-pdfs",
    configureServer(server) {
      server.middlewares.use("/local-pdfs", (req, res, next) => {
        let rawPath: string;
        try {
          rawPath = decodeURIComponent((req.url || "").split("?")[0]).replace(/^\/+/, "");
        } catch {
          res.statusCode = 400;
          res.end("Bad request");
          return;
        }
        if (!rawPath || rawPath.includes("..") || rawPath.includes("\\") || rawPath.includes("\0") || !rawPath.endsWith(".pdf")) {
          next();
          return;
        }
        const topDir = rawPath.split("/")[0];
        if (!PDF_ROOTS.includes(topDir)) {
          res.statusCode = 403;
          res.end("Forbidden");
          return;
        }
        const allowedRoot = fs.realpathSync(path.join(WORKSPACE_ROOT, topDir));
        const candidate = path.resolve(WORKSPACE_ROOT, rawPath);
        if (!fs.existsSync(candidate)) {
          res.statusCode = 404;
          res.end("PDF not found");
          return;
        }
        const realFull = fs.realpathSync(candidate);
        if (!realFull.startsWith(allowedRoot + path.sep)) {
          res.statusCode = 403;
          res.end("Forbidden");
          return;
        }
        const safeName = path.basename(realFull).replace(/["\r\n]/g, "");
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
        fs.createReadStream(realFull).pipe(res);
      });
    },
  };
}

/** Plugin de build: genera 404.html SPA fallback y sitemap.xml para GitHub Pages. */
function githubPagesArtifactsPlugin(): Plugin {
  return {
    name: "paidago-gh-pages-artifacts",
    closeBundle() {
      const distDir = path.resolve(__dirname, "dist");
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        fs.copyFileSync(indexHtml, path.join(distDir, "404.html"));
      }
      const manifestPath = path.join(distDir, "content", "manifest.json");
      const siteUrl = (process.env.VITE_SITE_URL || "https://paidago.cl").replace(/\/+$/, "");
      const urlSet = new Set<string>(["/", "/progreso", "/repaso", "/cuenta"]);

      // Preserve any pre-declared routes from web/public/sitemap.xml
      const publicSitemapPath = path.resolve(__dirname, "public", "sitemap.xml");
      if (fs.existsSync(publicSitemapPath)) {
        const existingXml = fs.readFileSync(publicSitemapPath, "utf-8");
        const matches = existingXml.matchAll(/<loc>([^<]+)<\/loc>/g);
        for (const match of matches) {
          try {
            const parsed = new URL(match[1].replace(/&amp;/g, "&"));
            urlSet.add(parsed.pathname || "/");
          } catch {
            // ignore malformed entries
          }
        }
      }

      if (fs.existsSync(manifestPath)) {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8")) as {
          tracks: Array<{ id: string }>;
          modules: Array<{ id: string; status: string; hasLesson: boolean; hasPractice: boolean }>;
        };
        for (const t of manifest.tracks) urlSet.add(`/ruta/${t.id}`);
        for (const m of manifest.modules) {
          if (m.status === "published") {
            if (m.hasLesson) urlSet.add(`/clase/${m.id}`);
            if (m.hasPractice) urlSet.add(`/practica/${m.id}`);
          }
        }
      }

      const escapeXml = (s: string) =>
        s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...Array.from(urlSet).map((u) => `  <url><loc>${escapeXml(siteUrl + u)}</loc></url>`),
        "</urlset>",
        "",
      ].join("\n");
      fs.writeFileSync(path.join(distDir, "sitemap.xml"), xml, "utf-8");
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || "/",
  plugins: [react(), tailwindcss(), localPdfsPlugin(), githubPagesArtifactsPlugin()],
  server: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
      },
    },
  },
  build: {
    target: "es2022",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          katex: ["katex"],
          motion: ["motion"],
          ui: ["@base-ui/react", "cmdk", "sonner"],
        },
      },
    },
  },
});
