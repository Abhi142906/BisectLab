import { BookOpenCheck, PanelLeft, Search, Settings } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ScratchpadSnapshot } from './components/InteractiveArrayStage';
import { LearningNotesCard } from './components/LearningNotesCard';
import { LeftPanel } from './components/LeftPanel';
import { PracticeProblemCard } from './components/PracticeProblemCard';
import { ProblemSolverStudio } from './components/ProblemSolverStudio';
import { SettingsModal } from './components/SettingsModal';
import { SocraticWorkspace } from './components/SocraticWorkspace';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import type { DialogueEntry } from './components/TutorMessageCard';
import {
  createBackendSession,
  fetchProblemSpec,
  resetBackendSession,
  streamTutorTurn,
} from './services/tutorClient';
import {
  buildProblemPrompt,
  PROBLEM_PRESETS,
  PROBLEM_SPEC,
} from './tutor/groundTruth';
import { createInitialSessionState } from './tutor/stateMachine';
import type {
  ProblemPreset,
  ProblemSpec,
  SessionState,
  SolverQuestionItem,
  TutorAction,
  WorkedIteration,
} from './tutor/types';
import {
  applyPreferencesToDocument,
  DEFAULT_PREFERENCES,
  FONT_SIZE_OPTIONS,
  loadPreferences,
  savePreferences,
  THEME_OPTIONS,
  type AppTheme,
  type FontSizeScale,
  type UserPreferences,
} from './utils/preferences';

