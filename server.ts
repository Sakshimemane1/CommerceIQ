import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_QUESTION_CHARS = 1000;
const MAX_HISTORY_ITEMS = 10;
const MAX_HISTORY_CONTENT_CHARS = 2000;
const MAX_CONTEXT_BYTES = 150_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const ANALYST_TIMEOUT_MS = 25_000;

interface RateBucket {
  count: number;
  resetAt: number;
}

export interface ServerAppOptions {
  apiKeyOverride?: string;
  rateLimitMax?: number;
  analystTimeoutMs?: number;
  generateContentFn?: (params: {
    apiKey: string;
    prompt: string;
    systemInstruction: string;
    signal: AbortSignal;
  }) => Promise<string>;
}

function parseAllowedOrigins(): Set<string> {
  const origins = new Set<string>();
  const candidates = [
    process.env.APP_URL,
    ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : []),
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      origins.add(parsed.origin);
    } catch {
      // Ignore malformed origin config entries
    }
  }
  return origins;
}

function isOriginAllowed(req: Request, configuredOrigins: Set<string>): boolean {
  const origin = req.headers.origin;
  if (!origin) return true; // Same-origin non-CORS or server-to-server request

  try {
    const parsedOrigin = new URL(origin);
    if (configuredOrigins.has(parsedOrigin.origin)) return true;

    const host = req.headers['x-forwarded-host'] || req.headers.host;
    if (typeof host === 'string' && parsedOrigin.host === host) {
      return true;
    }
    if (
      parsedOrigin.hostname === 'localhost' ||
      parsedOrigin.hostname === '127.0.0.1'
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function defaultGenerateContent(params: {
  apiKey: string;
  prompt: string;
  systemInstruction: string;
  signal: AbortSignal;
}): Promise<string> {
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const callPromise = ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: params.prompt,
    config: {
      systemInstruction: params.systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return new Promise<string>((resolve, reject) => {
    const onAbort = () => reject(new Error('ANALYST_TIMEOUT'));
    if (params.signal.aborted) {
      onAbort();
      return;
    }
    params.signal.addEventListener('abort', onAbort, { once: true });

    callPromise
      .then((res) => {
        params.signal.removeEventListener('abort', onAbort);
        resolve(res.text ?? 'No response generated.');
      })
      .catch((err) => {
        params.signal.removeEventListener('abort', onAbort);
        reject(err);
      });
  });
}

export function createApp(options: ServerAppOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const configuredOrigins = parseAllowedOrigins();
  const rateLimitMax = options.rateLimitMax ?? RATE_LIMIT_MAX_REQUESTS;
  const timeoutMs = options.analystTimeoutMs ?? ANALYST_TIMEOUT_MS;
  const generateFn = options.generateContentFn ?? defaultGenerateContent;
  const rateBuckets = new Map<string, RateBucket>();

  function checkRateLimit(ip: string): {
    allowed: boolean;
    remaining: number;
    retryAfterSec: number;
  } {
    const now = Date.now();
    if (rateBuckets.size > 500) {
      for (const [key, bucket] of rateBuckets.entries()) {
        if (bucket.resetAt <= now) rateBuckets.delete(key);
      }
    }
    const existing = rateBuckets.get(ip);
    if (!existing || existing.resetAt <= now) {
      rateBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
      return { allowed: true, remaining: Math.max(0, rateLimitMax - 1), retryAfterSec: 0 };
    }
    if (existing.count >= rateLimitMax) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }
    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, rateLimitMax - existing.count),
      retryAfterSec: 0,
    };
  }

  // Baseline Security Headers (iframe-compatible)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Safe CORS policy for /api/* (no wildcard on API endpoints)
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      if (!isOriginAllowed(req, configuredOrigins)) {
        res.status(403).json({ error: 'Origin not permitted.' });
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '512kb' }));

  // Malformed JSON or oversized payload error handler (never leaks stack traces)
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err && typeof err === 'object') {
      const e = err as { type?: string; status?: number };
      if (e.type === 'entity.too.large' || e.status === 413) {
        res.status(413).json({ error: 'Request payload exceeds 512 KB limit.' });
        return;
      }
      if (e.type === 'entity.parse.failed' || e.status === 400) {
        res.status(400).json({ error: 'Malformed JSON request body.' });
        return;
      }
    }
    next(err);
  });

  app.get('/api/health', (_req, res) => {
    const hasKey =
      options.apiKeyOverride !== undefined
        ? Boolean(options.apiKeyOverride)
        : Boolean(process.env.GEMINI_API_KEY);
    res.json({
      ok: true,
      service: 'commerceiq',
      environment: process.env.NODE_ENV === 'production' ? 'production' : 'development',
      hasGeminiKey: hasKey,
      timestamp: new Date().toISOString(),
    });
  });

  app.all('/api/health', (_req, res) => {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method not allowed. Use GET /api/health.' });
  });

  app.post('/api/analyst', async (req, res) => {
    const contentType = req.headers['content-type'] ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      res.status(415).json({ error: 'Content-Type must be application/json.' });
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const rate = checkRateLimit(clientIp);
    res.setHeader('X-RateLimit-Limit', String(rateLimitMax));
    res.setHeader('X-RateLimit-Remaining', String(rate.remaining));
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({
        error: `Rate limit exceeded. Please wait ${rate.retryAfterSec}s before sending another analyst query.`,
      });
      return;
    }

    const apiKey =
      options.apiKeyOverride !== undefined
        ? options.apiKeyOverride
        : process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'AI Analyst is unavailable because GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ error: 'Invalid JSON request payload.' });
      return;
    }

    const { question, context, history } = body as {
      question?: unknown;
      context?: unknown;
      history?: unknown;
    };

    if (typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ error: 'A non-empty question string is required.' });
      return;
    }
    const trimmedQuestion = question.trim();
    if (trimmedQuestion.length > MAX_QUESTION_CHARS) {
      res.status(400).json({
        error: `Question exceeds maximum length of ${MAX_QUESTION_CHARS} characters.`,
      });
      return;
    }

    let safeContext: Record<string, unknown> = {};
    if (context !== undefined) {
      if (typeof context !== 'object' || context === null || Array.isArray(context)) {
        res.status(400).json({ error: 'Context must be a JSON object.' });
        return;
      }
      const serialized = JSON.stringify(context);
      if (Buffer.byteLength(serialized, 'utf8') > MAX_CONTEXT_BYTES) {
        res.status(413).json({
          error: 'Analytical context payload exceeds maximum allowed size.',
        });
        return;
      }
      safeContext = context as Record<string, unknown>;
    }

    const safeHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    if (history !== undefined) {
      if (!Array.isArray(history)) {
        res.status(400).json({ error: 'Conversation history must be an array.' });
        return;
      }
      for (const entry of history.slice(-MAX_HISTORY_ITEMS)) {
        if (
          entry &&
          typeof entry === 'object' &&
          (entry.role === 'user' || entry.role === 'assistant') &&
          typeof entry.content === 'string' &&
          entry.content.trim()
        ) {
          safeHistory.push({
            role: entry.role,
            content: entry.content.trim().slice(0, MAX_HISTORY_CONTENT_CHARS),
          });
        }
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const systemInstruction = [
        'You are the CommerceIQ Senior Business Intelligence & E-commerce Data Analyst.',
        'You answer questions strictly grounded in the computed analytical summary JSON provided by the application.',
        'MANDATORY GUARDRAILS:',
        '1. Cite ONLY exact computed metrics, counts, percentages, and segments present in the context JSON.',
        '2. NEVER invent figures, fabricate trends, extrapolate predictive Customer Lifetime Value (LTV), or claim product profitability/margins (COGS and operating expenses are unavailable in the Olist schema).',
        '3. NEVER claim that a correlation proves causation (e.g., between delivery delays and review scores).',
        '4. Distinguish clearly between Item Sales (order_items.price), Freight Value (order_items.freight_value), and Settled Payments (order_payments.payment_value).',
        '5. Explicitly cite the datasetSource ("demo" Synthetic Demo vs "uploaded" CSV) and any activeFilters when summarizing results.',
        '6. If the context indicates isEmpty=true, missing tables, or insufficient data to answer the question, explicitly state what is missing rather than guessing.',
        '7. Keep responses concise, plain-text markdown, executive-ready, and structured with exact numbers and BRL currency formatting.',
      ].join('\n');

      const conversationContext = safeHistory
        .slice(-6)
        .map((m) => `${m.role === 'user' ? 'User' : 'Analyst'}: ${m.content}`)
        .join('\n\n');

      const prompt = [
        'COMPUTED ANALYTICAL CONTEXT (JSON):',
        JSON.stringify(safeContext, null, 2),
        conversationContext ? `\nRECENT CONVERSATION:\n${conversationContext}` : '',
        `\nUSER QUESTION:\n${trimmedQuestion}`,
      ]
        .filter(Boolean)
        .join('\n');

      const answer = await generateFn({
        apiKey,
        prompt,
        systemInstruction,
        signal: controller.signal,
      });

      res.json({
        answer,
        model: 'gemini-4-hydrogen',
      });
    } catch (err: unknown) {
      const rawMessage = err instanceof Error ? err.message : '';
      if (rawMessage === 'ANALYST_TIMEOUT' || controller.signal.aborted) {
        res.status(504).json({
          error: 'AI Analyst request timed out while waiting for the model. Please try again.',
        });
        return;
      }
      if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
        res.status(403).json({
          error: 'AI Analyst authentication failed on the server. Verify GEMINI_API_KEY permissions.',
        });
        return;
      }
      if (rawMessage.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'Upstream AI quota temporarily exhausted. Please try again shortly.',
        });
        return;
      }
      console.error('AI Analyst error:', rawMessage || 'Unknown error');
      res.status(502).json({
        error: 'AI Analyst service encountered an upstream error. Please try again.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  app.all('/api/analyst', (_req, res) => {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed. Use POST /api/analyst.' });
  });

  // Catch-all for unknown /api/* endpoints so SPA fallback never hides missing API routes
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return app;
}

export async function startServer() {
  const app = createApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const indexPath = path.join(distPath, 'index.html');
    if (!fs.existsSync(indexPath)) {
      console.error(
        `Production build not found at ${indexPath}. Run "npm run build" before starting in production mode.`
      );
    }
    app.use(express.static(distPath, { index: false }));
    app.get('*', (_req, res) => {
      if (!fs.existsSync(indexPath)) {
        res.status(503).send('Application build missing. Run npm run build first.');
        return;
      }
      res.sendFile(indexPath);
    });
  }

  return app.listen(PORT, '0.0.0.0', () => {
    console.log(`CommerceIQ server listening on http://localhost:${PORT}`);
  });
}

const isDirectEntry =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectEntry) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
