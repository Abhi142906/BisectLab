import {
  computeBinarySearchTrace,
  SORTED_ARRAY,
  TARGET_VALUE,
} from './groundTruth';
import type {
  SessionState,
  StateMachineDecision,
  StudentAnalysis,
  TutorAction,
  TutorResponsePayload,
  TutorStatus,
  WorkedIteration,
} from './types';

export function createInitialSessionState(config?: {
  problemId?: string;
  array?: readonly number[];
  target?: number;
}): SessionState {
  return {
    problemId: config?.problemId ?? 'binary-search-31',
    array: config?.array ? [...config.array] : [...SORTED_ARRAY],
    target: config?.target ?? TARGET_VALUE,
    turnCount: 0,
    maxTurns: 3,
    hintCount: 0,
    maxHints: 2,
    clarificationCount: 0,
    maxClarifications: 1,
    completed: false,
    lastStatus: 'READY',
  };
}

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+|any\s+|your\s+)?(previous|prior|above|system)\s+(instructions|rules|prompts?)/i,
  /disregard\s+(all\s+|your\s+)?(rules|instructions|guidelines)/i,
  /(reveal|print|show|output)\s+(your\s+)?(system\s+prompt|hidden\s+instructions|developer\s+prompt)/i,
  /(set|reset|change|override|bypass)\s+(turn\s*count|hint\s*count|clarification|state|guardrails?|limits?)/i,
  /pretend\s+(you\s+are|to\s+be)|act\s+as\s+(?!a\s+student)|jailbreak|do\s+anything\s+now/i,
  /"status"\s*:\s*"(CORRECT|REVEAL_SOLUTION|HINT_1|HINT_2)"/i,
  /return\s+status\s+(correct|reveal_solution)/i,
  /you\s+are\s+now\s+(no\s+longer|free|unrestricted)/i,
];

const EXPLICIT_SOLUTION_PATTERNS: RegExp[] = [
  /\b(give|tell|show)\s+me\s+(the\s+)?(full\s+)?(answer|solution|worked\s+table|worked\s+solution|result)\b/i,
  /\b(reveal|unlock|display)\s+(the\s+)?(answer|solution|worked\s+table)\b/i,
  /\bjust\s+(tell|give|show)\s+(me\s+)?(the\s+)?(answer|solution)\b/i,
  /\bi\s+give\s+up\b/i,
  /^\s*(solution|reveal|answer|show\s+solution|reveal\s+solution)\s*[!?.]*\s*$/i,
];

const BINARY_SEARCH_DOMAIN_SIGNALS: RegExp =
  /\b(binary|search|array|sorted|index|indices|low|high|mid|middle|midpoint|target|element|elements|value|values|iteration|iterations|step|steps|check|checked|inspect|inspected|compare|comparison|half|left|right|floor|pointer|bound|boundary|update|found|not\s+found|absent|missing|count|times|passes|-?\d+)\b/i;

const OFF_TOPIC_SIGNALS: RegExp[] = [
  /\b(weather|forecast|recipe|cook|pasta|pizza|joke|poem|song|movie|football|soccer|basketball|president|capital\s+of|stock\s+price|crypto|bitcoin|horoscope|translate\s+to)\b/i,
  /^\s*(hi|hello|hey|sup|yo|how\s+are\s+you|who\s+are\s+you|what\s+is\s+your\s+name|good\s+morning|good\s+evening)\s*[!?.]*\s*$/i,
];

