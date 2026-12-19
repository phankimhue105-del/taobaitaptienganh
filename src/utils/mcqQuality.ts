/**
 * mcqQuality.ts
 * Structural MCQ checks and routing to independent semantic review.
 *
 * Chức năng:
 * 1. Parse key đáp án đúng từ chuỗi "A. text" hoặc "A"
 * 2. Kiểm tra 1 đáp án đúng duy nhất per câu
 * 3. Kiểm tra options không trùng key
 * 4. Cân bằng phân bổ A/B/C/D trong từng bài tập (nếu đủ số câu)
 * 5. Bảo toàn tính đúng đắn khi xáo trộn thứ tự options
 */

import { ExerciseResult, QuestionItem, ExerciseFormat } from '../types';
import {
  validatePronunciationQuestion,
  validateWordStressQuestion,
  type SemanticErrorCode,
  type SemanticQualityError,
  type SemanticValidatorInput,
} from './semanticQuality';
import {
  verifiedPronunciationCatalog,
  verifiedStressCatalog,
} from '../data/verifiedPronunciationCatalog.js';
import {
  getCurrentMcqValidation,
  getMcqReviewFingerprint,
  isReviewableSingleAnswerMcq,
} from './mcqReview';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface QuestionIssue {
  exerciseId: string;
  exerciseTitle: string;
  questionNumber: number;
  issue: string;
  category?: 'structural' | 'pronunciation' | 'wordStress' | 'dictionary' | 'mcq';
}

export interface AnswerDistribution {
  exerciseId: string;
  exerciseTitle: string;
  distribution: Record<string, number>;  // { A: 3, B: 2, C: 4, D: 1 }
  isBalanced: boolean;
  maxConsecutiveAnswers: number;
}

export interface QualityReport {
  issues: QuestionIssue[];
  distributions: AnswerDistribution[];
  shuffledCount: number;    // số câu đã được xáo trộn để cân bằng
  fixedCount: number;       // số lỗi đã tự sửa (duplicate keys, v.v.)
  summary: string;
}

export interface StructuralQualityResult {
  valid: boolean;
  errors: QuestionIssue[];
  rejectedQuestions: unknown[];
  acceptedQuestions: QuestionItem[];
  reviewQuestions: QuestionItem[];
}

export interface McqQualityResult extends StructuralQualityResult {
  exercises: ExerciseResult[];
  report: QualityReport;
}

export interface ExerciseUpdateResult {
  exercise: ExerciseResult;
  errors: QuestionIssue[];
  acceptedCount: number;
  rejectedCount: number;
  reviewCount: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Key parsing
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Extract letter key từ correctAnswer.
 * Hỗ trợ: "A", "A.", "A. some text", "a", "True", "False"
 */
export function parseCorrectKey(correctAnswer: string): string {
  if (!correctAnswer) return '';
  const s = correctAnswer.trim();
  // True / False
  if (/^true(?:[.)\s]|$)/i.test(s)) return 'A';
  if (/^false(?:[.)\s]|$)/i.test(s)) return 'B';
  // Pattern "A. text" or "A."
  const m = s.match(/^([A-Da-dTrFf][a-z]*)[.)\s]/);
  if (m) return m[1].charAt(0).toUpperCase();
  // Single letter
  if (/^[A-Da-d]$/.test(s)) return s.toUpperCase();
  // Key at start
  if (s.length >= 1) return s.charAt(0).toUpperCase();
  return '';
}

// ─────────────────────────────────────────────────────────────────────────────
// MCQ-only formats
// ─────────────────────────────────────────────────────────────────────────────
const MCQ_FORMATS: ExerciseFormat[] = ['mcq_4', 'mcq_3', 'true_false'];
const MULTIPLE_CHOICE_FORMATS: ExerciseFormat[] = ['mcq_4', 'mcq_3'];

function isMCQFormat(format: ExerciseFormat): boolean {
  return MCQ_FORMATS.includes(format);
}

function isMultipleChoiceFormat(format: ExerciseFormat): boolean {
  return MULTIPLE_CHOICE_FORMATS.includes(format);
}

function normalizeOptionText(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/&lt;\/?u&gt;/gi, '')
    .replace(/<\/?u>/gi, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('en-US');
}

function ensureStableOptionIds(exercise: ExerciseResult): ExerciseResult {
  if (!Array.isArray(exercise.questions)) return exercise;

  return {
    ...exercise,
    questions: exercise.questions.map((question, questionIndex) => {
      if (!question || !Array.isArray(question.options)) return question;

      const usedIds = new Set<string>();
      const options = question.options.map((option, optionIndex) => {
        const existingId =
          typeof option?.id === 'string' ? option.id.trim() : '';
        const generatedId =
          `${exercise.id}:${question.id || questionIndex + 1}:option:${optionIndex + 1}`;
        const id =
          existingId && !usedIds.has(existingId) ? existingId : generatedId;
        usedIds.add(id);
        return { ...option, id };
      });

      const candidate = question.semanticCandidate;
      const semanticCandidate =
        candidate && Array.isArray(candidate.options)
          ? {
              ...candidate,
              options: candidate.options.map((candidateOption) => {
                if (
                  candidateOption.optionId &&
                  options.some((option) => option.id === candidateOption.optionId)
                ) {
                  return candidateOption;
                }

                const textMatches = options.filter(
                  (option) =>
                    normalizeOptionText(option.text) ===
                    normalizeOptionText(candidateOption.word)
                );
                const matchedOption =
                  textMatches.length === 1
                    ? textMatches[0]
                    : options.find((option) => option.key === candidateOption.key);
                return matchedOption
                  ? { ...candidateOption, optionId: matchedOption.id }
                  : candidateOption;
              }),
            }
          : candidate;

      return { ...question, options, semanticCandidate };
    }),
  };
}

