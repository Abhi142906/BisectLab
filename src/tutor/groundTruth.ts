import type {
  LearningNote,
  ProblemPreset,
  ProblemSpec,
  SolverQuestionCategory,
  SolverQuestionItem,
  WorkedIteration,
} from './types';

export const SORTED_ARRAY: readonly number[] = [3, 8, 12, 17, 23, 31, 38, 42, 56];
export const TARGET_VALUE = 31;
export const EXPECTED_INDEX = 5;
export const EXPECTED_INSPECTED_COUNT = 3;

export function computeBinarySearchTrace(
  arr: readonly number[],
  target: number,
): {
  iterations: WorkedIteration[];
  foundIndex: number;
  inspectedCount: number;
} {
  const iterations: WorkedIteration[] = [];
  let low = 0;
  let high = arr.length - 1;
  let iteration = 0;

  while (low <= high) {
    iteration += 1;
    const mid = Math.floor((low + high) / 2);
    const midValue = arr[mid];

    if (midValue === target) {
      iterations.push({
        iteration,
        low,
        high,
        mid,
        midValue,
        comparison: `${target} = ${midValue}`,
        action: `Found at index ${mid}`,
      });
      return {
        iterations,
        foundIndex: mid,
        inspectedCount: iterations.length,
      };
    }

    if (target > midValue) {
      const nextLow = mid + 1;
      const crossed = nextLow > high;
      iterations.push({
        iteration,
        low,
        high,
        mid,
        midValue,
        comparison: `${target} > ${midValue}`,
        action: crossed
          ? `Update low to ${nextLow} (low > high, not found)`
          : `Update low to ${nextLow} (mid + 1)`,
      });
      low = nextLow;
    } else {
      const nextHigh = mid - 1;
      const crossed = low > nextHigh;
      iterations.push({
        iteration,
        low,
        high,
        mid,
        midValue,
        comparison: `${target} < ${midValue}`,
        action: crossed
          ? `Update high to ${nextHigh} (low > high, not found)`
          : `Update high to ${nextHigh} (mid - 1)`,
      });
      high = nextHigh;
    }
  }

  return {
    iterations,
    foundIndex: -1,
    inspectedCount: iterations.length,
  };
}

export function validateCustomArrayInput(rawArray: unknown): {
  valid: boolean;
  array: number[];
  error?: string;
} {
  if (!Array.isArray(rawArray)) {
    return { valid: false, array: [], error: 'Array must be a list of numbers.' };
  }
  if (rawArray.length < 3 || rawArray.length > 15) {
    return {
      valid: false,
      array: [],
      error: 'Enter between 3 and 15 numbers so the trace stays clear and readable.',
    };
  }
  const nums: number[] = [];
  for (const item of rawArray) {
    const n = Number(item);
    if (!Number.isFinite(n) || !Number.isInteger(n) || Math.abs(n) > 9999) {
      return {
        valid: false,
        array: [],
        error: 'All array values must be integers between -9999 and 9999.',
      };
    }
    nums.push(n);
  }
  for (let i = 1; i < nums.length; i += 1) {
    if (nums[i] < nums[i - 1]) {
      return {
        valid: false,
        array: [],
        error: 'Binary Search requires the array to be sorted in ascending order.',
      };
    }
  }
  return { valid: true, array: nums };
}

export function buildProblemPrompt(array: readonly number[], target: number): string {
  return `Given the 0-indexed sorted array [${array.join(', ')}] and target ${target}, trace each iteration of Binary Search. State the index where ${target} is found (or -1 if absent) and how many total middle elements are inspected.`;
}

export const GROUND_TRUTH_TRACE = computeBinarySearchTrace(SORTED_ARRAY, TARGET_VALUE);

export const WORKED_SOLUTION: WorkedIteration[] = GROUND_TRUTH_TRACE.iterations;

