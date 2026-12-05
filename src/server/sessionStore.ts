import crypto from 'node:crypto';
import { createInitialSessionState } from '../tutor/stateMachine';
import type {
  SessionState,
  SolverResponsePayload,
  TutorResponsePayload,
} from '../tutor/types';

export interface HistoryTurn {
  role: 'user' | 'tutor';
  text: string;
  status?: string;
}

export interface ServerSession {
  id: string;
  state: SessionState;
  history: HistoryTurn[];
  createdAt: number;
  updatedAt: number;
}

const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_SESSIONS = 1000;
const RESPONSE_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const SOLVER_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_CACHE_ENTRIES = 200;

const SIGNING_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const sessions = new Map<string, ServerSession>();

interface CachedEntry<T> {
  payload: T;
  expiresAt: number;
}
const responseCache = new Map<string, CachedEntry<TutorResponsePayload>>();
const solverCache = new Map<string, CachedEntry<SolverResponsePayload>>();

function signSessionId(sessionId: string): string {
  const sig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(sessionId)
    .digest('base64url');
  return `${sessionId}.${sig}`;
}

export function verifySessionToken(token: string | undefined): string | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [sessionId, providedSig] = parts;
  if (!sessionId || !providedSig || sessionId.length > 64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(sessionId)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length) return null;
  if (!crypto.timingSafeEqual(a, b)) return null;

  return sessionId;
}

function pruneExpiredSessions(): void {
  const now = Date.now();
  for (const [id, session] of sessions.entries()) {
    if (now - session.updatedAt > SESSION_TTL_MS) {
      sessions.delete(id);
    }
  }
  if (sessions.size > MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (oldestKey) sessions.delete(oldestKey);
  }
}

export function createSession(): { token: string; session: ServerSession } {
  pruneExpiredSessions();
  const id = crypto.randomBytes(18).toString('base64url');
  const now = Date.now();
  const session: ServerSession = {
    id,
    state: createInitialSessionState(),
    history: [],
    createdAt: now,
    updatedAt: now,
  };
  sessions.set(id, session);
  return { token: signSessionId(id), session };
}

export function getSessionByToken(token: string | undefined): ServerSession | null {
  const sessionId = verifySessionToken(token);
  if (!sessionId) return null;
  const session = sessions.get(sessionId);
  if (!session) return null;
  if (Date.now() - session.updatedAt > SESSION_TTL_MS) {
    sessions.delete(sessionId);
    return null;
  }
  return session;
}

export function resetSession(
  session: ServerSession,
  config?: { problemId?: string; array?: number[]; target?: number },
): ServerSession {
  session.state = createInitialSessionState(config);
  session.history = [];
  session.updatedAt = Date.now();
  return session;
}

export function buildServerCacheKey(
  state: SessionState,
  action: string,
  input: string,
): string {
  const normalized = input.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${state.problemId}_${state.array.join(',')}_${state.target}:t${state.turnCount}_h${state.hintCount}_c${state.clarificationCount}:${action}:${normalized}`;
}

export function getCachedTutorResponse(key: string): TutorResponsePayload | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    responseCache.delete(key);
    return null;
  }
  responseCache.delete(key);
  responseCache.set(key, entry);
  return entry.payload;
}

export function setCachedTutorResponse(
  key: string,
  payload: TutorResponsePayload,
): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(key, {
    payload,
    expiresAt: Date.now() + RESPONSE_CACHE_TTL_MS,
  });
}

export function buildSolverCacheKey(
  query: string,
  mode: string,
  customArray?: number[],
  customTarget?: number,
): string {
  const norm = query.trim().toLowerCase().replace(/\s+/g, ' ');
  const arrPart = customArray ? customArray.join(',') : 'auto';
  const tgtPart = customTarget !== undefined ? String(customTarget) : 'auto';
  return `solver:${mode}:${arrPart}:${tgtPart}:${norm}`;
}

export function getCachedSolverResponse(key: string): SolverResponsePayload | null {
  const entry = solverCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    solverCache.delete(key);
    return null;
  }
  solverCache.delete(key);
  solverCache.set(key, entry);
  return entry.payload;
}

export function setCachedSolverResponse(
  key: string,
  payload: SolverResponsePayload,
): void {
  if (solverCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = solverCache.keys().next().value;
    if (oldestKey) solverCache.delete(oldestKey);
  }
  solverCache.set(key, {
    payload,
    expiresAt: Date.now() + SOLVER_CACHE_TTL_MS,
  });
}
