import { PROBLEM_SPEC } from '../tutor/groundTruth';
import type {
  ProblemSpec,
  SessionState,
  SolverHistoryItem,
  SolverMode,
  SolverResponsePayload,
  TutorAction,
  TutorResponsePayload,
  TutorStatus,
} from '../tutor/types';
import { getCachedValue, setCachedValue } from '../utils/localCache';

const PROBLEM_CACHE_KEY = 'problem:binary-search-31:v2';
const PROBLEM_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const SOLVER_HISTORY_KEY = 'solver:history:v1';
const SOLVER_HISTORY_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export async function fetchProblemSpec(): Promise<{
  problem: ProblemSpec;
  fromCache: boolean;
}> {
  const cached = getCachedValue<ProblemSpec>(PROBLEM_CACHE_KEY);
  if (cached.hit && cached.value && Array.isArray(cached.value.presets)) {
    return { problem: cached.value, fromCache: true };
  }

  try {
    const res = await fetch('/api/problem', {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as { problem: ProblemSpec };
    setCachedValue(PROBLEM_CACHE_KEY, data.problem, PROBLEM_CACHE_TTL_MS);
    return { problem: data.problem, fromCache: false };
  } catch {
    setCachedValue(PROBLEM_CACHE_KEY, PROBLEM_SPEC, PROBLEM_CACHE_TTL_MS);
    return { problem: PROBLEM_SPEC, fromCache: true };
  }
}

export async function createBackendSession(): Promise<{
  token: string;
  state: SessionState;
}> {
  const res = await fetch('/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    throw new Error('Could not initialize learning session.');
  }
  return (await res.json()) as { token: string; state: SessionState };
}

export async function resetBackendSession(
  token: string,
  config?: { problemId?: string; array?: number[]; target?: number },
): Promise<{ state: SessionState }> {
  const res = await fetch('/api/session/reset', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(config ?? {}),
  });
  if (!res.ok) {
    let msg = 'Could not reset learning session.';
    try {
      const errBody = (await res.json()) as { error?: string };
      if (errBody?.error) msg = errBody.error;
    } catch {
      // Ignore parse error
    }
    throw new Error(msg);
  }
  return (await res.json()) as { state: SessionState };
}

async function consumeSseStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (eventName: string, data: unknown) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const dispatchEventBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    try {
      const parsed = JSON.parse(dataLines.join('\n')) as unknown;
      onEvent(eventName, parsed);
    } catch {
      // Ignore malformed chunks
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sepIndex: number;
    while ((sepIndex = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, sepIndex).trim();
      buffer = buffer.slice(sepIndex + 2);
      if (block) dispatchEventBlock(block);
    }
  }

  if (buffer.trim()) {
    dispatchEventBlock(buffer.trim());
  }
}

export interface StreamTutorCallbacks {
  onMeta?: (meta: {
    status: TutorStatus;
    state: SessionState;
    cached: boolean;
  }) => void;
  onDelta?: (text: string) => void;
  onFinal?: (result: {
    payload: TutorResponsePayload;
    state: SessionState;
    cached: boolean;
  }) => void;
  onError?: (err: { code: string; message: string; state?: SessionState }) => void;
}

export async function streamTutorTurn(params: {
  token: string;
  message: string;
  action: TutorAction;
  signal?: AbortSignal;
  callbacks: StreamTutorCallbacks;
}): Promise<void> {
  const { token, message, action, signal, callbacks } = params;

  const res = await fetch('/api/tutor/stream', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ message, action }),
    signal,
  });

  if (!res.ok) {
    let errMessage = 'Failed to reach the tutor backend.';
    try {
      const errBody = (await res.json()) as { error?: string };
      if (errBody?.error) errMessage = errBody.error;
    } catch {
      // Ignore JSON parse error
    }
    callbacks.onError?.({
      code: res.status === 401 ? 'SESSION_EXPIRED' : 'HTTP_ERROR',
      message: errMessage,
    });
    return;
  }

  if (!res.body) {
    callbacks.onError?.({
      code: 'NO_STREAM',
      message: 'Streaming response body was unavailable.',
    });
    return;
  }

  await consumeSseStream(res.body, (eventName, parsed) => {
    if (eventName === 'meta') {
      callbacks.onMeta?.(
        parsed as { status: TutorStatus; state: SessionState; cached: boolean },
      );
    } else if (eventName === 'delta') {
      const d = parsed as { text?: string };
      if (typeof d.text === 'string' && d.text.length > 0) {
        callbacks.onDelta?.(d.text);
      }
    } else if (eventName === 'final') {
      callbacks.onFinal?.(
        parsed as {
          payload: TutorResponsePayload;
          state: SessionState;
          cached: boolean;
        },
      );
    } else if (eventName === 'error') {
      callbacks.onError?.(
        parsed as { code: string; message: string; state?: SessionState },
      );
    }
  });
}

export interface StreamSolverCallbacks {
  onMeta?: (meta: { cached: boolean; mode: SolverMode }) => void;
  onDelta?: (text: string) => void;
  onFinal?: (result: {
    payload: SolverResponsePayload;
    cached: boolean;
  }) => void;
  onError?: (err: { code: string; message: string }) => void;
}

export async function streamProblemSolver(params: {
  token: string;
  query: string;
  mode: SolverMode;
  customArray?: number[];
  customTarget?: number;
  signal?: AbortSignal;
  callbacks: StreamSolverCallbacks;
}): Promise<void> {
  const { token, query, mode, customArray, customTarget, signal, callbacks } =
    params;

  const res = await fetch('/api/solver/stream', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      query,
      mode,
      customArray,
      customTarget,
    }),
    signal,
  });

  if (!res.ok) {
    let errMessage = 'Failed to reach the AI Problem Solver.';
    try {
      const errBody = (await res.json()) as { error?: string };
      if (errBody?.error) errMessage = errBody.error;
    } catch {
      // Ignore parse error
    }
    callbacks.onError?.({
      code: res.status === 401 ? 'SESSION_EXPIRED' : 'VALIDATION_ERROR',
      message: errMessage,
    });
    return;
  }

  if (!res.body) {
    callbacks.onError?.({
      code: 'NO_STREAM',
      message: 'Streaming response body was unavailable.',
    });
    return;
  }

  await consumeSseStream(res.body, (eventName, parsed) => {
    if (eventName === 'meta') {
      callbacks.onMeta?.(parsed as { cached: boolean; mode: SolverMode });
    } else if (eventName === 'delta') {
      const d = parsed as { text?: string };
      if (typeof d.text === 'string' && d.text.length > 0) {
        callbacks.onDelta?.(d.text);
      }
    } else if (eventName === 'final') {
      callbacks.onFinal?.(
        parsed as { payload: SolverResponsePayload; cached: boolean },
      );
    } else if (eventName === 'error') {
      callbacks.onError?.(parsed as { code: string; message: string });
    }
  });
}

export function loadSolverHistory(): SolverHistoryItem[] {
  const cached = getCachedValue<SolverHistoryItem[]>(SOLVER_HISTORY_KEY);
  return cached.hit && Array.isArray(cached.value) ? cached.value : [];
}

export function saveSolverHistory(items: SolverHistoryItem[]): void {
  setCachedValue(SOLVER_HISTORY_KEY, items.slice(0, 8), SOLVER_HISTORY_TTL_MS);
}
