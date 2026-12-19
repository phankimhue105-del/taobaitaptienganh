import type {
  ExerciseResult,
  ExerciseFormat,
  CefrLevel,
  McqOptionAnalysis,
  McqReviewerFinding,
  McqValidationState,
  QuestionItem,
} from '../types';
import { CEFR_LEVELS } from '../types.js';
import { VERIFIED_DATASET_VERSION } from '../data/verifiedPronunciationCatalog.js';

export interface McqReviewerInput {
  exerciseId: string;
  questionId: string;
  exerciseType: string;
  format: ExerciseResult['format'];
  cefrLevel: ExerciseResult['cefrLevel'];
  focus: string;
  instruction: string;
  readingPassage?: string;
  audioScript?: string;
  questionNumber: number;
  prompt: string;
  options: { key: string; text: string }[];
}

const CONFIDENCE_THRESHOLD = 0.85;
const OPTION_KEYS = ['A', 'B', 'C', 'D'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

export function parseMcqReviewerInputs(value: unknown): McqReviewerInput[] {
  if (!Array.isArray(value)) return [];
  const formats: ExerciseFormat[] = ['mcq_3', 'mcq_4', 'true_false'];
  return value.filter((item): item is McqReviewerInput => {
    if (!isRecord(item) || !Array.isArray(item.options)) return false;
    const type =
      typeof item.exerciseType === 'string'
        ? item.exerciseType.toLocaleLowerCase('en-US')
        : '';
    if (
      type.includes('pronunciation') ||
      type.includes('phát âm') ||
      type.includes('ngữ âm') ||
      type.includes('word stress') ||
      type.includes('trọng âm')
    ) {
      return false;
    }
    return (
      typeof item.exerciseId === 'string' &&
      item.exerciseId.trim().length > 0 &&
      typeof item.questionId === 'string' &&
      item.questionId.trim().length > 0 &&
      typeof item.exerciseType === 'string' &&
      formats.includes(item.format as ExerciseFormat) &&
      CEFR_LEVELS.includes(item.cefrLevel as CefrLevel) &&
      typeof item.focus === 'string' &&
      typeof item.instruction === 'string' &&
      (item.readingPassage === undefined ||
        typeof item.readingPassage === 'string') &&
      (item.audioScript === undefined ||
        typeof item.audioScript === 'string') &&
      Number.isInteger(item.questionNumber) &&
      typeof item.prompt === 'string' &&
      item.options.length >= 2 &&
      item.options.every(
        (option) =>
          isRecord(option) &&
          typeof option.key === 'string' &&
          typeof option.text === 'string'
      )
    );
  });
}

function isOptionAnalysis(value: unknown): value is McqOptionAnalysis {
  if (!isRecord(value)) return false;
  return (
    typeof value.key === 'string' &&
    (value.judgment === 'correct' ||
      value.judgment === 'incorrect' ||
      value.judgment === 'uncertain') &&
    typeof value.rationale === 'string' &&
    typeof value.evidence === 'string' &&
    (value.fit === 'fits' ||
      value.fit === 'does_not_fit' ||
      value.fit === 'uncertain') &&
    typeof value.fitEvidence === 'string'
  );
}

export function parseMcqReviewerFindings(value: unknown): McqReviewerFinding[] {
  if (!isRecord(value) || !Array.isArray(value.reviews)) return [];

  return value.reviews.filter((item): item is McqReviewerFinding => {
    if (!isRecord(item) || !Array.isArray(item.optionAnalyses)) return false;
    return (
      typeof item.exerciseId === 'string' &&
      typeof item.questionId === 'string' &&
      isStringArray(item.independentlyCorrectKeys) &&
      item.optionAnalyses.every(isOptionAnalysis) &&
      (item.clarity === 'clear' ||
        item.clarity === 'ambiguous' ||
        item.clarity === 'uncertain') &&
      typeof item.clarityEvidence === 'string' &&
      (item.languageQuality === 'acceptable' ||
        item.languageQuality === 'errors_found' ||
        item.languageQuality === 'uncertain') &&
      isStringArray(item.languageFindings) &&
      typeof item.languageEvidence === 'string' &&
      (item.cefrFit === 'appropriate' ||
        item.cefrFit === 'inappropriate' ||
        item.cefrFit === 'uncertain') &&
      typeof item.cefrEvidence === 'string' &&
      typeof item.sufficientEvidence === 'boolean' &&
      typeof item.evidenceSummary === 'string' &&
      typeof item.confidence === 'number' &&
      Number.isFinite(item.confidence)
    );
  });
}

export function isReviewableSingleAnswerMcq(exercise: ExerciseResult): boolean {
  if (!['mcq_3', 'mcq_4', 'true_false'].includes(exercise.format)) return false;
  const type = exercise.exerciseType.toLocaleLowerCase('en-US');
  return !(
    type.includes('pronunciation') ||
    type.includes('phát âm') ||
    type.includes('ngữ âm') ||
    type.includes('word stress') ||
    type.includes('trọng âm')
  );
}

export function getMcqReviewFingerprint(
  exercise: ExerciseResult,
  question: QuestionItem
): string {
  return JSON.stringify([
    exercise.exerciseType,
    exercise.format,
    exercise.cefrLevel,
    exercise.focus,
    exercise.instruction,
    exercise.readingPassage || '',
    exercise.audioScript || '',
    question.id,
    question.number,
    question.prompt,
    question.options?.map((option) => [option.key, option.text]) || [],
    question.options?.map((option) => option.id || '') || [],
    question.semanticCandidate
      ? {
          ...question.semanticCandidate,
          options: question.semanticCandidate.options.map((option) => ({
            ...option,
          })),
        }
      : null,
    question.semanticCandidate ? VERIFIED_DATASET_VERSION : '',
    question.correctAnswer,
    question.explanation,
  ]);
}

function pendingState(
  exercise: ExerciseResult,
  question: QuestionItem,
  message = 'Chưa có đủ kết quả kiểm định độc lập; cần giáo viên kiểm tra.'
): McqValidationState {
  return {
    status: 'REVIEW_REQUIRED',
    source: 'AI_REVIEWER',
    message,
    contentFingerprint: getMcqReviewFingerprint(exercise, question),
  };
}

export function getCurrentMcqValidation(
  exercise: ExerciseResult,
  question: QuestionItem
): McqValidationState | undefined {
  if (!isReviewableSingleAnswerMcq(exercise)) return undefined;
  if (
    question.mcqValidation?.contentFingerprint ===
    getMcqReviewFingerprint(exercise, question)
  ) {
    return question.mcqValidation;
  }
  return pendingState(
    exercise,
    question,
    'Nội dung đã thay đổi sau lần kiểm định trước; cần kiểm định lại.'
  );
}

export function collectMcqReviewerInputs(
  exercises: ExerciseResult[]
): McqReviewerInput[] {
  return exercises.flatMap((exercise) => {
    if (!isReviewableSingleAnswerMcq(exercise)) return [];
    return exercise.questions
      .filter(
        (question) =>
          question.options &&
          question.options.length > 0 &&
          question.mcqValidation?.contentFingerprint !==
            getMcqReviewFingerprint(exercise, question)
      )
      .map((question) => ({
        exerciseId: exercise.id,
        questionId: question.id,
        exerciseType: exercise.exerciseType,
        format: exercise.format,
        cefrLevel: exercise.cefrLevel,
        focus: exercise.focus,
        instruction: exercise.instruction,
        readingPassage: exercise.readingPassage,
        audioScript: exercise.audioScript,
        questionNumber: question.number,
        prompt: question.prompt,
        options: (question.options || []).map(({ key, text }) => ({ key, text })),
      }));
  });
}

function declaredAnswerKey(question: QuestionItem): string {
  const answer = question.correctAnswer.trim();
  const keyMatch = answer.match(/^([A-D])(?:[.)]\s*|\s+|$)/i);
  if (keyMatch) return keyMatch[1].toUpperCase();
  const normalizedAnswer = answer.replace(/[.)]$/, '').trim().toLocaleLowerCase('en-US');
  return (
    question.options?.find(
      (option) =>
        option.text.trim().toLocaleLowerCase('en-US') === normalizedAnswer
    )?.key.toUpperCase() || ''
  );
}

