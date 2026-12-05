import { Check, Moon, RotateCcw, Sun, Type, X, BookOpen } from 'lucide-react';
import { useEffect } from 'react';
import {
  DEFAULT_PREFERENCES,
  FONT_SIZE_OPTIONS,
  THEME_OPTIONS,
  type AppTheme,
  type FontSizeScale,
  type UserPreferences,
} from '../utils/preferences';

interface SettingsModalProps {
  isOpen: boolean;
  preferences: UserPreferences;
  onClose: () => void;
  onChangeTheme: (theme: AppTheme) => void;
  onChangeFontSize: (fontSize: FontSizeScale) => void;
  onToggleSidebarCollapsed: () => void;
  onResetDefaults: () => void;
}

export function SettingsModal({
  isOpen,
  preferences,
  onClose,
  onChangeTheme,
  onChangeFontSize,
  onToggleSidebarCollapsed,
  onResetDefaults,
}: SettingsModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isDefault =
    preferences.theme === DEFAULT_PREFERENCES.theme &&
    preferences.fontSize === DEFAULT_PREFERENCES.fontSize &&
    preferences.sidebarCollapsed === DEFAULT_PREFERENCES.sidebarCollapsed;

  const activeFontOpt =
    FONT_SIZE_OPTIONS.find((opt) => opt.id === preferences.fontSize) ??
    FONT_SIZE_OPTIONS[1];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs animate-fade-slide-in"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="w-full max-w-lg rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2
              id="settings-modal-title"
              className="text-lg font-semibold tracking-tight text-[var(--ink-primary)]"
            >
              Appearance & Reading Settings
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Saved automatically in your browser for every study session
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-6 max-h-[75vh] overflow-y-auto">
          {/* Theme Selector */}
          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold text-[var(--ink-primary)]">
              Color Theme
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {THEME_OPTIONS.map((opt) => {
                const selected = preferences.theme === opt.id;
                const Icon =
                  opt.id === 'dark'
                    ? Moon
                    : opt.id === 'sepia'
                      ? BookOpen
                      : Sun;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChangeTheme(opt.id)}
                    className={`flex flex-col gap-2.5 p-3 rounded-lg border text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] ${
                      selected
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {/* Visual Surface Preview */}
                    <div
                      className="w-full h-10 rounded-md border border-black/10 p-1.5 flex items-center justify-between gap-1.5"
                      style={{ backgroundColor: opt.canvasSwatch }}
                      aria-hidden="true"
                    >
                      <div
                        className="h-full flex-1 rounded-xs border border-black/10"
                        style={{ backgroundColor: opt.cardSwatch }}
                      />
                      <div
                        className="w-3.5 h-3.5 rounded-xs shrink-0"
                        style={{ backgroundColor: opt.accentSwatch }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink-primary)]">
                        <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{opt.label}</span>
                      </span>
                      {selected && (
                        <Check
                          className="w-4 h-4 text-[var(--accent-primary)] shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <span className="text-xs text-[var(--ink-muted)] leading-snug">
                      {opt.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Font Size Selector */}
          <fieldset className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <legend className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink-primary)]">
                <Type className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
                <span>Font Size</span>
              </legend>
              <span className="text-xs font-mono text-[var(--ink-muted)] tabular-nums">
                {activeFontOpt.label} · {activeFontOpt.percentLabel} ({activeFontOpt.rootPx}px)
              </span>
            </div>

            <div
              role="group"
              aria-label="Select reading font size"
              className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-lg bg-[var(--bg-subtle)]"
            >
              {FONT_SIZE_OPTIONS.map((opt) => {
                const selected = preferences.fontSize === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChangeFontSize(opt.id)}
                    className={`min-h-[40px] px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] ${
                      selected
                        ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs border border-[var(--border-subtle)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="ml-1 font-mono text-[var(--ink-muted)]">
                      {opt.percentLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Live Typography Preview */}
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 space-y-1.5">
              <div className="text-xs font-medium text-[var(--ink-muted)]">
                Live text preview
              </div>
              <p className="text-sm text-[var(--ink-primary)] leading-relaxed">
                Binary Search halves the sorted range on every step using{' '}
                <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--accent-ink)]">
                  mid = low + floor((high - low) / 2)
                </code>
                .
              </p>
            </div>
          </fieldset>

          {/* Left Panel Layout Option */}
          <div className="flex items-center justify-between gap-4 pt-4 border-t border-[var(--border-subtle)]">
            <div>
              <div className="text-sm font-semibold text-[var(--ink-primary)]">
                Compact Left Panel
              </div>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Collapse the desktop left panel into an icon rail for extra reading width
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.sidebarCollapsed}
              onClick={onToggleSidebarCollapsed}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] ${
                preferences.sidebarCollapsed
                  ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)]'
                  : 'bg-[var(--bg-subtle)] border-[var(--border-strong)]'
              }`}
            >
              <span className="sr-only">Toggle compact left panel</span>
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                  preferences.sidebarCollapsed ? 'translate-x-5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          <button
            type="button"
            onClick={onResetDefaults}
            disabled={isDefault}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center min-h-[38px] px-4 py-1.5 text-sm font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
