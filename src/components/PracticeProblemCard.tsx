import { SlidersHorizontal } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { validateCustomArrayInput } from '../tutor/groundTruth';
import type {
  PracticeCategory,
  ProblemPreset,
  WorkedIteration,
} from '../tutor/types';
import {
  InteractiveArrayStage,
  type ScratchpadSnapshot,
} from './InteractiveArrayStage';

interface PracticeProblemCardProps {
  activeProblemId: string;
  title: string;
  prompt: string;
  array: number[];
  target: number;
  checklist: string[];
  presets: ProblemPreset[];
  workedSolution: WorkedIteration[] | null;
  activePlaybackStep: number;
  isBusy: boolean;
  onSelectPlaybackStep: (stepIndex: number) => void;
  onSelectPreset: (preset: ProblemPreset) => void;
  onLoadCustomProblem: (array: number[], target: number) => void;
  onInsertScratchpad: (snapshot: ScratchpadSnapshot) => void;
}

const CATEGORIES: ('All' | PracticeCategory)[] = [
  'All',
  'Core Trace',
  'Edge & Boundaries',
  'Extended Arrays',
];

export function PracticeProblemCard({
  activeProblemId,
  title,
  prompt,
  array,
  target,
  checklist,
  presets,
  workedSolution,
  activePlaybackStep,
  isBusy,
  onSelectPlaybackStep,
  onSelectPreset,
  onLoadCustomProblem,
  onInsertScratchpad,
}: PracticeProblemCardProps) {
  const [selectedCategory, setSelectedCategory] = useState<
    'All' | PracticeCategory
  >('Core Trace');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customArrayText, setCustomArrayText] = useState(array.join(', '));
  const [customTargetText, setCustomTargetText] = useState(String(target));
  const [customError, setCustomError] = useState<string | null>(null);

  const visiblePresets =
    selectedCategory === 'All'
      ? presets
      : presets.filter((p) => p.category === selectedCategory);

  const handleApplyCustom = (e: FormEvent) => {
    e.preventDefault();
    setCustomError(null);

    const parsedItems = customArrayText
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number);

    const check = validateCustomArrayInput(parsedItems);
    if (!check.valid) {
      setCustomError(check.error ?? 'Invalid sorted array.');
      return;
    }

    const parsedTarget = Number(customTargetText.trim());
    if (
      !Number.isFinite(parsedTarget) ||
      !Number.isInteger(parsedTarget) ||
      Math.abs(parsedTarget) > 9999
    ) {
      setCustomError('Target must be a valid integer between -9999 and 9999.');
      return;
    }

    onLoadCustomProblem(check.array, parsedTarget);
    setShowCustomForm(false);
  };

  return (
    <section
      id="practice-problem"
      aria-labelledby="practice-problem-heading"
      className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4"
    >
      {/* Interactive Problem Set Selector */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--ink-muted)]">
            Practice Set · 0-indexed · Target{' '}
            <strong className="font-mono text-[var(--ink-primary)]">
              {target}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => {
              setCustomArrayText(array.join(', '));
              setCustomTargetText(String(target));
              setCustomError(null);
              setShowCustomForm((prev) => !prev);
            }}
            aria-expanded={showCustomForm}
            disabled={isBusy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[var(--accent-ink)] bg-[var(--accent-soft)] hover:opacity-90 border border-[var(--accent-border)] rounded-md transition-opacity whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
            <span>{showCustomForm ? 'Close Builder' : 'Custom Array'}</span>
          </button>
        </div>

        {/* Category Tabs for Expanded Binary Search Questions */}
        <div
          role="group"
          aria-label="Filter Binary Search practice category"
          className="flex flex-wrap items-center gap-1 p-1 bg-[var(--bg-subtle)] rounded-lg"
        >
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {cat === 'All' ? `All (${presets.length})` : cat}
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Choose practice problem preset"
          className="flex flex-wrap items-center gap-1.5"
        >
          {visiblePresets.map((preset) => {
            const isActive = activeProblemId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setShowCustomForm(false);
                  onSelectPreset(preset);
                }}
                aria-pressed={isActive}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[var(--cta-dark-bg)] text-[var(--cta-dark-ink)] border-[var(--cta-dark-bg)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {showCustomForm && (
          <form
            onSubmit={handleApplyCustom}
            className="mt-2 p-3.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-8">
                <label
                  htmlFor="custom-array-input"
                  className="block text-xs font-medium text-[var(--ink-secondary)] mb-1"
                >
                  Sorted integers (3–15 numbers, comma-separated)
                </label>
                <input
                  id="custom-array-input"
                  type="text"
                  value={customArrayText}
                  onChange={(e) => setCustomArrayText(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  placeholder="2, 7, 15, 23, 34, 48, 60"
                />
              </div>
              <div className="sm:col-span-4">
                <label
                  htmlFor="custom-target-input"
                  className="block text-xs font-medium text-[var(--ink-secondary)] mb-1"
                >
                  Target integer
                </label>
                <input
                  id="custom-target-input"
                  type="number"
                  value={customTargetText}
                  onChange={(e) => setCustomTargetText(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
            </div>

            {customError && (
              <p
                role="alert"
                className="text-xs text-rose-700 dark:text-rose-300 font-medium"
              >
                {customError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCustomForm(false)}
                className="px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Load into Socratic Lab
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Problem Title & Statement */}
      <div className="space-y-1.5 pt-1">
        <h1
          id="practice-problem-heading"
          className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]"
        >
          {title}
        </h1>
        <p className="text-sm sm:text-base leading-relaxed text-[var(--ink-secondary)]">
          {prompt}
        </p>
      </div>

      {/* Animated Interactive Array Sandbox / Playback */}
      <div className="pt-3.5 border-t border-[var(--border-subtle)]">
        <InteractiveArrayStage
          array={array}
          target={target}
          workedSolution={workedSolution}
          activePlaybackStep={activePlaybackStep}
          onSelectPlaybackStep={onSelectPlaybackStep}
          onInsertScratchpad={onInsertScratchpad}
          showEfficiencyComparison
        />
      </div>

      {/* Concise Response Checklist */}
      <div className="pt-3 border-t border-[var(--border-subtle)] space-y-1.5">
        <h2 className="text-xs font-semibold text-[var(--ink-primary)]">
          What to include in your trace
        </h2>
        <ul className="space-y-1 text-xs sm:text-sm text-[var(--ink-secondary)] list-disc pl-5">
          {checklist.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
