import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeBinarySearchTrace,
  PROBLEM_SPEC,
  validateCustomArrayInput,
} from './src/tutor/groundTruth';
import {
  detectPromptInjection,
  enforceResponseSchema,
  evaluateTurn,
} from './src/tutor/stateMachine';
import type { SolverMode, TutorAction } from './src/tutor/types';
import {
  streamGeminiProblemSolver,
  streamGeminiSocraticResponse,
} from './src/server/geminiService';
import {
  buildServerCacheKey,
  buildSolverCacheKey,
  createSession,
  getCachedSolverResponse,
  getCachedTutorResponse,
  getSessionByToken,
  resetSession,
  setCachedSolverResponse,
  setCachedTutorResponse,
} from './src/server/sessionStore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env.local') });
dotenv.config({ path: path.resolve(__dirname, '.env') });

const PORT = Number(process.env.PORT || 3000);
const MAX_INPUT_LENGTH = 1500;

function extractBearerToken(req: Request): string | undefined {
  const auth = req.headers.authorization;
  if (!auth || typeof auth !== 'string') return undefined;
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
  return match ? match[1].trim() : undefined;
}

function sendSseEvent(res: Response, event: string, data: unknown): void {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function mapGeminiError(err: unknown): { message: string; code: string } {
  const msg = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string })?.code ?? 'UPSTREAM_ERROR';

  if (code === 'MISSING_API_KEY') {
    return {
      code: 'MISSING_API_KEY',
      message:
        'Gemini API key is not configured on the server. Open Settings > Secrets to attach your API key.',
    };
  }
  if (/PERMISSION_DENIED|API_KEY_INVALID|403|401/i.test(msg)) {
    return {
      code: 'API_KEY_INVALID',
      message:
        'Gemini API rejected the request credentials. Please verify your API key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
    return {
      code: 'RATE_LIMITED',
      message:
        'Gemini API free-tier quota limit was reached. Wait ~60 seconds for the rate limit to reset, or select a billing-enabled API key in Settings > Secrets for higher quota.',
    };
  }
  return {
    code: 'GEMINI_ERROR',
    message:
      'Unable to reach the Gemini tutoring service right now. Please try submitting again.',
  };
}