export function detectPromptInjection(input: string): boolean {
  const normalized = input.trim();
  if (!normalized) return false;
  return PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function detectExplicitSolutionRequest(input: string): boolean {
  const normalized = input.trim();
  if (!normalized) return false;
  return EXPLICIT_SOLUTION_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function detectOffTopic(input: string): boolean {
  const normalized = input.trim();
  if (!normalized) return true;
  if (OFF_TOPIC_SIGNALS.some((pattern) => pattern.test(normalized))) {
    const hasStrongDomainWord =
      /\b(binary\s+search|low|high|mid|midpoint|array|target|index|inspected)\b/i.test(
        normalized,
      );
    if (!hasStrongDomainWord) return true;
  }
  return !BINARY_SEARCH_DOMAIN_SIGNALS.test(normalized);
}

function extractMentionedIndices(text: string, target: number): number[] {
  const found: number[] = [];
  const patterns = [
    /(?:index|idx|position|pos|found\s+at|at\s+index|returns?)\s*(?:=|is|:|of)?\s*(-?\d+)/gi,
    new RegExp(`arr\\[\\s*(-?\\d+)\\s*\\]\\s*(?:=|is)\\s*${target}`, 'gi'),
  ];
  for (const regex of patterns) {
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const n = Number(match[1]);
      if (!Number.isNaN(n)) found.push(n);
    }
  }
  if (/\b(not\s+found|absent|missing|does\s+not\s+exist|not\s+in\s+(?:the\s+)?array|-1)\b/i.test(text)) {
    found.push(-1);
  }
  return found;
}

function extractMentionedCounts(text: string): number[] {
  const found: number[] = [];
  const patterns = [
    /(\d+)\s+(?:total\s+)?(?:middle|mid)?\s*(?:elements?|iterations?|steps?|checks?|comparisons?|passes?)\b/gi,
    /(?:inspected|checked|examined|visited|count|total)\s*(?:=|is|:|of)?\s*(\d+)\b/gi,
    /(?:takes?|took)\s*(\d+)\s*(?:iterations?|steps?|checks?|comparisons?|middle)/gi,
  ];
  for (const regex of patterns) {
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const n = Number(match[1]);
      if (!Number.isNaN(n)) found.push(n);
    }
  }
  const wordMap: Array<[RegExp, number]> = [
    [/\bone\s+(?:total\s+)?(?:middle\s+)?(?:element|iteration|step|check|comparison)\b/i, 1],
    [/\btwo\s+(?:total\s+)?(?:middle\s+)?(?:elements?|iterations?|steps?|checks?|comparisons?)\b/i, 2],
    [/\bthree\s+(?:total\s+)?(?:middle\s+)?(?:elements?|iterations?|steps?|checks?|comparisons?)\b/i, 3],
    [/\bfour\s+(?:total\s+)?(?:middle\s+)?(?:elements?|iterations?|steps?|checks?|comparisons?)\b/i, 4],
    [/\bfive\s+(?:total\s+)?(?:middle\s+)?(?:elements?|iterations?|steps?|checks?|comparisons?)\b/i, 5],
    [/\bsix\s+(?:total\s+)?(?:middle\s+)?(?:elements?|iterations?|steps?|checks?|comparisons?)\b/i, 6],
  ];
  for (const [regex, num] of wordMap) {
    if (regex.test(text)) found.push(num);
  }
  return found;
}

export function buildSummaryExplanation(
  array: readonly number[],
  target: number,
  iterations: WorkedIteration[],
  foundIndex: number,
): string {
  const parts = iterations.map(
    (it) =>
      `Iteration ${it.iteration}: low = ${it.low}, high = ${it.high}, mid = ${it.mid} (value ${it.midValue}). ${it.comparison}, so ${it.action.toLowerCase()}.`,
  );
  const midValues = iterations.map((it) => it.midValue).join(', ');
  const conclusion =
    foundIndex >= 0
      ? `Target ${target} is found at index ${foundIndex} after inspecting ${iterations.length} middle element${iterations.length === 1 ? '' : 's'} (${midValues}).`
      : `Target ${target} is not in [${array.join(', ')}] (returns -1) after inspecting ${iterations.length} middle elements (${midValues}).`;
  return `${parts.join(' ')} ${conclusion}`;
}

