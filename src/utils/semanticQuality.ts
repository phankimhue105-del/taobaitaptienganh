import type { QuestionItem } from '../types';

export type SemanticAccent = 'RP' | 'GA' | 'AU' | 'NZ';

export interface VerifiedSource {
  dataset: string;
  pageUrl: string;
  revisionId: string;
  license: string;
}

export interface VerifiedPronunciationRecord {
  variantId: string;
  word: string;
  partOfSpeech: string;
  accent: SemanticAccent;
  ipa: string;
  source: VerifiedSource;
}

export interface VerifiedGraphemePhonemeMapping {
  variantId: string;
  word: string;
  partOfSpeech: string;
  accent: SemanticAccent;
  grapheme: string;
  start: number;
  end: number;
  phoneme: string;
  comparisonKey: string;
  source: VerifiedSource;
}

export interface VerifiedStressRecord {
  variantId: string;
  word: string;
  partOfSpeech: string;
  accent: SemanticAccent;
  ipa: string;
  syllableCount: number;
  primaryStressSyllable: number;
  secondaryStressSyllables?: number[];
  source: VerifiedSource;
}

export interface PronunciationCatalog {
  ipaRecords: ReadonlyMap<string, readonly VerifiedPronunciationRecord[]>;
  graphemeMappings: ReadonlyMap<string, readonly VerifiedGraphemePhonemeMapping[]>;
}

export interface StressCatalog {
  records: ReadonlyMap<string, readonly VerifiedStressRecord[]>;
}

export interface SemanticOptionCandidate {
  optionId?: string;
  key: string;
  word: string;
  grapheme?: string;
  start?: number;
  end?: number;
}

export interface SemanticQuestionCandidate {
  kind: 'pronunciation' | 'wordStress';
  accent: SemanticAccent;
  partOfSpeech?: string;
  context?: string;
  options: readonly SemanticOptionCandidate[];
}

export interface SemanticValidatorInput {
  question: QuestionItem;
  candidate: SemanticQuestionCandidate;
  pronunciationCatalog?: PronunciationCatalog;
  stressCatalog?: StressCatalog;
  allowSyntheticFixtures?: boolean;
}

export type SemanticErrorCode =
  | 'SEMANTIC_DATA_MISSING'
  | 'SOURCE_NOT_VERIFIED'
  | 'ACCENT_MISMATCH'
  | 'POS_NOT_VERIFIED'
  | 'POS_AMBIGUOUS'
  | 'VARIANT_AMBIGUOUS'
  | 'GRAPHEME_SPAN_INVALID'
  | 'GRAPHEME_MAPPING_MISSING'
  | 'IPA_NOT_VERIFIED'
  | 'IPA_PATTERN_NOT_3_PLUS_1'
  | 'SYLLABLE_COUNT_MISSING'
  | 'SYLLABLE_COUNT_MISMATCH'
  | 'STRESS_DATA_MISSING'
  | 'STRESS_PATTERN_NOT_3_PLUS_1'
  | 'AI_ANSWER_MISMATCH'
  | 'EXPLANATION_MISMATCH';

export interface SemanticQualityError {
  code: SemanticErrorCode;
  severity: 'error';
  questionNumber: number;
  optionKeys?: string[];
  message: string;
  source?: string;
}

export interface SemanticQualityResult {
  valid: boolean;
  errors: SemanticQualityError[];
  computedAnswerKeys: string[];
  acceptedQuestions: QuestionItem[];
  rejectedQuestions: QuestionItem[];
}

export interface GraphemeSpanValidation {
  valid: boolean;
  error?: SemanticQualityError;
}

export interface AnswerComparison {
  matches: boolean;
  declaredKey: string;
  computedKeys: string[];
  error?: SemanticQualityError;
}

const OFFICIAL_LICENSES = new Set(['CC BY-SA 4.0 / GFDL']);

function createError(
  questionNumber: number,
  code: SemanticErrorCode,
  message: string,
  optionKeys?: string[],
  source?: string
): SemanticQualityError {
  return {
    code,
    severity: 'error',
    questionNumber,
    optionKeys,
    message,
    source,
  };
}

function isSourceVerified(source: VerifiedSource | undefined, allowSyntheticFixtures: boolean): boolean {
  if (!source) return false;
  if (allowSyntheticFixtures && source.dataset === 'Synthetic test fixture') {
    return source.revisionId === 'fixture' && source.license === 'TEST_ONLY';
  }
  return (
    source.dataset === 'English Wiktionary' &&
    source.pageUrl.startsWith('https://en.wiktionary.org/wiki/') &&
    source.revisionId.trim().length > 0 &&
    OFFICIAL_LICENSES.has(source.license)
  );
}

