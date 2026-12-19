import assert from 'node:assert/strict';
import {
  externalSourceNotices,
  verifiedCatalogCoverage,
  verifiedPronunciationCatalog,
  verifiedStressCatalog,
} from '../data/verifiedPronunciationCatalog';
import {
  validatePronunciationQuestion,
  validateWordStressQuestion,
  type SemanticValidatorInput,
} from '../utils/semanticQuality';
import type { ExerciseResult, QuestionItem } from '../types';
import { mergeValidatedExerciseUpdate, validateAndFixMcqBalance } from '../utils/mcqQuality';

function makeWordStressExercise(correctAnswer = 'D. interact'): ExerciseResult {
  const question: QuestionItem = {
    id: 'stress-q1',
    number: 1,
    prompt: 'Choose the word with a different stress pattern.',
    options: [
      { key: 'A', text: 'concentrate' },
      { key: 'B', text: 'recognise' },
      { key: 'C', text: 'cultivate' },
      { key: 'D', text: 'interact' },
    ],
    correctAnswer,
    explanation: 'Checked against the verified stress catalog.',
    semanticCandidate: {
      kind: 'wordStress',
      accent: 'RP',
      partOfSpeech: 'verb',
      options: [
        { key: 'A', word: 'concentrate' },
        { key: 'B', word: 'recognise' },
        { key: 'C', word: 'cultivate' },
        { key: 'D', word: 'interact' },
      ],
    },
    semanticValidation: { status: 'passed', message: 'Old validation state.' },
  };
  return {
    id: 'stress-exercise',
    order: 1,
    title: 'Word Stress',
    exerciseType: 'Word Stress',
    format: 'mcq_4',
    cefrLevel: 'B1',
    cognitiveLevel: 'Nhận biết',
    focus: 'Primary stress',
    instruction: 'Choose the word.',
    questions: [question],
  };
}

