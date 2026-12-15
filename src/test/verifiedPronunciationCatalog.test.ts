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