function findingIsComplete(
  question: QuestionItem,
  finding: McqReviewerFinding
): boolean {
  const expectedKeys = (question.options || []).map((option) =>
    option.key.toUpperCase()
  );
  const analysisKeys = finding.optionAnalyses.map((analysis) =>
    analysis.key.toUpperCase()
  );
  return (
    expectedKeys.length >= 2 &&
    expectedKeys.every((key) => OPTION_KEYS.includes(key)) &&
    new Set(expectedKeys).size === expectedKeys.length &&
    analysisKeys.length === expectedKeys.length &&
    new Set(analysisKeys).size === analysisKeys.length &&
    expectedKeys.every((key) => analysisKeys.includes(key)) &&
    finding.optionAnalyses.every(
      (analysis) =>
        analysis.rationale.trim() &&
        analysis.evidence.trim() &&
        analysis.fitEvidence.trim()
    ) &&
    finding.clarityEvidence.trim().length > 0 &&
    finding.languageEvidence.trim().length > 0 &&
    finding.cefrEvidence.trim().length > 0 &&
    finding.evidenceSummary.trim().length > 0 &&
    Number.isFinite(finding.confidence) &&
    finding.confidence >= 0 &&
    finding.confidence <= 1
  );
}

function evaluateFinding(
  exercise: ExerciseResult,
  question: QuestionItem,
  finding: McqReviewerFinding
): McqValidationState {
  const fingerprint = getMcqReviewFingerprint(exercise, question);
  const makeState = (
    status: McqValidationState['status'],
    message: string,
    findings: string[] = []
  ): McqValidationState => ({
    status,
    source: 'AI_REVIEWER',
    message,
    contentFingerprint: fingerprint,
    independentlyCorrectKeys: finding.independentlyCorrectKeys,
    optionAnalyses: finding.optionAnalyses,
    findings,
    reviewerFinding: finding,
  });

  if (!findingIsComplete(question, finding)) {
    return pendingState(
      exercise,
      question,
      'Kết quả reviewer thiếu phân tích hoặc bằng chứng cho một hay nhiều phương án.'
    );
  }

  const analysisCorrectKeys = finding.optionAnalyses
    .filter((analysis) => analysis.judgment === 'correct')
    .map((analysis) => analysis.key.toUpperCase())
    .sort();
  const independentlyCorrectKeys = [...finding.independentlyCorrectKeys]
    .map((key) => key.toUpperCase())
    .sort();
  if (
    analysisCorrectKeys.length !== independentlyCorrectKeys.length ||
    analysisCorrectKeys.some((key, index) => key !== independentlyCorrectKeys[index])
  ) {
    return pendingState(
      exercise,
      question,
      'Phân tích từng phương án mâu thuẫn với đáp án reviewer tự xác định.'
    );
  }

  if (
    finding.languageQuality === 'errors_found' ||
    finding.cefrFit === 'inappropriate' ||
    finding.optionAnalyses.some((analysis) => analysis.fit === 'does_not_fit') ||
    independentlyCorrectKeys.length !== 1
  ) {
    const reasons = [
      ...finding.languageFindings,
      finding.languageEvidence,
      finding.cefrFit === 'inappropriate' ? finding.cefrEvidence : '',
      finding.clarity === 'ambiguous' ? finding.clarityEvidence : '',
      ...finding.optionAnalyses
        .filter((analysis) => analysis.fit === 'does_not_fit')
        .map((analysis) => `${analysis.key}: ${analysis.fitEvidence}`),
      independentlyCorrectKeys.length === 0
        ? 'Reviewer không tìm thấy đáp án đúng.'
        : independentlyCorrectKeys.length > 1
          ? 'Reviewer xác định có nhiều hơn một đáp án đúng.'
          : '',
    ].filter(Boolean);
    return makeState(
      'REJECT',
      'Reviewer phát hiện lỗi nội dung hoặc câu hỏi không có duy nhất một đáp án đúng.',
      reasons
    );
  }

  if (
    finding.clarity !== 'clear' ||
    finding.languageQuality !== 'acceptable' ||
    finding.cefrFit !== 'appropriate' ||
    !finding.sufficientEvidence ||
    finding.confidence < CONFIDENCE_THRESHOLD ||
    finding.optionAnalyses.some(
      (analysis) =>
        analysis.judgment === 'uncertain' || analysis.fit === 'uncertain'
    )
  ) {
    return makeState(
      'REVIEW_REQUIRED',
      'Reviewer chưa có đủ căn cứ hoặc độ tin cậy để tự động chấp nhận câu hỏi.',
      [
        finding.clarityEvidence,
        finding.languageEvidence,
        finding.cefrEvidence,
        finding.evidenceSummary,
        ...finding.languageFindings,
      ].filter(Boolean)
    );
  }

  const declaredKey = declaredAnswerKey(question);
  if (
    independentlyCorrectKeys[0] !== declaredKey ||
    finding.independentlyCorrectKeys.length !== 1
  ) {
    return makeState(
      'REJECT',
      `Đáp án AI khai báo ${declaredKey || '(không hợp lệ)'} không khớp với đáp án reviewer xác định ${independentlyCorrectKeys[0]}.`,
      [`Bằng chứng reviewer: ${finding.evidenceSummary}`]
    );
  }

  return makeState(
    'PASS',
    'Reviewer độc lập xác nhận một đáp án; đã phân tích từng phương án, ngôn ngữ và mức CEFR. Đây không phải bảo đảm tuyệt đối.',
    [`Bằng chứng reviewer: ${finding.evidenceSummary}`]
  );
}

