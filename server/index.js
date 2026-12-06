import "./lib/env.js";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { getAccessStatus, issueAccessToken, requireAppAccess } from "./lib/accessGate.js";
import { withCache } from "./lib/cache.js";
import { generateBriefing } from "./services/briefingProvider.js";
import { getCryptoData } from "./services/cryptoProvider.js";
import { getMarkets } from "./services/marketProvider.js";
import { getNews } from "./services/newsProvider.js";
import { SpeechError, synthesizeSpeech } from "./services/speechProvider.js";
import { getWatchlist, parseWatchlistSymbols } from "./services/watchlistProvider.js";
import { getCalendar } from "./services/calendarProvider.js";
import { getDeviceState, getPublicKey, isPushConfigured, removeDevice, saveDevice, sendTest, startPushScheduler } from "./services/pushService.js";

const app = express();
const isProduction = process.env.NODE_ENV === "production" || process.env.RENDER === "true";
const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? (isProduction ? "0.0.0.0" : "localhost");
const corsOrigin = process.env.CORS_ORIGIN ?? (isProduction ? "" : "http://localhost:5173");
const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);
const clientDistPath = path.resolve(currentDir, "../dist");
const clientIndexPath = path.join(clientDistPath, "index.html");

app.use(express.json());
app.use((request, response, next) => {
  if (corsOrigin) {
    response.setHeader("Access-Control-Allow-Origin", corsOrigin);
    response.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, X-NEXUS-ACCESS");
  }

  if (request.method === "OPTIONS") {
    response.status(204).end();
    return;
  }

  next();
});

app.get("/api/health", (_request, response) => {
  response.json({
    ok: true,
    service: "nexus-intel-backend",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.get("/api/access/status", (request, response) => {
  response.json(getAccessStatus(request));
});

app.post("/api/access", (request, response) => {
  try {
    const status = getAccessStatus(request);

    if (!status.required) {
      response.json({
        authorized: true,
        required: false,
        token: null,
      });
      return;
    }

    const access = issueAccessToken(String(request.body?.code ?? ""));

    response.json({
      authorized: true,
      expiresAt: access.expiresAt,
      required: true,
      token: access.token,
      unlockedAt: access.unlockedAt,
    });
  } catch {
    response.status(401).json({
      authorized: false,
      error: {
        message: "Invalid access code.",
      },
      required: true,
    });
  }
});

app.use("/api", requireAppAccess);

app.get("/api/markets", async (_request, response, next) => {
  try {
    response.json(await withCache("markets", 60_000, getMarkets));
  } catch (error) {
    next(error);
  }
});

app.get("/api/news", async (_request, response, next) => {
  try {
    response.json(await withCache("news", 300_000, getNews));
  } catch (error) {
    next(error);
  }
});

app.get("/api/crypto", async (_request, response, next) => {
  try {
    response.json(await withCache("crypto", 60_000, getCryptoData));
  } catch (error) {
    next(error);
  }
});

app.post("/api/briefing", async (request, response, next) => {
  try {
    const mode = request.body?.mode ?? "standard";
    const command = request.body?.command ?? "Good morning";
    const localGreeting = request.body?.localGreeting;
    const personalContext = request.body?.personalContext;
    const personalContextCacheKey = Buffer.from(JSON.stringify(personalContext ?? {})).toString("base64url").slice(0, 96);
    response.json(
      await withCache(`briefing:${mode}:${command.trim().toLowerCase()}:${String(localGreeting ?? "").trim()}:${personalContextCacheKey}`, 30_000, () =>
        generateBriefing({ command, localGreeting, mode, personalContext }),
      ),
    );
  } catch (error) {
    next(error);
  }
});

app.get("/api/push/key", (_request, response) => {
  response.json({ enabled: isPushConfigured(), publicKey: getPublicKey() });
});

app.post("/api/push/subscribe", (request, response) => {
  try {
    if (!isPushConfigured()) {
      response.status(503).json({ error: { message: "Notifications are not set up on the server." } });
      return;
    }
    response.json(saveDevice(request.body?.subscription, request.body?.settings));
  } catch (error) {
    response.status(error?.status ?? 500).json({ error: { message: error instanceof Error ? error.message : "Could not save this device." } });
  }
});

app.post("/api/push/state", (request, response) => {
  response.json(getDeviceState(request.body?.endpoint));
});

app.post("/api/push/unsubscribe", (request, response) => {
  removeDevice(request.body?.endpoint);
  response.json({ ok: true });
});

app.post("/api/push/test", async (request, response) => {
  try {
    await sendTest(request.body?.endpoint);
    response.json({ ok: true });
  } catch (error) {
    response.status(error?.status ?? 500).json({ error: { message: error instanceof Error ? error.message : "Test failed." } });
  }
});

app.get("/api/calendar", async (request, response, next) => {
  try {
    const symbols = parseWatchlistSymbols(request.query.symbols);
    const days = Math.min(30, Math.max(1, Number(request.query.days) || 14));
    response.json(await getCalendar({ symbols, days }));
  } catch (error) {
    next(error);
  }
});

app.get("/api/watchlist", async (request, response, next) => {
  try {
    const symbols = parseWatchlistSymbols(request.query.symbols);
    if (!symbols.length) {
      response.json({ data: { assets: [], unknown: [] }, meta: { cachedAt: new Date().toISOString(), fallback: false, source: "yahoo" } });
      return;
    }
    response.json(await getWatchlist(symbols));
  } catch (error) {
    next(error);
  }
});

app.post("/api/speech", async (request, response, next) => {
  try {
    const { audio, cached } = await synthesizeSpeech({
      text: request.body?.text,
      voice: request.body?.voice,
    });
    response.setHeader("Content-Type", "audio/mpeg");
    response.setHeader("Cache-Control", "private, max-age=21600");
    response.setHeader("X-NEXUS-Speech-Cache", cached ? "hit" : "miss");
    response.send(audio);
  } catch (error) {
    if (error instanceof SpeechError) {
      response.status(error.status).json({ error: { message: error.message } });
      return;
    }
    next(error);
  }
});

app.use("/api", (request, response) => {
  response.status(404).json({
    error: {
      message: `API route not found: ${request.path}`,
    },
  });
});

if (isProduction && existsSync(clientIndexPath)) {
  app.use(express.static(clientDistPath));
  app.use((request, response, next) => {
    if (request.path.startsWith("/api")) {
      next();
      return;
    }

    response.sendFile(clientIndexPath);
  });
}

app.use((error, _request, response, _next) => {
  // Client mistakes (bad JSON, body too large) keep their 4xx status; everything else is a 500.
  const status = Number.isInteger(error?.status) && error.status >= 400 && error.status < 500 ? error.status : 500;
  response.status(status).json({
    error: {
      message: error instanceof Error ? error.message : "Unexpected backend error.",
    },
  });
});

const server = app.listen(port, host, () => {
  console.log(`NEXUS Intel backend listening on http://${host}:${port}`);
  startPushScheduler();
});

server.on("error", (error) => {
  console.error(error);
  process.exitCode = 1;
});
