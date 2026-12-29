import "dotenv/config";
import fs from "fs";
import express from "express";
import path from "path";
import { registerSeoRoutes, renderSeoHtml, warmSeoCache } from "./server/seo";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import { registerPaymentRoutes } from "./server/payments";
import { registerAddressRoutes } from "./server/address";
import { registerAdminRoutes } from "./server/admin";
import { registerQuickAuthRoutes } from "./server/quickAuth";
import { registerTrackingRoutes } from "./server/tracking";
import { catalogStore } from "./server/catalogStore";
import { publicShopConfig, getGeminiKey } from "./server/settings";

const translationCache = new Map<string, unknown>();

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', true);
  app.use(express.json({ limit: '12mb' }));

  // ── 공개 API ──
  app.get("/api/products", async (_req, res) => {
    try {
      res.json(await catalogStore.listPublic());
    } catch (e: any) {
      console.error('[products]', e);
      res.status(500).json({ error: e.message });
    }
  });

  app.get("/api/shop-config", (_req, res) => res.json(publicShopConfig()));

  // Firebase Storage 이미지 일괄 이전을 위한 허용 도메인 전용 프록시 (SSRF 방지)
  app.get("/api/image-proxy", async (req, res) => {
    try {
      const rawUrl = String(req.query.url || '').trim();
      let parsed: URL;
      try {
        parsed = new URL(rawUrl);
      } catch {
        return res.status(400).json({ error: '잘못된 URL입니다.' });
      }
      const allowedHosts = new Set([
        'usprod.synergyworldwide.com',
        'www.synergyworldwide.com',
        'firebasestorage.googleapis.com',
        'synergyl-hub.firebasestorage.app',
      ]);
      if (parsed.protocol !== 'https:' || !allowedHosts.has(parsed.hostname)) {
        return res.status(403).json({ error: '허용되지 않은 이미지 호스트입니다.' });
      }
      const upstream = await fetch(parsed.toString(), {
        headers: { 'User-Agent': 'SynergyCatalogSync/1.0' },
      });
      if (!upstream.ok) return res.status(upstream.status).json({ error: `upstream ${upstream.status}` });
      const contentType = upstream.headers.get('content-type') || 'image/png';
      if (!contentType.startsWith('image/')) {
        return res.status(400).json({ error: '이미지 응답이 아닙니다.' });
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length > 5 * 1024 * 1024) return res.status(413).json({ error: '이미지가 5MB를 초과합니다.' });
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(buf);
    } catch (e: any) {
      res.status(502).json({ error: e?.message || '이미지 프록시 오류' });
    }
  });

  // 상세페이지 콘텐츠 다국어 번역 (선택 기능 — 관리자 > 설정 > AI 번역 키 필요)
  app.post("/api/translate", async (req, res) => {
    try {
      const apiKey = getGeminiKey();
      const { key, targetLang, payload } = req.body ?? {};
      if (!apiKey) return res.status(503).json({ error: 'GEMINI_API_KEY not configured' });
      if (typeof key !== 'string' || typeof targetLang !== 'string' || !payload) return res.status(400).json({ error: 'bad request' });
      const raw = JSON.stringify(payload);
      if (raw.length > 30000) return res.status(413).json({ error: 'payload too large' });
      if (translationCache.has(key)) return res.json({ payload: translationCache.get(key) });

      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: "gemini-flash-latest",
        contents: [{ role: 'user', parts: [{ text: raw }] }],
        config: {
          systemInstruction: `Translate every string value in the given JSON from Korean into ${targetLang}. Keep the exact same JSON structure and keys. Keep brand names, product names, trademarks (®), units, numbers and percentages unchanged. This is regulated health-product copy: translate faithfully, do not add, strengthen or soften any claim. Return only the JSON.`,
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      });
      const text = (response.text || '{}').replace(/```json/g, '').replace(/```/g, '').trim();
      const translated = JSON.parse(text);
      translationCache.set(key, translated);
      res.json({ payload: translated });
    } catch (error: any) {
      console.error("Translate error:", error?.message);
      res.status(500).json({ error: error.message });
    }
  });

  registerPaymentRoutes(app);
  registerAddressRoutes(app);
  registerTrackingRoutes(app);
  registerQuickAuthRoutes(app);
  registerAdminRoutes(app);
  registerSeoRoutes(app);

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "custom",
    });
    app.use(vite.middlewares);
    app.get(/.*/, async (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      try {
        const rawHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const html = await renderSeoHtml(transformed, req);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).send(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    const indexPath = path.join(distPath, 'index.html');
    const cachedIndexTemplate = fs.existsSync(indexPath)
      ? fs.readFileSync(indexPath, 'utf8')
      : '';
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        immutable: true,
        maxAge: '1y',
      }),
    );
    app.use(express.static(distPath, { index: false, maxAge: '1h' }));
    app.get(/.*/, async (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      try {
        const rawHtml = cachedIndexTemplate || fs.readFileSync(indexPath, 'utf8');
        const html = await renderSeoHtml(rawHtml, req);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).send(html);
      } catch (e) {
        next(e);
      }
    });
  }

  void warmSeoCache();

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}  (admin: http://localhost:${PORT}/admin)`);
  });
}

startServer();
