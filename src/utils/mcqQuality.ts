/**
 * mcqQuality.ts
 * Kiểm soát và cải thiện chất lượng câu hỏi trắc nghiệm – 0 AI calls, 100% TypeScript
 *
 * Chức năng:
 * 1. Parse key đáp án đúng từ chuỗi "A. text" hoặc "A"
 * 2. Kiểm tra 1 đáp án đúng duy nhất per câu
 * 3. Kiểm tra options không trùng key
 * 4. Cân bằng phân bổ A/B/C/D trong từng bài tập (nếu đủ số câu)
 * 5. Bảo toàn tính đúng đắn khi xáo trộn thứ tự options
 */

import { ExerciseResult, QuestionItem, ExerciseFormat } from '../types';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface QuestionIssue {
  exerciseId: string;
  exerciseTitle: string;
  questionNumber: number;
  issue: string;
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

function remapExplanationOptionReferences(
  explanation: string,
  keyMap: Map<string, string>
): string {
  const remapKey = (key: string) => keyMap.get(key.toUpperCase()) || key;

  return explanation.replace(
    /((?:option|choice|answer|phương án|đáp án)\s+)([A-D])\b|\b([A-D])(?=[.)]\s)/gi,
    (_match, label: string | undefined, labelledKey: string | undefined, standaloneKey: string | undefined) =>
      label
        ? `${label}${remapKey(labelledKey || '')}`
        : remapKey(standaloneKey || '')
  );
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
  if (!q.options || q.options.length !== numOptions) return q;

  const expectedKeys = ['A', 'B', 'C', 'D'].slice(0, numOptions);
  if (!expectedKeys.includes(targetKey)) return q;

  const oldCorrectKey = parseCorrectKey(q.correctAnswer);
  const correctOption = q.options.find(o => o.key === oldCorrectKey);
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
  const newKeyByOldKey = new Map(
    q.options.map(
      (option, index) =>
        [
          option.key.toUpperCase(),
          expectedKeys[
            index === targetIndex
              ? correctIndex
              : index === correctIndex
                ? targetIndex
                : index
          ],
        ] as const
    )
  );
  const semanticCandidate = q.semanticCandidate
    ? {
        ...q.semanticCandidate,
        options: q.semanticCandidate.options.map((option) => ({
          ...option,
          key: newKeyByOldKey.get(option.key.toUpperCase()) || option.key,
        })),
      }
    : q.semanticCandidate;

  const answerHasText = /^\s*[A-Da-d][.)]\s*/.test(q.correctAnswer);
  const newCorrectAnswer = answerHasText
    ? `${targetKey}. ${correctOption.text}`
    : targetKey;

  return {
    ...q,
    options: newOptions,
    correctAnswer: newCorrectAnswer,
    explanation: remapExplanationOptionReferences(q.explanation, newKeyByOldKey),
    semanticCandidate,
  };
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
    const currentKey = parseCorrectKey(q.correctAnswer);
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
    const key = parseCorrectKey(q.correctAnswer);
    if (key) dist[key] = (dist[key] ?? 0) + 1;
  }
  return dist;
}

// ─────────────────────────────────────────────────────────────────────────────
// Validation
// ─────────────────────────────────────────────────────────────────────────────

