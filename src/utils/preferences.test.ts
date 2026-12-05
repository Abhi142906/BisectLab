import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_PREFERENCES,
  getRootFontSizePx,
  normalizePreferences,
} from './preferences';
import {
  filterSolverQuestions,
  PROBLEM_PRESETS,
  SOLVER_QUESTION_BANK,
} from '../tutor/groundTruth';

test('normalizePreferences preserves valid theme, font size, and sidebar state', () => {
  const result = normalizePreferences({
    theme: 'dark',
    fontSize: 'large',
    sidebarCollapsed: true,
  });
  assert.deepEqual(result, {
    theme: 'dark',
    fontSize: 'large',
    sidebarCollapsed: true,
  });
});

test('normalizePreferences falls back safely on invalid or missing inputs', () => {
  assert.deepEqual(normalizePreferences(null), DEFAULT_PREFERENCES);
  assert.deepEqual(
    normalizePreferences({ theme: 'neon', fontSize: 'huge', sidebarCollapsed: 'yes' }),
    DEFAULT_PREFERENCES,
  );
});

test('getRootFontSizePx returns distinct monotonic root sizes across all 4 options', () => {
  const sizes = (['compact', 'default', 'comfortable', 'large'] as const).map(
    getRootFontSizePx,
  );
  assert.deepEqual(sizes, [14.5, 16, 18, 20]);
});

test('expanded Binary Search practice presets preserve core Target 31 first and valid sorted arrays', () => {
  assert.ok(PROBLEM_PRESETS.length >= 10);
  assert.equal(PROBLEM_PRESETS[0].id, 'binary-search-31');
  assert.equal(PROBLEM_PRESETS[0].target, 31);
  for (const preset of PROBLEM_PRESETS) {
    for (let i = 1; i < preset.array.length; i += 1) {
      assert.ok(
        preset.array[i] >= preset.array[i - 1],
        `Preset ${preset.id} must be sorted ascending`,
      );
    }
  }
});

test('filterSolverQuestions filters expanded Binary Search question bank by category and search query', () => {
  assert.ok(SOLVER_QUESTION_BANK.length >= 12);
  const rotated = filterSolverQuestions(SOLVER_QUESTION_BANK, 'Rotated & Peak', '');
  assert.ok(rotated.length >= 3);
  assert.ok(rotated.every((q) => q.category === 'Rotated & Peak'));

  const sqrtMatches = filterSolverQuestions(SOLVER_QUESTION_BANK, 'All', 'square root');
  assert.equal(sqrtMatches.length, 1);
  assert.match(sqrtMatches[0].title, /Square Root/i);
});