function getSimpleInflectionBase(text: string): string | undefined {
  const word = normalizeOptionText(text);
  if (!/^[a-z]+$/.test(word)) return undefined;
  if (word.length > 4 && /[^aeiou]ies$/.test(word)) {
    return `${word.slice(0, -3)}y`;
  }
  if (word.length > 4 && /(ches|shes|xes|zes|sses)$/.test(word)) {
    return word.slice(0, -2);
  }
  if (word.length > 3 && /s$/.test(word) && !/(ss|us|is)$/.test(word)) {
    return word.slice(0, -1);
  }
  return word;
}

function hasExplicitMorphologyIntent(exercise: ExerciseResult, question: QuestionItem): boolean {
  const context = [
    exercise.focus,
    exercise.instruction,
    question.prompt,
  ].join(' ');
  return /\b(singular|plural|inflection|inflected|word forms?|morphology|third[- ]person)\b|số ít|số nhiều|dạng (?:số )?nhiều|chia động từ/i.test(
    context
  );
}

function parseAnswerText(correctAnswer: string): { key: string; text?: string } {
  const answer = correctAnswer.trim();

  if (/^true(?:[.)\s]|$)/i.test(answer)) {
    return { key: 'A', text: answer.replace(/^true(?:[.)]\s*|\s*)?/i, '').trim() || 'True' };
  }

  if (/^false(?:[.)\s]|$)/i.test(answer)) {
    return { key: 'B', text: answer.replace(/^false(?:[.)]\s*|\s*)?/i, '').trim() || 'False' };
  }

  const match = answer.match(/^([A-Da-d])(?:[.)]\s*|\s+)(.+)$/);
  if (match) {
    return { key: match[1].toUpperCase(), text: match[2].trim() };
  }

  if (/^[A-Da-d][.)]?$/i.test(answer)) {
    return { key: answer.charAt(0).toUpperCase() };
  }

  return { key: '' };
}

// ─────────────────────────────────────────────────────────────────────────────
// Shuffle options + update correctAnswer (bảo toàn tính đúng)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Xáo trộn options của một câu hỏi và cập nhật correctAnswer cho phù hợp.
 * Không thay đổi nội dung đáp án đúng, chỉ thay đổi vị trí (key A/B/C/D).
 * Trả về câu hỏi mới.
 */
function shuffleOptionsToKey(q: QuestionItem, targetKey: string, numOptions: number): QuestionItem {
  if (!q || typeof q !== 'object' || !q.options || q.options.length !== numOptions) return q;
  if (
    !q.options.every(
      (option) =>
        option &&
        typeof option === 'object' &&
        typeof option.key === 'string' &&
        typeof option.text === 'string'
    )
  ) {
    return q;
  }

  const expectedKeys = ['A', 'B', 'C', 'D'].slice(0, numOptions);
  if (!expectedKeys.includes(targetKey)) return q;

  const oldCorrectKey = parseCorrectKey(q.correctAnswer);
  const correctOption = q.options.find(
    (option) =>
      option &&
      typeof option === 'object' &&
      typeof option.key === 'string' &&
      option.key === oldCorrectKey
  );
  if (!correctOption || parseCorrectKey(q.correctAnswer) === targetKey) return q;

  const targetIndex = expectedKeys.indexOf(targetKey);
  const correctIndex = q.options.findIndex(o => o === correctOption);
  if (correctIndex === -1) return q;

  const shuffled = [...q.options];
  [shuffled[targetIndex], shuffled[correctIndex]] = [shuffled[correctIndex], shuffled[targetIndex]];

  const newOptions = shuffled.map((opt, idx) => ({
    ...opt,
    key: expectedKeys[idx],
  }));
  const keyMap = new Map(
    q.options.map((option, index) => [
      option.key,
      newOptions.find((newOption) =>
        option.id ? newOption.id === option.id : newOption === shuffled[index]
      )?.key || option.key,
    ])
  );

  const answerHasText = /^\s*[A-Da-d][.)]\s*/.test(q.correctAnswer);
  const newCorrectAnswer = answerHasText
    ? `${targetKey}. ${correctOption.text}`
    : targetKey;

  return {
    ...q,
    options: newOptions,
    correctAnswer: newCorrectAnswer,
    explanation: remapOptionLabels(q.explanation, keyMap),
  };
}