const tests: Array<{ name: string; run: () => boolean }> = [
  {
    name: 'Catalog: 40 từ được yêu cầu có IPA',
    run: () => verifiedCatalogCoverage.wordsWithIpa === 40,
  },
  {
    name: 'Catalog: RP và GA được tách theo accent',
    run: () =>
      verifiedPronunciationCatalog.ipaRecords.get('notice')?.some((record) => record.accent === 'RP') === true &&
      verifiedPronunciationCatalog.ipaRecords.get('notice')?.some((record) => record.accent === 'GA') === true,
  },
  {
    name: 'Catalog: nhiều biến thể được giữ riêng',
    run: () =>
      (verifiedPronunciationCatalog.ipaRecords.get('native')?.length || 0) >= 2 &&
      (verifiedStressCatalog.records.get('uncomfortable')?.length || 0) >= 2,
  },
  {
    name: 'Catalog: IPA giữ nguyên dấu trọng âm',
    run: () =>
      verifiedPronunciationCatalog.ipaRecords
        .get('notification')
        ?.some((record) => record.ipa === '/ˌnəʊtɪfɪˈkeɪʃn̩/') === true,
  },
  {
    name: 'Catalog: số âm tiết và trọng âm được lưu',
    run: () =>
      verifiedStressCatalog.records.get('majority')?.some(
        (record) => record.syllableCount === 4 && record.primaryStressSyllable === 2
      ) === true,
  },
  {
    name: 'Catalog: mapping chữ–âm không được suy đoán',
    run: () =>
      verifiedPronunciationCatalog.graphemeMappings.size === 0 &&
      verifiedCatalogCoverage.graphemePhonemeMappings === 0,
  },
  {
    name: 'Catalog: source revision và license được ghi',
    run: () =>
      verifiedPronunciationCatalog.ipaRecords.get('sofa')?.every(
        (record) =>
          record.source.dataset === 'English Wiktionary' &&
          record.source.revisionId.length > 0 &&
          record.source.license === 'CC BY-SA 4.0 / GFDL'
      ) === true,
  },
  {
    name: 'Catalog: CMUDict không được tuyên bố là nguồn dữ liệu đã dùng',
    run: () =>
      externalSourceNotices.cmudict.usedForCatalogRecords === false &&
      externalSourceNotices.cmudict.license === 'BSD-style CMUdict license',
  },
  {
    name: 'Catalog: dữ liệu thiếu không bị tự động thêm',
    run: () =>
      verifiedPronunciationCatalog.ipaRecords.get('bamboo')?.some(
        (record) => record.accent === 'RP'
      ) !== true &&
      verifiedStressCatalog.records.get('bamboo')?.some(
        (record) => record.accent === 'RP'
      ) !== true,
  },
  {
    name: 'Catalog: validator từ chối pronunciation vì mapping không tồn tại',
    run: () => {
      const input: SemanticValidatorInput = {
        question: {
          id: 'catalog-pronunciation',
          number: 1,
          prompt: 'Choose the word.',
          options: [
            { key: 'A', text: 'sting' },
            { key: 'B', text: 'notice' },
            { key: 'C', text: 'know' },
            { key: 'D', text: 'stand' },
          ],
          correctAnswer: 'D. stand',
          explanation: 'Catalog compatibility check.',
        },
        candidate: {
          kind: 'pronunciation',
          accent: 'RP',
          partOfSpeech: 'noun',
          options: [
            { key: 'A', word: 'sting', grapheme: 'i', start: 0, end: 1 },
            { key: 'B', word: 'notice', grapheme: 'o', start: 0, end: 1 },
            { key: 'C', word: 'know', grapheme: 'k', start: 0, end: 1 },
            { key: 'D', word: 'stand', grapheme: 'a', start: 2, end: 3 },
          ],
        },
        pronunciationCatalog: verifiedPronunciationCatalog,
      };
      const result = validatePronunciationQuestion(input);
      return !result.valid && result.errors.some((error) => error.code === 'GRAPHEME_MAPPING_MISSING');
    },
  },
  {
    name: 'Catalog: validator trả về dữ liệu stress thật và từ chối nhóm sai số âm tiết',
    run: () => {
      const input: SemanticValidatorInput = {
        question: {
          id: 'catalog-stress',
          number: 1,
          prompt: 'Choose the word.',
          options: [
            { key: 'A', text: 'coastal' },
            { key: 'B', text: 'ethnic' },
            { key: 'C', text: 'coastal' },
            { key: 'D', text: 'nomadic' },
          ],
          correctAnswer: 'D. nomadic',
          explanation: 'Catalog compatibility check.',
        },
        candidate: {
          kind: 'wordStress',
          accent: 'RP',
          partOfSpeech: 'adjective',
          options: [
            { key: 'A', word: 'coastal' },
            { key: 'B', word: 'ethnic' },
            { key: 'C', word: 'tribal' },
            { key: 'D', word: 'nomadic' },
          ],
        },
        stressCatalog: verifiedStressCatalog,
      };
      const result = validateWordStressQuestion(input);
      return (
        !result.valid &&
        result.errors.some((error) => error.code === 'SYLLABLE_COUNT_MISMATCH')
      );
    },
  },
  {
    name: 'Integration: Word Stress 3–1 được PASS từ catalog production',
    run: () => {
      const result = validateAndFixMcqBalance([makeWordStressExercise()], false);
      return (
        result.acceptedQuestions.length === 1 &&
        result.acceptedQuestions[0].semanticValidation?.status === 'passed' &&
        result.acceptedQuestions[0].correctAnswer === 'D. interact'
      );
    },
  },
  {
    name: 'Integration: sửa đáp án sau PASS sẽ tính lại và từ chối',
    run: () => {
      const changed = makeWordStressExercise('A. concentrate');
      const result = validateAndFixMcqBalance([changed], false);
      return (
        result.acceptedQuestions.length === 0 &&
        result.rejectedQuestions.length === 1 &&
        result.errors.some((issue) => issue.issue.includes('AI khai báo A'))
      );
    },
  },
  {
    name: 'Integration: giáo viên đổi từ sau PASS sẽ tra catalog lại',
    run: () => {
      const edited = makeWordStressExercise();
      edited.questions[0].options![0].text = 'nomadic';
      const candidate = edited.questions[0].semanticCandidate!;
      edited.questions[0].semanticCandidate = {
        ...candidate,
        options: candidate.options.map((option, index) =>
          index === 0 ? { key: 'A', word: 'nomadic' } : option
        ),
      };
      const result = validateAndFixMcqBalance([edited], false);
      return (
        result.acceptedQuestions.length === 0 &&
        result.rejectedQuestions.length === 1 &&
        result.errors.length > 0
      );
    },
  },
  {
    name: 'Integration: AI adjustment sai đáp án không thay câu đã PASS',
    run: () => {
      const original = makeWordStressExercise();
      const adjusted = makeWordStressExercise('A. concentrate');
      const result = mergeValidatedExerciseUpdate(original, adjusted);
      return (
        result.acceptedCount === 0 &&
        result.rejectedCount === 1 &&
        result.exercise.questions[0].correctAnswer === 'D. interact'
      );
    },
  },
  {
    name: 'Integration: AI adjustment hợp lệ được giữ và kiểm định lại',
    run: () => {
      const original = makeWordStressExercise();
      const adjusted = makeWordStressExercise();
      const reorderedWords = ['interact', 'concentrate', 'recognise', 'cultivate'];
      adjusted.questions[0].options = reorderedWords.map((word, index) => ({
        key: String.fromCharCode(65 + index),
        text: word,
      }));
      adjusted.questions[0].correctAnswer = 'A. interact';
      adjusted.questions[0].semanticCandidate = {
        ...adjusted.questions[0].semanticCandidate!,
        options: reorderedWords.map((word, index) => ({
          key: String.fromCharCode(65 + index),
          word,
        })),
      };
      adjusted.questions[0].explanation = 'Updated by AI adjustment.';
      const result = mergeValidatedExerciseUpdate(original, adjusted);
      return (
        result.acceptedCount === 1 &&
        result.exercise.questions[0].explanation === 'Updated by AI adjustment.' &&
        result.exercise.questions[0].semanticValidation?.status === 'passed'
      );
    },
  },
  {
    name: 'Integration: Pronunciation thiếu mapping cần kiểm tra thủ công, không PASS',
    run: () => {
      const question: QuestionItem = {
        id: 'pronunciation-q1',
        number: 1,
        prompt: 'Choose the word with a different sound.',
        options: [
          { key: 'A', text: 'sting' },
          { key: 'B', text: 'notice' },
          { key: 'C', text: 'boy' },
          { key: 'D', text: 'wood' },
        ],
        correctAnswer: 'D. wood',
        explanation: 'Requires manual review.',
        semanticCandidate: {
          kind: 'pronunciation',
          accent: 'RP',
          partOfSpeech: 'noun',
          options: [
            { key: 'A', word: 'sting', grapheme: 'i', start: 2, end: 3 },
            { key: 'B', word: 'notice', grapheme: 'o', start: 1, end: 2 },
            { key: 'C', word: 'boy', grapheme: 'o', start: 1, end: 2 },
            { key: 'D', word: 'wood', grapheme: 'oo', start: 1, end: 3 },
          ],
        },
      };
      const exercise: ExerciseResult = {
        ...makeWordStressExercise(),
        exerciseType: 'Pronunciation',
        questions: [question],
      };
      const result = validateAndFixMcqBalance([exercise], false);
      return (
        result.reviewQuestions.length === 1 &&
        result.acceptedQuestions.length === 0 &&
        result.exercises[0].questions[0].semanticValidation?.status === 'manual_review' &&
        result.exercises[0].questions[0].semanticValidation?.message.includes('giáo viên kiểm tra thủ công') === true
      );
    },
  },
  {
    name: 'Integration: Grammar không bị áp dụng Word Stress validator',
    run: () => {
      const exercise = makeWordStressExercise();
      exercise.exerciseType = 'Grammar';
      exercise.questions[0].semanticCandidate = undefined;
      const result = validateAndFixMcqBalance([exercise], false);
      return (
        result.acceptedQuestions.length === 1 &&
        result.reviewQuestions.length === 0 &&
        result.acceptedQuestions[0].semanticValidation === undefined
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

console.log(`\nVerified catalog tests: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exitCode = 1;
