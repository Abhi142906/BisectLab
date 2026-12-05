import { RotateCcw } from 'lucide-react';

export type WorkspaceTab = 'lab' | 'solver';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenSettings: () => void;
  onNewSession: () => void;
  isBusy: boolean;
}

export function TopBar({
  activeTab,
  onSelectTab,
  onOpenSettings,
  onNewSession,
  isBusy,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-[var(--bg-header)] backdrop-blur-sm border-b border-[var(--border-subtle)]">
      <div className="w-full px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <a
          href="#workspace-top"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('lab');
          }}
          className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight text-[var(--ink-primary)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent-primary)] rounded-sm"
        >
          BisectLab
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Platform sections"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--ink-secondary)]"
        >
          <a
            href="#practice-problem"
            onClick={(e) => {
              e.preventDefault();
              onSelectTab('lab');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 hover:text-[var(--ink-primary)] ${
              activeTab === 'lab'
                ? 'text-[var(--ink-primary)] underline underline-offset-8 decoration-2 decoration-[var(--accent-primary)]'
                : 'hover:underline underline-offset-8'
            }`}
          >
            Guided Lab
          </a>
          <a
            href="#problem-solver"
            onClick={(e) => {
              e.preventDefault();
              onSelectTab('solver');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 hover:text-[var(--ink-primary)] ${
              activeTab === 'solver'
                ? 'text-[var(--ink-primary)] underline underline-offset-8 decoration-2 decoration-[var(--accent-primary)]'
                : 'hover:underline underline-offset-8'
            }`}
          >
            AI Problem Solver
          </a>
          <a
            href="#array-visualizer"
            onClick={() => onSelectTab('lab')}
            className="hover:text-[var(--ink-primary)] hover:underline underline-offset-8 transition-colors whitespace-nowrap shrink-0"
          >
            Array Sandbox
          </a>
          <a
            href="#learning-notes"
            onClick={() => onSelectTab('lab')}
            className="hover:text-[var(--ink-primary)] hover:underline underline-offset-8 transition-colors whitespace-nowrap shrink-0"
          >
            Formula Notes
          </a>
          <button
            type="button"
            onClick={onOpenSettings}
            className="hover:text-[var(--ink-primary)] hover:underline underline-offset-8 transition-colors whitespace-nowrap shrink-0"
          >
            Settings
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewSession}
            disabled={isBusy}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-sm font-medium bg-[var(--cta-dark-bg)] hover:bg-[var(--cta-dark-hover)] text-[var(--cta-dark-ink)] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Session</span>
          </button>
        </div>
      </div>
    </header>
  );
}
