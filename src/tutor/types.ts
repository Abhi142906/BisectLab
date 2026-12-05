export type TutorStatus =
  | 'CORRECT'
  | 'CLARIFY'
  | 'HINT_1'
  | 'HINT_2'
  | 'REDIRECT'
  | 'REVEAL_SOLUTION';

export interface WorkedIteration {
  iteration: number;
  low: number;
  high: number;
  mid: number;
  midValue: number;
  comparison: string;
  action: string;
}

export interface TutorResponsePayload {
  status: TutorStatus;
  misconceptionDetected: string | null;
  tutorMessage: string;
  workedSolution: WorkedIteration[] | null;
  summaryExplanation: string | null;
  nextStepRecommendation: string | null;
}

export interface SessionState {
  problemId: string;
  array: number[];
  target: number;
  turnCount: number;
  maxTurns: 3;
  hintCount: number;
  maxHints: 2;
  clarificationCount: number;
  maxClarifications: 1;
  completed: boolean;
  lastStatus: TutorStatus | 'READY';
}

export interface LearningNote {
  id: string;
  title: string;
  formula?: string;
  body: string;
  example?: string;
  pinnedByDefault: boolean;
}

export type PracticeCategory =
  | 'Core Trace'
  | 'Edge & Boundaries'
  | 'Extended Arrays';

export interface ProblemPreset {
  id: string;
  label: string;
  difficulty: 'Foundational' | 'Intermediate' | 'Edge Case';
  category: PracticeCategory;
  title: string;
  array: number[];
  target: number;
  prompt: string;
}

export type SolverQuestionCategory =
  | 'All'
  | 'Bounds & Duplicates'
  | 'Rotated & Peak'
  | 'Search on Answer'
  | '2D & Math';

export interface SolverQuestionItem {
  id: string;
  title: string;
  pattern: string;
  category: Exclude<SolverQuestionCategory, 'All'>;
  difficulty: 'Foundational' | 'Intermediate' | 'Advanced';
  query: string;
  arrayHint?: string;
  targetHint?: string;
}

export interface ProblemSpec {
  id: string;
  title: string;
  subtitle: string;
  array: number[];
  target: number;
  indexing: '0-indexed';
  prompt: string;
  checklist: string[];
  notes: LearningNote[];
  presets: ProblemPreset[];
}

export type TutorAction = 'submit' | 'hint' | 'reveal';

export interface StudentAnalysis {
  kind: 'correct' | 'missing_info' | 'incorrect';
  misconceptionCode:
    | 'none'
    | 'one_based_indexing'
    | 'linear_search_count'
    | 'wrong_first_mid'
    | 'wrong_direction'
    | 'boundary_not_shifted'
    | 'wrong_second_mid'
    | 'wrong_index'
    | 'wrong_count'
    | 'incomplete_trace';
  misconceptionDetected: string | null;
  missingDetails: string[];
  signals: {
    hasCorrectIndex: boolean;
    hasCorrectCount: boolean;
    mentionsFirstMid: boolean;
    mentionsSecondMid: boolean;
    mentionsBoundaryUpdate: boolean;
  };
}

export interface StateMachineDecision {
  status: TutorStatus;
  misconceptionDetected: string | null;
  misconceptionCode: StudentAnalysis['misconceptionCode'];
  missingDetails: string[];
  shouldUseGemini: boolean;
  fallbackPayload: TutorResponsePayload;
  pedagogicalDirective: string;
}

export type SolverMode = 'full_solution' | 'socratic_guide';

export interface SolverCodeSolutions {
  typescript: string;
  python: string;
  java: string;
}

export interface SolverVisualTrace {
  array: number[];
  target: number;
  foundIndex: number;
  steps: WorkedIteration[];
}

export interface SolverResponsePayload {
  problemTitle: string;
  patternType: string;
  mode: SolverMode;
  intuition: string;
  stepByStepExplanation: string;
  visualTrace: SolverVisualTrace | null;
  codeSolutions: SolverCodeSolutions | null;
  timeComplexity: string;
  spaceComplexity: string;
  edgeCases: string[];
  followUpPractice: string;
}

export interface SolverHistoryItem {
  id: string;
  query: string;
  mode: SolverMode;
  timestamp: number;
  result: SolverResponsePayload;
}
