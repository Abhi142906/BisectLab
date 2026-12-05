import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Compass,
  HelpCircle,
  Lightbulb,
  Sparkles,
} from 'lucide-react';
import type { TutorStatus } from '../tutor/types';

interface StatusBadgeProps {
  status: TutorStatus | 'READY';
}

const STATUS_META: Record<
  TutorStatus | 'READY',
  {
    label: string;
    className: string;
    Icon: typeof CheckCircle2;
  }
> = {
  READY: {
    label: 'Ready',
    className:
      'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-subtle)]',
    Icon: Compass,
  },
  CORRECT: {
    label: 'Correct',
    className:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    Icon: CheckCircle2,
  },
  CLARIFY: {
    label: 'Clarify',
    className:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
    Icon: HelpCircle,
  },
  HINT_1: {
    label: 'Hint 1 of 2',
    className:
      'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    Icon: Lightbulb,
  },
  HINT_2: {
    label: 'Hint 2 of 2',
    className:
      'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700',
    Icon: Sparkles,
  },
  REDIRECT: {
    label: 'Redirect',
    className:
      'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    Icon: AlertTriangle,
  },
  REVEAL_SOLUTION: {
    label: 'Solution Revealed',
    className:
      'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
    Icon: BookOpen,
  },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const meta = STATUS_META[status] ?? STATUS_META.READY;
  const Icon = meta.Icon;

  return (
    <span
      data-status={status}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${meta.className}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