function getOptionText(question: QuestionItem, key: string): string | undefined {
  return question.options?.find((option) => option.key === key)?.text.trim();
}

function validateCandidateShape(input: SemanticValidatorInput): SemanticQualityError[] {
  const errors: SemanticQualityError[] = [];
  const questionNumber = input.question.number;
  const candidate = input.candidate;

  if (!Array.isArray(input.question.options) || input.question.options.length !== 4) {
    errors.push(createError(questionNumber, 'SEMANTIC_DATA_MISSING', 'Câu phải có đúng 4 lựa chọn.'));
  }

  if (!Array.isArray(candidate.options) || candidate.options.length !== 4) {
    errors.push(createError(questionNumber, 'SEMANTIC_DATA_MISSING', 'Candidate phải có đúng 4 lựa chọn.'));
    return errors;
  }

  const keys = candidate.options.map((option) => option.key);
  const expectedKeys = ['A', 'B', 'C', 'D'];
  if (
    keys.length !== expectedKeys.length ||
    expectedKeys.some((key) => !keys.includes(key)) ||
    new Set(keys).size !== keys.length
  ) {
    errors.push(createError(questionNumber, 'SEMANTIC_DATA_MISSING', 'Các key candidate phải là A, B, C, D duy nhất.'));
  }

  for (const option of candidate.options) {
    const optionText = getOptionText(input.question, option.key);
    if (optionText === undefined) {
      errors.push(createError(questionNumber, 'SEMANTIC_DATA_MISSING', `Không tìm thấy lựa chọn ${option.key}.`, [option.key]));
      continue;
    }
    if (optionText !== option.word) {
      errors.push(
        createError(
          questionNumber,
          'SEMANTIC_DATA_MISSING',
          `Nội dung lựa chọn ${option.key} không khớp candidate.`,
          [option.key]
        )
      );
    }
  }

  return errors;
}

function findRecords<T>(
  catalog: ReadonlyMap<string, readonly T[]>,
  word: string,
  predicate: (record: T) => boolean
): readonly T[] {
  return (catalog.get(word) || []).filter(predicate);
}

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function enumerateAnswerKeys<T>(
  optionKeys: readonly string[],
  possibleGroups: readonly (readonly T[])[],
  patternValidator: (
    groups: readonly T[],
    optionKeys: readonly string[]
  ) => string | undefined
): { answerKeys: string[]; hasInvalidPattern: boolean } {
  const answerKeys = new Set<string>();
  let hasInvalidPattern = false;

  function visit(index: number, groups: T[]): void {
    if (index === optionKeys.length) {
      const answerKey = patternValidator(groups, optionKeys);
      if (!answerKey) {
        hasInvalidPattern = true;
        return;
      }
      answerKeys.add(answerKey);
      return;
    }

    for (const group of possibleGroups[index]) {
      visit(index + 1, [...groups, group]);
    }
  }

  visit(0, []);
  return { answerKeys: [...answerKeys], hasInvalidPattern };
}

function threePlusOneAnswer(
  groups: readonly string[],
  optionKeys: readonly string[]
): string | undefined {
  const counts = new Map<string, string[]>();
  groups.forEach((group, index) => {
    const keys = counts.get(group) || [];
    keys.push(optionKeys[index]);
    counts.set(group, keys);
  });

  const groupsOfThree = [...counts.entries()].filter(([, keys]) => keys.length === 3);
  const groupsOfOne = [...counts.entries()].filter(([, keys]) => keys.length === 1);
  if (groupsOfThree.length !== 1 || groupsOfOne.length !== 1 || counts.size !== 2) {
    return undefined;
  }
  return groupsOfOne[0][1][0];
}

interface StressGroup {
  syllableCount: number;
  primaryStressSyllable: number;
}

function threePlusOneStressAnswer(
  groups: readonly StressGroup[],
  optionKeys: readonly string[]
): string | undefined {
  const syllableCounts = new Set(groups.map((group) => group.syllableCount));
  if (syllableCounts.size !== 1) return undefined;
  return threePlusOneAnswer(
    groups.map((group) => String(group.primaryStressSyllable)),
    optionKeys
  );
}

