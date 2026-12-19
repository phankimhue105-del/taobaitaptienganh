import assert from 'node:assert/strict';
import type { QuestionItem } from '../../types';
import {
  compareAiAnswerWithComputedAnswer,
  computePronunciationAnswerKeys,
  computeWordStressAnswerKeys,
  validateGraphemeSpan,
  validatePronunciationQuestion,
  validateSemanticQuality,
  validateWordStressQuestion,
  type PronunciationCatalog,
  type SemanticValidatorInput,
  type StressCatalog,
  type VerifiedGraphemePhonemeMapping,
  type VerifiedPronunciationRecord,
  type VerifiedStressRecord,
} from '../../utils/semanticQuality';

const source = {
  dataset: 'Synthetic test fixture',
  pageUrl: 'fixture://semantic-quality',
  revisionId: 'fixture',
  license: 'TEST_ONLY',
};

function question(correctAnswer: string, number = 1): QuestionItem {
  const answerKey = correctAnswer.trim().charAt(0).toUpperCase();
  const answerText = {
    A: 'alpha',
    B: 'bravo',
    C: 'charlie',
    D: 'delta',
  }[answerKey] || '';
  return {
    id: `q-${number}`,
    number,
    prompt: 'Choose the word.',
    options: [
      { key: 'A', text: 'alpha' },
      { key: 'B', text: 'bravo' },
      { key: 'C', text: 'charlie' },
      { key: 'D', text: 'delta' },
    ],
    correctAnswer,
    explanation: `A. alpha; B. bravo; C. charlie; D. delta. ${answerKey}. ${answerText} is the verified odd one out.`,
  };
}

function pronunciationRecord(
  variantId: string,
  word: string,
  ipa: string,
  accent: 'RP' | 'GA' = 'RP'
): VerifiedPronunciationRecord {
  return {
    variantId,
    word,
    partOfSpeech: 'noun',
    accent,
    ipa,
    source,
  };
}

function mapping(
  variantId: string,
  word: string,
  comparisonKey: string,
  grapheme = Array.from(word)[0],
  start = 0,
  end = 1,
  accent: 'RP' | 'GA' = 'RP'
): VerifiedGraphemePhonemeMapping {
  return {
    variantId,
    word,
    partOfSpeech: 'noun',
    accent,
    grapheme,
    start,
    end,
    phoneme: comparisonKey,
    comparisonKey,
    source,
  };
}

function stressRecord(
  variantId: string,
  word: string,
  syllableCount: number,
  primaryStressSyllable: number,
  accent: 'RP' | 'GA' = 'RP'
): VerifiedStressRecord {
  return {
    variantId,
    word,
    partOfSpeech: 'noun',
    accent,
    ipa: '/fixture/',
    syllableCount,
    primaryStressSyllable,
    source,
  };
}

function pronunciationCatalog(
  records: readonly VerifiedPronunciationRecord[],
  mappings: readonly VerifiedGraphemePhonemeMapping[]
): PronunciationCatalog {
  const ipaRecords = new Map<string, VerifiedPronunciationRecord[]>();
  const graphemeMappings = new Map<string, VerifiedGraphemePhonemeMapping[]>();
  for (const record of records) {
    ipaRecords.set(record.word, [...(ipaRecords.get(record.word) || []), record]);
  }
  for (const item of mappings) {
    graphemeMappings.set(item.word, [...(graphemeMappings.get(item.word) || []), item]);
  }
  return { ipaRecords, graphemeMappings };
}

function stressCatalog(records: readonly VerifiedStressRecord[]): StressCatalog {
  const grouped = new Map<string, VerifiedStressRecord[]>();
  for (const record of records) {
    grouped.set(record.word, [...(grouped.get(record.word) || []), record]);
  }
  return { records: grouped };
}

function pronunciationInput(
  correctAnswer: string,
  catalog: PronunciationCatalog,
  overrides?: Partial<SemanticValidatorInput['candidate']>
): SemanticValidatorInput {
  return {
    question: question(correctAnswer),
    candidate: {
      kind: 'pronunciation',
      accent: 'RP',
      partOfSpeech: 'noun',
      options: [
        { key: 'A', word: 'alpha', grapheme: 'a', start: 0, end: 1 },
        { key: 'B', word: 'bravo', grapheme: 'b', start: 0, end: 1 },
        { key: 'C', word: 'charlie', grapheme: 'c', start: 0, end: 1 },
        { key: 'D', word: 'delta', grapheme: 'd', start: 0, end: 1 },
      ],
      ...overrides,
    },
    pronunciationCatalog: catalog,
    allowSyntheticFixtures: true,
  };
}