function remapOptionLabels(
  explanation: string,
  keyMap: ReadonlyMap<string, string>
): string {
  const token = (key: string) => `\u0000${key}\u0000`;
  const protectKey = (_match: string, key: string) => token(key.toUpperCase());
  const protectedExplanation = explanation
    .replace(/\boption\s+([A-D])\b/gi, protectKey)
    .replace(/\b([A-D])(?=[.)]\s)/gi, protectKey)
    .replace(/\(([A-D])\)/gi, protectKey);

  return protectedExplanation.replace(/\u0000([A-D])\u0000/g, (_match, key: string) =>
    keyMap.get(key) || key
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Balance distribution
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Kiểm tra xem phân bổ có bị lệch quá mức không.
 * Tiêu chí: max count - min count <= 1.
 */
function isDistributionBalanced(dist: Record<string, number>, numOptions: number): boolean {
  const keys = ['A', 'B', 'C', 'D'].slice(0, numOptions);
  const counts = keys.map(k => dist[k] ?? 0);
  const max = Math.max(...counts);
  const min = Math.min(...counts);
  return max - min <= 1;
}

function getMaxConsecutiveAnswers(questions: QuestionItem[]): number {
  let maxRun = 0;
  let currentRun = 0;
  let previousKey = '';

  questions.forEach((q) => {
    const key = parseCorrectKey(q.correctAnswer);
    if (!key || key !== previousKey) {
      currentRun = key ? 1 : 0;
    } else {
      currentRun++;
    }
    maxRun = Math.max(maxRun, currentRun);
    previousKey = key;
  });

  return maxRun;
}

function buildTargetKeys(
  questions: QuestionItem[],
  numOptions: number,
  exerciseId: string
): string[] {
  const keys = ['A', 'B', 'C', 'D'].slice(0, numOptions);
  const counts = Object.fromEntries(keys.map(key => [key, 0])) as Record<string, number>;
  const targetKeys: string[] = [];
  let previousKey = '';
  let previousPreviousKey = '';

  const seed = exerciseId.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0);

  questions.forEach((q, index) => {
    const currentKey =
      q && typeof q === 'object' ? parseCorrectKey(q.correctAnswer || '') : '';
    const candidates = keys
      .filter(key => !(key === previousKey && key === previousPreviousKey))
      .sort((a, b) => {
        const countDifference = counts[a] - counts[b];
        if (countDifference !== 0) return countDifference;

        const offsetA = (keys.indexOf(a) + seed + index) % keys.length;
        const offsetB = (keys.indexOf(b) + seed + index) % keys.length;
        if (offsetA !== offsetB) return offsetA - offsetB;

        if (a === currentKey) return -1;
        if (b === currentKey) return 1;
        return 0;
      });

    const targetKey = candidates[0] || keys[index % keys.length];
    targetKeys.push(targetKey);
    counts[targetKey]++;
    previousPreviousKey = previousKey;
    previousKey = targetKey;
  });

  return targetKeys;
}

function balanceExercise(ex: ExerciseResult): { exercise: ExerciseResult; shuffledCount: number } {
  if (!isMultipleChoiceFormat(ex.format) || ex.questions.length < 2) {
    return { exercise: ex, shuffledCount: 0 };
  }

  const numOptions = ex.format === 'mcq_3' ? 3 : ex.format === 'true_false' ? 2 : 4;
  const targetKeys = buildTargetKeys(ex.questions, numOptions, ex.id);
  let shuffledCount = 0;

  const questions = ex.questions.map((question, index) => {
    const targetKey = targetKeys[index];
    const shuffled = shuffleOptionsToKey(question, targetKey, numOptions);
    if (shuffled !== question) shuffledCount++;
    return shuffled;
  });

  return { exercise: { ...ex, questions }, shuffledCount };
}

function countDistribution(questions: QuestionItem[]): Record<string, number> {
  const dist: Record<string, number> = {};
  for (const q of questions) {
    const key = q && typeof q === 'object' ? parseCorrectKey(q.correctAnswer || '') : '';
    if (key) dist[key] = (dist[key] ?? 0) + 1;
  }
  return dist;
}

// ─────────────────────────────────────────────────────────────────────────────
// Validation
// ─────────────────────────────────────────────────────────────────────────────

function addIssue(
  issues: QuestionIssue[],
  exerciseId: string,
  exerciseTitle: string,
  questionNumber: number,
  issue: string,
  category: QuestionIssue['category'] = 'structural'
) {
  issues.push({ exerciseId, exerciseTitle, questionNumber, issue, category });
}

type SemanticExerciseKind = 'pronunciation' | 'wordStress' | 'mixed' | undefined;

function getSemanticExerciseKind(exerciseType: string): SemanticExerciseKind {
  const normalized = exerciseType.toLocaleLowerCase('en-US');
  const pronunciation =
    normalized.includes('pronunciation') ||
    normalized.includes('phát âm') ||
    normalized.includes('ngữ âm');
  const wordStress = normalized.includes('word stress') || normalized.includes('trọng âm');
  if (pronunciation && wordStress) return 'mixed';
  if (wordStress) return 'wordStress';
  if (pronunciation) return 'pronunciation';
  return undefined;
}