export function applyMcqReviewerFindings(
  exercises: ExerciseResult[],
  findings: McqReviewerFinding[]
): ExerciseResult[] {
  return exercises.map((exercise) => {
    if (!isReviewableSingleAnswerMcq(exercise)) return exercise;
    return {
      ...exercise,
      questions: exercise.questions.map((question) => {
        if (!question.options?.length) return question;
        const matchingFindings = findings.filter(
          (finding) =>
            finding.exerciseId === exercise.id &&
            finding.questionId === question.id
        );
        if (
          matchingFindings.length === 0 &&
          question.mcqValidation?.contentFingerprint ===
            getMcqReviewFingerprint(exercise, question)
        ) {
          return question;
        }
        const validation =
          matchingFindings.length === 1
            ? evaluateFinding(exercise, question, matchingFindings[0])
            : pendingState(
                exercise,
                question,
                matchingFindings.length === 0
                  ? 'Reviewer không trả về kết quả cho câu hỏi này; cần giáo viên kiểm tra.'
                  : 'Có nhiều kết quả reviewer trùng định danh; cần giáo viên kiểm tra.'
              );
        return { ...question, mcqValidation: validation };
      }),
    };
  });
}

export function invalidateMcqReviewerFindings(
  exercises: ExerciseResult[]
): ExerciseResult[] {
  return exercises.map((exercise) => {
    if (!isReviewableSingleAnswerMcq(exercise)) return exercise;
    return {
      ...exercise,
      questions: exercise.questions.map((question) => ({
        ...question,
        mcqValidation: pendingState(
          exercise,
          question,
          'Đề lấy từ cache; cần chạy lại kiểm định độc lập trước khi sử dụng.'
        ),
      })),
    };
  });
}

export function approveMcqReviewByTeacher(
  exercise: ExerciseResult,
  question: QuestionItem
): McqValidationState {
  return {
    status: 'PASS',
    source: 'TEACHER',
    message: 'Giáo viên xác nhận đã tự kiểm tra nội dung và đáp án.',
    contentFingerprint: getMcqReviewFingerprint(exercise, question),
  };
}

export function hasUnverifiedMcq(exercises: ExerciseResult[]): boolean {
  return exercises.some(
    (exercise) =>
      isReviewableSingleAnswerMcq(exercise) &&
      exercise.questions.some(
        (question) =>
          getCurrentMcqValidation(exercise, question)?.status !== 'PASS'
      )
  );
}
