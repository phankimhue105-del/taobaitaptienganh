import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExerciseResult } from '../types';
import { validateAndFixMcqBalance } from '../utils/mcqQuality';

test('MCQ answer balancing updates option references in the explanation', () => {
  const exercise: ExerciseResult = {
    id: 'c',
    order: 1,
    title: 'Vocabulary',
    exerciseType: 'Multiple choice',
    format: 'mcq_4',
    cefrLevel: 'A2',
    cognitiveLevel: 'Nhận biết',
    focus: 'Vocabulary',
    instruction: 'Choose the correct answer.',
    questions: [1, 2].map((number) => ({
      id: `q${number}`,
      number,
      prompt: 'Choose the fruit.',
      options: [
        { key: 'A', text: 'apple' },
        { key: 'B', text: 'banana' },
        { key: 'C', text: 'chair' },
        { key: 'D', text: 'desk' },
      ],
      correctAnswer: 'A. apple',
      explanation:
        'Option A. apple is correct because A. apple is a fruit; B. banana is also a fruit.',
      semanticCandidate: {
        kind: 'wordStress',
        accent: 'RP',
        options: [
          { key: 'A', word: 'apple' },
          { key: 'B', word: 'banana' },
          { key: 'C', word: 'chair' },
          { key: 'D', word: 'desk' },
        ],
      },
    })),
  };

  const [balancedExercise] = validateAndFixMcqBalance([exercise]).exercises;
  const [question] = balancedExercise.questions;

  assert.equal(question.correctAnswer, 'B. apple');
  assert.equal(question.options?.find((option) => option.key === 'B')?.text, 'apple');
  assert.equal(
    question.explanation,
    'Option B. apple is correct because B. apple is a fruit; A. banana is also a fruit.'
  );
  assert.equal(
    question.semanticCandidate?.options.find((option) => option.key === 'B')?.word,
    'apple'
  );
});