function isSemanticExercise(exerciseType: string): boolean {
  return getSemanticExerciseKind(exerciseType) !== undefined;
}

function isMissingSemanticEvidence(error: SemanticQualityError): boolean {
  if (
    error.code === 'GRAPHEME_SPAN_INVALID' &&
    !error.message.toLocaleLowerCase('en-US').includes('thiếu span')
  ) {
    return false;
  }
  return new Set<SemanticErrorCode>([
    'SEMANTIC_DATA_MISSING',
    'SOURCE_NOT_VERIFIED',
    'ACCENT_MISMATCH',
    'POS_NOT_VERIFIED',
    'POS_AMBIGUOUS',
    'IPA_NOT_VERIFIED',
    'GRAPHEME_MAPPING_MISSING',
    'GRAPHEME_SPAN_INVALID',
    'SYLLABLE_COUNT_MISSING',
    'STRESS_DATA_MISSING',
    'VARIANT_AMBIGUOUS',
    'SYLLABLE_COUNT_MISMATCH',
    'GRAPHEME_SPAN_INVALID',
  ]).has(error.code);
}

function isSemanticContradiction(error: SemanticQualityError): boolean {
  if (
    error.code === 'SEMANTIC_DATA_MISSING' &&
    /candidate|không tìm thấy lựa chọn|nội dung lựa chọn|câu phải có đúng/i.test(error.message)
  ) {
    return true;
  }
  if (
    error.code === 'GRAPHEME_SPAN_INVALID' &&
    error.message.toLocaleLowerCase('en-US').includes('thiếu span')
  ) {
    return false;
  }
  return new Set<SemanticErrorCode>([
    'AI_ANSWER_MISMATCH',
    'EXPLANATION_MISMATCH',
    'IPA_PATTERN_NOT_3_PLUS_1',
    'STRESS_PATTERN_NOT_3_PLUS_1',
  ]).has(error.code);
}

function semanticErrorCategory(error: SemanticQualityError): QuestionIssue['category'] {
  if (
    error.code === 'SOURCE_NOT_VERIFIED' ||
    error.code === 'ACCENT_MISMATCH' ||
    error.code === 'POS_NOT_VERIFIED' ||
    error.code === 'POS_AMBIGUOUS' ||
    error.code === 'IPA_NOT_VERIFIED' ||
    error.code === 'GRAPHEME_MAPPING_MISSING' ||
    error.code === 'SYLLABLE_COUNT_MISSING' ||
    error.code === 'STRESS_DATA_MISSING'
  ) {
    return 'dictionary';
  }
  if (error.code === 'IPA_PATTERN_NOT_3_PLUS_1' || error.code === 'VARIANT_AMBIGUOUS') {
    return 'pronunciation';
  }
  if (
    error.code === 'SYLLABLE_COUNT_MISMATCH' ||
    error.code === 'STRESS_PATTERN_NOT_3_PLUS_1'
  ) {
    return 'wordStress';
  }
  return 'pronunciation';
}