function hasSyllableCountMismatch(possibleGroups: readonly (readonly StressGroup[])[]): boolean {
  function visit(index: number, syllableCounts: Set<number>): boolean {
    if (index === possibleGroups.length) return syllableCounts.size > 1;

    for (const group of possibleGroups[index]) {
      const next = new Set(syllableCounts);
      next.add(group.syllableCount);
      if (next.size > 1 || visit(index + 1, next)) return true;
    }
    return false;
  }

  return visit(0, new Set<number>());
}

function parseAnswerKey(correctAnswer: string): string {
  const value = correctAnswer.trim();
  const match = value.match(/^([A-D])(?:[.)]\s*|\s+)/i);
  if (match) return match[1].toUpperCase();
  if (/^[A-D]$/i.test(value)) return value.toUpperCase();
  return '';
}

export function validateGraphemeSpan(
  word: string,
  grapheme: string,
  start: number,
  end: number,
  questionNumber: number = 0
): GraphemeSpanValidation {
  if (typeof Intl.Segmenter !== 'function') {
    return {
      valid: false,
      error: createError(
        questionNumber,
        'GRAPHEME_SPAN_INVALID',
        'Runtime không hỗ trợ phân đoạn grapheme Unicode.'
      ),
    };
  }

  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const graphemeClusters = [...segmenter.segment(word)].map((segment) => segment.segment);
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end <= start ||
    end > graphemeClusters.length
  ) {
    return {
      valid: false,
      error: createError(questionNumber, 'GRAPHEME_SPAN_INVALID', 'Vị trí grapheme không hợp lệ.'),
    };
  }

  const selected = graphemeClusters.slice(start, end).join('');
  if (selected !== grapheme) {
    return {
      valid: false,
      error: createError(
        questionNumber,
        'GRAPHEME_SPAN_INVALID',
        `Span [${start}, ${end}) không khớp grapheme "${grapheme}".`
      ),
    };
  }

  return { valid: true };
}