function stressInput(
  correctAnswer: string,
  catalog: StressCatalog,
  overrides?: Partial<SemanticValidatorInput['candidate']>
): SemanticValidatorInput {
  return {
    question: question(correctAnswer),
    candidate: {
      kind: 'wordStress',
      accent: 'RP',
      partOfSpeech: 'noun',
      options: [
        { key: 'A', word: 'alpha' },
        { key: 'B', word: 'bravo' },
        { key: 'C', word: 'charlie' },
        { key: 'D', word: 'delta' },
      ],
      ...overrides,
    },
    stressCatalog: catalog,
    allowSyntheticFixtures: true,
  };
}

const threePlusOnePronunciation = pronunciationCatalog(
  [
    pronunciationRecord('a', 'alpha', '/æ/'),
    pronunciationRecord('b', 'bravo', '/æ/'),
    pronunciationRecord('c', 'charlie', '/æ/'),
    pronunciationRecord('d', 'delta', '/e/'),
  ],
  [
    mapping('a', 'alpha', '/æ/'),
    mapping('b', 'bravo', '/æ/'),
    mapping('c', 'charlie', '/æ/'),
    mapping('d', 'delta', '/e/'),
  ]
);

const validStress = stressCatalog([
  stressRecord('a', 'alpha', 2, 1),
  stressRecord('b', 'bravo', 2, 1),
  stressRecord('c', 'charlie', 2, 1),
  stressRecord('d', 'delta', 2, 2),
]);

type TestCase = {
  name: string;
  run: () => boolean;
};