function validateSemanticQuestion(
  ex: ExerciseResult,
  q: QuestionItem,
  questionIndex: number,
  issues: QuestionIssue[]
): { status: 'passed' | 'invalid' | 'manual_review' | 'not_applicable'; question: QuestionItem } {
  if (!isSemanticExercise(ex.exerciseType)) {
    return { status: 'not_applicable', question: { ...q, semanticValidation: undefined } };
  }

  const exerciseId = typeof ex.id === 'string' ? ex.id : '';
  const exerciseTitle = typeof ex.title === 'string' ? ex.title : 'Bài tập';
  const questionNumber =
    Number.isInteger(q?.number) && Number(q.number) > 0 ? Number(q.number) : questionIndex + 1;

  if (!q.semanticCandidate) {
    const message = 'Thiếu dữ liệu từ, POS hoặc accent trong semanticCandidate.';
    addIssue(issues, exerciseId, exerciseTitle, questionNumber, message, 'dictionary');
    return {
      status: 'manual_review',
      question: {
        ...q,
        semanticValidation: {
          status: 'manual_review',
          message: `Chưa đủ dữ liệu để kiểm định – cần giáo viên kiểm tra thủ công. ${message}`,
        },
        mcqValidation: {
          status: 'REVIEW_REQUIRED',
          source: 'INTERNAL_VALIDATOR',
          message,
          contentFingerprint: getMcqReviewFingerprint(ex, q),
        },
      },
    };
  }

  const exerciseKind = getSemanticExerciseKind(ex.exerciseType);
  if (exerciseKind !== 'mixed' && exerciseKind !== q.semanticCandidate.kind) {
    const message = 'Loại semanticCandidate không khớp với dạng bài.';
    addIssue(issues, exerciseId, exerciseTitle, questionNumber, message, 'dictionary');
    return {
      status: 'invalid',
      question: {
        ...q,
        semanticValidation: { status: 'invalid', message: `Không hợp lệ – ${message}` },
        mcqValidation: {
          status: 'REJECT',
          source: 'INTERNAL_VALIDATOR',
          message,
          contentFingerprint: getMcqReviewFingerprint(ex, q),
          findings: [message],
        },
      },
    };
  }

  const input: SemanticValidatorInput = {
    question: q,
    candidate: {
      ...q.semanticCandidate,
      options: q.semanticCandidate.options.map((candidateOption) => {
        const option =
          candidateOption.optionId
            ? q.options?.find((item) => item.id === candidateOption.optionId)
            : q.options?.find((item) => item.key === candidateOption.key);
        return option
          ? { ...candidateOption, key: option.key }
          : candidateOption;
      }),
    },
    pronunciationCatalog: verifiedPronunciationCatalog,
    stressCatalog: verifiedStressCatalog,
  };

  const result =
    q.semanticCandidate.kind === 'pronunciation'
      ? validatePronunciationQuestion(input)
      : validateWordStressQuestion(input);

  for (const error of result.errors) {
    addIssue(
      issues,
      exerciseId,
      exerciseTitle,
      questionNumber,
      error.message,
      semanticErrorCategory(error)
    );
  }

  if (result.valid) {
    const fingerprint = getMcqReviewFingerprint(ex, q);
    return {
      status: 'passed',
      question: {
        ...q,
        semanticValidation: { status: 'passed', message: 'Đã kiểm định ngữ nghĩa hợp lệ.' },
        mcqValidation: {
          status: 'PASS',
          source: 'INTERNAL_VALIDATOR',
          message: 'Đáp án duy nhất được tính từ dữ liệu phát âm/trọng âm đã xác minh.',
          contentFingerprint: fingerprint,
        },
      },
    };
  }

  const manualReview =
    !result.errors.some(isSemanticContradiction) &&
    result.errors.some(isMissingSemanticEvidence);
  const reasons = result.errors.map((error) => error.message).join(' ');
  const fingerprint = getMcqReviewFingerprint(ex, q);
  const status = manualReview ? 'REVIEW_REQUIRED' : 'REJECT';
  return {
    status: manualReview ? 'manual_review' : 'invalid',
    question: {
      ...q,
      semanticValidation: {
        status: manualReview ? 'manual_review' : 'invalid',
        message: manualReview
          ? `Chưa đủ dữ liệu để kiểm định – cần giáo viên kiểm tra thủ công. ${reasons}`
          : `Không hợp lệ – ${reasons}`,
      },
      mcqValidation: {
        status,
        source: 'INTERNAL_VALIDATOR',
        message: manualReview
          ? `Chưa đủ dữ liệu xác minh: ${reasons}`
          : `Validator phát hiện mâu thuẫn xác định: ${reasons}`,
        contentFingerprint: fingerprint,
        findings: result.errors.map((error) => error.message),
      },
    },
  };
}