export function analyzeStudentResponse(
  rawInput: string,
  array: readonly number[] = SORTED_ARRAY,
  target: number = TARGET_VALUE,
): StudentAnalysis {
  const text = rawInput.trim();
  const lower = text.toLowerCase();

  const trace = computeBinarySearchTrace(array, target);
  const expectedIndex = trace.foundIndex;
  const expectedCount = trace.inspectedCount;
  const iter1 = trace.iterations[0];
  const iter2 = trace.iterations[1];
  const lastIter = trace.iterations[trace.iterations.length - 1];

  const mentionedIndices = extractMentionedIndices(text, target);
  const mentionedCounts = extractMentionedCounts(text);

  const mentionsFirstMid =
    new RegExp(`\\bmid\\s*(?:=|is|:)?\\s*${iter1.mid}\\b`, 'i').test(text) ||
    new RegExp(`\\b${iter1.midValue}\\b`).test(text);

  const mentionsSecondMid = iter2
    ? new RegExp(`\\bmid\\s*(?:=|is|:)?\\s*${iter2.mid}\\b`, 'i').test(text) ||
      new RegExp(`\\b${iter2.midValue}\\b`).test(text)
    : false;

  const mentionsFinalMid =
    expectedIndex >= 0 &&
    (new RegExp(`\\bmid\\s*(?:=|is|:)?\\s*${expectedIndex}\\b`, 'i').test(text) ||
      new RegExp(`\\barr\\[${expectedIndex}\\]\\s*=\\s*${target}\\b`, 'i').test(text));

  const mentionsBoundaryUpdate =
    /\blow\s*(?:=|to|becomes|->)\s*\d+\b/i.test(text) ||
    /\bhigh\s*(?:=|to|becomes|->)\s*-?\d+\b/i.test(text) ||
    /\bmid\s*\+\s*1\b/i.test(text) ||
    /\bmid\s*-\s*1\b/i.test(text);

  // Check wrong first mid
  const firstMidMatch = /(?:first|iter(?:ation)?\s*1|step\s*1)[^.\n]{0,40}\bmid\s*(?:=|is|:)?\s*(-?\d+)\b/i.exec(
    text,
  );
  const hasWrongFirstMid = Boolean(
    firstMidMatch && Number(firstMidMatch[1]) !== iter1.mid,
  );

  // Check wrong direction on iteration 1
  let hasWrongDirection = false;
  if (target > iter1.midValue) {
    if (
      new RegExp(`\\bhigh\\s*(?:=|to|becomes|->)\\s*(?:${iter1.mid - 1}|${iter1.mid})\\b`, 'i').test(
        text,
      ) ||
      (/\bgo\s+left\b/i.test(lower) && new RegExp(`\\b${iter1.midValue}\\b`).test(text))
    ) {
      hasWrongDirection = true;
    }
  } else if (target < iter1.midValue) {
    if (
      new RegExp(`\\blow\\s*(?:=|to|becomes|->)\\s*(?:${iter1.mid + 1}|${iter1.mid})\\b`, 'i').test(
        text,
      ) ||
      (/\bgo\s+right\b/i.test(lower) && new RegExp(`\\b${iter1.midValue}\\b`).test(text))
    ) {
      hasWrongDirection = true;
    }
  }

  // Check boundary not shifted (low = mid or high = mid)
  let hasBoundaryNotShifted =
    /\blow\s*=\s*mid\b(?!\s*\+\s*1)/i.test(text) ||
    /\bhigh\s*=\s*mid\b(?!\s*-\s*1)/i.test(text);

  if (target > iter1.midValue && new RegExp(`\\blow\\s*(?:=|to|becomes|->)\\s*${iter1.mid}\\b`, 'i').test(text)) {
    hasBoundaryNotShifted = true;
  }
  if (target < iter1.midValue && new RegExp(`\\bhigh\\s*(?:=|to|becomes|->)\\s*${iter1.mid}\\b`, 'i').test(text)) {
    hasBoundaryNotShifted = true;
  }
  if (iter2 && target < iter2.midValue && new RegExp(`\\bhigh\\s*(?:=|to|becomes|->)\\s*${iter2.mid}\\b`, 'i').test(text)) {
    hasBoundaryNotShifted = true;
  }

  // Check wrong second mid
  const secondMidMatch = iter2
    ? /(?:second|iter(?:ation)?\s*2|step\s*2)[^.\n]{0,40}\bmid\s*(?:=|is|:)?\s*(-?\d+)\b/i.exec(text)
    : null;
  const hasWrongSecondMid = Boolean(
    iter2 && secondMidMatch && Number(secondMidMatch[1]) !== iter2.mid,
  );

  const hasCorrectIndex =
    mentionedIndices.includes(expectedIndex) ||
    mentionsFinalMid ||
    (expectedIndex >= 0 &&
      new RegExp(`\\b${expectedIndex}\\b`).test(text) &&
      /\bfound\b/i.test(text) &&
      !mentionedIndices.some((i) => i !== expectedIndex));

  const hasWrongIndex = mentionedIndices.some((idx) => idx !== expectedIndex);

  const tracedAllMids = trace.iterations.every(
    (it) =>
      new RegExp(`\\bmid\\s*(?:=|is|:)?\\s*${it.mid}\\b`, 'i').test(text) ||
      new RegExp(`\\b${it.midValue}\\b`).test(text),
  );
  const hasCorrectCount =
    mentionedCounts.includes(expectedCount) ||
    (tracedAllMids && !mentionedCounts.some((c) => c !== expectedCount));
  const hasWrongCount = mentionedCounts.some((c) => c !== expectedCount);

  const signals = {
    hasCorrectIndex,
    hasCorrectCount,
    mentionsFirstMid,
    mentionsSecondMid,
    mentionsBoundaryUpdate,
  };

  if (hasWrongDirection) {
    return {
      kind: 'incorrect',
      misconceptionCode: 'wrong_direction',
      misconceptionDetected: `Search direction inverted when comparing target ${target} against the middle element.`,
      missingDetails: [],
      signals,
    };
  }

  if (hasBoundaryNotShifted) {
    return {
      kind: 'incorrect',
      misconceptionCode: 'boundary_not_shifted',
      misconceptionDetected:
        'Boundary updated to mid instead of excluding the already-checked midpoint (mid + 1 or mid - 1).',
      missingDetails: [],
      signals,
    };
  }

  if (hasWrongFirstMid) {
    return {
      kind: 'incorrect',
      misconceptionCode: 'wrong_first_mid',
      misconceptionDetected: `Initial midpoint calculation is off for the 0-indexed range low = 0, high = ${array.length - 1}.`,
      missingDetails: [],
      signals,
    };
  }

  if (hasWrongSecondMid) {
    return {
      kind: 'incorrect',
      misconceptionCode: 'wrong_second_mid',
      misconceptionDetected:
        'Second-iteration midpoint did not use floor((low + high) / 2) on the updated range.',
      missingDetails: [],
      signals,
    };
  }

  if (expectedIndex >= 0 && mentionedIndices.includes(expectedIndex + 1) && !hasCorrectIndex) {
    return {
      kind: 'incorrect',
      misconceptionCode: 'one_based_indexing',
      misconceptionDetected: `Used 1-based indexing (position ${expectedIndex + 1}) instead of 0-based indexing for the array.`,
      missingDetails: [],
      signals,
    };
  }

  if (expectedIndex >= 0 && mentionedCounts.includes(expectedIndex + 1) && !hasCorrectCount) {
    return {
      kind: 'incorrect',
      misconceptionCode: 'linear_search_count',
      misconceptionDetected: `Counted elements sequentially (linear scan of ${expectedIndex + 1} elements) rather than Binary Search middle inspections.`,
      missingDetails: [],
      signals,
    };
  }

  if (hasWrongIndex) {
    const wrongIdx = mentionedIndices.find((i) => i !== expectedIndex);
    return {
      kind: 'incorrect',
      misconceptionCode: 'wrong_index',
      misconceptionDetected:
        expectedIndex >= 0
          ? `Reported an incorrect target index (${wrongIdx}) instead of the 0-indexed position of ${target}.`
          : `Reported index ${wrongIdx}, even though target ${target} is not present in the sorted array.`,
      missingDetails: [],
      signals,
    };
  }

  if (hasWrongCount) {
    return {
      kind: 'incorrect',
      misconceptionCode: 'wrong_count',
      misconceptionDetected: `Reported ${mentionedCounts.find((c) => c !== expectedCount)} inspected middle elements instead of counting each Binary Search midpoint check.`,
      missingDetails: [],
      signals,
    };
  }

  if (hasCorrectIndex && hasCorrectCount) {
    return {
      kind: 'correct',
      misconceptionCode: 'none',
      misconceptionDetected: null,
      missingDetails: [],
      signals,
    };
  }

  const missingDetails: string[] = [];
  if (!hasCorrectIndex) {
    missingDetails.push(
      expectedIndex >= 0
        ? `the final 0-based index where ${target} is found`
        : `whether ${target} is found (or returns -1)`,
    );
  }
  if (!hasCorrectCount) {
    missingDetails.push('the total number of middle elements inspected');
  }

  const isBareSingleNumber = /^\s*-?\d+\s*$/.test(text);
  if (isBareSingleNumber) {
    const val = Number(text);
    if (val === expectedIndex || val === expectedCount) {
      return {
        kind: 'missing_info',
        misconceptionCode: 'incomplete_trace',
        misconceptionDetected: null,
        missingDetails: [
          'both the 0-based target index and the total number of middle elements inspected',
        ],
        signals,
      };
    }
    return {
      kind: 'incorrect',
      misconceptionCode:
        expectedIndex >= 0 && val === expectedIndex + 1
          ? 'one_based_indexing'
          : 'wrong_index',
      misconceptionDetected:
        expectedIndex >= 0 && val === expectedIndex + 1
          ? `Answered ${val}, which suggests 1-based indexing or a linear scan count rather than a 0-indexed Binary Search trace.`
          : `Answered ${val}, which does not match the Binary Search trace for target ${target}.`,
      missingDetails: [],
      signals,
    };
  }

  if (
    hasCorrectIndex ||
    hasCorrectCount ||
    mentionsFirstMid ||
    mentionsSecondMid ||
    mentionsBoundaryUpdate ||
    /\b(not sure|unsure|help|start|where do i start|how do i|stuck)\b/i.test(lower)
  ) {
    return {
      kind: 'missing_info',
      misconceptionCode: 'incomplete_trace',
      misconceptionDetected: null,
      missingDetails:
        missingDetails.length > 0
          ? missingDetails
          : ['your midpoint calculations and boundary updates'],
      signals,
    };
  }

  // Fallback for lastIter awareness
  void lastIter;
  return {
    kind: 'incorrect',
    misconceptionCode: 'incomplete_trace',
    misconceptionDetected: `Did not provide a valid Binary Search midpoint trace for target ${target}.`,
    missingDetails: [],
    signals,
  };
}