function validateExercise(ex: ExerciseResult, issues: QuestionIssue[]) {
  if (!isMCQFormat(ex.format)) return;

  const expectedOptionCount = ex.format === 'mcq_3' ? 3 : ex.format === 'mcq_4' ? 4 : 2;
  const expectedKeys = ['A', 'B', 'C', 'D'].slice(0, expectedOptionCount);

  for (const q of ex.questions) {
    if (!q.options || q.options.length === 0) {
      issues.push({
        exerciseId: ex.id,
        exerciseTitle: ex.title,
        questionNumber: q.number,
        issue: 'Câu hỏi trắc nghiệm không có phương án lựa chọn.',
      });
      continue;
    }

    if (q.options.length !== expectedOptionCount) {
      issues.push({
        exerciseId: ex.id,
        exerciseTitle: ex.title,
        questionNumber: q.number,
        issue: `Câu hỏi có ${q.options.length} phương án nhưng định dạng yêu cầu ${expectedOptionCount}.`,
      });
    }

    // 1. Kiểm tra key trùng lặp
    const keysSeen = new Set<string>();
    for (const opt of q.options) {
      if (keysSeen.has(opt.key)) {
        issues.push({
          exerciseId: ex.id,
          exerciseTitle: ex.title,
          questionNumber: q.number,
          issue: `Trùng key phương án "${opt.key}" – có thể gây nhầm lẫn khi chấm.`,
        });
      }
      keysSeen.add(opt.key);
    }

    const missingKeys = expectedKeys.filter(key => !keysSeen.has(key));
    if (missingKeys.length > 0) {
      issues.push({
        exerciseId: ex.id,
        exerciseTitle: ex.title,
        questionNumber: q.number,
        issue: `Thiếu key phương án: ${missingKeys.join(', ')}.`,
      });
    }

    // 2. Kiểm tra correctAnswer tồn tại trong options
    const correctKey = parseCorrectKey(q.correctAnswer);
    const validKeys = q.options.map(o => o.key);
    if (correctKey && !validKeys.includes(correctKey)) {
      issues.push({
        exerciseId: ex.id,
        exerciseTitle: ex.title,
        questionNumber: q.number,
        issue: `Đáp án đúng "${correctKey}" không khớp với các phương án (${validKeys.join(', ')}).`,
      });
    }

    const correctOption = q.options.find(o => o.key === correctKey);
    const answerTextMatch = q.correctAnswer.match(/^\s*[A-Da-d][.)]\s*(.+)$/);
    if (correctOption && answerTextMatch && answerTextMatch[1].trim() !== correctOption.text.trim()) {
      issues.push({
        exerciseId: ex.id,
        exerciseTitle: ex.title,
        questionNumber: q.number,
        issue: 'Nội dung đáp án đúng không khớp với phương án tương ứng.',
      });
    }

    // 3. Kiểm tra thiếu đáp án
    if (!q.correctAnswer || q.correctAnswer.trim() === '') {
      issues.push({
        exerciseId: ex.id,
        exerciseTitle: ex.title,
        questionNumber: q.number,
        issue: 'Câu hỏi không có đáp án đúng (correctAnswer rỗng).',
      });
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Main exported function
// ─────────────────────────────────────────────────────────────────────────────

export interface McqQualityResult {
  exercises: ExerciseResult[];
  report: QualityReport;
}

/**
 * Kiểm tra và tối ưu chất lượng câu hỏi trắc nghiệm.
 * Gọi sau khi AI trả về exercises, trước khi set state.
 * 0 AI calls – thuần TypeScript.
 *
 * @param exercises  Mảng bài tập từ AI
 * @param balance    true (mặc định) = tự động cân bằng phân bổ A/B/C/D
 */
export function validateAndFixMcqBalance(
  exercises: ExerciseResult[],
  balance: boolean = true
): McqQualityResult {
  const issues: QuestionIssue[] = [];
  const distributions: AnswerDistribution[] = [];
  let totalShuffled = 0;
  let totalFixed = 0;

  const processedExercises = exercises.map((ex) => {
    // 1. Balance (chỉ với Multiple Choice)
    let finalEx = ex;
    if (balance && isMultipleChoiceFormat(ex.format)) {
      const { exercise: balanced, shuffledCount } = balanceExercise(ex);
      finalEx = balanced;
      totalShuffled += shuffledCount;
    }

    // 2. Validate dữ liệu sau khi xử lý để đảm bảo key và đáp án vẫn khớp.
    validateExercise(finalEx, issues);

    // 3. Record distribution
    if (isMultipleChoiceFormat(ex.format)) {
      const dist = countDistribution(finalEx.questions);
      const numOptions = ex.format === 'mcq_3' ? 3 : ex.format === 'true_false' ? 2 : 4;
      distributions.push({
        exerciseId: ex.id,
        exerciseTitle: ex.title,
        distribution: dist,
        isBalanced: isDistributionBalanced(dist, numOptions),
        maxConsecutiveAnswers: getMaxConsecutiveAnswers(finalEx.questions),
      });
    }

    return finalEx;
  });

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
    exercises: processedExercises,
    report: {
      issues,
      distributions,
      shuffledCount: totalShuffled,
      fixedCount: totalFixed,
      summary,
    },
  };
}