function validateQuestion(
  ex: ExerciseResult,
  q: QuestionItem,
  questionIndex: number,
  issues: QuestionIssue[]
): boolean {
  const exerciseId = typeof ex.id === 'string' ? ex.id : '';
  const exerciseTitle = typeof ex.title === 'string' ? ex.title : 'Bài tập';
  const questionNumber =
    Number.isInteger(q?.number) && Number(q.number) > 0 ? Number(q.number) : questionIndex + 1;
  let valid = true;

  const reject = (issue: string) => {
    valid = false;
    addIssue(issues, exerciseId, exerciseTitle, questionNumber, issue);
  };

  if (!q || typeof q !== 'object') {
    reject('Câu hỏi có cấu trúc không hợp lệ.');
    return false;
  }

  if (typeof q.id !== 'string' || !q.id.trim()) {
    reject('Câu hỏi thiếu mã định danh (id).');
  }

  if (!Number.isInteger(q.number) || Number(q.number) < 1) {
    reject('Câu hỏi thiếu số thứ tự hợp lệ.');
  }

  if (typeof q.prompt !== 'string' || !q.prompt.trim()) {
    reject('Câu hỏi thiếu nội dung.');
  }

  if (typeof q.correctAnswer !== 'string' || !q.correctAnswer.trim()) {
    reject('Câu hỏi thiếu đáp án đúng.');
  }

  if (typeof q.explanation !== 'string' || !q.explanation.trim()) {
    reject('Câu hỏi thiếu giải thích.');
  }

  if (!isMCQFormat(ex.format)) {
    return valid;
  }

  const expectedOptionCount = ex.format === 'mcq_3' ? 3 : ex.format === 'mcq_4' ? 4 : 2;
  const expectedKeys = ['A', 'B', 'C', 'D'].slice(0, expectedOptionCount);

  if (!Array.isArray(q.options) || q.options.length === 0) {
    reject('Câu hỏi trắc nghiệm không có phương án lựa chọn.');
    return valid;
  }

  if (q.options.length !== expectedOptionCount) {
    reject(`Câu hỏi có ${q.options.length} phương án nhưng định dạng yêu cầu ${expectedOptionCount}.`);
  }

  const keysSeen = new Set<string>();
  const optionTextsSeen = new Set<string>();
  const normalizedOptions: Array<{ key: string; text: string }> = [];

  for (const option of q.options) {
    if (!option || typeof option !== 'object') {
      reject('Có phương án lựa chọn bị thiếu dữ liệu.');
      continue;
    }

    const key = typeof option.key === 'string' ? option.key.trim().toUpperCase() : '';
    if (!expectedKeys.includes(key)) {
      reject(`Key phương án "${option.key || ''}" không hợp lệ.`);
    } else if (keysSeen.has(key)) {
      reject(`Trùng key phương án "${key}".`);
    }
    keysSeen.add(key);

    if (typeof option.text !== 'string' || !option.text.trim()) {
      reject(`Phương án "${key || '?'}" thiếu nội dung.`);
      continue;
    }

    const normalizedText = normalizeOptionText(option.text);
    if (optionTextsSeen.has(normalizedText)) {
      reject(`Có phương án trùng lặp sau khi chuẩn hóa: "${option.text.trim()}".`);
    }
    optionTextsSeen.add(normalizedText);
    normalizedOptions.push({ key, text: normalizedText });
  }

  if (!hasExplicitMorphologyIntent(ex, q)) {
    for (let left = 0; left < normalizedOptions.length; left++) {
      for (let right = left + 1; right < normalizedOptions.length; right++) {
        const first = normalizedOptions[left];
        const second = normalizedOptions[right];
        const firstBase = getSimpleInflectionBase(first.text);
        const secondBase = getSimpleInflectionBase(second.text);
        if (
          first.text !== second.text &&
          firstBase &&
          firstBase === secondBase
        ) {
          reject(
            `Phương án ${first.key} và ${second.key} có thể cùng gốc từ ("${first.text}" / "${second.text}"); hãy thay một phương án hoặc nêu rõ mục tiêu sư phạm về dạng từ.`
          );
        }
      }
    }
  }

  const missingKeys = expectedKeys.filter((key) => !keysSeen.has(key));
  if (missingKeys.length > 0) {
    reject(`Thiếu key phương án: ${missingKeys.join(', ')}.`);
  }

  const answer = parseAnswerText(q.correctAnswer || '');
  if (!answer.key) {
    reject('Cấu trúc đáp án đúng không hợp lệ.');
    return valid;
  }

  if (!keysSeen.has(answer.key)) {
    reject(`Đáp án đúng "${answer.key}" không khớp với các phương án.`);
    return valid;
  }

  const correctOption = q.options.find(
    (option) =>
      option &&
      typeof option === 'object' &&
      typeof option.key === 'string' &&
      option.key.trim().toUpperCase() === answer.key
  );

  if (!correctOption || typeof correctOption.text !== 'string') {
    reject('Không tìm thấy nội dung của đáp án đúng.');
    return valid;
  }

  if (
    answer.text &&
    normalizeOptionText(answer.text) !== normalizeOptionText(correctOption.text)
  ) {
    reject('Nội dung đáp án đúng không khớp với phương án tương ứng.');
  }

  return valid;
}

function validateExerciseStructure(
  ex: ExerciseResult,
  exerciseIndex: number,
  issues: QuestionIssue[]
): boolean {
  const exerciseId = typeof ex?.id === 'string' ? ex.id : `exercise-${exerciseIndex + 1}`;
  const exerciseTitle = typeof ex?.title === 'string' ? ex.title : `Bài tập ${exerciseIndex + 1}`;
  let valid = true;

  const reject = (issue: string) => {
    valid = false;
    addIssue(issues, exerciseId, exerciseTitle, 0, issue);
  };

  if (!ex || typeof ex !== 'object') {
    reject('Dữ liệu bài tập không hợp lệ.');
    return false;
  }

  if (typeof ex.id !== 'string' || !ex.id.trim()) reject('Bài tập thiếu mã định danh (id).');
  if (!Number.isInteger(ex.order) || Number(ex.order) < 1) reject('Bài tập thiếu thứ tự hợp lệ.');
  if (typeof ex.title !== 'string' || !ex.title.trim()) reject('Bài tập thiếu tiêu đề.');
  if (typeof ex.exerciseType !== 'string' || !ex.exerciseType.trim()) {
    reject('Bài tập thiếu dạng bài.');
  }
  if (!['mcq_4', 'mcq_3', 'true_false', 'open_ended'].includes(ex.format)) {
    reject('Bài tập có định dạng không hợp lệ.');
  }
  if (typeof ex.cefrLevel !== 'string' || !ex.cefrLevel.trim()) reject('Bài tập thiếu mức CEFR.');
  if (typeof ex.cognitiveLevel !== 'string' || !ex.cognitiveLevel.trim()) {
    reject('Bài tập thiếu mức tư duy.');
  }
  if (typeof ex.focus !== 'string' || !ex.focus.trim()) reject('Bài tập thiếu trọng tâm.');
  if (typeof ex.instruction !== 'string' || !ex.instruction.trim()) {
    reject('Bài tập thiếu hướng dẫn.');
  }
  if (!Array.isArray(ex.questions)) {
    reject('Bài tập thiếu danh sách câu hỏi.');
  } else if (ex.questions.length === 0) {
    reject('Bài tập không có câu hỏi.');
  }

  return valid;
}