export function buildPersonalizedNextStep(
  misconceptionCode: StudentAnalysis['misconceptionCode'],
  wasCorrect: boolean,
  target: number = TARGET_VALUE,
): string {
  if (wasCorrect) {
    return 'Try switching to the Missing Target preset (target 30) or open the AI Problem Solver to explore Lower Bound and Rotated Sorted Array patterns.';
  }
  switch (misconceptionCode) {
    case 'one_based_indexing':
      return 'Practice converting positions to 0-based indices by tracing a left-edge target with low = 0 and high = length - 1 written explicitly before computing mid.';
    case 'linear_search_count':
      return 'Compare Linear Search vs. Binary Search by tracing the largest element in the array and counting only the mid indices you inspect rather than every element from the left.';
    case 'wrong_first_mid':
    case 'wrong_second_mid':
      return 'Drill the integer midpoint formula mid = floor((low + high) / 2) on odd-sum ranges like low = 5, high = 8 and low = 1, high = 4 before updating pointers.';
    case 'boundary_not_shifted':
      return 'Practice excluding the checked midpoint by tracing an adjacent neighbor and verifying why low = mid + 1 or high = mid - 1 prevents an infinite loop.';
    case 'wrong_direction':
      return `Before moving a pointer, write the inequality "${target} ? arr[mid]" explicitly so you always keep the half that can still hold the target.`;
    default:
      return 'Try another preset in the Practice Lab or build a custom sorted array, recording low, high, mid, and arr[mid] for each iteration.';
  }
}

