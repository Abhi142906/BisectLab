import {
  AlertCircle,
  ArrowRight,
  Check,
  Clock,
  Copy,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  loadSolverHistory,
  saveSolverHistory,
  streamProblemSolver,
} from '../services/tutorClient';
import {
  filterSolverQuestions,
  SOLVER_CATEGORIES,
  SOLVER_QUESTION_BANK,
} from '../tutor/groundTruth';
import type {
  SolverHistoryItem,
  SolverMode,
  SolverQuestionCategory,
  SolverQuestionItem,
  SolverResponsePayload,
} from '../tutor/types';
import { InteractiveArrayStage } from './InteractiveArrayStage';

interface ProblemSolverStudioProps {
  ensureSession: () => Promise<string>;
  onLoadIntoGuidedLab: (array: number[], target: number) => void;
  pendingQuestion: SolverQuestionItem | null;
  onConsumePendingQuestion: () => void;
}

export function ProblemSolverStudio({
  ensureSession,
  onLoadIntoGuidedLab,
  pendingQuestion,
  onConsumePendingQuestion,
}: ProblemSolverStudioProps) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<SolverMode>('full_solution');
  const [showCustomCase, setShowCustomCase] = useState(false);
  const [customArrayText, setCustomArrayText] = useState('');
  const [customTargetText, setCustomTargetText] = useState('');
  const [libraryCategory, setLibraryCategory] =
    useState<SolverQuestionCategory>('All');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [result, setResult] = useState<SolverResponsePayload | null>(null);
  const [wasCached, setWasCached] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTraceStep, setActiveTraceStep] = useState(0);
  const [codeLang, setCodeLang] = useState<'typescript' | 'python' | 'java'>(
    'typescript',
  );
  const [copiedCode, setCopiedCode] = useState(false);
  const [history, setHistory] = useState<SolverHistoryItem[]>(() =>
    loadSolverHistory(),
  );

  const abortRef = useRef<AbortController | null>(null);

  const visibleLibrary = useMemo(
    () => filterSolverQuestions(SOLVER_QUESTION_BANK, libraryCategory, ''),
    [libraryCategory],
  );

  const runSolver = async (
    overrideQuery?: string,
    overrideArrayText?: string,
    overrideTargetText?: string,
  ) => {
    const activeQuery = (overrideQuery ?? query).trim();
    if (!activeQuery) {
      setErrorMessage('Enter a Binary Search problem or select one from the library.');
      return;
    }

    let customArray: number[] | undefined;
    let customTarget: number | undefined;
    const rawArr = (overrideArrayText ?? customArrayText).trim();
    const rawTgt = (overrideTargetText ?? customTargetText).trim();

    if (rawArr) {
      const nums = rawArr
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map(Number);
      if (
        nums.length < 3 ||
        nums.length > 15 ||
        nums.some((n) => !Number.isInteger(n))
      ) {
        setErrorMessage(
          'Custom array must contain 3 to 15 whole integers separated by commas.',
        );
        return;
      }
      customArray = nums;
    }

    if (rawTgt !== '') {
      const t = Number(rawTgt);
      if (!Number.isInteger(t)) {
        setErrorMessage('Custom target must be a whole integer.');
        return;
      }
      customTarget = t;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setErrorMessage(null);
    setStreamingText('');
    setResult(null);
    setWasCached(false);
    setActiveTraceStep(0);
    setIsStreaming(true);

    try {
      const token = await ensureSession();
      await streamProblemSolver({
        token,
        query: activeQuery,
        mode,
        customArray,
        customTarget,
        signal: controller.signal,
        callbacks: {
          onMeta: ({ cached }) => {
            setWasCached(cached);
          },
          onDelta: (delta) => {
            setStreamingText((prev) => prev + delta);
          },
          onFinal: ({ payload, cached }) => {
            setResult(payload);
            setWasCached(cached);
            setActiveTraceStep(0);
            const item: SolverHistoryItem = {
              id: `${Date.now()}`,
              query: activeQuery,
              mode,
              timestamp: Date.now(),
              result: payload,
            };
            setHistory((prev) => {
              const deduped = prev.filter(
                (h) =>
                  h.query.toLowerCase() !== activeQuery.toLowerCase() ||
                  h.mode !== mode,
              );
              const next = [item, ...deduped].slice(0, 8);
              saveSolverHistory(next);
              return next;
            });
          },
          onError: ({ message }) => {
            setErrorMessage(message);
          },
        },
      });
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setErrorMessage(
          'Unable to complete the AI solution request. Please try again.',
        );
      }
    } finally {
      setIsStreaming(false);
    }
  };

  // Auto-launch when a Binary Search topic is chosen from the Left Panel
  useEffect(() => {
    if (!pendingQuestion) return;
    setQuery(pendingQuestion.query);
    setCustomArrayText(pendingQuestion.arrayHint ?? '');
    setCustomTargetText(pendingQuestion.targetHint ?? '');
    setShowCustomCase(Boolean(pendingQuestion.arrayHint));
    onConsumePendingQuestion();
    void runSolver(
      pendingQuestion.query,
      pendingQuestion.arrayHint ?? '',
      pendingQuestion.targetHint ?? '',
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQuestion]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isStreaming) {
      void runSolver();
    }
  };

  const handleSelectExample = (ex: SolverQuestionItem) => {
    setQuery(ex.query);
    setCustomArrayText(ex.arrayHint ?? '');
    setCustomTargetText(ex.targetHint ?? '');
    setShowCustomCase(Boolean(ex.arrayHint));
    void runSolver(ex.query, ex.arrayHint ?? '', ex.targetHint ?? '');
  };

  const handleCopyCode = async () => {
    const code = result?.codeSolutions?.[codeLang];
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard may be blocked in some iframes
    }
  };

  const canSendToGuidedLab = Boolean(
    result?.visualTrace &&
      result.visualTrace.array.length >= 3 &&
      result.visualTrace.array.length <= 15 &&
      result.visualTrace.array.every(
        (v, i, arr) => i === 0 || v >= arr[i - 1],
      ),
  );

  return (
    <div
      id="problem-solver"
      className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start"
    >
      {/* Left Column: Search Input + Categorized Problem Library + Local History */}
      <div className="xl:col-span-5 min-w-0 space-y-5">
        <section
          aria-labelledby="solver-search-heading"
          className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4"
        >
          <div className="space-y-1">
            <div className="text-xs font-medium text-[var(--ink-muted)]">
              AI Binary Search Solver · Streaming Walkthroughs
            </div>
            <h1
              id="solver-search-heading"
              className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]"
            >
              Search Any Binary Search Problem
            </h1>
            <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
              Ask about any Binary Search variation—rotated arrays, lower/upper
              bounds, peak elements, 2D matrices, or your own custom array—and
              get an animated trace with verified code.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="solver-query-input"
                className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5"
              >
                Describe or paste your Binary Search problem
              </label>
              <textarea
                id="solver-query-input"
                rows={3}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                disabled={isStreaming}
                placeholder="e.g., Search for target 0 in rotated sorted array [4, 5, 6, 7, 0, 1, 2] or find first occurrence of 8 in [5, 7, 7, 8, 8, 10]..."
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm sm:text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-primary)] focus:outline-2 focus:outline-offset-0 focus:outline-[var(--accent-primary)]/20 disabled:bg-[var(--bg-elevated)] resize-none"
              />
            </div>

            {/* Mode Toggle + Optional Custom Test Case */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Solution guidance mode"
                className="flex items-center gap-1 p-1 bg-[var(--bg-subtle)] rounded-lg"
              >
                <button
                  type="button"
                  onClick={() => setMode('full_solution')}
                  aria-pressed={mode === 'full_solution'}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'full_solution'
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  Full Solution
                </button>
                <button
                  type="button"
                  onClick={() => setMode('socratic_guide')}
                  aria-pressed={mode === 'socratic_guide'}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'socratic_guide'
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  Socratic Hints
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowCustomCase((prev) => !prev)}
                aria-expanded={showCustomCase}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Custom Test Case</span>
              </button>
            </div>

            {showCustomCase && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg">
                <div className="sm:col-span-8">
                  <label
                    htmlFor="solver-custom-array"
                    className="block text-xs font-medium text-[var(--ink-secondary)] mb-1"
                  >
                    Optional array (3–15 integers)
                  </label>
                  <input
                    id="solver-custom-array"
                    type="text"
                    value={customArrayText}
                    onChange={(e) => setCustomArrayText(e.target.value)}
                    placeholder="5, 7, 7, 8, 8, 10"
                    className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label
                    htmlFor="solver-custom-target"
                    className="block text-xs font-medium text-[var(--ink-secondary)] mb-1"
                  >
                    Target
                  </label>
                  <input
                    id="solver-custom-target"
                    type="number"
                    value={customTargetText}
                    onChange={(e) => setCustomTargetText(e.target.value)}
                    placeholder="8"
                    className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isStreaming}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-sm font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>
                {isStreaming
                  ? 'Generating AI Solution…'
                  : mode === 'full_solution'
                    ? 'Solve & Visualize Problem'
                    : 'Get Socratic Coaching'}
              </span>
            </button>
          </form>
        </section>

        {/* Expanded Categorized Binary Search Problems Library (12 Questions) */}
        <section
          aria-labelledby="example-library-heading"
          className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2
                id="example-library-heading"
                className="text-sm font-semibold text-[var(--ink-primary)]"
              >
                Binary Search Question Bank
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5 tabular-nums">
                {visibleLibrary.length} of {SOLVER_QUESTION_BANK.length} patterns ready
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label="Filter Binary Search question categories"
            className="flex flex-wrap gap-1 p-1 bg-[var(--bg-subtle)] rounded-lg"
          >
            {SOLVER_CATEGORIES.map((cat) => {
              const active = libraryCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLibraryCategory(cat)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
            {visibleLibrary.map((ex) => (
              <button
                key={ex.id}
                type="button"
                disabled={isStreaming}
                onClick={() => handleSelectExample(ex)}
                className="w-full py-2.5 px-2 -mx-2 flex items-center justify-between gap-3 text-left rounded-lg hover:bg-[var(--bg-subtle)] transition-colors disabled:opacity-50 group"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition-colors truncate">
                    {ex.title}
                  </div>
                  <div className="text-xs text-[var(--ink-muted)] truncate">
                    {ex.pattern} · {ex.difficulty}
                  </div>
                </div>
                <ArrowRight
                  className="w-4 h-4 text-[var(--ink-muted)] group-hover:text-[var(--accent-primary)] shrink-0 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        </section>

        {/* Locally Cached Search History */}
        {history.length > 0 && (
          <section
            aria-labelledby="solver-history-heading"
            className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="solver-history-heading"
                className="text-sm font-semibold text-[var(--ink-primary)]"
              >
                Recent Cached Solutions
              </h2>
              <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                {history.length} saved locally
              </span>
            </div>

            <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
              {history.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setQuery(item.query);
                    setMode(item.mode);
                    setResult(item.result);
                    setWasCached(true);
                    setErrorMessage(null);
                    setActiveTraceStep(0);
                  }}
                  className="w-full py-2.5 px-2 -mx-2 flex items-center justify-between gap-3 text-left rounded-lg hover:bg-[var(--bg-subtle)] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--ink-primary)] truncate">
                      {item.result.problemTitle}
                    </div>
                    <div className="text-xs text-[var(--ink-muted)] truncate">
                      {item.result.patternType} ·{' '}
                      {item.mode === 'full_solution'
                        ? 'Full Solution'
                        : 'Socratic Hints'}
                    </div>
                  </div>
                  <Clock
                    className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Right Column: Live Streaming Solution, Visual Trace & Tabbed Code */}
      <div className="xl:col-span-7 min-w-0 space-y-5">
        {errorMessage && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 dark:bg-rose-950/60 dark:border-rose-800 rounded-xl p-4 flex items-start gap-2.5 text-sm text-rose-900 dark:text-rose-200"
          >
            <AlertCircle
              className="w-4 h-4 mt-0.5 shrink-0 text-rose-700 dark:text-rose-300"
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Empty State */}
        {!isStreaming && !result && (
          <section className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 sm:p-8 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-6">
            <div className="space-y-2 max-w-[58ch]">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-primary)]">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Interactive AI Solution Studio</span>
              </div>
              <h2 className="text-xl font-semibold text-[var(--ink-primary)]">
                Visual traces, edge cases, and multi-language code for any
                Binary Search problem
              </h2>
              <p className="text-sm sm:text-base leading-relaxed text-[var(--ink-secondary)]">
                Type your own homework, interview question, or custom test array
                on the left—or launch any of the 12 classic Binary Search
                patterns to watch the animated pointer trace in action.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[var(--border-subtle)] text-sm">
              <div className="space-y-1">
                <h3 className="font-semibold text-[var(--ink-primary)]">
                  1. Animated Trace
                </h3>
                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                  Play, pause, and step through low, mid, and high boundaries on
                  your exact test case.
                </p>
              </div>
              <div className="space-y-1">
                <h3 className="font-semibold text-[var(--ink-primary)]">
                  2. Clean Implementations
                </h3>
                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                  Switch between overflow-safe TypeScript, Python, and Java code
                  with 1-click copy.
                </p>
              </div>
              <div className="space-y-1">
                <h3 className="font-semibold text-[var(--ink-primary)]">
                  3. Edge-Case Guardrails
                </h3>
                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                  Understand loop conditions, off-by-one traps, and complexity
                  guarantees.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => handleSelectExample(SOLVER_QUESTION_BANK[0])}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-sm font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] rounded-lg transition-colors text-left"
              >
                <span>Try First Occurrence (Lower Bound)</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleSelectExample(SOLVER_QUESTION_BANK[4])}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-sm font-medium text-[var(--ink-primary)] bg-[var(--bg-surface)] border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors text-left"
              >
                <span>Try Rotated Sorted Array</span>
              </button>
            </div>
          </section>
        )}

        {/* Live Streaming State */}
        {isStreaming && (
          <section
            aria-live="polite"
            className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                Streaming AI Solution Walkthrough
              </h2>
              <span className="text-xs font-medium text-[var(--accent-primary)]">
                Analyzing search invariant…
              </span>
            </div>
            <div className="text-sm sm:text-base leading-relaxed text-[var(--ink-primary)] whitespace-pre-wrap min-h-[120px]">
              {streamingText ||
                'Building step-by-step trace and complexity breakdown…'}
              <span
                aria-hidden="true"
                className="inline-block w-1.5 h-4 ml-1 align-middle bg-[var(--accent-primary)] animate-pulse"
              />
            </div>
          </section>
        )}

        {/* Completed AI Solution View */}
        {!isStreaming && result && (
          <section className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-6 animate-fade-slide-in">
            {/* Header + Complexity Metadata */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)]">
                  <span className="font-medium text-[var(--accent-primary)]">
                    {result.patternType}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Time {result.timeComplexity}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Space {result.spaceComplexity}
                  </span>
                  {wasCached && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Cached</span>
                    </>
                  )}
                </div>
                <h2 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
                  {result.problemTitle}
                </h2>
              </div>

              {canSendToGuidedLab && result.visualTrace && (
                <button
                  type="button"
                  onClick={() =>
                    onLoadIntoGuidedLab(
                      result.visualTrace!.array,
                      result.visualTrace!.target,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--accent-ink)] bg-[var(--accent-soft)] hover:opacity-90 border border-[var(--accent-border)] rounded-lg transition-opacity whitespace-nowrap shrink-0"
                >
                  <span>Practice in Guided Lab</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Core Intuition */}
            {result.intuition && (
              <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg px-4 py-3 space-y-1">
                <h3 className="text-xs font-semibold text-[var(--ink-primary)]">
                  Core Binary Search Intuition
                </h3>
                <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
                  {result.intuition}
                </p>
              </div>
            )}

            {/* Animated Interactive Visual Trace */}
            {result.visualTrace && result.visualTrace.steps.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                  <span className="font-semibold text-[var(--ink-primary)] text-sm">
                    Visual Trace for Target {result.visualTrace.target}
                  </span>
                  <span className="font-mono tabular-nums">
                    Result:{' '}
                    <strong className="text-[var(--ink-primary)]">
                      {result.visualTrace.foundIndex >= 0
                        ? `Index ${result.visualTrace.foundIndex}`
                        : 'Not found (-1)'}
                    </strong>
                  </span>
                </div>

                <InteractiveArrayStage
                  array={result.visualTrace.array}
                  target={result.visualTrace.target}
                  workedSolution={result.visualTrace.steps}
                  activePlaybackStep={activeTraceStep}
                  onSelectPlaybackStep={setActiveTraceStep}
                  showEfficiencyComparison={false}
                />

                <div className="overflow-x-auto border border-[var(--border-subtle)] rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
                        <th className="py-2 px-3 font-medium">Iter</th>
                        <th className="py-2 px-3 font-medium">low</th>
                        <th className="py-2 px-3 font-medium">high</th>
                        <th className="py-2 px-3 font-medium">mid</th>
                        <th className="py-2 px-3 font-medium">arr[mid]</th>
                        <th className="py-2 px-3 font-medium">Comparison</th>
                        <th className="py-2 px-3 font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)] font-mono tabular-nums">
                      {result.visualTrace.steps.map((step, idx) => (
                        <tr
                          key={step.iteration}
                          onClick={() => setActiveTraceStep(idx)}
                          className={`cursor-pointer transition-colors ${
                            activeTraceStep === idx
                              ? 'bg-[var(--accent-soft)] text-[var(--ink-primary)]'
                              : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--ink-secondary)]'
                          }`}
                        >
                          <td className="py-2 px-3 font-semibold">
                            {step.iteration}
                          </td>
                          <td className="py-2 px-3">{step.low}</td>
                          <td className="py-2 px-3">{step.high}</td>
                          <td className="py-2 px-3 font-semibold text-[var(--accent-primary)]">
                            {step.mid}
                          </td>
                          <td className="py-2 px-3 font-semibold">
                            {step.midValue}
                          </td>
                          <td className="py-2 px-3">{step.comparison}</td>
                          <td className="py-2 px-3 font-sans">{step.action}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Step-by-Step Explanation */}
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                Step-by-Step Walkthrough
              </h3>
              <p className="text-sm sm:text-base leading-relaxed text-[var(--ink-secondary)] whitespace-pre-wrap max-w-[70ch]">
                {result.stepByStepExplanation}
              </p>
            </div>

            {/* Tabbed Code Implementations */}
            {result.codeSolutions && (
              <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    role="tablist"
                    aria-label="Implementation language"
                    className="flex items-center gap-1 p-1 bg-[var(--bg-subtle)] rounded-lg"
                  >
                    {(
                      [
                        ['typescript', 'TypeScript'],
                        ['python', 'Python'],
                        ['java', 'Java'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={codeLang === key}
                        onClick={() => setCodeLang(key)}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          codeLang === key
                            ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    {copiedCode ? (
                      <>
                        <Check
                          className="w-3.5 h-3.5 text-emerald-500"
                          aria-hidden="true"
                        />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copy Code</span>
                      </>
                    )}
                  </button>
                </div>

                <pre className="text-xs sm:text-sm font-mono bg-[var(--bg-code)] text-[var(--ink-code)] rounded-lg p-4 overflow-x-auto leading-relaxed">
                  <code>{result.codeSolutions[codeLang]}</code>
                </pre>
              </div>
            )}

            {/* Edge Cases & Follow-Up */}
            {(result.edgeCases.length > 0 || result.followUpPractice) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-subtle)]">
                {result.edgeCases.length > 0 && (
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold text-[var(--ink-primary)]">
                      Edge Cases to Watch
                    </h3>
                    <ul className="space-y-1 text-xs sm:text-sm text-[var(--ink-secondary)] list-disc pl-4">
                      {result.edgeCases.map((ec) => (
                        <li key={ec}>{ec}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {result.followUpPractice && (
                  <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg p-3.5 space-y-1">
                    <h3 className="text-xs font-semibold text-[var(--ink-primary)]">
                      Next Challenge
                    </h3>
                    <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-secondary)]">
                      {result.followUpPractice}
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