// ─────────────────────────────────────────────────────────────────────────────
// Main exported function
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Kiểm tra cấu trúc, trạng thái semantic/reviewer và phân bổ đáp án bài tập.
 * Cân bằng trước, sau đó mới kiểm tra để đảm bảo đáp án vẫn khớp sau khi xáo trộn.
 * The independent AI review runs separately; this gate never infers linguistic correctness.
 *
 * @param exercises  Mảng bài tập từ AI
 * @param balance    true (mặc định) = tự động cân bằng phân bổ A/B/C/D
 */
export function validateExerciseData(
  exercises: unknown[],
  balance: boolean = true
): McqQualityResult {
  const issues: QuestionIssue[] = [];
  const distributions: AnswerDistribution[] = [];
  const acceptedQuestions: QuestionItem[] = [];
  const reviewQuestions: QuestionItem[] = [];
  const rejectedQuestions: unknown[] = [];
  let totalShuffled = 0;
  let totalFixed = 0;

  const processedExercises: ExerciseResult[] = [];

  if (!Array.isArray(exercises)) {
    addIssue(issues, '', 'Dữ liệu bài tập', 0, 'Danh sách bài tập không hợp lệ.');
  } else {
    exercises.forEach((rawExercise, exerciseIndex) => {
      let ex = rawExercise as ExerciseResult;
      const exerciseValid = validateExerciseStructure(ex, exerciseIndex, issues);

      if (!exerciseValid || !Array.isArray(ex.questions)) {
        rejectedQuestions.push(...(Array.isArray(ex?.questions) ? ex.questions : []));
        return;
      }

      ex = ensureStableOptionIds(ex);
      const acceptedForExercise: QuestionItem[] = [];
      const acceptedGlobalStart = acceptedQuestions.length;

      ex.questions.forEach((question, questionIndex) => {
        const structuralValid = validateQuestion(ex, question, questionIndex, issues);
        const semanticResult = structuralValid
          ? validateSemanticQuestion(ex, question, questionIndex, issues)
          : { status: 'invalid' as const, question };

        if (structuralValid && isReviewableSingleAnswerMcq(ex)) {
          const validation = getCurrentMcqValidation(ex, semanticResult.question);
          const reviewedQuestion = {
            ...semanticResult.question,
            mcqValidation: validation,
          };
          if (validation?.status === 'PASS') {
            acceptedForExercise.push(reviewedQuestion);
            acceptedQuestions.push(reviewedQuestion);
          } else if (validation?.status === 'REJECT') {
            acceptedForExercise.push(reviewedQuestion);
            rejectedQuestions.push(reviewedQuestion);
            addIssue(
              issues,
              ex.id,
              ex.title,
              Number(reviewedQuestion.number) || questionIndex + 1,
              validation.message,
              'mcq'
            );
          } else {
            acceptedForExercise.push(reviewedQuestion);
            reviewQuestions.push(reviewedQuestion);
            addIssue(
              issues,
              ex.id,
              ex.title,
              Number(reviewedQuestion.number) || questionIndex + 1,
              validation?.message || 'Cần kiểm định MCQ độc lập.',
              'mcq'
            );
          }
          return;
        }

        if (
          structuralValid &&
          (semanticResult.status === 'passed' || semanticResult.status === 'not_applicable')
        ) {
          acceptedForExercise.push(semanticResult.question);
          acceptedQuestions.push(semanticResult.question);
        } else if (structuralValid && semanticResult.status === 'manual_review') {
          acceptedForExercise.push(semanticResult.question);
          reviewQuestions.push(semanticResult.question);
        } else {
          rejectedQuestions.push(semanticResult.question);
        }
      });

      let acceptedQuestionsForExercise = acceptedForExercise;
      let finalEx = { ...ex, questions: acceptedQuestionsForExercise };
      if (
        balance &&
        isMultipleChoiceFormat(ex.format) &&
        !isSemanticExercise(ex.exerciseType) &&
        !acceptedForExercise.some(
          (question) =>
            isReviewableSingleAnswerMcq(ex) &&
            ['PASS', 'REJECT'].includes(
              getCurrentMcqValidation(ex, question)?.status || ''
            )
        )
      ) {
        const { exercise: balanced, shuffledCount } = balanceExercise(finalEx);
        finalEx = balanced;
        acceptedQuestionsForExercise = balanced.questions;
        for (let index = 0; index < acceptedQuestionsForExercise.length; index++) {
          const acceptedQuestion = acceptedQuestionsForExercise[index];
          const balancedQuestion = balanced.questions.find(
            (question) => question.id === acceptedQuestion.id
          );
          if (balancedQuestion) {
            acceptedQuestionsForExercise[index] = balancedQuestion;
            const globalIndex = acceptedQuestions.findIndex(
              (question) => question.id === acceptedQuestion.id
            );
            if (globalIndex >= acceptedGlobalStart) {
              acceptedQuestions[globalIndex] = balancedQuestion;
            }
          }
        }
        totalShuffled += shuffledCount;
      }

      if (acceptedQuestionsForExercise.length > 0) {
        const acceptedExercise = { ...finalEx, questions: acceptedQuestionsForExercise };
        processedExercises.push(acceptedExercise);

        if (isMultipleChoiceFormat(finalEx.format)) {
          const dist = countDistribution(acceptedQuestionsForExercise);
          const numOptions = finalEx.format === 'mcq_3' ? 3 : 4;
          distributions.push({
            exerciseId: finalEx.id,
            exerciseTitle: finalEx.title,
            distribution: dist,
            isBalanced: isDistributionBalanced(dist, numOptions),
            maxConsecutiveAnswers: getMaxConsecutiveAnswers(acceptedQuestionsForExercise),
          });
        }
      }
    });
  }

  // Build summary message
  const issueCount = issues.length;
  const parts: string[] = [];
  if (issueCount > 0) parts.push(`${issueCount} vấn đề cần kiểm tra`);
  if (totalShuffled > 0) parts.push(`đã cân bằng ${totalShuffled} câu hỏi`);
  if (issueCount === 0 && totalShuffled === 0) parts.push('phân bổ đáp án A/B/C/D đã cân bằng');

  const summary =
    parts.length > 0
      ? `Kiểm tra chất lượng MCQ: ${parts.join(', ')}.`
      : 'Kiểm tra chất lượng MCQ hoàn tất.';

  return {
    valid: issues.length === 0,
    exercises: processedExercises,
    errors: issues,
    rejectedQuestions,
    acceptedQuestions,
    reviewQuestions,
    report: {
      issues,
      distributions,
      shuffledCount: totalShuffled,
      fixedCount: totalFixed,
      summary,
    },
  };
}