export const PROBLEM_PRESETS: ProblemPreset[] = [
  {
    id: 'binary-search-31',
    label: 'Target 31 (Core)',
    difficulty: 'Foundational',
    category: 'Core Trace',
    title: 'Trace Binary Search for Target 31',
    array: [...SORTED_ARRAY],
    target: TARGET_VALUE,
    prompt:
      'Given the 0-indexed sorted array [3, 8, 12, 17, 23, 31, 38, 42, 56] and target 31, trace each iteration of Binary Search. State the index where 31 is found and how many total middle elements are inspected.',
  },
  {
    id: 'binary-search-center-hit',
    label: 'First-Step Center Hit',
    difficulty: 'Foundational',
    category: 'Core Trace',
    title: 'Best-Case O(1) Match on First Midpoint',
    array: [6, 14, 21, 29, 36, 45, 58],
    target: 29,
    prompt:
      'Given the 0-indexed sorted array [6, 14, 21, 29, 36, 45, 58] and target 29, trace Binary Search. State the index where 29 is found and how many middle elements are inspected.',
  },
  {
    id: 'binary-search-even-length',
    label: 'Even-Length Floor Mid',
    difficulty: 'Foundational',
    category: 'Core Trace',
    title: 'Floor Midpoint in an 8-Element Array',
    array: [5, 10, 16, 22, 28, 34, 41, 50],
    target: 28,
    prompt:
      'Given the 0-indexed sorted array [5, 10, 16, 22, 28, 34, 41, 50] and target 28, pay close attention to floor((low + high) / 2) on an even-length window. State the target index and total middle elements inspected.',
  },
  {
    id: 'binary-search-absent-30',
    label: 'Missing Target 30',
    difficulty: 'Edge Case',
    category: 'Edge & Boundaries',
    title: 'Termination When Target 30 Is Absent',
    array: [4, 11, 19, 27, 35, 44, 52],
    target: 30,
    prompt:
      'Given the 0-indexed sorted array [4, 11, 19, 27, 35, 44, 52] and target 30, trace Binary Search until low > high. State the returned index (-1) and how many middle elements are inspected.',
  },
  {
    id: 'binary-search-edge-2',
    label: 'Left Edge Target 2',
    difficulty: 'Edge Case',
    category: 'Edge & Boundaries',
    title: 'Search Left Boundary for Target 2',
    array: [2, 9, 14, 21, 29, 37, 48, 63],
    target: 2,
    prompt:
      'Given the 0-indexed sorted array [2, 9, 14, 21, 29, 37, 48, 63] and target 2, trace each midpoint and boundary shift. State the target index and total middle elements inspected.',
  },
  {
    id: 'binary-search-right-edge',
    label: 'Right Edge Target 91',
    difficulty: 'Edge Case',
    category: 'Edge & Boundaries',
    title: 'Search Right Boundary for Target 91',
    array: [11, 19, 27, 38, 49, 64, 77, 91],
    target: 91,
    prompt:
      'Given the 0-indexed sorted array [11, 19, 27, 38, 49, 64, 77, 91] and target 91, trace each rightward shift until the last element is checked. State the target index and total middle elements inspected.',
  },
  {
    id: 'binary-search-negatives',
    label: 'Negative Integers (-12)',
    difficulty: 'Intermediate',
    category: 'Edge & Boundaries',
    title: 'Sorted Array Containing Negative Numbers',
    array: [-40, -25, -12, -3, 0, 7, 15, 24, 39],
    target: -12,
    prompt:
      'Given the 0-indexed sorted array [-40, -25, -12, -3, 0, 7, 15, 24, 39] and target -12, trace Binary Search carefully with negative comparisons. State the target index and total middle elements inspected.',
  },
  {
    id: 'binary-search-11-67',
    label: '11-Element Window',
    difficulty: 'Intermediate',
    category: 'Extended Arrays',
    title: 'Larger Sorted Array for Target 67',
    array: [5, 12, 18, 24, 33, 41, 49, 58, 67, 74, 88],
    target: 67,
    prompt:
      'Given the 0-indexed sorted array [5, 12, 18, 24, 33, 41, 49, 58, 67, 74, 88] and target 67, trace Binary Search step by step. State the index of 67 and total middle elements inspected.',
  },
  {
    id: 'binary-search-15-deep',
    label: '15-Element Deep Search',
    difficulty: 'Intermediate',
    category: 'Extended Arrays',
    title: 'Worst-Case Depth in a 15-Element Array',
    array: [1, 4, 7, 11, 15, 20, 26, 32, 39, 46, 54, 62, 71, 80, 95],
    target: 71,
    prompt:
      'Given the 15-element 0-indexed sorted array [1, 4, 7, 11, 15, 20, 26, 32, 39, 46, 54, 62, 71, 80, 95] and target 71, trace all halving steps. State the index of 71 and total middle elements inspected.',
  },
  {
    id: 'binary-search-out-of-range',
    label: 'Above-Max Target 100',
    difficulty: 'Edge Case',
    category: 'Extended Arrays',
    title: 'Target Greater Than Every Element',
    array: [8, 16, 24, 32, 40, 48, 56, 64, 72],
    target: 100,
    prompt:
      'Given the 0-indexed sorted array [8, 16, 24, 32, 40, 48, 56, 64, 72] and target 100, trace how low advances past high. State the returned index (-1) and total middle elements inspected.',
  },
];