export function computePronunciationAnswerKeys(
  input: SemanticValidatorInput
): { answerKeys: string[]; errors: SemanticQualityError[] } {
  const questionNumber = input.question.number;
  const errors: SemanticQualityError[] = [];
  const catalog = input.pronunciationCatalog;
  const candidate = input.candidate;

  if (!catalog) {
    return {
      answerKeys: [],
      errors: [createError(questionNumber, 'SEMANTIC_DATA_MISSING', 'Thiếu pronunciation catalog.')],
    };
  }

  if (!candidate.partOfSpeech?.trim()) {
    errors.push(createError(questionNumber, 'POS_NOT_VERIFIED', 'Không xác định được POS.'));
  }

  const possibleGroups: string[][] = [];
  for (const option of candidate.options) {
    const allWordRecords = catalog.ipaRecords.get(option.word) || [];
    if (allWordRecords.length === 0) {
      errors.push(
        createError(questionNumber, 'SEMANTIC_DATA_MISSING', `Không có IPA record cho "${option.word}".`, [option.key])
      );
      continue;
    }

    const records = findRecords(
      catalog.ipaRecords,
      option.word,
      (record) =>
        record.accent === candidate.accent &&
        record.partOfSpeech === candidate.partOfSpeech
    );

    if (records.length === 0) {
      const hasAccent = allWordRecords.some((record) => record.accent === candidate.accent);
      errors.push(
        createError(
          questionNumber,
          hasAccent ? 'POS_NOT_VERIFIED' : 'ACCENT_MISMATCH',
          `Không có IPA record phù hợp accent ${candidate.accent} và POS đã cho cho "${option.word}".`,
          [option.key]
        )
      );
      continue;
    }

    const optionGroups = new Set<string>();
    for (const record of records) {
      if (!record.ipa.trim()) {
        errors.push(createError(questionNumber, 'IPA_NOT_VERIFIED', `IPA thiếu cho "${option.word}".`, [option.key]));
        continue;
      }
      if (!isSourceVerified(record.source, Boolean(input.allowSyntheticFixtures))) {
        errors.push(
          createError(
            questionNumber,
            'SOURCE_NOT_VERIFIED',
            `Nguồn IPA của "${option.word}" chưa được xác minh.`,
            [option.key],
            record.source?.pageUrl
          )
        );
        continue;
      }

      if (
        option.grapheme === undefined ||
        option.start === undefined ||
        option.end === undefined
      ) {
        errors.push(
          createError(questionNumber, 'GRAPHEME_SPAN_INVALID', `Thiếu span gạch chân cho "${option.word}".`, [option.key])
        );
        continue;
      }

      const spanValidation = validateGraphemeSpan(
        option.word,
        option.grapheme,
        option.start,
        option.end,
        questionNumber
      );
      if (!spanValidation.valid) {
        errors.push(spanValidation.error!);
        continue;
      }

      const mappings = findRecords(
        catalog.graphemeMappings,
        option.word,
        (mapping) =>
          mapping.variantId === record.variantId &&
          mapping.accent === candidate.accent &&
          mapping.partOfSpeech === candidate.partOfSpeech &&
          mapping.grapheme === option.grapheme &&
          mapping.start === option.start &&
          mapping.end === option.end
      );

      if (mappings.length === 0) {
        errors.push(
          createError(
            questionNumber,
            'GRAPHEME_MAPPING_MISSING',
            `Không có mapping grapheme–phoneme xác minh cho "${option.word}".`,
            [option.key]
          )
        );
        continue;
      }

      for (const mapping of mappings) {
        if (!isSourceVerified(mapping.source, Boolean(input.allowSyntheticFixtures))) {
          errors.push(
            createError(
              questionNumber,
              'SOURCE_NOT_VERIFIED',
              `Nguồn mapping của "${option.word}" chưa được xác minh.`,
              [option.key],
              mapping.source?.pageUrl
            )
          );
          continue;
        }
        if (!mapping.phoneme.trim() || !mapping.comparisonKey.trim()) {
          errors.push(
            createError(
              questionNumber,
              'GRAPHEME_MAPPING_MISSING',
              `Mapping của "${option.word}" thiếu phoneme hoặc comparison key.`,
              [option.key]
            )
          );
          continue;
        }
        optionGroups.add(mapping.comparisonKey);
      }
    }

    if (optionGroups.size === 0) {
      errors.push(
        createError(questionNumber, 'GRAPHEME_MAPPING_MISSING', `Không xác định được âm cho "${option.word}".`, [option.key])
      );
    } else {
      possibleGroups.push([...optionGroups]);
    }
  }

  if (errors.length > 0 || possibleGroups.length !== candidate.options.length) {
    return { answerKeys: [], errors };
  }

  const result = enumerateAnswerKeys(
    candidate.options.map((option) => option.key),
    possibleGroups,
    threePlusOneAnswer
  );

  if (result.hasInvalidPattern) {
    errors.push(
      createError(
        questionNumber,
        'IPA_PATTERN_NOT_3_PLUS_1',
        'Không tồn tại tổ hợp biến thể nào thỏa đúng 3 lựa chọn cùng âm và 1 lựa chọn khác âm.'
      )
    );
  }
  if (result.answerKeys.length > 1) {
    errors.push(
      createError(
        questionNumber,
        'VARIANT_AMBIGUOUS',
        'Các biến thể phát âm dẫn đến nhiều đáp án khác nhau.',
        result.answerKeys
      )
    );
  }

  return { answerKeys: result.answerKeys, errors };
}

