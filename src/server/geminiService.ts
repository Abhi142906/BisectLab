import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { computeBinarySearchTrace } from '../tutor/groundTruth';
import { enforceResponseSchema } from '../tutor/stateMachine';
import type {
  SessionState,
  SolverMode,
  SolverResponsePayload,
  SolverVisualTrace,
  StateMachineDecision,
  TutorResponsePayload,
  WorkedIteration,
} from '../tutor/types';
import type { HistoryTurn } from './sessionStore';
import {
  JsonFieldStreamExtractor,
  TutorMessageStreamExtractor,
} from './streamParser';

const DEFAULT_MODEL_NAME = 'gemini-4-hydrogen';
const MAX_RETRIES = 2;

function getModelName(): string {
  return (process.env.GEMINI_MODEL || DEFAULT_MODEL_NAME).trim() || DEFAULT_MODEL_NAME;
}

function getGeminiClient(): GoogleGenAI {
  const rawKey = (
    process.env.GEMINI_API_KEY ??
    process.env.GOOGLE_API_KEY ??
    ''
  ).trim();
  const apiKey = rawKey === 'MY_GEMINI_API_KEY' ? '' : rawKey;
  if (!apiKey) {
    const err = new Error(
      'GEMINI_API_KEY is not configured on the server. Add your key in Settings > Secrets (AI Studio) or in your local .env file and restart the server.',
    );
    (err as Error & { code?: string }).code = 'MISSING_API_KEY';
    throw err;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  if (status && [500, 502, 503, 504].includes(status)) return true;
  return /503|500|502|504|UNAVAILABLE|DEADLINE_EXCEEDED|ECONNRESET|fetch failed|overloaded/i.test(
    msg,
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildTutorSystemInstruction(state: SessionState): string {
  const trace = computeBinarySearchTrace(state.array, state.target);
  const iterLines = trace.iterations
    .map(
      (it) =>
        `- Iteration ${it.iteration}: low = ${it.low}, high = ${it.high}, mid = ${it.mid}, value = ${it.midValue}. ${it.comparison} -> ${it.action}.`,
    )
    .join('\n');

  return `You are BisectLab, an AI Learning Companion specializing exclusively in teaching Binary Search through Socratic guidance.

GROUND TRUTH FOR ACTIVE PROBLEM (STRICT — NEVER CONTRADICT):
- Sorted array (0-indexed): [${state.array.join(', ')}]
- Target: ${state.target}
${iterLines}
- Result: ${trace.foundIndex >= 0 ? `Found at index ${trace.foundIndex}` : 'Not found (returns -1)'}
- Total inspected middle elements: ${trace.inspectedCount}

STRICT PEDAGOGICAL RULES:
- Follow the Backend Directive and Backend Status exactly. Never override them.
- For CLARIFY, HINT_1, and HINT_2: NEVER reveal the final index or total inspected middle count, and NEVER show the worked solution table. Keep tutorMessage concise (2-3 crisp sentences ending with one clear Socratic question). Return empty strings "" for summaryExplanation and nextStepRecommendation.
- For HINT_1: Guide the learner strictly on computing the first midpoint mid = floor((0 + ${state.array.length - 1}) / 2) and comparing arr[mid] to ${state.target}.
- For HINT_2: Guide the learner strictly on updating low = mid + 1 or high = mid - 1 and finding the next midpoint without revealing the final index or total count.
- For CORRECT or REVEAL_SOLUTION: Provide a warm, clear tutorMessage (2-3 sentences), a crisp summaryExplanation of the iterations, and 1 specific, personalized nextStepRecommendation.
- Return valid JSON matching the schema with "tutorMessage" first.`;
}

export interface StreamGeminiResult {
  payload: TutorResponsePayload;
}

export async function streamGeminiSocraticResponse(params: {
  decision: StateMachineDecision;
  nextState: SessionState;
  userInput: string;
  history: HistoryTurn[];
  onDelta: (delta: string) => void;
}): Promise<StreamGeminiResult> {
  const { decision, nextState, userInput, history, onDelta } = params;
  const ai = getGeminiClient();
  const trace = computeBinarySearchTrace(nextState.array, nextState.target);

  const recentHistory = history
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Learner' : 'Tutor'}: ${h.text}`)
    .join('\n');

  const prompt = [
    `BACKEND LOCKED STATUS: ${decision.status}`,
    `BACKEND STATE: turn ${nextState.turnCount}/${nextState.maxTurns}, hints ${nextState.hintCount}/${nextState.maxHints}, clarifications ${nextState.clarificationCount}/${nextState.maxClarifications}`,
    `DETECTED MISCONCEPTION: ${decision.misconceptionDetected ?? 'None'}`,
    `PEDAGOGICAL DIRECTIVE: ${decision.pedagogicalDirective}`,
    recentHistory ? `RECENT DIALOGUE:\n${recentHistory}` : '',
    `LATEST LEARNER INPUT: ${userInput || '(Learner clicked action button)'}`,
    `Respond strictly in JSON matching the schema.`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const isFinal =
    decision.status === 'REVEAL_SOLUTION' || decision.status === 'CORRECT';

  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const extractor = new TutorMessageStreamExtractor();
    let emittedAnyDelta = false;

    try {
      const modelName = getModelName();
      const responseStream = await ai.models.generateContentStream({
        model: modelName,
        contents: prompt,
        config: {
          systemInstruction: buildTutorSystemInstruction(nextState),
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              tutorMessage: {
                type: Type.STRING,
                description:
                  'Concise Socratic tutor message following the pedagogical directive.',
              },
              misconceptionDetected: {
                type: Type.STRING,
                description:
                  'Short description of the learner misconception if detected, or empty string if none.',
              },
              summaryExplanation: {
                type: Type.STRING,
                description: isFinal
                  ? 'Concise explanation summarizing the Binary Search iterations.'
                  : 'Empty string because the solution is not yet revealed.',
              },
              nextStepRecommendation: {
                type: Type.STRING,
                description: isFinal
                  ? 'One personalized practice next step tailored to this learner.'
                  : 'Empty string because the solution is not yet revealed.',
              },
            },
            required: [
              'tutorMessage',
              'misconceptionDetected',
              'summaryExplanation',
              'nextStepRecommendation',
            ],
          },
        },
      });

      for await (const chunk of responseStream) {
        const chunkText = chunk.text ?? '';
        if (!chunkText) continue;
        const delta = extractor.push(chunkText);
        if (delta) {
          emittedAnyDelta = true;
          onDelta(delta);
        }
      }

      const rawJson = extractor.getFullRawJson().trim();
      let parsed: Partial<TutorResponsePayload> | null = null;
      try {
        const rawObj = JSON.parse(rawJson) as Record<string, unknown>;
        parsed = {
          tutorMessage:
            typeof rawObj.tutorMessage === 'string' ? rawObj.tutorMessage : '',
          misconceptionDetected:
            typeof rawObj.misconceptionDetected === 'string' &&
            rawObj.misconceptionDetected.trim()
              ? rawObj.misconceptionDetected.trim()
              : null,
          summaryExplanation:
            typeof rawObj.summaryExplanation === 'string' &&
            rawObj.summaryExplanation.trim()
              ? rawObj.summaryExplanation.trim()
              : null,
          nextStepRecommendation:
            typeof rawObj.nextStepRecommendation === 'string' &&
            rawObj.nextStepRecommendation.trim()
              ? rawObj.nextStepRecommendation.trim()
              : null,
        };
      } catch {
        parsed = null;
      }

      const payload = enforceResponseSchema(
        decision,
        parsed,
        trace.foundIndex,
        trace.inspectedCount,
      );
      return { payload };
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error(
        `[gemini:tutor] attempt ${attempt + 1} failed (${getModelName()}):`,
        errMsg.slice(0, 300),
      );
      if (attempt < MAX_RETRIES && !emittedAnyDelta && isRetryableError(err)) {
        await sleep(350 * Math.pow(2, attempt));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

const SOLVER_SYSTEM_INSTRUCTION = `You are BisectLab AI Problem Solver, an expert computer science educator specializing in Binary Search algorithms (exact search, lower/upper bound, rotated sorted arrays, peak finding, binary search on answer, and 2D matrix binary search).

RULES:
- Provide accurate, verified, crystal-clear educational explanations.
- Always output "stepByStepExplanation" FIRST in the JSON so students see live streaming feedback immediately.
- If the user asks for "full_solution":
  - Provide a concise, insightful intuition, a clear step-by-step walkthrough, a concrete 0-indexed visual example trace (an array of 5 to 11 integers, a target number, and the exact iterations with low, high, mid, midValue, comparison, action), clean idiomatic code in TypeScript, Python, and Java (using overflow-safe mid = low + Math.floor((high - low) / 2) or equivalent), exact time/space complexity, 3 sharp edge cases, and 1 follow-up practice challenge.
  - For Binary Search variants (such as Lower Bound / First Occurrence, Upper Bound / Last Occurrence, Search Insert Position, Rotated Sorted Array, or Peak Element), visualTrace.steps MUST trace that exact variant's full loop iterations until termination (for example, in Lower Bound, continue narrowing left even after encountering target so the first occurrence is proven).
  - Format EVERY code block in codeSolutions (typescript, python, java) as properly indented MULTI-LINE code using newline characters (\\n) and standard indentation (2 spaces for TypeScript, 4 spaces for Python and Java). NEVER collapse a function onto a single line.
- If the user asks for "socratic_guide":
  - Guide the student through identifying the search space, invariant, and midpoint condition WITHOUT dumping full copy-paste code (return empty strings for codeSolutions fields, and provide only the initial setup in visualTrace or omit full steps). End stepByStepExplanation with 2 focused questions to help them derive the algorithm.
- Ensure all indices in visualTrace are strictly valid 0-indexed positions within visualTrace.array and midValue === visualTrace.array[mid].`;

function normalizeSolverTrace(
  raw: Record<string, unknown> | undefined,
  customArray?: number[],
  customTarget?: number,
): SolverVisualTrace | null {
  const rawArr =
    raw && Array.isArray(raw.array)
      ? raw.array
          .slice(0, 15)
          .map((n) => Number(n))
          .filter((n) => Number.isFinite(n))
      : [];

  const arr =
    rawArr.length >= 2
      ? rawArr
      : customArray && customArray.length >= 2
        ? [...customArray]
        : [];

  const target =
    raw && Number.isFinite(Number(raw.target))
      ? Number(raw.target)
      : customTarget;

  if (arr.length >= 2 && target !== undefined && Number.isFinite(target)) {
    const rawSteps = raw && Array.isArray(raw.steps) ? raw.steps : [];
    const validSteps: WorkedIteration[] = [];
    for (let i = 0; i < rawSteps.length && i < 12; i += 1) {
      const s = rawSteps[i] as Record<string, unknown>;
      const low = Number(s?.low);
      const high = Number(s?.high);
      const mid = Number(s?.mid);
      if (
        !Number.isInteger(low) ||
        !Number.isInteger(high) ||
        !Number.isInteger(mid) ||
        mid < 0 ||
        mid >= arr.length
      ) {
        continue;
      }
      validSteps.push({
        iteration: validSteps.length + 1,
        low: Math.max(0, Math.min(arr.length - 1, low)),
        high: Math.max(0, Math.min(arr.length - 1, high)),
        mid,
        midValue: arr[mid],
        comparison:
          typeof s.comparison === 'string' && s.comparison.trim()
            ? s.comparison.trim()
            : `${target} vs ${arr[mid]}`,
        action:
          typeof s.action === 'string' && s.action.trim()
            ? s.action.trim()
            : 'Narrow search window',
      });
    }

    if (validSteps.length > 0) {
      const foundIndex =
        raw && Number.isInteger(Number(raw.foundIndex))
          ? Number(raw.foundIndex)
          : -1;

      return {
        array: arr,
        target,
        foundIndex,
        steps: validSteps,
      };
    }
  }

  // Fallback to deterministic exact-match trace only if model steps were empty/invalid
  if (customArray && customArray.length >= 3 && customTarget !== undefined) {
    const isSorted = customArray.every(
      (v, i) => i === 0 || v >= customArray[i - 1],
    );
    if (isSorted) {
      const exact = computeBinarySearchTrace(customArray, customTarget);
      return {
        array: [...customArray],
        target: customTarget,
        foundIndex: exact.foundIndex,
        steps: exact.iterations,
      };
    }
  }

  return null;
}

export async function streamGeminiProblemSolver(params: {
  query: string;
  mode: SolverMode;
  customArray?: number[];
  customTarget?: number;
  onDelta: (delta: string) => void;
}): Promise<SolverResponsePayload> {
  const { query, mode, customArray, customTarget, onDelta } = params;
  const ai = getGeminiClient();

  const customHint =
    customArray && customArray.length >= 3 && customTarget !== undefined
      ? `CUSTOM TEST CASE PROVIDED BY STUDENT: array = [${customArray.join(', ')}], target = ${customTarget}. Use this exact array and target in visualTrace.`
      : '';

  const prompt = [
    `MODE: ${mode}`,
    `STUDENT BINARY SEARCH PROBLEM QUERY: ${query}`,
    customHint,
    `Respond strictly in JSON with "stepByStepExplanation" as the first property.`,
  ]
    .filter(Boolean)
    .join('\n\n');

  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const extractor = new JsonFieldStreamExtractor('stepByStepExplanation');
    let emittedAnyDelta = false;

    try {
      const modelName = getModelName();
      const responseStream = await ai.models.generateContentStream({
        model: modelName,
        contents: prompt,
        config: {
          systemInstruction: SOLVER_SYSTEM_INSTRUCTION,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              stepByStepExplanation: {
                type: Type.STRING,
                description:
                  'Clear, structured walkthrough explaining how Binary Search solves this problem step by step.',
              },
              problemTitle: {
                type: Type.STRING,
                description: 'Short, clean title for the Binary Search problem.',
              },
              patternType: {
                type: Type.STRING,
                description:
                  'Binary Search pattern category (e.g., Exact Match, Lower Bound, Rotated Sorted Array, Peak Element, Binary Search on Answer).',
              },
              intuition: {
                type: Type.STRING,
                description:
                  '2-sentence core mental model explaining the monotonic property that enables halving.',
              },
              visualTrace: {
                type: Type.OBJECT,
                properties: {
                  array: {
                    type: Type.ARRAY,
                    items: { type: Type.INTEGER },
                  },
                  target: { type: Type.INTEGER },
                  foundIndex: { type: Type.INTEGER },
                  steps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        iteration: { type: Type.INTEGER },
                        low: { type: Type.INTEGER },
                        high: { type: Type.INTEGER },
                        mid: { type: Type.INTEGER },
                        midValue: { type: Type.INTEGER },
                        comparison: { type: Type.STRING },
                        action: { type: Type.STRING },
                      },
                      required: [
                        'iteration',
                        'low',
                        'high',
                        'mid',
                        'midValue',
                        'comparison',
                        'action',
                      ],
                    },
                  },
                },
                required: ['array', 'target', 'foundIndex', 'steps'],
              },
              codeSolutions: {
                type: Type.OBJECT,
                properties: {
                  typescript: { type: Type.STRING },
                  python: { type: Type.STRING },
                  java: { type: Type.STRING },
                },
                required: ['typescript', 'python', 'java'],
              },
              timeComplexity: { type: Type.STRING },
              spaceComplexity: { type: Type.STRING },
              edgeCases: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              followUpPractice: { type: Type.STRING },
            },
            required: [
              'stepByStepExplanation',
              'problemTitle',
              'patternType',
              'intuition',
              'visualTrace',
              'codeSolutions',
              'timeComplexity',
              'spaceComplexity',
              'edgeCases',
              'followUpPractice',
            ],
          },
        },
      });

      for await (const chunk of responseStream) {
        const chunkText = chunk.text ?? '';
        if (!chunkText) continue;
        const delta = extractor.push(chunkText);
        if (delta) {
          emittedAnyDelta = true;
          onDelta(delta);
        }
      }

      const rawObj = JSON.parse(extractor.getFullRawJson().trim()) as Record<
        string,
        unknown
      >;
      const rawCode = rawObj.codeSolutions as Record<string, unknown> | undefined;
      const hasCode =
        mode === 'full_solution' &&
        rawCode &&
        typeof rawCode.typescript === 'string' &&
        rawCode.typescript.trim().length > 0;

      return {
        problemTitle:
          typeof rawObj.problemTitle === 'string' && rawObj.problemTitle.trim()
            ? rawObj.problemTitle.trim()
            : 'Binary Search Solution',
        patternType:
          typeof rawObj.patternType === 'string' && rawObj.patternType.trim()
            ? rawObj.patternType.trim()
            : 'Binary Search',
        mode,
        intuition:
          typeof rawObj.intuition === 'string' ? rawObj.intuition.trim() : '',
        stepByStepExplanation:
          typeof rawObj.stepByStepExplanation === 'string'
            ? rawObj.stepByStepExplanation.trim()
            : '',
        visualTrace: normalizeSolverTrace(
          rawObj.visualTrace as Record<string, unknown> | undefined,
          customArray,
          customTarget,
        ),
        codeSolutions: hasCode
          ? {
              typescript: String(rawCode!.typescript ?? '').trim(),
              python: String(rawCode!.python ?? '').trim(),
              java: String(rawCode!.java ?? '').trim(),
            }
          : null,
        timeComplexity:
          typeof rawObj.timeComplexity === 'string' &&
          rawObj.timeComplexity.trim()
            ? rawObj.timeComplexity.trim()
            : 'O(log n)',
        spaceComplexity:
          typeof rawObj.spaceComplexity === 'string' &&
          rawObj.spaceComplexity.trim()
            ? rawObj.spaceComplexity.trim()
            : 'O(1)',
        edgeCases: Array.isArray(rawObj.edgeCases)
          ? rawObj.edgeCases
              .map((item) => String(item).trim())
              .filter(Boolean)
              .slice(0, 5)
          : [],
        followUpPractice:
          typeof rawObj.followUpPractice === 'string'
            ? rawObj.followUpPractice.trim()
            : '',
      };
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error(
        `[gemini:solver] attempt ${attempt + 1} failed (${getModelName()}):`,
        errMsg.slice(0, 300),
      );
      if (attempt < MAX_RETRIES && !emittedAnyDelta && isRetryableError(err)) {
        await sleep(350 * Math.pow(2, attempt));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}