export const SOLVER_CATEGORIES: SolverQuestionCategory[] = [
  'All',
  'Bounds & Duplicates',
  'Rotated & Peak',
  'Search on Answer',
  '2D & Math',
];

export const SOLVER_QUESTION_BANK: SolverQuestionItem[] = [
  {
    id: 'lower-bound',
    title: 'First Occurrence (Lower Bound)',
    pattern: 'Duplicate Boundaries',
    category: 'Bounds & Duplicates',
    difficulty: 'Foundational',
    query:
      'Find the first index of target 8 in the sorted array with duplicates [5, 7, 7, 8, 8, 8, 10] using Binary Search.',
    arrayHint: '5, 7, 7, 8, 8, 8, 10',
    targetHint: '8',
  },
  {
    id: 'upper-bound',
    title: 'Last Occurrence (Upper Bound)',
    pattern: 'Rightmost Boundary',
    category: 'Bounds & Duplicates',
    difficulty: 'Foundational',
    query:
      'Find the last index of target 8 in the sorted array with duplicates [5, 7, 7, 8, 8, 8, 10] using Binary Search.',
    arrayHint: '5, 7, 7, 8, 8, 8, 10',
    targetHint: '8',
  },
  {
    id: 'search-insert',
    title: 'Search Insert Position',
    pattern: 'Insertion Index',
    category: 'Bounds & Duplicates',
    difficulty: 'Foundational',
    query:
      'Find the index where target 25 should be inserted to keep [4, 11, 18, 22, 30, 41, 55] sorted.',
    arrayHint: '4, 11, 18, 22, 30, 41, 55',
    targetHint: '25',
  },
  {
    id: 'count-occurrences',
    title: 'Count Occurrences of Target',
    pattern: 'Lower + Upper Bound',
    category: 'Bounds & Duplicates',
    difficulty: 'Intermediate',
    query:
      'Count how many times target 4 appears in [1, 2, 4, 4, 4, 4, 7, 9] in O(log n) time using Binary Search.',
    arrayHint: '1, 2, 4, 4, 4, 4, 7, 9',
    targetHint: '4',
  },
  {
    id: 'rotated-search',
    title: 'Search in Rotated Sorted Array',
    pattern: 'Modified Monotonicity',
    category: 'Rotated & Peak',
    difficulty: 'Intermediate',
    query:
      'Search for target 0 in the rotated sorted array [4, 5, 6, 7, 0, 1, 2] in O(log n) time.',
  },
  {
    id: 'rotated-min',
    title: 'Find Minimum in Rotated Array',
    pattern: 'Pivot Discovery',
    category: 'Rotated & Peak',
    difficulty: 'Intermediate',
    query:
      'Find the minimum element (rotation pivot) in the rotated sorted array [6, 7, 9, 15, 19, 2, 3] using Binary Search.',
  },
  {
    id: 'peak-element',
    title: 'Find Peak Element',
    pattern: 'Slope Comparison',
    category: 'Rotated & Peak',
    difficulty: 'Intermediate',
    query:
      'Find a peak element index in [1, 3, 5, 8, 6, 4, 2] where arr[i] > arr[i-1] and arr[i] > arr[i+1] using Binary Search.',
  },
  {
    id: 'single-non-duplicate',
    title: 'Single Element in Sorted Pairs',
    pattern: 'Index Parity Binary Search',
    category: 'Rotated & Peak',
    difficulty: 'Advanced',
    query:
      'Find the single non-duplicate element in [1, 1, 2, 3, 3, 4, 4, 8, 8] in O(log n) time and O(1) space using Binary Search.',
  },
  {
    id: 'ship-capacity',
    title: 'Minimum Shipping Capacity',
    pattern: 'Feasibility Predicate',
    category: 'Search on Answer',
    difficulty: 'Intermediate',
    query:
      'Explain how Binary Search on Answer finds the minimum ship capacity to deliver packages [3, 2, 2, 4, 1, 4] within 3 days.',
  },
  {
    id: 'koko-bananas',
    title: 'Minimum Eating Speed (Koko)',
    pattern: 'Monotonic Rate Search',
    category: 'Search on Answer',
    difficulty: 'Intermediate',
    query:
      'Use Binary Search on Answer to find the minimum eating speed k to finish banana piles [3, 6, 7, 11] within 8 hours.',
  },
  {
    id: 'integer-sqrt',
    title: 'Integer Square Root',
    pattern: 'Monotonic Square Search',
    category: '2D & Math',
    difficulty: 'Foundational',
    query:
      'Compute floor(sqrt(27)) without built-in exponent functions using Binary Search over [0..27].',
  },
  {
    id: 'search-2d-matrix',
    title: 'Search a 2D Sorted Matrix',
    pattern: 'Flattened Index Mapping',
    category: '2D & Math',
    difficulty: 'Intermediate',
    query:
      'Search for target 16 in a row-sorted 3x4 matrix [[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]] in O(log(m * n)) time using Binary Search.',
  },
];

