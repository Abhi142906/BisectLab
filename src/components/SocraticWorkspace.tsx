import {
  AlertCircle,
  BookOpen,
  Lightbulb,
  RotateCcw,
  Send,
} from 'lucide-react';
import { useEffect, useRef, type FormEvent, type KeyboardEvent } from 'react';
import type { SessionState } from '../tutor/types';
import { StatusBadge } from './StatusBadge';
import { TutorMessageCard, type DialogueEntry } from './TutorMessageCard';

interface SocraticWorkspaceProps {
  sessionState: SessionState;
  entries: DialogueEntry[];
  inputValue: string;
  onInputChange: (val: string) => void;
  onSubmitAnswer: () => void;
  onRequestHint: () => void;
  onRevealSolution: () => void;
  onResetSession: () => void;
  onRetryLast: () => void;
  isStreaming: boolean;
  errorMessage: string | null;
  activePlaybackStep: number;
  onSelectPlaybackStep: (stepIndex: number) => void;
}

export function SocraticWorkspace({
  sessionState,
  entries,
  inputValue,
  onInputChange,
  onSubmitAnswer,
  onRequestHint,
  onRevealSolution,
  onResetSession,
  onRetryLast,
  isStreaming,
  errorMessage,
  activePlaybackStep,
  onSelectPlaybackStep,
}: SocraticWorkspaceProps) {
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [entries.length, isStreaming]);

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isStreaming) {
      onSubmitAnswer();
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isStreaming) {
        onSubmitAnswer();
      }
    }
  };

  const applyQuickTemplate = (template: string) => {
    onInputChange(template);
    textareaRef.current?.focus();
  };

  const maxIdx = Math.max(0, sessionState.array.length - 1);
  const hintsRemaining = Math.max(0, sessionState.maxHints - sessionState.hintCount);
  const canRequestHint = !isStreaming && !sessionState.completed && hintsRemaining > 0;
  const canReveal = !isStreaming && !sessionState.completed;

  const quickStarters = [
    {
      label: 'Draft Iteration 1',
      text: `Iter 1: low = 0, high = ${maxIdx}, mid = `,
    },
    {
      label: 'Full Trace Template',
      text: `Iter 1: low=0, high=${maxIdx}, mid= (val ).\nFinal index: , Total middle elements inspected: `,
    },
    {
      label: 'Ask about boundary shift',
      text: `After comparing target ${sessionState.target} to the middle value, should I update low = mid + 1 or high = mid - 1?`,
    },
  ];

  return (
    <section
      id="socratic-tutor"
      aria-labelledby="socratic-tutor-heading"
      className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col min-h-[640px] lg:h-[calc(100vh-10.5rem)]"
    >
      {/* Top Status & Visual Segmented Progress Counters */}
      <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2
            id="socratic-tutor-heading"
            className="text-base font-semibold text-[var(--ink-primary)]"
          >
            Socratic Guidance
          </h2>
          <StatusBadge status={sessionState.lastStatus} />
        </div>

        <div
          data-testid="session-counters"
          className="flex flex-wrap items-center gap-3.5 text-xs text-[var(--ink-muted)] font-mono tabular-nums"
        >
          <div className="flex items-center gap-1.5">
            <span>
              Turns{' '}
              <strong className="text-[var(--ink-primary)]">
                {sessionState.turnCount}/{sessionState.maxTurns}
              </strong>
            </span>
            <span className="flex items-center gap-0.5" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className={`w-2.5 h-1.5 rounded-xs transition-colors ${
                    i < sessionState.turnCount
                      ? 'bg-[var(--accent-primary)]'
                      : 'bg-[var(--border-strong)]'
                  }`}
                />
              ))}
            </span>
          </div>

          <span aria-hidden="true" className="text-[var(--border-strong)]">
            ·
          </span>

          <div className="flex items-center gap-1.5">
            <span>
              Hints{' '}
              <strong className="text-[var(--ink-primary)]">
                {sessionState.hintCount}/{sessionState.maxHints}
              </strong>
            </span>
            <span className="flex items-center gap-0.5" aria-hidden="true">
              {[0, 1].map((i) => (
                <span
                  key={i}
                  className={`w-2.5 h-1.5 rounded-xs transition-colors ${
                    i < sessionState.hintCount
                      ? 'bg-amber-500'
                      : 'bg-[var(--border-strong)]'
                  }`}
                />
              ))}
            </span>
          </div>

          <span aria-hidden="true" className="text-[var(--border-strong)]">
            ·
          </span>

          <span>
            Clarifications{' '}
            <strong className="text-[var(--ink-primary)]">
              {sessionState.clarificationCount}/{sessionState.maxClarifications}
            </strong>
          </span>
        </div>
      </div>

      {/* Scrollable Socratic Dialogue Feed */}
      <div
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
        className="flex-1 overflow-y-auto px-5 py-5 space-y-4 bg-[var(--bg-elevated)]"
      >
        {entries.map((entry) => (
          <TutorMessageCard
            key={entry.id}
            entry={entry}
            activePlaybackStep={activePlaybackStep}
            onSelectPlaybackStep={onSelectPlaybackStep}
          />
        ))}

        {errorMessage && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 dark:bg-rose-950/60 dark:border-rose-800 rounded-xl p-4 flex flex-wrap items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-sm text-rose-900 dark:text-rose-200">
              <AlertCircle
                className="w-4 h-4 mt-0.5 shrink-0 text-rose-700 dark:text-rose-300"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={onRetryLast}
              disabled={isStreaming}
              className="px-3 py-1.5 text-xs font-medium text-rose-900 dark:text-rose-100 bg-[var(--bg-surface)] border border-rose-300 dark:border-rose-700 hover:bg-rose-100 dark:hover:bg-rose-900 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        <div ref={feedEndRef} />
      </div>

      {/* Interactive Composer & Quick-Draft Starters */}
      <form
        onSubmit={handleFormSubmit}
        className="p-4 sm:p-5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-b-xl space-y-3"
      >
        {!sessionState.completed && (
          <div
            role="group"
            aria-label="Quick answer templates"
            className="flex flex-wrap items-center gap-1.5"
          >
            <span className="text-xs font-medium text-[var(--ink-muted)] mr-1">
              Quick draft:
            </span>
            {quickStarters.map((starter) => (
              <button
                key={starter.label}
                type="button"
                disabled={isStreaming}
                onClick={() => applyQuickTemplate(starter.text)}
                className="px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] border border-[var(--border-subtle)] rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {starter.label}
              </button>
            ))}
          </div>
        )}

        <div>
          <label
            htmlFor="learner-response-input"
            className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5"
          >
            Your Binary Search trace or answer
          </label>
          <textarea
            ref={textareaRef}
            id="learner-response-input"
            rows={3}
            value={inputValue}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isStreaming}
            placeholder={
              sessionState.completed
                ? 'Session complete. Select New Session, Reset, or switch to another preset to keep practicing.'
                : `Trace low, high, and mid for target ${sessionState.target} — state the final index and total middle elements inspected.`
            }
            className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm sm:text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-primary)] focus:outline-2 focus:outline-offset-0 focus:outline-[var(--accent-primary)]/20 disabled:bg-[var(--bg-elevated)] disabled:text-[var(--ink-muted)] resize-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRequestHint}
              disabled={!canRequestHint}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-sm font-medium text-[var(--ink-primary)] bg-[var(--bg-surface)] border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
            >
              <Lightbulb className="w-4 h-4 text-amber-500" aria-hidden="true" />
              <span>
                {hintsRemaining > 0
                  ? `Request Hint (${hintsRemaining} left)`
                  : 'Hints Used'}
              </span>
            </button>

            <button
              type="button"
              onClick={onRevealSolution}
              disabled={!canReveal}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-sm font-medium text-[var(--ink-primary)] bg-[var(--bg-surface)] border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
            >
              <BookOpen className="w-4 h-4 text-indigo-500" aria-hidden="true" />
              <span>Reveal Solution</span>
            </button>

            <button
              type="button"
              onClick={onResetSession}
              disabled={isStreaming}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>

          <button
            type="submit"
            disabled={isStreaming}
            className="inline-flex items-center gap-2 min-h-[40px] px-5 py-2 text-sm font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>{isStreaming ? 'Evaluating…' : 'Submit Answer'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
