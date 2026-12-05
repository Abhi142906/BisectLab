import {
  ChevronLeft,
  ChevronRight,
  CornerDownRight,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { WorkedIteration } from '../tutor/types';

export interface ScratchpadSnapshot {
  low: number;
  high: number;
  mid: number | null;
  midValue: number | null;
}

interface InteractiveArrayStageProps {
  array: number[];
  target: number;
  workedSolution: WorkedIteration[] | null;
  activePlaybackStep: number;
  onSelectPlaybackStep: (stepIndex: number) => void;
  onInsertScratchpad?: (snapshot: ScratchpadSnapshot) => void;
  showEfficiencyComparison?: boolean;
  compact?: boolean;
}

export function InteractiveArrayStage({
  array,
  target,
  workedSolution,
  activePlaybackStep,
  onSelectPlaybackStep,
  onInsertScratchpad,
  showEfficiencyComparison = true,
  compact = false,
}: InteractiveArrayStageProps) {
  const [scratchLow, setScratchLow] = useState<number>(0);
  const [scratchHigh, setScratchHigh] = useState<number>(
    Math.max(0, array.length - 1),
  );
  const [scratchMid, setScratchMid] = useState<number | null>(null);
  const [pointerMode, setPointerMode] = useState<'low' | 'mid' | 'high'>('mid');
  const [isPlaying, setIsPlaying] = useState(false);

  // Reset scratchpad bounds when array changes
  useEffect(() => {
    setScratchLow(0);
    setScratchHigh(Math.max(0, array.length - 1));
    setScratchMid(null);
    setPointerMode('mid');
    setIsPlaying(false);
  }, [array, target]);

  const isPlayback = Boolean(workedSolution && workedSolution.length > 0);
  const totalSteps = workedSolution?.length ?? 0;
  const safeStep = isPlayback ? Math.min(activePlaybackStep, totalSteps - 1) : 0;
  const playbackRow = isPlayback ? workedSolution![safeStep] : null;

  // Auto-advance playback timer
  useEffect(() => {
    if (!isPlaying || !isPlayback || totalSteps <= 1) return;
    const timer = window.setInterval(() => {
      if (safeStep >= totalSteps - 1) {
        setIsPlaying(false);
      } else {
        onSelectPlaybackStep(safeStep + 1);
      }
    }, 1250);
    return () => window.clearInterval(timer);
  }, [isPlaying, isPlayback, safeStep, totalSteps, onSelectPlaybackStep]);

  const activeLow = playbackRow ? playbackRow.low : scratchLow;
  const activeHigh = playbackRow ? playbackRow.high : scratchHigh;
  const activeMid = playbackRow ? playbackRow.mid : scratchMid;

  const minVal = Math.min(...array);
  const maxVal = Math.max(...array);
  const valueRange = Math.max(1, maxVal - minVal);
  const activeWindowSize = Math.max(0, activeHigh - activeLow + 1);
  const maxBinaryChecks = Math.floor(Math.log2(Math.max(1, array.length))) + 1;
  const binaryBarPct = Math.round((maxBinaryChecks / Math.max(1, array.length)) * 100);

  const handleCellClick = (index: number) => {
    if (isPlayback) return;
    if (pointerMode === 'low') {
      setScratchLow(index);
      if (index > scratchHigh) setScratchHigh(index);
    } else if (pointerMode === 'high') {
      setScratchHigh(index);
      if (index < scratchLow) setScratchLow(index);
    } else {
      setScratchMid(index);
    }
  };

  const resetScratchpad = () => {
    setScratchLow(0);
    setScratchHigh(Math.max(0, array.length - 1));
    setScratchMid(null);
    setPointerMode('mid');
  };

  const handleTogglePlay = () => {
    if (!isPlayback) return;
    if (!isPlaying && safeStep >= totalSteps - 1) {
      onSelectPlaybackStep(0);
    }
    setIsPlaying((prev) => !prev);
  };

  return (
    <div id="array-visualizer" className="space-y-3.5">
      {/* Stage Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            {isPlayback ? 'Interactive Trace Playback' : 'Interactive Array Sandbox'}
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5 tabular-nums">
            {isPlayback
              ? `Step ${safeStep + 1} of ${totalSteps} · Active window: ${activeWindowSize} of ${array.length}`
              : `Click cells to position low, mid, and high · Window: ${activeWindowSize} of ${array.length}`}
          </p>
        </div>

        {isPlayback ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'Pause trace animation' : 'Play trace animation'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
            >
              {isPlaying ? (
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <div className="flex items-center gap-0.5 p-0.5 bg-[var(--bg-subtle)] rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  onSelectPlaybackStep(Math.max(0, safeStep - 1));
                }}
                disabled={safeStep === 0}
                aria-label="Previous iteration"
                className="p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-35 rounded-md transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              {workedSolution!.map((row, idx) => (
                <button
                  key={row.iteration}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    onSelectPlaybackStep(idx);
                  }}
                  aria-pressed={safeStep === idx}
                  className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    safeStep === idx
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  Iter {row.iteration}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  onSelectPlaybackStep(Math.min(totalSteps - 1, safeStep + 1));
                }}
                disabled={safeStep >= totalSteps - 1}
                aria-label="Next iteration"
                className="p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-35 rounded-md transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <div
              role="group"
              aria-label="Select pointer to move"
              className="flex items-center gap-1 p-1 bg-[var(--bg-subtle)] rounded-lg"
            >
              {(['low', 'mid', 'high'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPointerMode(mode)}
                  aria-pressed={pointerMode === mode}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    pointerMode === mode
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {mode === 'mid' ? 'Mark mid' : `Set ${mode}`}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={resetScratchpad}
              aria-label="Reset scratchpad pointers"
              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
        )}
      </div>

      {/* Animated Proportional Array Cells */}
      <div className="overflow-x-auto pb-1">
        <div
          className="grid gap-1.5 min-w-[300px]"
          style={{ gridTemplateColumns: `repeat(${array.length}, minmax(0, 1fr))` }}
          role="group"
          aria-label="Sorted array elements"
        >
          {array.map((val, idx) => {
            const inWindow = idx >= activeLow && idx <= activeHigh;
            const isLow = idx === activeLow;
            const isHigh = idx === activeHigh;
            const isMid = activeMid !== null && idx === activeMid;
            const isFoundPlayback = Boolean(
              playbackRow && isMid && val === target,
            );

            const barHeightPct = Math.round(
              22 + ((val - minVal) / valueRange) * 78,
            );

            let cellStyle =
              'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--ink-primary)] hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]';
            let barColor = 'bg-[var(--border-strong)]';
            if (!inWindow) {
              cellStyle =
                'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--ink-muted)]';
              barColor = 'bg-[var(--border-subtle)]';
            } else if (isFoundPlayback) {
              cellStyle =
                'bg-emerald-50 border-emerald-500 text-emerald-950 dark:bg-emerald-950/60 dark:border-emerald-400 dark:text-emerald-200 font-semibold shadow-xs';
              barColor = 'bg-emerald-500';
            } else if (isMid) {
              cellStyle =
                'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-ink)] font-semibold shadow-xs';
              barColor = 'bg-[var(--accent-primary)]';
            } else if (isLow || isHigh) {
              cellStyle =
                'bg-indigo-50/50 border-indigo-300 text-[var(--ink-primary)] dark:bg-indigo-950/50 dark:border-indigo-500';
              barColor = 'bg-indigo-400 dark:bg-indigo-400';
            }

            const markerParts: string[] = [];
            if (isLow) markerParts.push('L');
            if (isMid) markerParts.push('M');
            if (isHigh) markerParts.push('H');

            return (
              <button
                key={`${idx}-${val}`}
                type="button"
                onClick={() => handleCellClick(idx)}
                disabled={isPlayback}
                aria-label={`Index ${idx}, value ${val}${
                  markerParts.length ? `, pointers ${markerParts.join(' ')}` : ''
                }`}
                className={`relative flex flex-col items-center justify-between pt-2 pb-1.5 px-1 rounded-lg border transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] disabled:cursor-default ${
                  inWindow ? 'opacity-100' : 'opacity-40'
                } ${isFoundPlayback ? '-translate-y-1 scale-[1.04]' : isMid ? '-translate-y-0.5' : 'translate-y-0'} ${cellStyle}`}
              >
                <span className="font-mono text-xs text-[var(--ink-muted)] tabular-nums">
                  {idx}
                </span>

                {!compact && (
                  <div className="w-full h-7 flex items-end justify-center px-1.5 my-1">
                    <div
                      className={`w-full max-w-[14px] rounded-t-xs transition-colors ${barColor}`}
                      style={{ height: `${barHeightPct}%` }}
                      aria-hidden="true"
                    />
                  </div>
                )}

                <span className="font-mono text-xs sm:text-sm tabular-nums">
                  {val}
                </span>

                <span
                  className={`font-mono text-xs font-semibold tracking-tight h-4 mt-0.5 ${
                    isFoundPlayback
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : isMid
                        ? 'text-[var(--accent-primary)]'
                        : 'text-indigo-700 dark:text-indigo-300'
                  }`}
                >
                  {markerParts.join('/')}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Formula & Pointer Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg text-xs">
        <div className="flex flex-wrap items-center gap-2.5 font-mono tabular-nums text-[var(--ink-secondary)]">
          <span>
            low=<strong className="text-[var(--ink-primary)]">{activeLow}</strong>
          </span>
          <span aria-hidden="true" className="text-[var(--border-strong)]">
            ·
          </span>
          <span>
            high=<strong className="text-[var(--ink-primary)]">{activeHigh}</strong>
          </span>
          <span aria-hidden="true" className="text-[var(--border-strong)]">
            ·
          </span>
          <span>
            {isPlayback ? 'mid=' : 'marked mid='}
            <strong className="text-[var(--accent-primary)]">
              {activeMid !== null ? activeMid : '?'}
            </strong>
          </span>
          {activeMid !== null && activeMid < array.length && (
            <>
              <span aria-hidden="true" className="text-[var(--border-strong)]">
                ·
              </span>
              <span>
                arr[{activeMid}]=
                <strong className="text-[var(--ink-primary)]">
                  {array[activeMid]}
                </strong>
              </span>
            </>
          )}
        </div>

        {playbackRow ? (
          <span className="font-mono text-xs font-medium text-[var(--accent-ink)] tabular-nums">
            {playbackRow.comparison} → {playbackRow.action}
          </span>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-[var(--ink-muted)] tabular-nums">
              mid = floor(({activeLow} + {activeHigh}) / 2)
            </span>
            {onInsertScratchpad && (
              <button
                type="button"
                onClick={() =>
                  onInsertScratchpad({
                    low: activeLow,
                    high: activeHigh,
                    mid: activeMid,
                    midValue:
                      activeMid !== null && activeMid < array.length
                        ? array[activeMid]
                        : null,
                  })
                }
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[var(--accent-ink)] bg-[var(--accent-soft)] hover:opacity-90 border border-[var(--accent-border)] rounded-md transition-opacity whitespace-nowrap shrink-0"
              >
                <CornerDownRight className="w-3 h-3" aria-hidden="true" />
                <span>Use in answer</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Interactive Efficiency Comparison: Binary vs. Linear Search */}
      {showEfficiencyComparison && (
        <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span className="font-medium text-[var(--ink-secondary)]">
              Worst-Case Inspections (n = {array.length})
            </span>
            <span className="font-mono tabular-nums">
              Binary ≤ {maxBinaryChecks} vs. Linear {array.length}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="space-y-1">
              <div className="flex justify-between text-[var(--ink-secondary)] font-mono tabular-nums">
                <span>Binary O(log n)</span>
                <strong className="text-[var(--accent-primary)]">
                  {maxBinaryChecks}
                </strong>
              </div>
              <div className="h-1.5 bg-[var(--bg-subtle)] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[var(--accent-primary)] rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(15, binaryBarPct)}%` }}
                />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[var(--ink-secondary)] font-mono tabular-nums">
                <span>Linear O(n)</span>
                <strong className="text-[var(--ink-primary)]">
                  {array.length}
                </strong>
              </div>
              <div className="h-1.5 bg-[var(--bg-subtle)] rounded-full overflow-hidden">
                <div className="h-full bg-[var(--ink-muted)] rounded-full w-full" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
