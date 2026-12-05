import {
  BookOpenCheck,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  filterSolverQuestions,
  SOLVER_QUESTION_BANK,
} from '../tutor/groundTruth';
import type {
  PracticeCategory,
  ProblemPreset,
  SolverQuestionItem,
} from '../tutor/types';
import {
  FONT_SIZE_OPTIONS,
  THEME_OPTIONS,
  type UserPreferences,
} from '../utils/preferences';
import type { WorkspaceTab } from './TopBar';

interface LeftPanelProps {
  activeTab: WorkspaceTab;
  activeProblemId: string;
  presets: ProblemPreset[];
  preferences: UserPreferences;
  mobileOpen: boolean;
  isBusy: boolean;
  onCloseMobile: () => void;
  onSelectTab: (tab: WorkspaceTab) => void;
  onSelectPreset: (preset: ProblemPreset) => void;
  onLaunchSolverQuestion: (item: SolverQuestionItem) => void;
  onToggleCollapse: () => void;
  onOpenSettings: () => void;
}

const PRACTICE_CATEGORIES: ('All' | PracticeCategory)[] = [
  'All',
  'Core Trace',
  'Edge & Boundaries',
  'Extended Arrays',
];

export function LeftPanel({
  activeTab,
  activeProblemId,
  presets,
  preferences,
  mobileOpen,
  isBusy,
  onCloseMobile,
  onSelectTab,
  onSelectPreset,
  onLaunchSolverQuestion,
  onToggleCollapse,
  onOpenSettings,
}: LeftPanelProps) {
  const [practiceFilter, setPracticeFilter] = useState<'All' | PracticeCategory>(
    'All',
  );
  const [bankFilterQuery, setBankFilterQuery] = useState('');
  const [panelListTab, setPanelListTab] = useState<'practice' | 'solver'>(
    'practice',
  );

  const filteredPresets = useMemo(() => {
    const q = bankFilterQuery.trim().toLowerCase();
    return presets.filter((p) => {
      const catOk = practiceFilter === 'All' || p.category === practiceFilter;
      if (!catOk) return false;
      if (!q) return true;
      return (
        p.label.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.difficulty.toLowerCase().includes(q)
      );
    });
  }, [presets, practiceFilter, bankFilterQuery]);

  const filteredSolverTopics = useMemo(
    () => filterSolverQuestions(SOLVER_QUESTION_BANK, 'All', bankFilterQuery),
    [bankFilterQuery],
  );

  const themeLabel =
    THEME_OPTIONS.find((t) => t.id === preferences.theme)?.label ?? 'Light';
  const fontLabel =
    FONT_SIZE_OPTIONS.find((f) => f.id === preferences.fontSize)?.percentLabel ??
    '100%';

  const isCollapsedDesktop = preferences.sidebarCollapsed;

  const panelBody = (
    <div className="flex flex-col h-full bg-[var(--bg-surface)] text-[var(--ink-primary)]">
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-[var(--border-subtle)]">
        {!isCollapsedDesktop || mobileOpen ? (
          <div className="min-w-0">
            <h2 className="text-xs font-semibold tracking-tight text-[var(--ink-primary)] truncate">
              Learning Navigator
            </h2>
            <p className="text-xs text-[var(--ink-muted)] truncate">
              {presets.length} lab sets · {SOLVER_QUESTION_BANK.length} AI topics
            </p>
          </div>
        ) : null}

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={
              isCollapsedDesktop ? 'Expand left panel' : 'Collapse left panel'
            }
            title={isCollapsedDesktop ? 'Expand left panel' : 'Collapse left panel'}
            className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
          >
            {isCollapsedDesktop ? (
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation panel"
            className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Compact Desktop Icon Rail Mode */}
      {isCollapsedDesktop && !mobileOpen ? (
        <div className="hidden lg:flex flex-col items-center justify-between flex-1 py-4 px-2">
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectTab('lab')}
              aria-label="Guided Socratic Lab"
              title="Guided Socratic Lab"
              className={`w-10 h-10 inline-flex items-center justify-center rounded-lg transition-colors ${
                activeTab === 'lab'
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <BookOpenCheck className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('solver')}
              aria-label="AI Problem Solver"
              title="AI Problem Solver"
              className={`w-10 h-10 inline-flex items-center justify-center rounded-lg transition-colors ${
                activeTab === 'solver'
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open appearance and font settings"
            title="Settings (Theme & Font Size)"
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <>
          {/* Section 1: Workspace Mode Switcher */}
          <div className="p-3.5 border-b border-[var(--border-subtle)] space-y-1.5">
            <div className="text-xs font-medium text-[var(--ink-muted)] px-1">
              Workspace
            </div>
            <button
              type="button"
              onClick={() => {
                onSelectTab('lab');
                onCloseMobile();
              }}
              aria-current={activeTab === 'lab' ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-2 min-h-[40px] px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === 'lab'
                  ? 'bg-[var(--cta-dark-bg)] text-[var(--cta-dark-ink)]'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0 truncate">
                <BookOpenCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Guided Socratic Lab</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectTab('solver');
                onCloseMobile();
              }}
              aria-current={activeTab === 'solver' ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-2 min-h-[40px] px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === 'solver'
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0 truncate">
                <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">AI Problem Solver</span>
              </span>
            </button>
          </div>

          {/* Section 2: Organized Binary Search Question Browser */}
          <div className="flex-1 min-h-0 flex flex-col p-3.5 space-y-3 overflow-hidden">
            <div className="space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs font-medium text-[var(--ink-muted)]">
                  Binary Search Questions
                </span>
              </div>

              {/* Switch between Guided Lab Sets and AI Solver Topics */}
              <div
                role="tablist"
                aria-label="Question collection type"
                className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--bg-subtle)]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={panelListTab === 'practice'}
                  onClick={() => setPanelListTab('practice')}
                  className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    panelListTab === 'practice'
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  Lab Sets ({presets.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={panelListTab === 'solver'}
                  onClick={() => setPanelListTab('solver')}
                  className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    panelListTab === 'solver'
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  AI Topics ({SOLVER_QUESTION_BANK.length})
                </button>
              </div>

              {/* Filter Search Input */}
              <div className="relative">
                <label htmlFor="left-panel-question-search" className="sr-only">
                  Filter Binary Search questions
                </label>
                <Search
                  className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="left-panel-question-search"
                  type="search"
                  value={bankFilterQuery}
                  onChange={(e) => setBankFilterQuery(e.target.value)}
                  placeholder="Filter questions…"
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] pl-8 pr-2.5 py-1.5 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              {panelListTab === 'practice' && (
                <div
                  role="group"
                  aria-label="Filter practice sets by category"
                  className="flex flex-wrap gap-1"
                >
                  {PRACTICE_CATEGORIES.map((cat) => {
                    const active = practiceFilter === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setPracticeFilter(cat)}
                        className={`px-2 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                            : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        {cat === 'Edge & Boundaries'
                          ? 'Edges'
                          : cat === 'Extended Arrays'
                            ? 'Extended'
                            : cat}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Scrollable Question List */}
            <div className="flex-1 overflow-y-auto -mx-1 px-1 space-y-1">
              {panelListTab === 'practice' ? (
                filteredPresets.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)] px-2 py-4">
                    No practice sets match your filter.
                  </p>
                ) : (
                  filteredPresets.map((preset) => {
                    const isActive =
                      activeTab === 'lab' && activeProblemId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          onSelectTab('lab');
                          onSelectPreset(preset);
                          onCloseMobile();
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-lg border transition-colors disabled:opacity-50 group ${
                          isActive
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                            : 'border-transparent hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs font-semibold truncate ${
                              isActive
                                ? 'text-[var(--accent-ink)]'
                                : 'text-[var(--ink-primary)]'
                            }`}
                          >
                            {preset.label}
                          </span>
                          <ChevronRight
                            className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0 opacity-60 group-hover:opacity-100"
                            aria-hidden="true"
                          />
                        </div>
                        <div className="text-xs text-[var(--ink-muted)] truncate mt-0.5 font-mono tabular-nums">
                          n={preset.array.length} · target {preset.target} ·{' '}
                          {preset.difficulty}
                        </div>
                      </button>
                    );
                  })
                )
              ) : filteredSolverTopics.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)] px-2 py-4">
                  No AI solver topics match your filter.
                </p>
              ) : (
                filteredSolverTopics.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      onLaunchSolverQuestion(item);
                      onCloseMobile();
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-lg border border-transparent hover:bg-[var(--bg-subtle)] transition-colors disabled:opacity-50 group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent-ink)] truncate">
                        {item.title}
                      </span>
                      <ChevronRight
                        className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0 opacity-60 group-hover:opacity-100"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="text-xs text-[var(--ink-muted)] truncate mt-0.5">
                      {item.category} · {item.difficulty}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Section 3: Pinned Settings Footer */}
          <div className="p-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            <button
              type="button"
              onClick={() => {
                onCloseMobile();
                onOpenSettings();
              }}
              className="w-full flex items-center justify-between gap-3 min-h-[42px] px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] transition-colors text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Settings
                  className="w-4 h-4 text-[var(--accent-primary)] shrink-0"
                  aria-hidden="true"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-[var(--ink-primary)] leading-tight">
                    Settings
                  </span>
                  <span className="block text-xs text-[var(--ink-muted)] truncate">
                    {themeLabel} · {fontLabel}
                  </span>
                </span>
              </span>
              <ChevronRight
                className="w-4 h-4 text-[var(--ink-muted)] shrink-0"
                aria-hidden="true"
              />
            </button>
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Left Panel */}
      <aside
        aria-label="Workspace navigation and question catalog"
        className={`hidden lg:block shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] sticky top-16 h-[calc(100vh-4rem)] ${
          isCollapsedDesktop ? 'w-[64px]' : 'w-[280px]'
        }`}
      >
        {panelBody}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex bg-slate-950/50 backdrop-blur-xs"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <aside
            aria-label="Mobile navigation panel"
            className="w-[300px] max-w-[85vw] h-full border-r border-[var(--border-subtle)] shadow-2xl overflow-hidden"
          >
            {panelBody}
          </aside>
        </div>
      )}
    </>
  );
}
