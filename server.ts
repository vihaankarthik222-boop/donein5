import "dotenv/config";
import express from "express";
import type { Request, Response, NextFunction } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  handleGenerateKit,
  handleGenerateObjections,
  handleQuota,
  handleShrinkStep,
  setSecurityHeaders,
} from "./api/_core.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

function getSafeBaseUrl(): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.origin;
      }
    } catch {
      // Fallback below
    }
  }
  return "https://donein5.vercel.app";
}

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "16kb" }));

app.use((_req: Request, res: Response, next: NextFunction) => {
  setSecurityHeaders(res);
  next();
});

app.get("/robots.txt", (_req: Request, res: Response) => {
  const baseUrl = getSafeBaseUrl();
  res
    .type("text/plain")
    .send(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${baseUrl}/sitemap.xml\n`);
});

app.get("/sitemap.xml", (_req: Request, res: Response) => {
  const baseUrl = getSafeBaseUrl();
  res
    .type("application/xml")
    .send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${baseUrl}/</loc>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>\n`,
    );
});

app.get("/api/quota", (req: Request, res: Response) => {
  void handleQuota(req, res);
});

app.post("/api/generate-kit", (req: Request, res: Response) => {
  void handleGenerateKit(req, res);
});

app.post("/api/shrink-step", (req: Request, res: Response) => {
  void handleShrinkStep(req, res);
});

app.post("/api/generate-objections", (req: Request, res: Response) => {
  void handleGenerateObjections(req, res);
});

// Unknown API routes return clean JSON 404
app.all("/api/*", (_req: Request, res: Response) => {
  res.status(404).json({ error: "API route not found." });
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== "true",
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    } else {
      app.get("*", (_req: Request, res: Response) => {
        res.status(503).send("Build output not found. Run npm run build first.");
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`DoneIn5 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start DoneIn5 server:", err);
  process.exit(1);
});