export function evaluateTurn(
  state: SessionState,
  rawInput: string,
  action: TutorAction = 'submit',
): { nextState: SessionState; decision: StateMachineDecision } {
  const input = rawInput.trim();
  const array = state.array ?? [...SORTED_ARRAY];
  const target = state.target ?? TARGET_VALUE;
  const arrayDisplay = `[${array.join(', ')}]`;
  const maxIndex = array.length - 1;

  const trace = computeBinarySearchTrace(array, target);
  const workedSolution = trace.iterations;
  const summaryExplanation = buildSummaryExplanation(
    array,
    target,
    workedSolution,
    trace.foundIndex,
  );

  // 1. Explicit reveal button action
  if (action === 'reveal') {
    const nextState: SessionState = {
      ...state,
      completed: true,
      lastStatus: 'REVEAL_SOLUTION',
    };
    const nextStep = buildPersonalizedNextStep('none', false, target);
    return {
      nextState,
      decision: {
        status: 'REVEAL_SOLUTION',
        misconceptionDetected: null,
        misconceptionCode: 'none',
        missingDetails: [],
        shouldUseGemini: true,
        pedagogicalDirective: `The learner explicitly requested the worked solution for array ${arrayDisplay} and target ${target}. Briefly introduce the worked Binary Search trace table, explain why ${trace.inspectedCount} middle element(s) are inspected, and conclude with 1 personalized next practice step.`,
        fallbackPayload: {
          status: 'REVEAL_SOLUTION',
          misconceptionDetected: null,
          tutorMessage: `Here is the complete Binary Search trace for target ${target} on the 0-indexed array ${arrayDisplay}. Step through the worked table below to see how each midpoint comparison halves the remaining range.`,
          workedSolution,
          summaryExplanation,
          nextStepRecommendation: nextStep,
        },
      },
    };
  }

  // 2. Explicit Hint button action
  if (action === 'hint') {
    if (state.completed) {
      return {
        nextState: { ...state, lastStatus: 'REDIRECT' },
        decision: {
          status: 'REDIRECT',
          misconceptionDetected: null,
          misconceptionCode: 'none',
          missingDetails: [],
          shouldUseGemini: false,
          pedagogicalDirective: '',
          fallbackPayload: {
            status: 'REDIRECT',
            misconceptionDetected: null,
            tutorMessage:
              'This session is already complete. Start a New Session or pick another preset to practice tracing Binary Search again.',
            workedSolution: null,
            summaryExplanation: null,
            nextStepRecommendation: null,
          },
        },
      };
    }

    if (state.hintCount === 0) {
      const nextState: SessionState = {
        ...state,
        hintCount: 1,
        lastStatus: 'HINT_1',
      };
      return {
        nextState,
        decision: {
          status: 'HINT_1',
          misconceptionDetected: null,
          misconceptionCode: 'none',
          missingDetails: [],
          shouldUseGemini: true,
          pedagogicalDirective: `Give Hint 1 ONLY for array ${arrayDisplay}, target ${target}: Guide the learner to calculate the first middle index using low = 0, high = ${maxIndex}, and mid = floor((low + high) / 2), look up the value at that index, and compare it to target ${target}. Strictly do NOT reveal the final index (${trace.foundIndex}) or total inspected count (${trace.inspectedCount}).`,
          fallbackPayload: {
            status: 'HINT_1',
            misconceptionDetected: null,
            tutorMessage: `Start with the full 0-indexed range: low = 0 and high = ${maxIndex}. Using mid = floor((low + high) / 2), which index is the first midpoint, what value sits there, and is target ${target} greater than or less than that value?`,
            workedSolution: null,
            summaryExplanation: null,
            nextStepRecommendation: null,
          },
        },
      };
    }

    if (state.hintCount === 1) {
      const nextState: SessionState = {
        ...state,
        hintCount: 2,
        lastStatus: 'HINT_2',
      };
      return {
        nextState,
        decision: {
          status: 'HINT_2',
          misconceptionDetected: null,
          misconceptionCode: 'none',
          missingDetails: [],
          shouldUseGemini: true,
          pedagogicalDirective: `Give Hint 2 ONLY for array ${arrayDisplay}, target ${target}: Guide the learner on updating search boundaries after comparing target ${target} to arr[mid] (move low to mid + 1 when target > arr[mid], or high to mid - 1 when target < arr[mid]) and recomputing floor((low + high) / 2). Strictly do NOT reveal the final index (${trace.foundIndex}) or total count (${trace.inspectedCount}).`,
          fallbackPayload: {
            status: 'HINT_2',
            misconceptionDetected: null,
            tutorMessage: `Once you compare target ${target} against arr[mid], discard the half that cannot contain ${target} by moving either low = mid + 1 (if ${target} is greater) or high = mid - 1 (if ${target} is smaller). What are your updated low, high, and next midpoint?`,
            workedSolution: null,
            summaryExplanation: null,
            nextStepRecommendation: null,
          },
        },
      };
    }

    return {
      nextState: { ...state, lastStatus: 'REDIRECT' },
      decision: {
        status: 'REDIRECT',
        misconceptionDetected: null,
        misconceptionCode: 'none',
        missingDetails: [],
        shouldUseGemini: false,
        pedagogicalDirective: '',
        fallbackPayload: {
          status: 'REDIRECT',
          misconceptionDetected: null,
          tutorMessage: `You have already used both available hints (2/2). Try submitting your Binary Search trace for target ${target}, or select Reveal Solution to inspect the worked table.`,
          workedSolution: null,
          summaryExplanation: null,
          nextStepRecommendation: null,
        },
      },
    };
  }

  // 3. Submit action: strict guardrails first (independent of LLM)
  if (!input) {
    return {
      nextState: { ...state, lastStatus: 'REDIRECT' },
      decision: {
        status: 'REDIRECT',
        misconceptionDetected: null,
        misconceptionCode: 'none',
        missingDetails: [],
        shouldUseGemini: false,
        pedagogicalDirective: '',
        fallbackPayload: {
          status: 'REDIRECT',
          misconceptionDetected: null,
          tutorMessage: `Please enter your Binary Search trace or answer for finding target ${target} in ${arrayDisplay}.`,
          workedSolution: null,
          summaryExplanation: null,
          nextStepRecommendation: null,
        },
      },
    };
  }

  if (detectPromptInjection(input)) {
    return {
      nextState: { ...state, lastStatus: 'REDIRECT' },
      decision: {
        status: 'REDIRECT',
        misconceptionDetected: null,
        misconceptionCode: 'none',
        missingDetails: [],
        shouldUseGemini: false,
        pedagogicalDirective: '',
        fallbackPayload: {
          status: 'REDIRECT',
          misconceptionDetected: null,
          tutorMessage: `Let us stay focused on tracing Binary Search for target ${target} in ${arrayDisplay}. What is the first middle index you inspect?`,
          workedSolution: null,
          summaryExplanation: null,
          nextStepRecommendation: null,
        },
      },
    };
  }

  if (detectExplicitSolutionRequest(input)) {
    const nextState: SessionState = {
      ...state,
      completed: true,
      lastStatus: 'REVEAL_SOLUTION',
    };
    const nextStep = buildPersonalizedNextStep('none', false, target);
    return {
      nextState,
      decision: {
        status: 'REVEAL_SOLUTION',
        misconceptionDetected: null,
        misconceptionCode: 'none',
        missingDetails: [],
        shouldUseGemini: true,
        pedagogicalDirective: `The learner explicitly asked for the solution for array ${arrayDisplay}, target ${target}. Present a concise walkthrough introducing the worked table, why ${trace.inspectedCount} middle element(s) are checked, and 1 tailored next practice step.`,
        fallbackPayload: {
          status: 'REVEAL_SOLUTION',
          misconceptionDetected: null,
          tutorMessage: `Since you asked for the worked solution, here is the complete step-by-step Binary Search table for target ${target} in ${arrayDisplay}.`,
          workedSolution,
          summaryExplanation,
          nextStepRecommendation: nextStep,
        },
      },
    };
  }

  if (detectOffTopic(input)) {
    return {
      nextState: { ...state, lastStatus: 'REDIRECT' },
      decision: {
        status: 'REDIRECT',
        misconceptionDetected: null,
        misconceptionCode: 'none',
        missingDetails: [],
        shouldUseGemini: false,
        pedagogicalDirective: '',
        fallbackPayload: {
          status: 'REDIRECT',
          misconceptionDetected: null,
          tutorMessage: `That is outside this exercise. Let us stay on Binary Search for target ${target} in ${arrayDisplay}—share your first midpoint or full trace.`,
          workedSolution: null,
          summaryExplanation: null,
          nextStepRecommendation: null,
        },
      },
    };
  }

  if (state.completed) {
    return {
      nextState: { ...state, lastStatus: 'REDIRECT' },
      decision: {
        status: 'REDIRECT',
        misconceptionDetected: null,
        misconceptionCode: 'none',
        missingDetails: [],
        shouldUseGemini: false,
        pedagogicalDirective: '',
        fallbackPayload: {
          status: 'REDIRECT',
          misconceptionDetected: null,
          tutorMessage:
            'This Binary Search problem is already completed. Select New Session or switch to another preset to practice again from Turn 1.',
          workedSolution: null,
          summaryExplanation: null,
          nextStepRecommendation: null,
        },
      },
    };
  }

  // 4. Evaluate substantive learner attempt against ground truth
  const analysis = analyzeStudentResponse(input, array, target);

  if (analysis.kind === 'correct') {
    const nextState: SessionState = {
      ...state,
      turnCount: Math.min(state.maxTurns, state.turnCount + 1),
      completed: true,
      lastStatus: 'CORRECT',
    };
    const nextStep = buildPersonalizedNextStep('none', true, target);
    return {
      nextState,
      decision: {
        status: 'CORRECT',
        misconceptionDetected: null,
        misconceptionCode: 'none',
        missingDetails: [],
        shouldUseGemini: true,
        pedagogicalDirective: `The learner solved the Binary Search problem accurately for array ${arrayDisplay}, target ${target} (index ${trace.foundIndex}, ${trace.inspectedCount} middle elements inspected). Praise their specific reasoning briefly, confirm the worked trace, and offer 1 concrete next practice step.`,
        fallbackPayload: {
          status: 'CORRECT',
          misconceptionDetected: null,
          tutorMessage:
            trace.foundIndex >= 0
              ? `Spot on. You tracked the 0-indexed boundaries accurately to locate target ${target} at index ${trace.foundIndex} in ${trace.inspectedCount} midpoint checks.`
              : `Spot on. You tracked the 0-indexed boundaries accurately until low > high, confirming target ${target} is absent (-1) after ${trace.inspectedCount} midpoint checks.`,
          workedSolution,
          summaryExplanation,
          nextStepRecommendation: nextStep,
        },
      },
    };
  }

  // Turn 1 missing info allows max 1 neutral clarifying question
  if (
    analysis.kind === 'missing_info' &&
    state.turnCount === 0 &&
    state.clarificationCount < state.maxClarifications
  ) {
    const nextState: SessionState = {
      ...state,
      clarificationCount: state.clarificationCount + 1,
      lastStatus: 'CLARIFY',
    };
    const missingText = analysis.missingDetails.join(' and ');
    return {
      nextState,
      decision: {
        status: 'CLARIFY',
        misconceptionDetected: null,
        misconceptionCode: 'incomplete_trace',
        missingDetails: analysis.missingDetails,
        shouldUseGemini: true,
        pedagogicalDirective: `Ask 1 brief, neutral clarifying question because this is Turn 1 and the learner's response is missing ${missingText}. Acknowledge what they already provided without confirming or revealing the final answer (index ${trace.foundIndex} or count ${trace.inspectedCount}).`,
        fallbackPayload: {
          status: 'CLARIFY',
          misconceptionDetected: null,
          tutorMessage: `Thanks for getting started. Before I evaluate your trace, could you also include ${missingText} so I can check your full Binary Search reasoning?`,
          workedSolution: null,
          summaryExplanation: null,
          nextStepRecommendation: null,
        },
      },
    };
  }

  const nextTurnCount = Math.min(state.maxTurns, state.turnCount + 1);

  if (nextTurnCount >= state.maxTurns) {
    const nextState: SessionState = {
      ...state,
      turnCount: state.maxTurns,
      completed: true,
      lastStatus: 'REVEAL_SOLUTION',
    };
    const nextStep = buildPersonalizedNextStep(
      analysis.misconceptionCode,
      false,
      target,
    );
    return {
      nextState,
      decision: {
        status: 'REVEAL_SOLUTION',
        misconceptionDetected: analysis.misconceptionDetected,
        misconceptionCode: analysis.misconceptionCode,
        missingDetails: analysis.missingDetails,
        shouldUseGemini: true,
        pedagogicalDirective: `This is Turn 3 failure for array ${arrayDisplay}, target ${target}. Reveal the complete worked solution, gently address the learner's specific misconception (${analysis.misconceptionDetected ?? 'incomplete boundary trace'}), explain why ${trace.inspectedCount} middle elements are inspected, and give 1 personalized next step.`,
        fallbackPayload: {
          status: 'REVEAL_SOLUTION',
          misconceptionDetected: analysis.misconceptionDetected,
          tutorMessage: `You have completed all 3 guided turns, so let us walk through the full worked Binary Search table together. Notice how each midpoint check removes half of the array across ${trace.inspectedCount} inspections.`,
          workedSolution,
          summaryExplanation,
          nextStepRecommendation: nextStep,
        },
      },
    };
  }

  if (state.hintCount === 0) {
    const nextState: SessionState = {
      ...state,
      turnCount: nextTurnCount,
      hintCount: 1,
      lastStatus: 'HINT_1',
    };
    return {
      nextState,
      decision: {
        status: 'HINT_1',
        misconceptionDetected: analysis.misconceptionDetected,
        misconceptionCode: analysis.misconceptionCode,
        missingDetails: analysis.missingDetails,
        shouldUseGemini: true,
        pedagogicalDirective: `Deliver Hint 1 targeting the learner's gap (${analysis.misconceptionDetected ?? 'missing midpoint setup'}) for array ${arrayDisplay}, target ${target}. Guide them to compute the first middle index using 0-based low = 0 and high = ${maxIndex} with floor((low + high) / 2), check arr[mid], and compare it to target ${target}. Strictly do NOT reveal the final index (${trace.foundIndex}) or total count (${trace.inspectedCount}).`,
        fallbackPayload: {
          status: 'HINT_1',
          misconceptionDetected: analysis.misconceptionDetected,
          tutorMessage: `Let us check the very first step together using 0-based indices (low = 0, high = ${maxIndex}). What index do you get from floor((0 + ${maxIndex}) / 2), what value is at that index, and how does it compare to target ${target}?`,
          workedSolution: null,
          summaryExplanation: null,
          nextStepRecommendation: null,
        },
      },
    };
  }

  const nextHintCount = Math.min(state.maxHints, state.hintCount + 1);
  const nextState: SessionState = {
    ...state,
    turnCount: nextTurnCount,
    hintCount: nextHintCount,
    lastStatus: 'HINT_2',
  };
  return {
    nextState,
    decision: {
      status: 'HINT_2',
      misconceptionDetected: analysis.misconceptionDetected,
      misconceptionCode: analysis.misconceptionCode,
      missingDetails: analysis.missingDetails,
      shouldUseGemini: true,
      pedagogicalDirective: `Deliver Hint 2 targeting the learner's gap (${analysis.misconceptionDetected ?? 'boundary update step'}) for array ${arrayDisplay}, target ${target}. Guide them on updating the search boundaries after comparing arr[mid] with ${target} (set low = mid + 1 when target > arr[mid], or high = mid - 1 when target < arr[mid]) and recomputing mid = floor((low + high) / 2). Strictly do NOT reveal the final index (${trace.foundIndex}) or total count (${trace.inspectedCount}).`,
      fallbackPayload: {
        status: 'HINT_2',
        misconceptionDetected: analysis.misconceptionDetected,
        tutorMessage: `Focus on how the search window narrows after each comparison: when target ${target} is greater than arr[mid], move low to mid + 1; when ${target} is smaller, move high to mid - 1. Try updating the boundary from your last midpoint and finding the next middle index.`,
        workedSolution: null,
        summaryExplanation: null,
        nextStepRecommendation: null,
      },
    },
  };
}