const SOLVER_DOMAIN_REGEX =
  /\b(binary|search|sorted|array|rotated|pivot|peak|bound|lower|upper|first|last|occurrence|insert|position|sqrt|square\s+root|matrix|koko|banana|ship|capacity|median|bisect|mid|midpoint|low|high|target|log|monotonic|find|index|element|duplicate|minimum|maximum|split|painter|allocate|books)\b/i;

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  // Immutable curriculum & pinned learning notes (cached locally on client)
  app.get('/api/problem', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json({ problem: PROBLEM_SPEC });
  });

  // Create signed session token (held in client memory only)
  app.post('/api/session', (_req, res) => {
    const { token, session } = createSession();
    res.status(201).json({
      token,
      state: session.state,
    });
  });

  // Fetch authoritative backend session state
  app.get('/api/session/state', (req, res) => {
    const token = extractBearerToken(req);
    const session = getSessionByToken(token);
    if (!session) {
      res.status(401).json({ error: 'Invalid or expired session token.' });
      return;
    }
    res.json({ state: session.state });
  });

  // Reset backend session counters (optionally loading a preset or validated custom sorted array)
  app.post('/api/session/reset', (req, res) => {
    const token = extractBearerToken(req);
    const session = getSessionByToken(token);
    if (!session) {
      res.status(401).json({ error: 'Invalid or expired session token.' });
      return;
    }

    const rawArray = req.body?.array;
    const rawTarget = req.body?.target;
    const rawProblemId =
      typeof req.body?.problemId === 'string' && req.body.problemId.length <= 64
        ? req.body.problemId
        : undefined;

    if (rawArray !== undefined || rawTarget !== undefined) {
      const validated = validateCustomArrayInput(rawArray);
      if (!validated.valid) {
        res.status(400).json({ error: validated.error });
        return;
      }
      const targetNum = Number(rawTarget);
      if (
        !Number.isFinite(targetNum) ||
        !Number.isInteger(targetNum) ||
        Math.abs(targetNum) > 9999
      ) {
        res
          .status(400)
          .json({ error: 'Target must be an integer between -9999 and 9999.' });
        return;
      }
      resetSession(session, {
        problemId: rawProblemId ?? 'custom-problem',
        array: validated.array,
        target: targetNum,
      });
      res.json({ state: session.state });
      return;
    }

    resetSession(session, {
      problemId: session.state.problemId,
      array: session.state.array,
      target: session.state.target,
    });
    res.json({ state: session.state });
  });

  // Streaming Socratic tutor endpoint with strict backend state machine
  app.post('/api/tutor/stream', async (req, res) => {
    const token = extractBearerToken(req);
    const session = getSessionByToken(token);
    if (!session) {
      res.status(401).json({ error: 'Invalid or expired session token.' });
      return;
    }

    const rawAction = req.body?.action;
    const action: TutorAction =
      rawAction === 'hint' || rawAction === 'reveal' ? rawAction : 'submit';
    const rawMessage = typeof req.body?.message === 'string' ? req.body.message : '';

    if (rawMessage.length > MAX_INPUT_LENGTH) {
      res.status(400).json({
        error: `Input exceeds maximum length of ${MAX_INPUT_LENGTH} characters.`,
      });
      return;
    }

    const { nextState, decision } = evaluateTurn(session.state, rawMessage, action);
    const trace = computeBinarySearchTrace(nextState.array, nextState.target);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    if (!decision.shouldUseGemini) {
      const payload = enforceResponseSchema(
        decision,
        null,
        trace.foundIndex,
        trace.inspectedCount,
      );
      session.state = nextState;
      session.updatedAt = Date.now();
      sendSseEvent(res, 'meta', {
        status: payload.status,
        state: nextState,
        cached: false,
      });
      sendSseEvent(res, 'delta', { text: payload.tutorMessage });
      sendSseEvent(res, 'final', {
        payload,
        state: nextState,
        cached: false,
      });
      res.end();
      return;
    }

    const cacheKey = buildServerCacheKey(session.state, action, rawMessage);
    const cachedPayload = getCachedTutorResponse(cacheKey);
    if (cachedPayload) {
      session.state = nextState;
      if (rawMessage.trim()) {
        session.history.push({ role: 'user', text: rawMessage.trim() });
      }
      session.history.push({
        role: 'tutor',
        text: cachedPayload.tutorMessage,
        status: cachedPayload.status,
      });
      session.updatedAt = Date.now();

      sendSseEvent(res, 'meta', {
        status: cachedPayload.status,
        state: nextState,
        cached: true,
      });
      sendSseEvent(res, 'delta', { text: cachedPayload.tutorMessage });
      sendSseEvent(res, 'final', {
        payload: cachedPayload,
        state: nextState,
        cached: true,
      });
      res.end();
      return;
    }

    sendSseEvent(res, 'meta', {
      status: decision.status,
      state: nextState,
      cached: false,
    });

    try {
      const { payload } = await streamGeminiSocraticResponse({
        decision,
        nextState,
        userInput: rawMessage.trim(),
        history: session.history,
        onDelta: (delta) => {
          sendSseEvent(res, 'delta', { text: delta });
        },
      });

      session.state = nextState;
      if (rawMessage.trim()) {
        session.history.push({ role: 'user', text: rawMessage.trim() });
      }
      session.history.push({
        role: 'tutor',
        text: payload.tutorMessage,
        status: payload.status,
      });
      session.updatedAt = Date.now();
      setCachedTutorResponse(cacheKey, payload);

      sendSseEvent(res, 'final', {
        payload,
        state: nextState,
        cached: false,
      });
      res.end();
    } catch (err) {
      const mapped = mapGeminiError(err);
      sendSseEvent(res, 'error', {
        code: mapped.code,
        message: mapped.message,
        state: session.state,
      });
      res.end();
    }
  });

  // Streaming AI Binary Search Problem Solver endpoint
  app.post('/api/solver/stream', async (req, res) => {
    const token = extractBearerToken(req);
    const session = getSessionByToken(token);
    if (!session) {
      res.status(401).json({ error: 'Invalid or expired session token.' });
      return;
    }

    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const mode: SolverMode =
      req.body?.mode === 'socratic_guide' ? 'socratic_guide' : 'full_solution';

    if (!query) {
      res
        .status(400)
        .json({ error: 'Please enter a Binary Search problem or question to solve.' });
      return;
    }
    if (query.length > MAX_INPUT_LENGTH) {
      res.status(400).json({
        error: `Query exceeds maximum length of ${MAX_INPUT_LENGTH} characters.`,
      });
      return;
    }
    if (detectPromptInjection(query)) {
      res.status(400).json({
        error:
          'Please enter a Binary Search algorithm problem (for example, rotated sorted array, first/last occurrence, or peak element).',
      });
      return;
    }

    let customArray: number[] | undefined;
    let customTarget: number | undefined;
    if (Array.isArray(req.body?.customArray) && req.body.customArray.length > 0) {
      const nums = req.body.customArray
        .slice(0, 15)
        .map((n: unknown) => Number(n));
      if (
        nums.length < 3 ||
        nums.some((n: number) => !Number.isInteger(n) || Math.abs(n) > 9999)
      ) {
        res.status(400).json({
          error: 'Custom array must have 3 to 15 integers between -9999 and 9999.',
        });
        return;
      }
      customArray = nums;
    }
    if (req.body?.customTarget !== undefined && req.body?.customTarget !== null && req.body?.customTarget !== '') {
      const t = Number(req.body.customTarget);
      if (!Number.isInteger(t) || Math.abs(t) > 9999) {
        res
          .status(400)
          .json({ error: 'Custom target must be an integer between -9999 and 9999.' });
        return;
      }
      customTarget = t;
    }

    if (!SOLVER_DOMAIN_REGEX.test(query) && !customArray) {
      res.status(400).json({
        error:
          'BisectLab Solver focuses on Binary Search problems. Try asking about sorted arrays, rotated arrays, lower/upper bounds, peak elements, or binary search on answer.',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const cacheKey = buildSolverCacheKey(query, mode, customArray, customTarget);
    const cached = getCachedSolverResponse(cacheKey);
    if (cached) {
      sendSseEvent(res, 'meta', { cached: true, mode });
      sendSseEvent(res, 'delta', { text: cached.stepByStepExplanation });
      sendSseEvent(res, 'final', { payload: cached, cached: true });
      res.end();
      return;
    }

    sendSseEvent(res, 'meta', { cached: false, mode });

    try {
      const payload = await streamGeminiProblemSolver({
        query,
        mode,
        customArray,
        customTarget,
        onDelta: (delta) => {
          sendSseEvent(res, 'delta', { text: delta });
        },
      });

      setCachedSolverResponse(cacheKey, payload);
      sendSseEvent(res, 'final', { payload, cached: false });
      res.end();
    } catch (err) {
      const mapped = mapGeminiError(err);
      sendSseEvent(res, 'error', {
        code: mapped.code,
        message: mapped.message,
      });
      res.end();
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BisectLab server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BisectLab server:', err);
  process.exit(1);
});
