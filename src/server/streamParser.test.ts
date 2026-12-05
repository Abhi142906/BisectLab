import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JsonFieldStreamExtractor,
  TutorMessageStreamExtractor,
} from './streamParser';

test('TutorMessageStreamExtractor streams tutorMessage across arbitrary chunk boundaries and preserves full JSON', () => {
  const extractor = new TutorMessageStreamExtractor();
  const chunks = [
    '{"tut',
    'orMessage": "Check ',
    'low = 0 and \\"high\\" = 8.\\nWhat is ',
    'floor((0 + 8) / 2)?", ',
    '"misconceptionDetected": "Off by one", ',
    '"summaryExplanation": "", ',
    '"nextStepRecommendation": ""}',
  ];

  let combined = '';
  for (const c of chunks) {
    combined += extractor.push(c);
  }

  assert.equal(
    combined,
    'Check low = 0 and "high" = 8.\nWhat is floor((0 + 8) / 2)?',
  );

  const parsed = JSON.parse(extractor.getFullRawJson()) as Record<string, string>;
  assert.equal(parsed.tutorMessage, combined);
  assert.equal(parsed.misconceptionDetected, 'Off by one');
});

test('JsonFieldStreamExtractor streams solver stepByStepExplanation field cleanly', () => {
  const extractor = new JsonFieldStreamExtractor('stepByStepExplanation');
  const chunks = [
    '{"stepByStep',
    'Explanation": "Step 1: Compare arr[mid] with target.\\nStep 2: Halve range.",',
    '"problemTitle": "Rotated Sorted Array"}',
  ];

  let combined = '';
  for (const c of chunks) {
    combined += extractor.push(c);
  }

  assert.equal(
    combined,
    'Step 1: Compare arr[mid] with target.\nStep 2: Halve range.',
  );
  const parsed = JSON.parse(extractor.getFullRawJson()) as Record<string, string>;
  assert.equal(parsed.problemTitle, 'Rotated Sorted Array');
});