export function computeWordStressAnswerKeys(
  input: SemanticValidatorInput
): { answerKeys: string[]; errors: SemanticQualityError[] } {
  const questionNumber = input.question.number;
  const errors: SemanticQualityError[] = [];
  const catalog = input.stressCatalog;
  const candidate = input.candidate;

  if (!catalog) {
    return {
      answerKeys: [],
      errors: [createError(questionNumber, 'SEMANTIC_DATA_MISSING', 'Thiếu stress catalog.')],
    };
  }

  if (!candidate.partOfSpeech?.trim()) {
    errors.push(createError(questionNumber, 'POS_NOT_VERIFIED', 'Không xác định được POS.'));
  }

  const possibleGroups: StressGroup[][] = [];

  for (const option of candidate.options) {
    const allWordRecords = catalog.records.get(option.word) || [];
    if (allWordRecords.length === 0) {
      errors.push(
        createError(questionNumber, 'SEMANTIC_DATA_MISSING', `Không có stress record cho "${option.word}".`, [option.key])
      );
      continue;
    }

    const records = findRecords(
      catalog.records,
      option.word,
      (record) =>
        record.accent === candidate.accent &&
        record.partOfSpeech === candidate.partOfSpeech
    );

    if (records.length === 0) {
      const hasAccent = allWordRecords.some((record) => record.accent === candidate.accent);
      errors.push(
        createError(
          questionNumber,
          hasAccent ? 'POS_NOT_VERIFIED' : 'ACCENT_MISMATCH',
          `Không có stress record phù hợp accent ${candidate.accent} và POS đã cho cho "${option.word}".`,
          [option.key]
        )
      );
      continue;
    }

    const optionGroups = new Map<string, StressGroup>();
    for (const record of records) {
      if (!record.ipa.trim()) {
        errors.push(createError(questionNumber, 'STRESS_DATA_MISSING', `IPA thiếu cho "${option.word}".`, [option.key]));
      }
      if (!isSourceVerified(record.source, Boolean(input.allowSyntheticFixtures))) {
        errors.push(
          createError(
            questionNumber,
            'SOURCE_NOT_VERIFIED',
            `Nguồn stress của "${option.word}" chưa được xác minh.`,
            [option.key],
            record.source?.pageUrl
          )
        );
      }
      if (!Number.isInteger(record.syllableCount) || record.syllableCount < 1) {
        errors.push(
          createError(questionNumber, 'SYLLABLE_COUNT_MISSING', `Thiếu số âm tiết cho "${option.word}".`, [option.key])
        );
        continue;
      }
      if (!Number.isInteger(record.primaryStressSyllable) || record.primaryStressSyllable < 1) {
        errors.push(
          createError(questionNumber, 'STRESS_DATA_MISSING', `Thiếu trọng âm chính cho "${option.word}".`, [option.key])
        );
        continue;
      }
      if (
        record.primaryStressSyllable > record.syllableCount ||
        record.secondaryStressSyllables?.some(
          (stress) => !Number.isInteger(stress) || stress < 1 || stress > record.syllableCount
        )
      ) {
        errors.push(
          createError(questionNumber, 'STRESS_DATA_MISSING', `Vị trí trọng âm không hợp lệ cho "${option.word}".`, [option.key])
        );
        continue;
      }

      optionGroups.set(`${record.syllableCount}:${record.primaryStressSyllable}`, {
        syllableCount: record.syllableCount,
        primaryStressSyllable: record.primaryStressSyllable,
      });
    }

    if (optionGroups.size === 0) {
      errors.push(
        createError(questionNumber, 'STRESS_DATA_MISSING', `Không xác định được trọng âm cho "${option.word}".`, [option.key])
      );
    } else {
      possibleGroups.push([...optionGroups.values()]);
    }
  }

  if (errors.length > 0 || possibleGroups.length !== candidate.options.length) {
    return { answerKeys: [], errors };
  }

  if (hasSyllableCountMismatch(possibleGroups)) {
    errors.push(
      createError(
        questionNumber,
        'SYLLABLE_COUNT_MISMATCH',
        'Có ít nhất một tổ hợp biến thể khiến các từ không có cùng số âm tiết.',
        candidate.options.map((option) => option.key)
      )
    );
  }

  const result = enumerateAnswerKeys(
    candidate.options.map((option) => option.key),
    possibleGroups,
    threePlusOneStressAnswer
  );

  if (result.hasInvalidPattern) {
    errors.push(
      createError(
        questionNumber,
        'STRESS_PATTERN_NOT_3_PLUS_1',
        'Không tồn tại tổ hợp biến thể nào thỏa đúng 3 từ cùng vị trí trọng âm và 1 từ khác.'
      )
    );
  }
  if (result.answerKeys.length > 1) {
    errors.push(
      createError(
        questionNumber,
        'VARIANT_AMBIGUOUS',
        'Các biến thể phát âm dẫn đến nhiều đáp án khác nhau.',
        result.answerKeys
      )
    );
  }

  return { answerKeys: result.answerKeys, errors };
}

export function compareAiAnswerWithComputedAnswer(
  correctAnswer: string,
  computedAnswerKeys: readonly string[],
  questionNumber: number = 0
): AnswerComparison {
  const declaredKey = parseAnswerKey(correctAnswer);
  const computedKeys = uniqueStrings(computedAnswerKeys);

  if (!declaredKey) {
    return {
      matches: false,
      declaredKey,
      computedKeys,
      error: createError(questionNumber, 'AI_ANSWER_MISMATCH', 'correctAnswer không chứa key hợp lệ.'),
    };
  }

  if (computedKeys.length !== 1) {
    return {
      matches: false,
      declaredKey,
      computedKeys,
      error: createError(
        questionNumber,
        computedKeys.length > 1 ? 'VARIANT_AMBIGUOUS' : 'SEMANTIC_DATA_MISSING',
        'Không có duy nhất một đáp án đã tính từ dữ liệu xác minh.',
        computedKeys
      ),
    };
  }

  if (computedKeys[0] !== declaredKey) {
    return {
      matches: false,
      declaredKey,
      computedKeys,
      error: createError(
        questionNumber,
        'AI_ANSWER_MISMATCH',
        `AI khai báo ${declaredKey}, nhưng dữ liệu xác minh tính ra ${computedKeys[0]}.`,
        [declaredKey, computedKeys[0]]
      ),
    };
  }

  return { matches: true, declaredKey, computedKeys };
}

