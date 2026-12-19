import assert from 'node:assert/strict';
import type {
  ExerciseResult,
  McqReviewerFinding,
  QuestionItem,
} from '../types';
import {
  assertExercisesExportable,
  mergeValidatedExerciseUpdate,
  validateAndFixMcqBalance,
} from '../utils/mcqQuality';
import {
  applyMcqReviewerFindings,
  collectMcqReviewerInputs,
  getCurrentMcqValidation,
  invalidateMcqReviewerFindings,
  isReviewableSingleAnswerMcq,
} from '../utils/mcqReview';

const optionTexts = ['went', 'gone', 'goes', 'going'];

function makeQuestion(
  overrides: Partial<QuestionItem> = {}
): QuestionItem {
  return {
    id: 'q1',
    number: 1,
    prompt: 'Choose the simple past form of “go”.',
    options: optionTexts.map((text, index) => ({
      key: String.fromCharCode(65 + index),
      text,
    })),
    correctAnswer: 'A. went',
    explanation: 'A test explanation.',
    ...overrides,
  };
}

function makeExercise(
  question = makeQuestion(),
  overrides: Partial<ExerciseResult> = {}
): ExerciseResult {
  return {
    id: 'ex1',
    order: 1,
    title: 'Grammar',
    exerciseType: 'Grammar',
    format: 'mcq_4',
    cefrLevel: 'A2',
    cognitiveLevel: 'Nhận biết',
    focus: 'Simple past',
    instruction: 'Choose one answer.',
    questions: [question],
    ...overrides,
  };
}

function makeFinding(
  exercise: ExerciseResult,
  question: QuestionItem,
  correctKeys: string[] = ['A'],
  overrides: Partial<McqReviewerFinding> = {}
): McqReviewerFinding {
  const optionAnalyses = (question.options || []).map((option) => ({
    key: option.key,
    judgment: correctKeys.includes(option.key)
      ? ('correct' as const)
      : ('incorrect' as const),
    rationale: `${option.text} was assessed independently.`,
    evidence: 'Assessment based on the question wording and option form.',
    fit: 'fits' as const,
    fitEvidence: 'The option belongs to the grammatical category requested.',
  }));
  return {
    exerciseId: exercise.id,
    questionId: question.id,
    independentlyCorrectKeys: correctKeys,
    optionAnalyses,
    clarity: 'clear',
    clarityEvidence: 'The task asks for one simple-past verb form.',
    languageQuality: 'acceptable',
    languageFindings: [],
    languageEvidence: 'No spelling or grammar defect was identified in the prompt.',
    cefrFit: 'appropriate',
    cefrEvidence: 'The language demand is within the stated level.',
    sufficientEvidence: true,
    evidenceSummary: 'The task and options support one independently identified answer.',
    confidence: 0.95,
    ...overrides,
  };
}

function review(
  exercise: ExerciseResult,
  finding: McqReviewerFinding
): QuestionItem {
  return applyMcqReviewerFindings([exercise], [finding])[0].questions[0];
}