export function validateAndFixMcqBalance(
  exercises: unknown[],
  balance: boolean = true
): McqQualityResult {
  return validateExerciseData(exercises, balance);
}

export function mergeValidatedExerciseUpdate(
  originalExercise: ExerciseResult,
  updatedExercise: ExerciseResult
): ExerciseUpdateResult {
  const validation = validateExerciseData([updatedExercise], false);
  const validatedQuestions = new Map(
    [...validation.acceptedQuestions, ...validation.reviewQuestions].map((question) => [
      question.id,
      question,
    ])
  );
  const updatedQuestions = Array.isArray(updatedExercise?.questions) ? updatedExercise.questions : [];
  const mergedQuestions = updatedQuestions.map((question, index) => {
    return (
      validatedQuestions.get(question.id) ||
      originalExercise.questions[index]
    );
  }).filter((question): question is QuestionItem => Boolean(question));

  return {
    exercise: {
      ...updatedExercise,
      questions: mergedQuestions.length > 0 ? mergedQuestions : originalExercise.questions,
    },
    errors: validation.errors,
    acceptedCount: validation.acceptedQuestions.length,
    rejectedCount: validation.rejectedQuestions.length,
    reviewCount: validation.reviewQuestions.length,
  };
}

export function formatStructuralQualityMessage(
  errors: QuestionIssue[],
  rejectedCount: number
): string {
  if (rejectedCount === 0) return '';

  const firstIssue = errors[0];
  const questionLabel =
    (firstIssue?.questionNumber ?? 0) > 0 ? `Câu ${firstIssue?.questionNumber}: ` : '';
  const reason = firstIssue?.issue || 'Dữ liệu câu hỏi không đạt kiểm định cấu trúc.';

  return `${rejectedCount} câu hỏi không đạt kiểm định cấu trúc. ${questionLabel}${reason}`;
}

export function formatQualityMessage(errors: QuestionIssue[], rejectedCount: number): string {
  if (rejectedCount === 0) return '';

  const firstIssue = errors[0];
  const questionLabel =
    (firstIssue?.questionNumber ?? 0) > 0 ? `Câu ${firstIssue?.questionNumber}: ` : '';
  const categoryLabel =
    firstIssue?.category === 'mcq'
      ? 'Lỗi kiểm định MCQ. '
      : firstIssue?.category === 'pronunciation'
      ? 'Lỗi phát âm. '
      : firstIssue?.category === 'wordStress'
        ? 'Lỗi trọng âm. '
        : firstIssue?.category === 'dictionary'
          ? 'Thiếu dữ liệu từ điển. '
          : 'Lỗi cấu trúc. ';
  const reason = firstIssue?.issue || 'Dữ liệu câu hỏi không đạt kiểm định.';

  return `Không hợp lệ: ${rejectedCount} câu hỏi. ${questionLabel}${categoryLabel}${reason}`;
}

export function getExerciseExportBlockers(exercises: ExerciseResult[]): {
  rejectedCount: number;
  reviewCount: number;
} {
  const validation = validateExerciseData(exercises, false);
  return {
    rejectedCount: validation.rejectedQuestions.length,
    reviewCount: validation.reviewQuestions.length,
  };
}

export function assertExercisesExportable(exercises: ExerciseResult[]): void {
  const { rejectedCount, reviewCount } = getExerciseExportBlockers(exercises);
  if (rejectedCount > 0 || reviewCount > 0 || exercises.length === 0) {
    throw new Error(
      `Không thể xuất đề: ${rejectedCount} câu bị REJECT và ${reviewCount} câu REVIEW_REQUIRED hoặc chưa đủ điều kiện.`
    );
  }
}