export function filterSolverQuestions(
  items: readonly SolverQuestionItem[],
  category: SolverQuestionCategory,
  searchQuery: string,
): SolverQuestionItem[] {
  const q = searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    const matchesCat = category === 'All' || item.category === category;
    if (!matchesCat) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.pattern.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.query.toLowerCase().includes(q)
    );
  });
}

export const PINNED_LEARNING_NOTES: LearningNote[] = [
  {
    id: 'precondition',
    title: '1. Sorted Precondition',
    body: 'Binary Search requires a sorted array so comparing the middle element lets you safely discard half of the remaining range.',
    example: 'Unsorted arrays break the monotonicity guarantee—comparing arr[mid] tells you nothing about which side holds the target.',
    pinnedByDefault: true,
  },
  {
    id: 'midpoint',
    title: '2. Zero-Indexed Midpoint',
    formula: 'mid = low + floor((high - low) / 2)',
    body: 'Start with low = 0 and high = length - 1. Always take the integer floor when (low + high) is odd.',
    example: 'Using low + floor((high - low) / 2) gives the exact same integer as floor((low + high) / 2) while preventing 32-bit integer overflow.',
    pinnedByDefault: true,
  },
  {
    id: 'boundaries',
    title: '3. Narrowing the Search Window',
    formula: 'target > arr[mid] -> low = mid + 1  |  target < arr[mid] -> high = mid - 1',
    body: 'Skip mid itself on the next step because arr[mid] has already been checked and ruled out.',
    example: 'Setting low = mid or high = mid instead of shifting by 1 can cause an infinite loop when low and high are adjacent.',
    pinnedByDefault: true,
  },
  {
    id: 'termination',
    title: '4. Stop Condition & O(log n) Work',
    formula: 'while (low <= high)',
    body: 'Stop as soon as arr[mid] equals target, or return -1 once low > high. Each iteration inspects one middle element and halves the window.',
    example: 'For n = 9 elements, Binary Search inspects at most floor(log₂(9)) + 1 = 4 elements—versus up to 9 for Linear Search.',
    pinnedByDefault: true,
  },
];

export const PROBLEM_SPEC: ProblemSpec = {
  id: 'binary-search-31',
  title: 'Trace Binary Search for Target 31',
  subtitle: '0-indexed sorted array · 9 elements · Socratic trace',
  array: [...SORTED_ARRAY],
  target: TARGET_VALUE,
  indexing: '0-indexed',
  prompt: PROBLEM_PRESETS[0].prompt,
  checklist: [
    'Use 0-based indices starting from low = 0 to high = length - 1.',
    'Compute mid = floor((low + high) / 2) on every iteration.',
    'Report both the target index (or -1 if absent) and total inspected middle elements.',
  ],
  notes: PINNED_LEARNING_NOTES,
  presets: PROBLEM_PRESETS,
};
