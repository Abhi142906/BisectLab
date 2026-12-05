import { ChevronDown, ChevronUp, Code2 } from 'lucide-react';
import { useState } from 'react';
import type { TutorResponsePayload, TutorStatus } from '../tutor/types';
import { StatusBadge } from './StatusBadge';

export interface DialogueEntry {
  id: string;
  role: 'user' | 'tutor';
  text: string;
  status?: TutorStatus | 'READY';
  payload?: TutorResponsePayload | null;
  streaming?: boolean;
  cached?: boolean;
}

interface TutorMessageCardProps {
  entry: DialogueEntry;
  activePlaybackStep: number;
  onSelectPlaybackStep: (stepIndex: number) => void;
}

export function TutorMessageCard({
  entry,
  activePlaybackStep,
  onSelectPlaybackStep,
}: TutorMessageCardProps) {
  const [showJson, setShowJson] = useState(false);

  if (entry.role === 'user') {
    return (
      <div className="flex justify-end animate-fade-slide-in">
        <div className="max-w-[85%] bg-[var(--accent-primary)] text-white rounded-xl px-4 py-3 text-sm sm:text-base leading-relaxed whitespace-pre-wrap shadow-xs">
          {entry.text}
        </div>
      </div>
    );
  }

  const payload = entry.payload;
  const status = payload?.status ?? entry.status ?? 'READY';
  const displayMessage = payload?.tutorMessage ?? entry.text;

  return (
    <article className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4 animate-fade-slide-in">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <StatusBadge status={status} />
          {entry.streaming && (
            <span className="text-xs text-[var(--ink-muted)]">
              Streaming guidance…
            </span>
          )}
          {!entry.streaming && entry.cached && (
            <span className="text-xs text-[var(--ink-muted)]">
              Instant cache hit
            </span>
          )}
        </div>

        {payload && !entry.streaming && (
          <button
            type="button"
            onClick={() => setShowJson((prev) => !prev)}
            aria-expanded={showJson}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
          >
            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Inspect JSON</span>
            {showJson ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {payload?.misconceptionDetected && (
        <div className="bg-amber-50/80 border border-amber-200 dark:bg-amber-950/50 dark:border-amber-800 rounded-lg px-3.5 py-2.5 text-sm text-amber-950 dark:text-amber-200">
          <span className="font-semibold">Gap identified: </span>
          <span>{payload.misconceptionDetected}</span>
        </div>
      )}

      <div className="text-sm sm:text-base leading-relaxed text-[var(--ink-primary)] max-w-[68ch] whitespace-pre-wrap">
        {displayMessage || (entry.streaming ? 'Evaluating your trace…' : '')}
        {entry.streaming && (
          <span
            aria-hidden="true"
            className="inline-block w-1.5 h-4 ml-1 align-middle bg-[var(--accent-primary)] animate-pulse"
          />
        )}
      </div>

      {payload?.workedSolution && payload.workedSolution.length > 0 && (
        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
              Worked Binary Search Table
            </h3>
            <span className="text-xs text-[var(--ink-muted)]">
              Click any row to animate pointers on the array
            </span>
          </div>

          <div className="overflow-x-auto border border-[var(--border-subtle)] rounded-lg">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
                  <th className="py-2 px-3 font-medium">Iter</th>
                  <th className="py-2 px-3 font-medium">low</th>
                  <th className="py-2 px-3 font-medium">high</th>
                  <th className="py-2 px-3 font-medium">mid</th>
                  <th className="py-2 px-3 font-medium">arr[mid]</th>
                  <th className="py-2 px-3 font-medium">Comparison</th>
                  <th className="py-2 px-3 font-medium">Boundary Update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] font-mono tabular-nums">
                {payload.workedSolution.map((row, idx) => {
                  const isActive = activePlaybackStep === idx;
                  return (
                    <tr
                      key={row.iteration}
                      onClick={() => onSelectPlaybackStep(idx)}
                      className={`cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[var(--accent-soft)] text-[var(--ink-primary)]'
                          : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-semibold">{row.iteration}</td>
                      <td className="py-2.5 px-3">{row.low}</td>
                      <td className="py-2.5 px-3">{row.high}</td>
                      <td className="py-2.5 px-3 font-semibold text-[var(--accent-primary)]">
                        {row.mid}
                      </td>
                      <td className="py-2.5 px-3 font-semibold">{row.midValue}</td>
                      <td className="py-2.5 px-3">{row.comparison}</td>
                      <td className="py-2.5 px-3 font-sans text-xs">
                        {row.action}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {payload?.summaryExplanation && (
        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-1">
          <h3 className="text-xs font-semibold text-[var(--ink-muted)]">Summary</h3>
          <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
            {payload.summaryExplanation}
          </p>
        </div>
      )}

      {payload?.nextStepRecommendation && (
        <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg px-3.5 py-3 space-y-1">
          <h3 className="text-xs font-semibold text-[var(--ink-primary)]">
            Recommended Next Step
          </h3>
          <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
            {payload.nextStepRecommendation}
          </p>
        </div>
      )}

      {showJson && payload && (
        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-1.5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">
            Strict JSON Response Payload
          </div>
          <pre
            data-testid="json-payload-view"
            className="text-xs font-mono bg-[var(--bg-code)] text-[var(--ink-code)] rounded-lg p-3.5 overflow-x-auto leading-relaxed"
          >
            {JSON.stringify(payload, null, 2)}
          </pre>
        </div>
      )}
    </article>
  );
}
