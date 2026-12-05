import { ChevronDown, ChevronUp, Pin, PinOff } from 'lucide-react';
import { useState } from 'react';
import type { LearningNote } from '../tutor/types';

interface LearningNotesCardProps {
  notes: LearningNote[];
}

export function LearningNotesCard({ notes }: LearningNotesCardProps) {
  const [pinnedIds, setPinnedIds] = useState<string[]>(() =>
    notes.filter((n) => n.pinnedByDefault).map((n) => n.id),
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'pinned' | 'all'>('pinned');

  const togglePin = (id: string) => {
    setPinnedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const visibleNotes =
    filter === 'pinned'
      ? notes.filter((n) => pinnedIds.includes(n.id))
      : notes;

  return (
    <section
      id="learning-notes"
      aria-labelledby="learning-notes-heading"
      className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="learning-notes-heading"
            className="text-base font-semibold text-[var(--ink-primary)]"
          >
            Pinned Learning Notes
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5 tabular-nums">
            {pinnedIds.length} of {notes.length} pinned · Click any note for intuition
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter learning notes"
          className="flex items-center gap-1 p-1 bg-[var(--bg-subtle)] rounded-lg"
        >
          <button
            type="button"
            onClick={() => setFilter('pinned')}
            aria-pressed={filter === 'pinned'}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filter === 'pinned'
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            Pinned
          </button>
          <button
            type="button"
            onClick={() => setFilter('all')}
            aria-pressed={filter === 'all'}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filter === 'all'
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            All Notes
          </button>
        </div>
      </div>

      {visibleNotes.length === 0 ? (
        <div className="py-6 text-center text-sm text-[var(--ink-muted)] border-t border-[var(--border-subtle)]">
          No notes pinned right now. Switch to{' '}
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="text-[var(--accent-primary)] font-medium hover:underline"
          >
            All Notes
          </button>{' '}
          to pin formulas you want handy.
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {visibleNotes.map((note) => {
            const isPinned = pinnedIds.includes(note.id);
            const isExpanded = expandedId === note.id;
            return (
              <article
                key={note.id}
                className="py-3 first:pt-3.5 last:pb-0 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId((prev) => (prev === note.id ? null : note.id))
                    }
                    aria-expanded={isExpanded}
                    className="flex items-center gap-1.5 text-left text-sm font-semibold text-[var(--ink-primary)] hover:text-[var(--accent-primary)] transition-colors"
                  >
                    <span>{note.title}</span>
                    {note.example &&
                      (isExpanded ? (
                        <ChevronUp
                          className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <ChevronDown
                          className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0"
                          aria-hidden="true"
                        />
                      ))}
                  </button>

                  <button
                    type="button"
                    onClick={() => togglePin(note.id)}
                    aria-pressed={isPinned}
                    aria-label={`${isPinned ? 'Unpin' : 'Pin'} ${note.title}`}
                    className={`p-1.5 rounded-md transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] ${
                      isPinned
                        ? 'text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    {isPinned ? (
                      <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <PinOff className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {note.formula && (
                  <p className="font-mono text-xs text-[var(--ink-primary)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-md px-2.5 py-1.5 overflow-x-auto">
                    {note.formula}
                  </p>
                )}

                <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
                  {note.body}
                </p>

                {isExpanded && note.example && (
                  <p className="text-xs leading-relaxed text-[var(--ink-secondary)] bg-[var(--accent-soft)] border border-[var(--accent-border)] rounded-md px-3 py-2">
                    <strong className="font-semibold text-[var(--accent-ink)]">
                      Why it matters:{' '}
                    </strong>
                    {note.example}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