function createOpeningEntry(array: number[], target: number): DialogueEntry {
  return {
    id: `opening-${Date.now()}`,
    role: 'tutor',
    status: 'READY',
    text: `Walk me through your Binary Search trace for target ${target} in the 0-indexed array [${array.join(', ')}]. Start by computing the first midpoint, or share your full trace with the target index and total middle elements inspected.`,
    payload: null,
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('lab');
  const [preferences, setPreferences] = useState<UserPreferences>(() => {
    const initial = loadPreferences();
    applyPreferencesToDocument(initial);
    return initial;
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [pendingSolverQuestion, setPendingSolverQuestion] =
    useState<SolverQuestionItem | null>(null);

  const [problemSpec, setProblemSpec] = useState<ProblemSpec>(PROBLEM_SPEC);
  const [activeTitle, setActiveTitle] = useState<string>(PROBLEM_SPEC.title);
  const [activePrompt, setActivePrompt] = useState<string>(PROBLEM_SPEC.prompt);
  const [sessionState, setSessionState] = useState<SessionState>(
    createInitialSessionState,
  );
  const [entries, setEntries] = useState<DialogueEntry[]>(() => [
    createOpeningEntry(PROBLEM_SPEC.array, PROBLEM_SPEC.target),
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [workedSolution, setWorkedSolution] = useState<WorkedIteration[] | null>(
    null,
  );
  const [activePlaybackStep, setActivePlaybackStep] = useState(0);

  // Sync theme & font size preferences to DOM and localStorage
  useEffect(() => {
    applyPreferencesToDocument(preferences);
    savePreferences(preferences);
  }, [preferences]);

  const handleChangeTheme = useCallback((theme: AppTheme) => {
    setPreferences((prev) => ({ ...prev, theme }));
  }, []);

  const handleChangeFontSize = useCallback((fontSize: FontSizeScale) => {
    setPreferences((prev) => ({ ...prev, fontSize }));
  }, []);

  const handleToggleSidebarCollapsed = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      sidebarCollapsed: !prev.sidebarCollapsed,
    }));
  }, []);

  const handleResetPreferences = useCallback(() => {
    setPreferences({ ...DEFAULT_PREFERENCES });
  }, []);

  // Hold signed session token strictly in memory (never localStorage/sessionStorage)
  const sessionTokenRef = useRef<string | null>(null);
  const lastRequestRef = useRef<{ message: string; action: TutorAction } | null>(
    null,
  );
  const abortRef = useRef<AbortController | null>(null);

  const ensureSession = useCallback(async (): Promise<string> => {
    if (sessionTokenRef.current) return sessionTokenRef.current;
    const { token, state } = await createBackendSession();
    sessionTokenRef.current = token;
    setSessionState(state);
    return token;
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [{ problem: loadedProblem }, session] = await Promise.all([
          fetchProblemSpec(),
          createBackendSession(),
        ]);
        if (!active) return;
        setProblemSpec(loadedProblem);
        sessionTokenRef.current = session.token;
        setSessionState(session.state);
      } catch {
        if (!active) return;
        setErrorMessage(
          'Unable to initialize a backend learning session. Please refresh or click Reset.',
        );
      }
    })();

    return () => {
      active = false;
      abortRef.current?.abort();
    };
  }, []);

  const executeTurn = useCallback(
    async (message: string, action: TutorAction, appendUserBubble: boolean) => {
      setErrorMessage(null);
      lastRequestRef.current = { message, action };

      const trimmed = message.trim();
      const userEntryId = `user-${Date.now()}`;
      const tutorEntryId = `tutor-${Date.now() + 1}`;

      if (appendUserBubble && trimmed) {
        setEntries((prev) => [
          ...prev,
          { id: userEntryId, role: 'user', text: trimmed },
        ]);
      } else if (action === 'hint') {
        setEntries((prev) => [
          ...prev,
          { id: userEntryId, role: 'user', text: 'Requested a progressive hint.' },
        ]);
      } else if (action === 'reveal') {
        setEntries((prev) => [
          ...prev,
          { id: userEntryId, role: 'user', text: 'Requested the worked solution.' },
        ]);
      }

      setEntries((prev) => [
        ...prev,
        {
          id: tutorEntryId,
          role: 'tutor',
          text: '',
          status: sessionState.lastStatus,
          payload: null,
          streaming: true,
        },
      ]);

      setIsStreaming(true);
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const token = await ensureSession();
        await streamTutorTurn({
          token,
          message,
          action,
          signal: controller.signal,
          callbacks: {
            onMeta: ({ status, cached }) => {
              setEntries((prev) =>
                prev.map((item) =>
                  item.id === tutorEntryId
                    ? { ...item, status, cached }
                    : item,
                ),
              );
            },
            onDelta: (chunkText) => {
              setEntries((prev) =>
                prev.map((item) =>
                  item.id === tutorEntryId
                    ? { ...item, text: item.text + chunkText }
                    : item,
                ),
              );
            },
            onFinal: ({ payload, state, cached }) => {
              setSessionState(state);
              if (payload.workedSolution && payload.workedSolution.length > 0) {
                setWorkedSolution(payload.workedSolution);
                setActivePlaybackStep(0);
              }
              setEntries((prev) =>
                prev.map((item) =>
                  item.id === tutorEntryId
                    ? {
                        ...item,
                        text: payload.tutorMessage,
                        status: payload.status,
                        payload,
                        streaming: false,
                        cached,
                      }
                    : item,
                ),
              );
            },
            onError: ({ code, message: errMsg, state }) => {
              if (code === 'SESSION_EXPIRED') {
                sessionTokenRef.current = null;
              }
              if (state) {
                setSessionState(state);
              }
              setEntries((prev) => prev.filter((item) => item.id !== tutorEntryId));
              setErrorMessage(errMsg);
            },
          },
        });
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setEntries((prev) => prev.filter((item) => item.id !== tutorEntryId));
          setErrorMessage(
            'Connection to the tutor service was interrupted. Please try again.',
          );
        }
      } finally {
        setIsStreaming(false);
      }
    },
    [ensureSession, sessionState.lastStatus],
  );

  const handleSubmitAnswer = useCallback(() => {
    const currentInput = inputValue;
    setInputValue('');
    void executeTurn(currentInput, 'submit', currentInput.trim().length > 0);
  }, [executeTurn, inputValue]);

  const handleRequestHint = useCallback(() => {
    void executeTurn('', 'hint', false);
  }, [executeTurn]);

  const handleRevealSolution = useCallback(() => {
    void executeTurn('', 'reveal', false);
  }, [executeTurn]);

  const resetToProblem = useCallback(
    async (config?: {
      problemId: string;
      title: string;
      prompt: string;
      array: number[];
      target: number;
    }) => {
      abortRef.current?.abort();
      setErrorMessage(null);
      setInputValue('');
      setWorkedSolution(null);
      setActivePlaybackStep(0);

      const nextArray = config?.array ?? sessionState.array;
      const nextTarget = config?.target ?? sessionState.target;
      const nextId = config?.problemId ?? sessionState.problemId;

      if (config) {
        setActiveTitle(config.title);
        setActivePrompt(config.prompt);
      }
      setEntries([createOpeningEntry(nextArray, nextTarget)]);

      try {
        const token = await ensureSession();
        const { state } = await resetBackendSession(token, {
          problemId: nextId,
          array: nextArray,
          target: nextTarget,
        });
        setSessionState(state);
      } catch (err) {
        sessionTokenRef.current = null;
        try {
          const { token } = await createBackendSession();
          sessionTokenRef.current = token;
          const { state } = await resetBackendSession(token, {
            problemId: nextId,
            array: nextArray,
            target: nextTarget,
          });
          setSessionState(state);
        } catch {
          setSessionState(
            createInitialSessionState({
              problemId: nextId,
              array: nextArray,
              target: nextTarget,
            }),
          );
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Could not reset session on the server.',
          );
        }
      }
    },
    [ensureSession, sessionState.array, sessionState.problemId, sessionState.target],
  );

  const handleResetSession = useCallback(() => {
    void resetToProblem();
  }, [resetToProblem]);

  const handleSelectPreset = useCallback(
    (preset: ProblemPreset) => {
      void resetToProblem({
        problemId: preset.id,
        title: preset.title,
        prompt: preset.prompt,
        array: preset.array,
        target: preset.target,
      });
    },
    [resetToProblem],
  );

  const handleLoadCustomProblem = useCallback(
    (array: number[], target: number) => {
      setActiveTab('lab');
      void resetToProblem({
        problemId: `custom-${array.length}-${target}`,
        title: `Custom Binary Search for Target ${target}`,
        prompt: buildProblemPrompt(array, target),
        array,
        target,
      });
    },
    [resetToProblem],
  );

  const handleLaunchSolverQuestion = useCallback((item: SolverQuestionItem) => {
    setActiveTab('solver');
    setPendingSolverQuestion(item);
  }, []);

  const handleConsumePendingQuestion = useCallback(() => {
    setPendingSolverQuestion(null);
  }, []);

  const handleInsertScratchpad = useCallback((snap: ScratchpadSnapshot) => {
    const snippet =
      snap.mid !== null && snap.midValue !== null
        ? `low = ${snap.low}, high = ${snap.high}, mid = ${snap.mid} (value ${snap.midValue}). `
        : `low = ${snap.low}, high = ${snap.high}. `;
    setInputValue((prev) => (prev ? `${prev.trimEnd()} ${snippet}` : snippet));
  }, []);

  const handleRetryLast = useCallback(() => {
    const last = lastRequestRef.current;
    if (!last) return;
    void executeTurn(last.message, last.action, false);
  }, [executeTurn]);

  // Prefer the expanded presets list (10 problems) when server cache is older or matches
  const presets =
    problemSpec.presets && problemSpec.presets.length >= PROBLEM_PRESETS.length
      ? problemSpec.presets
      : PROBLEM_PRESETS;

  const activeThemeLabel =
    THEME_OPTIONS.find((t) => t.id === preferences.theme)?.label ?? 'Light';
  const activeFontLabel =
    FONT_SIZE_OPTIONS.find((f) => f.id === preferences.fontSize)?.percentLabel ??
    '100%';

  return (
    <div
      id="workspace-top"
      className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex flex-col overflow-x-clip"
    >
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenSettings={() => setSettingsOpen(true)}
        onNewSession={handleResetSession}
        isBusy={isStreaming}
      />

      <div className="flex-1 flex items-start min-w-0">
        {/* Organized Left Panel (Desktop Sticky Sidebar + Mobile Drawer) */}
        <LeftPanel
          activeTab={activeTab}
          activeProblemId={sessionState.problemId}
          presets={presets}
          preferences={preferences}
          mobileOpen={mobilePanelOpen}
          isBusy={isStreaming}
          onCloseMobile={() => setMobilePanelOpen(false)}
          onSelectTab={setActiveTab}
          onSelectPreset={handleSelectPreset}
          onLaunchSolverQuestion={handleLaunchSolverQuestion}
          onToggleCollapse={handleToggleSidebarCollapsed}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        {/* Primary Workspace Canvas */}
        <main className="flex-1 min-w-0 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
          {/* Interactive Platform Mode Switcher & Quick Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMobilePanelOpen(true)}
                aria-label="Open left navigation panel"
                className="lg:hidden inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-sm font-medium text-[var(--ink-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <PanelLeft className="w-4 h-4" aria-hidden="true" />
                <span>Menu</span>
              </button>

              <div
                role="tablist"
                aria-label="Learning workspace mode"
                className="inline-flex items-center gap-1 p-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'lab'}
                  onClick={() => setActiveTab('lab')}
                  className={`inline-flex items-center gap-2 min-h-[38px] px-3.5 py-1.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] ${
                    activeTab === 'lab'
                      ? 'bg-[var(--cta-dark-bg)] text-[var(--cta-dark-ink)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <BookOpenCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Guided Socratic Lab</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'solver'}
                  onClick={() => setActiveTab('solver')}
                  className={`inline-flex items-center gap-2 min-h-[38px] px-3.5 py-1.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] ${
                    activeTab === 'solver'
                      ? 'bg-[var(--accent-primary)] text-white shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <Search className="w-4 h-4" aria-hidden="true" />
                  <span>AI Problem Solver</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <p className="text-xs text-[var(--ink-muted)] hidden sm:block">
                {activeTab === 'lab'
                  ? 'Step-by-step Socratic coaching · 3 guided turns · 2 progressive hints'
                  : 'Search any Binary Search problem for animated traces & verified code'}
              </p>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Open theme and font size settings"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Settings className="w-3.5 h-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                <span>
                  {activeThemeLabel} · {activeFontLabel}
                </span>
              </button>
            </div>
          </div>

          {/* Mode A: Guided Socratic Lab (Two-Column Layout) */}
          {activeTab === 'lab' ? (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Left Column: Practice Problem + Interactive Array Sandbox + Pinned Learning Notes */}
              <div className="xl:col-span-5 min-w-0 space-y-5">
                <PracticeProblemCard
                  activeProblemId={sessionState.problemId}
                  title={activeTitle}
                  prompt={activePrompt}
                  array={sessionState.array}
                  target={sessionState.target}
                  checklist={problemSpec.checklist}
                  presets={presets}
                  workedSolution={workedSolution}
                  activePlaybackStep={activePlaybackStep}
                  isBusy={isStreaming}
                  onSelectPlaybackStep={setActivePlaybackStep}
                  onSelectPreset={handleSelectPreset}
                  onLoadCustomProblem={handleLoadCustomProblem}
                  onInsertScratchpad={handleInsertScratchpad}
                />
                <LearningNotesCard notes={problemSpec.notes} />
              </div>

              {/* Right Column: Socratic Interaction + Status Badges + Action Controls */}
              <div className="xl:col-span-7 min-w-0 xl:sticky xl:top-20">
                <SocraticWorkspace
                  sessionState={sessionState}
                  entries={entries}
                  inputValue={inputValue}
                  onInputChange={setInputValue}
                  onSubmitAnswer={handleSubmitAnswer}
                  onRequestHint={handleRequestHint}
                  onRevealSolution={handleRevealSolution}
                  onResetSession={handleResetSession}
                  onRetryLast={handleRetryLast}
                  isStreaming={isStreaming}
                  errorMessage={errorMessage}
                  activePlaybackStep={activePlaybackStep}
                  onSelectPlaybackStep={setActivePlaybackStep}
                />
              </div>
            </div>
          ) : (
            /* Mode B: AI Binary Search Problem Solver Studio */
            <ProblemSolverStudio
              ensureSession={ensureSession}
              onLoadIntoGuidedLab={handleLoadCustomProblem}
              pendingQuestion={pendingSolverQuestion}
              onConsumePendingQuestion={handleConsumePendingQuestion}
            />
          )}
        </main>
      </div>

      {/* Theme & Font Size Settings Dialog */}
      <SettingsModal
        isOpen={settingsOpen}
        preferences={preferences}
        onClose={() => setSettingsOpen(false)}
        onChangeTheme={handleChangeTheme}
        onChangeFontSize={handleChangeFontSize}
        onToggleSidebarCollapsed={handleToggleSidebarCollapsed}
        onResetDefaults={handleResetPreferences}
      />
    </div>
  );
}