const tests: Array<{ name: string; run: () => void }> = [
  {
    name: 'exactly one independently supported answer passes',
    run: () => {
      const exercise = makeExercise();
      const result = review(
        exercise,
        makeFinding(exercise, exercise.questions[0])
      );
      assert.equal(result.mcqValidation?.status, 'PASS');
    },
  },
  {
    name: 'no correct option is rejected',
    run: () => {
      const exercise = makeExercise();
      const result = review(
        exercise,
        makeFinding(exercise, exercise.questions[0], [])
      );
      assert.equal(result.mcqValidation?.status, 'REJECT');
    },
  },
  {
    name: 'two independently correct options are rejected',
    run: () => {
      const exercise = makeExercise();
      const result = review(
        exercise,
        makeFinding(exercise, exercise.questions[0], ['A', 'B'])
      );
      assert.equal(result.mcqValidation?.status, 'REJECT');
    },
  },
  {
    name: 'equivalent distractor meaning is rejected when both are correct',
    run: () => {
      const question = makeQuestion({
        prompt: 'Choose a synonym for “big”.',
        options: [
          { key: 'A', text: 'large' },
          { key: 'B', text: 'huge' },
          { key: 'C', text: 'tiny' },
          { key: 'D', text: 'blue' },
        ],
        correctAnswer: 'A. large',
      });
      const exercise = makeExercise(question);
      const result = review(
        exercise,
        makeFinding(exercise, question, ['A', 'B'])
      );
      assert.equal(result.mcqValidation?.status, 'REJECT');
    },
  },
  {
    name: 'wrong generator answer is rejected without rewriting it',
    run: () => {
      const question = makeQuestion({ correctAnswer: 'C. goes' });
      const exercise = makeExercise(question);
      const result = review(
        exercise,
        makeFinding(exercise, question, ['A'])
      );
      assert.equal(result.mcqValidation?.status, 'REJECT');
      assert.equal(result.correctAnswer, 'C. goes');
    },
  },
  {
    name: 'reviewer finding of a grammar error is rejected',
    run: () => {
      const question = makeQuestion({
        prompt: 'He go to school every day.',
      });
      const exercise = makeExercise(question);
      const result = review(
        exercise,
        makeFinding(exercise, question, ['A'], {
          languageQuality: 'errors_found',
          languageFindings: ['The subject and verb do not agree.'],
          languageEvidence: 'The subject is singular, but the verb form is uninflected.',
        })
      );
      assert.equal(result.mcqValidation?.status, 'REJECT');
    },
  },
  {
    name: 'reviewer finding of a spelling error is rejected',
    run: () => {
      const question = makeQuestion({
        prompt: 'She recieve the letter yesterday.',
      });
      const exercise = makeExercise(question);
      const result = review(
        exercise,
        makeFinding(exercise, question, ['A'], {
          languageQuality: 'errors_found',
          languageFindings: ['“recieve” is misspelled.'],
          languageEvidence: 'The standard spelling places i before e in this word.',
        })
      );
      assert.equal(result.mcqValidation?.status, 'REJECT');
    },
  },
  {
    name: 'ambiguous question is rejected',
    run: () => {
      const exercise = makeExercise(
        makeQuestion({ prompt: 'Choose the best answer.' })
      );
      const result = review(
        exercise,
        makeFinding(exercise, exercise.questions[0], ['A'], {
          clarity: 'ambiguous',
          clarityEvidence: 'The prompt does not specify the criterion.',
        })
      );
      assert.equal(result.mcqValidation?.status, 'REJECT');
    },
  },
  {
    name: 'reviewer and generator disagreement is rejected',
    run: () => {
      const exercise = makeExercise();
      const result = review(
        exercise,
        makeFinding(exercise, exercise.questions[0], ['B'])
      );
      assert.equal(result.mcqValidation?.status, 'REJECT');
      assert.match(result.mcqValidation?.message || '', /không khớp/);
    },
  },
  {
    name: 'insufficient evidence requires teacher review',
    run: () => {
      const exercise = makeExercise();
      const result = review(
        exercise,
        makeFinding(exercise, exercise.questions[0], ['A'], {
          sufficientEvidence: false,
          evidenceSummary: 'The required reference material is not available.',
        })
      );
      assert.equal(result.mcqValidation?.status, 'REVIEW_REQUIRED');
    },
  },
  {
    name: 'missing reviewer result requires teacher review',
    run: () => {
      const exercise = makeExercise();
      const result = applyMcqReviewerFindings([exercise], [])[0];
      assert.equal(
        result.questions[0].mcqValidation?.status,
        'REVIEW_REQUIRED'
      );
    },
  },
  {
    name: 'editing prompt, options, or declared answer invalidates an earlier pass',
    run: () => {
      const exercise = makeExercise();
      const passedQuestion = review(
        exercise,
        makeFinding(exercise, exercise.questions[0])
      );
      const changedQuestions = [
        {
          ...passedQuestion,
          prompt: 'Choose the present perfect form of “go”.',
        },
        {
          ...passedQuestion,
          options: (passedQuestion.options || []).map((option) =>
            option.key === 'A' ? { ...option, text: 'ran' } : option
          ),
        },
        { ...passedQuestion, correctAnswer: 'B. gone' },
      ];

      for (const question of changedQuestions) {
        const changedExercise = makeExercise(question);
        assert.equal(
          getCurrentMcqValidation(
            changedExercise,
            changedExercise.questions[0]
          )?.status,
          'REVIEW_REQUIRED'
        );
      }
    },
  },
  {
    name: 'cache loading clears old reviewer passes',
    run: () => {
      const exercise = makeExercise();
      const passed = review(
        exercise,
        makeFinding(exercise, exercise.questions[0])
      );
      const cached = invalidateMcqReviewerFindings([
        makeExercise(passed),
      ])[0];
      assert.equal(
        cached.questions[0].mcqValidation?.status,
        'REVIEW_REQUIRED'
      );
    },
  },
  {
    name: 'AI-adjusted content cannot inherit the original pass',
    run: () => {
      const original = makeExercise();
      const passed = review(
        original,
        makeFinding(original, original.questions[0])
      );
      const adjusted = makeExercise({
        ...passed,
        prompt: 'Choose the past participle of “go”.',
      });
      const merged = mergeValidatedExerciseUpdate(
        makeExercise(passed),
        adjusted
      );
      assert.equal(
        merged.exercise.questions[0].mcqValidation?.status,
        'REVIEW_REQUIRED'
      );
    },
  },
  {
    name: 'REVIEW_REQUIRED questions are blocked from export',
    run: () => {
      const exercise = makeExercise();
      const pending = validateAndFixMcqBalance([exercise], false)
        .exercises[0];
      assert.ok(pending);
      assert.throws(
        () => assertExercisesExportable([pending]),
        /REVIEW_REQUIRED/
      );
    },
  },
  {
    name: 'open-ended Writing and Reading are outside MCQ review scope',
    run: () => {
      for (const type of ['Writing', 'Reading Comprehension']) {
        const exercise = makeExercise(
          makeQuestion({ options: undefined, correctAnswer: 'A short response.' }),
          { exerciseType: type, format: 'open_ended' }
        );
        assert.equal(isReviewableSingleAnswerMcq(exercise), false);
        const result = validateAndFixMcqBalance([exercise], false);
        assert.equal(result.acceptedQuestions.length, 1);
        assert.equal(result.reviewQuestions.length, 0);
      }
    },
  },
  {
    name: 'reviewer request omits generator answer and explanation',
    run: () => {
      const exercise = makeExercise();
      const [input] = collectMcqReviewerInputs([exercise]);
      assert.ok(input);
      assert.equal('correctAnswer' in input, false);
      assert.equal('explanation' in input, false);
    },
  },
  {
    name: 'unchanged reviewer results are reused without another request',
    run: () => {
      const exercise = makeExercise();
      const question = review(
        exercise,
        makeFinding(exercise, exercise.questions[0])
      );
      assert.equal(
        collectMcqReviewerInputs([makeExercise(question)]).length,
        0
      );
    },
  },
  {
    name: 'ambiguous reviewer finding stays REVIEW_REQUIRED',
    run: () => {
      const question = makeQuestion({ prompt: 'Choose the best answer.' });
      const exercise = makeExercise(question);
      const result = review(
        exercise,
        makeFinding(exercise, question, ['A'], {
          clarity: 'ambiguous',
          clarityEvidence: 'The prompt does not specify the criterion.',
        })
      );
      assert.equal(result.mcqValidation?.status, 'REVIEW_REQUIRED');
    },
  },
];

let passed = 0;
for (const test of tests) {
  test.run();
  passed++;
  console.log(`PASS: ${test.name}`);
}
console.log(`\nMCQ reviewer tests: ${passed}/${tests.length} passed.`);