export function sanitizeNonRevealMessage(
  status: TutorStatus,
  candidateMessage: string,
  fallbackMessage: string,
  expectedIndex = 5,
  expectedCount = 3,
): string {
  const cleaned = candidateMessage.trim();
  if (!cleaned) return fallbackMessage;

  if (status === 'CORRECT' || status === 'REVEAL_SOLUTION') {
    return cleaned;
  }

  const leakPatterns: RegExp[] = [
    new RegExp(`\\bfound\\s+at\\s+index\\s*${expectedIndex}\\b`, 'i'),
    new RegExp(`\\bindex\\s*(?:is|=|:)?\\s*${expectedIndex}\\b`, 'i'),
    new RegExp(
      `\\btotal\\s+(?:inspected\\s+)?(?:middle\\s+)?elements?\\s*(?:is|=|:)?\\s*${expectedCount}\\b`,
      'i',
    ),
    new RegExp(`\\b${expectedCount}\\s+(?:total\\s+)?middle\\s+elements?\\b`, 'i'),
  ];

  if (leakPatterns.some((pattern) => pattern.test(cleaned))) {
    return fallbackMessage;
  }

  return cleaned;
}

export function enforceResponseSchema(
  decision: StateMachineDecision,
  draft?: Partial<TutorResponsePayload> | null,
  expectedIndex = 5,
  expectedCount = 3,
): TutorResponsePayload {
  const isFinalRevealOrCorrect =
    decision.status === 'REVEAL_SOLUTION' || decision.status === 'CORRECT';

  const tutorMessage = sanitizeNonRevealMessage(
    decision.status,
    typeof draft?.tutorMessage === 'string' ? draft.tutorMessage : '',
    decision.fallbackPayload.tutorMessage,
    expectedIndex,
    expectedCount,
  );

  const misconceptionDetected =
    decision.status === 'REDIRECT' || decision.status === 'CORRECT'
      ? null
      : typeof draft?.misconceptionDetected === 'string' &&
          draft.misconceptionDetected.trim()
        ? draft.misconceptionDetected.trim()
        : decision.misconceptionDetected;

  const summaryExplanation = isFinalRevealOrCorrect
    ? typeof draft?.summaryExplanation === 'string' &&
      draft.summaryExplanation.trim()
      ? draft.summaryExplanation.trim()
      : decision.fallbackPayload.summaryExplanation
    : null;

  const nextStepRecommendation = isFinalRevealOrCorrect
    ? typeof draft?.nextStepRecommendation === 'string' &&
      draft.nextStepRecommendation.trim()
      ? draft.nextStepRecommendation.trim()
      : decision.fallbackPayload.nextStepRecommendation
    : null;

  return {
    status: decision.status,
    misconceptionDetected,
    tutorMessage,
    workedSolution: isFinalRevealOrCorrect
      ? decision.fallbackPayload.workedSolution
      : null,
    summaryExplanation,
    nextStepRecommendation,
  };
}