function normalizeExplanationReference(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/&lt;\/?u&gt;/gi, '')
    .replace(/<\/?u>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('en-US');
}

function explanationReferencesDisplayedOptions(
  question: QuestionItem,
  answerKey: string
): boolean {
  if (!question.options || question.options.length !== 4) return false;
  const explanation = normalizeExplanationReference(question.explanation || '');
  if (!explanation) return false;

  return question.options.every((option) => {
    const key = option.key.trim().toUpperCase();
    const text = normalizeExplanationReference(option.text);
    return (
      Boolean(text) &&
      explanation.includes(normalizeExplanationReference(`${key}. ${text}`)) &&
      (key !== answerKey ||
        explanation.includes(normalizeExplanationReference(`${answerKey}. ${text}`))
      )
    );
  });
}

function getExplanationMismatch(question: QuestionItem): SemanticQualityError {
  return createError(
    question.number,
    'EXPLANATION_MISMATCH',
    'Giải thích phải tham chiếu đúng nhãn và nội dung của cả bốn phương án đang hiển thị (ví dụ: “C. foot”).'
  );
}

export function validatePronunciationQuestion(input: SemanticValidatorInput): SemanticQualityResult {
  const shapeErrors = validateCandidateShape(input);
  const computation = computePronunciationAnswerKeys(input);
  const errors = [...shapeErrors, ...computation.errors];
  const comparison =
    errors.length === 0
      ? compareAiAnswerWithComputedAnswer(input.question.correctAnswer, computation.answerKeys, input.question.number)
      : undefined;

  if (comparison?.error) errors.push(comparison.error);
  if (
    comparison?.matches &&
    !explanationReferencesDisplayedOptions(input.question, comparison.declaredKey)
  ) {
    errors.push(getExplanationMismatch(input.question));
  }

  const valid = errors.length === 0 && comparison?.matches === true;
  return {
    valid,
    errors,
    computedAnswerKeys: computation.answerKeys,
    acceptedQuestions: valid ? [input.question] : [],
    rejectedQuestions: valid ? [] : [input.question],
  };
}

export function validateWordStressQuestion(input: SemanticValidatorInput): SemanticQualityResult {
  const shapeErrors = validateCandidateShape(input);
  const computation = computeWordStressAnswerKeys(input);
  const errors = [...shapeErrors, ...computation.errors];
  const comparison =
    errors.length === 0
      ? compareAiAnswerWithComputedAnswer(input.question.correctAnswer, computation.answerKeys, input.question.number)
      : undefined;

  if (comparison?.error) errors.push(comparison.error);
  if (
    comparison?.matches &&
    !explanationReferencesDisplayedOptions(input.question, comparison.declaredKey)
  ) {
    errors.push(getExplanationMismatch(input.question));
  }

  const valid = errors.length === 0 && comparison?.matches === true;
  return {
    valid,
    errors,
    computedAnswerKeys: computation.answerKeys,
    acceptedQuestions: valid ? [input.question] : [],
    rejectedQuestions: valid ? [] : [input.question],
  };
}

export function validateSemanticQuality(inputs: readonly SemanticValidatorInput[]): SemanticQualityResult {
  const errors: SemanticQualityError[] = [];
  const acceptedQuestions: QuestionItem[] = [];
  const rejectedQuestions: QuestionItem[] = [];
  const computedAnswerKeys: string[] = [];

  for (const input of inputs) {
    const result =
      input.candidate.kind === 'pronunciation'
        ? validatePronunciationQuestion(input)
        : validateWordStressQuestion(input);

    errors.push(...result.errors);
    acceptedQuestions.push(...result.acceptedQuestions);
    rejectedQuestions.push(...result.rejectedQuestions);
    computedAnswerKeys.push(...result.computedAnswerKeys);
  }

  return {
    valid: errors.length === 0,
    errors,
    computedAnswerKeys: uniqueStrings(computedAnswerKeys),
    acceptedQuestions,
    rejectedQuestions,
  };
}