const tests: TestCase[] = [
  {
    name: 'Pronunciation: đúng 3–1',
    run: () => validatePronunciationQuestion(pronunciationInput('D. delta', threePlusOnePronunciation)).valid,
  },
  {
    name: 'Pronunciation: không có đáp án đúng',
    run: () => {
      const catalog = pronunciationCatalog(
        [
          pronunciationRecord('a', 'alpha', '/a/'),
          pronunciationRecord('b', 'bravo', '/b/'),
          pronunciationRecord('c', 'charlie', '/c/'),
          pronunciationRecord('d', 'delta', '/d/'),
        ],
        [
          mapping('a', 'alpha', '/a/'),
          mapping('b', 'bravo', '/b/'),
          mapping('c', 'charlie', '/c/'),
          mapping('d', 'delta', '/d/'),
        ]
      );
      const result = validatePronunciationQuestion(pronunciationInput('A. alpha', catalog));
      return !result.valid && result.errors.some((error) => error.code === 'IPA_PATTERN_NOT_3_PLUS_1');
    },
  },
  {
    name: 'Pronunciation: có hai đáp án khác biệt',
    run: () => {
      const catalog = pronunciationCatalog(
        [
          pronunciationRecord('a', 'alpha', '/a/'),
          pronunciationRecord('b', 'bravo', '/a/'),
          pronunciationRecord('c', 'charlie', '/b/'),
          pronunciationRecord('d', 'delta', '/b/'),
        ],
        [
          mapping('a', 'alpha', '/a/'),
          mapping('b', 'bravo', '/a/'),
          mapping('c', 'charlie', '/b/'),
          mapping('d', 'delta', '/b/'),
        ]
      );
      const result = validatePronunciationQuestion(pronunciationInput('A. alpha', catalog));
      return !result.valid && result.errors.some((error) => error.code === 'IPA_PATTERN_NOT_3_PLUS_1');
    },
  },
  {
    name: 'Pronunciation: AI khai báo sai đáp án',
    run: () => {
      const result = validatePronunciationQuestion(pronunciationInput('A. alpha', threePlusOnePronunciation));
      return !result.valid && result.errors.some((error) => error.code === 'AI_ANSWER_MISMATCH');
    },
  },
  {
    name: 'Pronunciation: nhiều biến thể nhưng vẫn cùng đáp án',
    run: () => {
      const catalog = pronunciationCatalog(
        [
          pronunciationRecord('a1', 'alpha', '/æ/'),
          pronunciationRecord('a2', 'alpha', '/æ/'),
          pronunciationRecord('b', 'bravo', '/æ/'),
          pronunciationRecord('c', 'charlie', '/æ/'),
          pronunciationRecord('d', 'delta', '/e/'),
        ],
        [
          mapping('a1', 'alpha', '/æ/'),
          mapping('a2', 'alpha', '/æ/'),
          mapping('b', 'bravo', '/æ/'),
          mapping('c', 'charlie', '/æ/'),
          mapping('d', 'delta', '/e/'),
        ]
      );
      const result = validatePronunciationQuestion(pronunciationInput('D. delta', catalog));
      return result.valid && result.computedAnswerKeys[0] === 'D';
    },
  },
  {
    name: 'Pronunciation: biến thể làm thay đổi đáp án',
    run: () => {
      const catalog = pronunciationCatalog(
        [
          pronunciationRecord('a1', 'alpha', '/æ/'),
          pronunciationRecord('a2', 'alpha', '/e/'),
          pronunciationRecord('b1', 'bravo', '/æ/'),
          pronunciationRecord('b2', 'bravo', '/e/'),
          pronunciationRecord('c', 'charlie', '/æ/'),
          pronunciationRecord('d', 'delta', '/e/'),
        ],
        [
          mapping('a1', 'alpha', '/æ/'),
          mapping('a2', 'alpha', '/e/'),
          mapping('b1', 'bravo', '/æ/'),
          mapping('b2', 'bravo', '/e/'),
          mapping('c', 'charlie', '/æ/'),
          mapping('d', 'delta', '/e/'),
        ]
      );
      const result = validatePronunciationQuestion(pronunciationInput('D. delta', catalog));
      return (
        !result.valid &&
        result.errors.some((error) => error.code === 'VARIANT_AMBIGUOUS') &&
        result.computedAnswerKeys.includes('D')
      );
    },
  },
  {
    name: 'Pronunciation: sai grapheme span',
    run: () => {
      const input = pronunciationInput('D. delta', threePlusOnePronunciation, {
        options: [
          { key: 'A', word: 'alpha', grapheme: 'l', start: 0, end: 1 },
          { key: 'B', word: 'bravo', grapheme: 'a', start: 0, end: 1 },
          { key: 'C', word: 'charlie', grapheme: 'a', start: 0, end: 1 },
          { key: 'D', word: 'delta', grapheme: 'a', start: 0, end: 1 },
        ],
      });
      const result = validatePronunciationQuestion(input);
      return !result.valid && result.errors.some((error) => error.code === 'GRAPHEME_SPAN_INVALID');
    },
  },
  {
    name: 'Pronunciation: thiếu mapping',
    run: () => {
      const catalog = pronunciationCatalog(
        [
          pronunciationRecord('a', 'alpha', '/æ/'),
          pronunciationRecord('b', 'bravo', '/æ/'),
          pronunciationRecord('c', 'charlie', '/æ/'),
          pronunciationRecord('d', 'delta', '/e/'),
        ],
        [
          mapping('a', 'alpha', '/æ/'),
          mapping('b', 'bravo', '/æ/'),
          mapping('c', 'charlie', '/æ/'),
        ]
      );
      const result = validatePronunciationQuestion(pronunciationInput('D. delta', catalog));
      return !result.valid && result.errors.some((error) => error.code === 'GRAPHEME_MAPPING_MISSING');
    },
  },
  {
    name: 'Pronunciation: sai accent',
    run: () => {
      const catalog = pronunciationCatalog(
        [
          pronunciationRecord('a', 'alpha', '/æ/', 'GA'),
          pronunciationRecord('b', 'bravo', '/æ/', 'GA'),
          pronunciationRecord('c', 'charlie', '/æ/', 'GA'),
          pronunciationRecord('d', 'delta', '/e/', 'GA'),
        ],
        [
          mapping('a', 'alpha', '/æ/', 'a', 0, 1, 'GA'),
          mapping('b', 'bravo', '/æ/', 'a', 0, 1, 'GA'),
          mapping('c', 'charlie', '/æ/', 'a', 0, 1, 'GA'),
          mapping('d', 'delta', '/e/', 'a', 0, 1, 'GA'),
        ]
      );
      const result = validatePronunciationQuestion(pronunciationInput('D. delta', catalog));
      return !result.valid && result.errors.some((error) => error.code === 'ACCENT_MISMATCH');
    },
  },
  {
    name: 'Pronunciation: POS không xác định',
    run: () => {
      const input = pronunciationInput('D. delta', threePlusOnePronunciation, { partOfSpeech: undefined });
      const result = validatePronunciationQuestion(input);
      return !result.valid && result.errors.some((error) => error.code === 'POS_NOT_VERIFIED');
    },
  },
  {
    name: 'Pronunciation: POS không khớp',
    run: () => {
      const input = pronunciationInput('D. delta', threePlusOnePronunciation, { partOfSpeech: 'verb' });
      const result = validatePronunciationQuestion(input);
      return !result.valid && result.errors.some((error) => error.code === 'POS_NOT_VERIFIED');
    },
  },
  {
    name: 'Word Stress: đúng 3–1',
    run: () => validateWordStressQuestion(stressInput('D. delta', validStress)).valid,
  },
  {
    name: 'Word Stress: bốn từ cùng vị trí trọng âm',
    run: () => {
      const catalog = stressCatalog([
        stressRecord('a', 'alpha', 2, 1),
        stressRecord('b', 'bravo', 2, 1),
        stressRecord('c', 'charlie', 2, 1),
        stressRecord('d', 'delta', 2, 1),
      ]);
      const result = validateWordStressQuestion(stressInput('D. delta', catalog));
      return !result.valid && result.errors.some((error) => error.code === 'STRESS_PATTERN_NOT_3_PLUS_1');
    },
  },
  {
    name: 'Word Stress: bốn từ không cùng số âm tiết',
    run: () => {
      const catalog = stressCatalog([
        stressRecord('a', 'alpha', 2, 1),
        stressRecord('b', 'bravo', 2, 1),
        stressRecord('c', 'charlie', 2, 1),
        stressRecord('d', 'delta', 3, 2),
      ]);
      const result = validateWordStressQuestion(stressInput('D. delta', catalog));
      return !result.valid && result.errors.some((error) => error.code === 'SYLLABLE_COUNT_MISMATCH');
    },
  },
  {
    name: 'Word Stress: sai vị trí trọng âm',
    run: () => {
      const catalog = stressCatalog([
        stressRecord('a', 'alpha', 2, 1),
        stressRecord('b', 'bravo', 2, 1),
        stressRecord('c', 'charlie', 2, 2),
        stressRecord('d', 'delta', 2, 2),
      ]);
      const result = validateWordStressQuestion(stressInput('D. delta', catalog));
      return !result.valid && result.errors.some((error) => error.code === 'STRESS_PATTERN_NOT_3_PLUS_1');
    },
  },
  {
    name: 'Word Stress: thiếu dữ liệu trọng âm',
    run: () => {
      const catalog = stressCatalog([
        stressRecord('a', 'alpha', 2, 1),
        stressRecord('b', 'bravo', 2, 1),
        stressRecord('c', 'charlie', 2, 1),
      ]);
      const result = validateWordStressQuestion(stressInput('D. delta', catalog));
      return !result.valid && result.errors.some((error) => error.code === 'SEMANTIC_DATA_MISSING');
    },
  },
  {
    name: 'Word Stress: AI khai báo sai đáp án',
    run: () => {
      const result = validateWordStressQuestion(stressInput('A. alpha', validStress));
      return !result.valid && result.errors.some((error) => error.code === 'AI_ANSWER_MISMATCH');
    },
  },
  {
    name: 'Word Stress: một từ có nhiều biến thể nhưng mọi biến thể cùng đáp án',
    run: () => {
      const catalog = stressCatalog([
        stressRecord('a', 'alpha', 2, 1),
        stressRecord('b', 'bravo', 2, 1),
        stressRecord('c', 'charlie', 2, 1),
        stressRecord('d1', 'delta', 2, 2),
        stressRecord('d2', 'delta', 2, 2),
      ]);
      const result = validateWordStressQuestion(stressInput('D. delta', catalog));
      return result.valid && result.computedAnswerKeys[0] === 'D';
    },
  },
  {
    name: 'Word Stress: biến thể làm thay đổi đáp án',
    run: () => {
      const catalog = stressCatalog([
        stressRecord('a1', 'alpha', 2, 1),
        stressRecord('a2', 'alpha', 2, 2),
        stressRecord('b1', 'bravo', 2, 1),
        stressRecord('b2', 'bravo', 2, 2),
        stressRecord('c', 'charlie', 2, 1),
        stressRecord('d', 'delta', 2, 2),
      ]);
      const result = validateWordStressQuestion(stressInput('D. delta', catalog));
      return (
        !result.valid &&
        result.errors.some((error) => error.code === 'VARIANT_AMBIGUOUS') &&
        result.computedAnswerKeys.includes('C') &&
        result.computedAnswerKeys.includes('D')
      );
    },
  },
  {
    name: 'Word Stress: POS không xác định',
    run: () => {
      const input = stressInput('D. delta', validStress, { partOfSpeech: undefined });
      const result = validateWordStressQuestion(input);
      return !result.valid && result.errors.some((error) => error.code === 'POS_NOT_VERIFIED');
    },
  },
  {
    name: 'Word Stress: POS không khớp',
    run: () => {
      const input = stressInput('D. delta', validStress, { partOfSpeech: 'verb' });
      const result = validateWordStressQuestion(input);
      return !result.valid && result.errors.some((error) => error.code === 'POS_NOT_VERIFIED');
    },
  },
  {
    name: 'Word Stress: accent không khớp',
    run: () => {
      const catalog = stressCatalog([
        stressRecord('a', 'alpha', 2, 1, 'GA'),
        stressRecord('b', 'bravo', 2, 1, 'GA'),
        stressRecord('c', 'charlie', 2, 1, 'GA'),
        stressRecord('d', 'delta', 2, 2, 'GA'),
      ]);
      const result = validateWordStressQuestion(stressInput('D. delta', catalog));
      return !result.valid && result.errors.some((error) => error.code === 'ACCENT_MISMATCH');
    },
  },
  {
    name: 'Grapheme span: Unicode bằng code point',
    run: () =>
      validateGraphemeSpan('e\u0301x', 'e\u0301', 0, 1, 1).valid &&
      !validateGraphemeSpan('e\u0301x', 'e', 0, 1, 1).valid,
  },
  {
    name: 'An toàn: validator không sửa correctAnswer',
    run: () => {
      const input = pronunciationInput('A. alpha', threePlusOnePronunciation);
      const before = input.question.correctAnswer;
      validatePronunciationQuestion(input);
      return input.question.correctAnswer === before && before === 'A. alpha';
    },
  },
  {
    name: 'An toàn: thiếu IPA bị từ chối thay vì suy đoán',
    run: () => {
      const catalog = pronunciationCatalog(
        [
          pronunciationRecord('a', 'alpha', ''),
          pronunciationRecord('b', 'bravo', '/æ/'),
          pronunciationRecord('c', 'charlie', '/æ/'),
          pronunciationRecord('d', 'delta', '/e/'),
        ],
        [
          mapping('a', 'alpha', '/æ/'),
          mapping('b', 'bravo', '/æ/'),
          mapping('c', 'charlie', '/æ/'),
          mapping('d', 'delta', '/e/'),
        ]
      );
      const result = validatePronunciationQuestion(pronunciationInput('D. delta', catalog));
      return !result.valid && result.errors.some((error) => error.code === 'IPA_NOT_VERIFIED');
    },
  },
  {
    name: 'An toàn: fixture synthetic bị từ chối khi không bật chế độ test',
    run: () => {
      const input = pronunciationInput('D. delta', threePlusOnePronunciation);
      input.allowSyntheticFixtures = false;
      const result = validatePronunciationQuestion(input);
      return !result.valid && result.errors.some((error) => error.code === 'SOURCE_NOT_VERIFIED');
    },
  },
  {
    name: 'Answer comparison: đúng key',
    run: () => {
      const result = compareAiAnswerWithComputedAnswer('D. delta', ['D'], 1);
      return result.matches && result.declaredKey === 'D' && result.computedKeys[0] === 'D';
    },
  },
  {
    name: 'Answer comparison: AI sai key',
    run: () => {
      const result = compareAiAnswerWithComputedAnswer('A. alpha', ['D'], 1);
      return !result.matches && result.error?.code === 'AI_ANSWER_MISMATCH';
    },
  },
  {
    name: 'Standalone computation: pronunciation',
    run: () => computePronunciationAnswerKeys(pronunciationInput('D. delta', threePlusOnePronunciation)).answerKeys[0] === 'D',
  },
  {
    name: 'Standalone computation: word stress',
    run: () => computeWordStressAnswerKeys(stressInput('D. delta', validStress)).answerKeys[0] === 'D',
  },
  {
    name: 'Aggregate validator',
    run: () => {
      const result = validateSemanticQuality([
        pronunciationInput('D. delta', threePlusOnePronunciation),
        stressInput('D. delta', validStress),
      ]);
      return (
        result.valid &&
        result.errors.length === 0 &&
        result.acceptedQuestions.length === 2 &&
        result.rejectedQuestions.length === 0
      );
    },
  },
  {
    name: 'Aggregate validator: accepted/rejected nhất quán',
    run: () => {
      const result = validateSemanticQuality([
        pronunciationInput('D. delta', threePlusOnePronunciation),
        stressInput('A. alpha', validStress),
      ]);
      return (
        !result.valid &&
        result.acceptedQuestions.length === 1 &&
        result.rejectedQuestions.length === 1 &&
        result.errors.some((error) => error.code === 'AI_ANSWER_MISMATCH')
      );
    },
  },
];

let passed = 0;
let failed = 0;

for (const test of tests) {
  try {
    assert.equal(test.run(), true, test.name);
    passed++;
    console.log(`PASS: ${test.name}`);
  } catch (error) {
    failed++;
    console.error(`FAIL: ${test.name}`);
    console.error(error instanceof Error ? error.message : error);
  }
}

console.log(`\nSemantic fixture tests: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exitCode = 1;
