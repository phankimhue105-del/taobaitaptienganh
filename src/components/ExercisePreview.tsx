import React, { useState } from 'react';
import {
  FileText,
  CheckCircle2,
  Sliders,
  Download,
  Copy,
  Printer,
  Headphones,
  BookOpen,
  Edit3,
  Check,
  ChevronDown,
  ChevronUp,
  Sparkles,
  HelpCircle,
  Eye,
  GraduationCap,
  Save,
  Bookmark,
  AlertTriangle,
  RotateCcw,
  Layers,
} from 'lucide-react';
import { ExerciseResult, QuestionItem } from '../types';
import {
  getExerciseExportBlockers,
  formatQualityMessage,
  validateAndFixMcqBalance,
} from '../utils/mcqQuality';
import {
  getCurrentMcqValidation,
  isReviewableSingleAnswerMcq,
} from '../utils/mcqReview';

/**
 * Chuẩn hóa các dạng đánh dấu gạch chân (<u>, >>word<<, >word<) thành HTML <u> an toàn
 * Loại bỏ ký tự >, >> bị dùng sai mục đích làm gạch chân
 */
function formatUnderlineHtml(str: string): string {
  if (!str) return '';
  return str
    .replace(/>>([^<>\n]+)<</g, '<u>$1</u>')
    .replace(/(?<!<)>([A-Za-z0-9_-]+)<(?!\/)/g, '<u>$1</u>')
    .replace(/&lt;u&gt;(.*?)&lt;\/u&gt;/gi, '<u>$1</u>');
}

export interface ExamVariantItem {
  id: string;
  variantNumber: number;
  title: string;
  exercises: ExerciseResult[];
  status?: 'ready' | 'error';
  errorMessage?: string;
}

interface ExercisePreviewProps {
  exercises: ExerciseResult[];
  onComplete: () => void;
  onOpenAdjustment: (exerciseId?: string, questionNumber?: number) => void;
  onUpdateQuestion: (
    exerciseId: string,
    questionId: string,
    updated: Partial<QuestionItem>
  ) => void | Promise<void>;
  onApproveMcqQuestion: (exerciseId: string, questionId: string) => void;
  onUpdateExercise?: (exerciseId: string, updated: Partial<ExerciseResult>) => void;
  onExportWord: () => void;
  /** Lưu mẫu cấu hình (0 AI calls) */
  onSaveTemplate?: () => void;
  /** Danh sách các đề khi tạo nhiều đề */
  examSets?: ExamVariantItem[];
  activeExamIndex?: number;
  onSelectExamIndex?: (index: number) => void;
  onRetryExam?: (variantNumber: number) => void;
}

export const ExercisePreview: React.FC<ExercisePreviewProps> = ({
  exercises,
  onComplete,
  onOpenAdjustment,
  onUpdateQuestion,
  onApproveMcqQuestion,
  onUpdateExercise,
  onExportWord,
  onSaveTemplate,
  examSets = [],
  activeExamIndex = 0,
  onSelectExamIndex,
  onRetryExam,
}) => {
  const [viewMode, setViewMode] = useState<'student' | 'teacher' | 'script' | 'matrix'>('teacher');
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState<QuestionItem | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [copiedNotification, setCopiedNotification] = useState(false);

  const startEditingQuestion = (question: QuestionItem) => {
    setEditingQuestionId(question.id);
    setEditingDraft({
      ...question,
      options: question.options?.map((option) => ({ ...option })),
    });
    setEditError(null);
  };

  const saveEditingQuestion = async (
    exercise: ExerciseResult,
    originalQuestion: QuestionItem
  ) => {
    if (!editingDraft) return;

    const promptChanged = editingDraft.prompt !== originalQuestion.prompt;
    const optionsChanged =
      JSON.stringify(editingDraft.options) !== JSON.stringify(originalQuestion.options);
    const semanticContentChanged =
      promptChanged ||
      optionsChanged ||
      editingDraft.correctAnswer !== originalQuestion.correctAnswer ||
      editingDraft.explanation !== originalQuestion.explanation;

    let refreshedCandidate = originalQuestion.semanticCandidate;
    if (promptChanged) {
      refreshedCandidate = undefined;
    } else if (optionsChanged && refreshedCandidate) {
      refreshedCandidate = {
        ...refreshedCandidate,
        options: refreshedCandidate.options.map((candidateOption) => {
          const draftOption = editingDraft.options?.find(
            (option) =>
              (candidateOption.optionId &&
                option.id === candidateOption.optionId) ||
              option.key === candidateOption.key
          );
          const originalOption = originalQuestion.options?.find(
            (option) =>
              (candidateOption.optionId &&
                option.id === candidateOption.optionId) ||
              option.key === candidateOption.key
          );
          if (!draftOption) return candidateOption;
          if (draftOption.text === originalOption?.text) {
            return { ...candidateOption, key: draftOption.key };
          }
          return {
            ...candidateOption,
            key: draftOption.key,
            word: draftOption.text.trim(),
          };
        }),
      };
    }

    const draftWithFreshSemanticState: QuestionItem = semanticContentChanged
      ? {
          ...editingDraft,
          semanticCandidate: refreshedCandidate,
          semanticValidation: undefined,
          mcqValidation: undefined,
        }
      : editingDraft;

    const candidateExercise: ExerciseResult = {
      ...exercise,
      questions: exercise.questions.map((question) =>
        question.id === originalQuestion.id ? draftWithFreshSemanticState : question
      ),
    };
    const validation = validateAndFixMcqBalance([candidateExercise], false);
    const validatedDraft = validation.exercises
      .flatMap((validatedExercise) => validatedExercise.questions)
      .find((question) => question.id === draftWithFreshSemanticState.id);

    if (!validatedDraft) {
      setEditError(
        formatQualityMessage(
          validation.errors,
          validation.rejectedQuestions.length
        )
      );
      return;
    }

    await onUpdateQuestion(exercise.id, originalQuestion.id, validatedDraft);
    setEditingQuestionId(null);
    setEditingDraft(null);
    setEditError(null);
  };

  const copyAsPlainText = () => {
    if (!canExportExam()) {
      alert('Không thể sao chép đề: có câu REJECT hoặc REVIEW_REQUIRED.');
      return;
    }
    let output = '';
    exercises.forEach((ex) => {
      output += `=====================================\n`;
      output += `${ex.title}\n`;
      output += `Level: ${ex.cefrLevel} | Bloom: ${ex.cognitiveLevel} | Focus: ${ex.focus}\n`;
      output += `Instruction: ${ex.instruction}\n\n`;

      if (ex.readingPassage) {
        output += `[READING PASSAGE]\n${ex.readingPassage}\n\n`;
      }
      if (ex.audioScript) {
        output += `[AUDIO SCRIPT]\n${ex.audioScript}\n\n`;
      }

      ex.questions.forEach((q) => {
        output += `${q.number}. ${q.prompt}\n`;
        if (q.options && q.options.length > 0) {
          q.options.forEach((opt) => {
            output += `   ${opt.key}. ${opt.text}\n`;
          });
        }
        if (viewMode === 'teacher') {
          output += `   >> Answer: ${q.correctAnswer}\n`;
          output += `   >> Explanation: ${q.explanation}\n`;
        }
        output += `\n`;
      });
    });

    navigator.clipboard.writeText(output);
    setCopiedNotification(true);
    setTimeout(() => setCopiedNotification(false), 2500);
  };

  const handlePrint = () => {
    if (!canExportExam()) {
      alert('Không thể in đề: có câu REJECT hoặc REVIEW_REQUIRED.');
      return;
    }
    window.print();
  };

  const exportBlockers = getExerciseExportBlockers(exercises);
  const canExportExam = () =>
    exercises.length > 0 &&
    exportBlockers.rejectedCount === 0 &&
    exportBlockers.reviewCount === 0;
  const canOpenWordExport = exercises.length > 0;

  return (
    <div className="space-y-6">
      {/* Selector danh sách đề khi tạo nhiều đề (1-5 đề) */}
      {examSets && examSets.length > 1 && (
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 rounded-2xl p-4 text-white shadow-lg flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <span className="text-xs font-bold text-blue-200 flex items-center space-x-1.5 uppercase tracking-wider">
              <Layers className="w-4 h-4 text-blue-400" />
              <span>Các biến thể đề ({examSets.length} đề):</span>
            </span>
            <div className="flex items-center space-x-1.5">
              {examSets.map((exam, idx) => {
                const isActive = idx === activeExamIndex;
                const totalQ = exam.exercises.reduce((s, e) => s + (e.questions?.length || 0), 0);
                return (
                  <button
                    key={exam.id || idx}
                    onClick={() => onSelectExamIndex && onSelectExamIndex(idx)}
                    className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                      isActive
                        ? 'bg-blue-500 text-white shadow-md shadow-blue-500/30 ring-2 ring-white/40'
                        : 'bg-white/10 text-slate-300 hover:bg-white/20 hover:text-white'
                    }`}
                  >
                    <span>{exam.title || `Đề ${idx + 1}`}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                        isActive ? 'bg-black/20 text-white' : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {totalQ} câu
                    </span>
                    {exam.status === 'error' && (
                      <span className="w-2 h-2 rounded-full bg-rose-400" title={exam.errorMessage || 'Lỗi'} />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="text-[11px] text-blue-200/80 italic">
            Mỗi đề có câu hỏi độc lập, cùng tuân thủ CEFR, Bloom &amp; cấu hình học liệu
          </div>
        </div>
      )}

      {/* Top View Mode Bar & Quick Actions */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        {/* View Mode Pills */}
        <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl">
          <button
            onClick={() => setViewMode('teacher')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              viewMode === 'teacher'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Bản giáo viên (Kèm Lời giải)</span>
          </button>
          <button
            onClick={() => setViewMode('student')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              viewMode === 'student'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Bản học sinh (Đề thi sạch)</span>
          </button>
          <button
            onClick={() => setViewMode('script')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              viewMode === 'script'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Headphones className="w-3.5 h-3.5 text-amber-600" />
            <span>Audio Script (Bài nghe)</span>
          </button>
          <button
            onClick={() => setViewMode('matrix')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              viewMode === 'matrix'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Bảng đáp án tổng hợp</span>
          </button>
        </div>

        {/* Action Controls */}
        <div className="flex items-center space-x-2">
          <button
            onClick={copyAsPlainText}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
            title="Sao chép toàn bộ văn bản đề thi"
          >
            {copiedNotification ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-600 font-semibold">Đã chép!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-500" />
                <span>Sao chép text</span>
              </>
            )}
          </button>

          <button
            onClick={handlePrint}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
            title="In đề thi"
          >
            <Printer className="w-3.5 h-3.5 text-slate-500" />
            <span>In ấn</span>
          </button>

          {/* Lưu mẫu cấu hình (0 AI calls) */}
          {onSaveTemplate && (
            <button
              onClick={onSaveTemplate}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition shadow-2xs"
              title="Lưu cấu hình bài tập thành mẫu để tái sử dụng (0 AI calls)"
            >
              <Bookmark className="w-3.5 h-3.5 text-indigo-600" />
              <span>Lưu mẫu</span>
            </button>
          )}

          <button
            onClick={() => onOpenAdjustment()}
            className="flex items-center space-x-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-300 transition shadow-2xs"
            title="Giữ nguyên khung dữ liệu và điều chỉnh tham số bằng AI"
          >
            <Sliders className="w-3.5 h-3.5 text-amber-700" />
            <span>AI Điều chỉnh</span>
          </button>

          <button
            onClick={onComplete}
            className="flex items-center space-x-2 px-5 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-md shadow-emerald-600/25 transition"
            title="Xác nhận hoàn tất và mở trích xuất Word .docx"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Hoàn tất & Xuất Word</span>
          </button>
        </div>
      </div>

      {/* Khi đề đang chọn chưa có câu hỏi (do lỗi tạo đề hoặc 503) */}
      {exercises.length === 0 && (
        <div className="bg-white rounded-3xl p-10 border border-slate-200/80 shadow-md max-w-4xl mx-auto text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-slate-800 text-sm">
            {examSets[activeExamIndex]?.title || 'Đề này'} chưa được tạo thành công
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            {examSets[activeExamIndex]?.errorMessage ||
              'Dịch vụ Google AI đang tạm thời quá tải (503 Service Unavailable). Toàn bộ các đề đã tạo thành công trước đó vẫn được lưu nguyên vẹn 100%.'}
          </p>
          {onRetryExam && (
            <button
              onClick={() => onRetryExam(examSets[activeExamIndex]?.variantNumber || activeExamIndex + 1)}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs inline-flex items-center space-x-1.5 shadow-sm transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Thử tạo lại riêng {examSets[activeExamIndex]?.title || 'đề này'}</span>
            </button>
          )}
        </div>
      )}

      {exercises.length > 0 &&
        examSets[activeExamIndex]?.status === 'error' && (
          <div className="max-w-4xl mx-auto rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900 flex flex-wrap items-center justify-between gap-3">
            <p>
              Đã lưu {exercises.length} dạng bài đã tạo.
              {' '}{examSets[activeExamIndex]?.errorMessage}
            </p>
            {onRetryExam && (
              <button
                onClick={() =>
                  onRetryExam(
                    examSets[activeExamIndex]?.variantNumber || activeExamIndex + 1
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold text-xs inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Tiếp tục dạng bài còn thiếu
              </button>
            )}
          </div>
        )}

      {/* Main Exercises Paper Sheet */}
      {exercises.length > 0 && (
      <div className="bg-white rounded-3xl p-6 sm:p-10 border border-slate-200/80 shadow-md max-w-4xl mx-auto space-y-8 font-sans print:shadow-none print:border-none print:p-0">
        {/* Mock Exam Header (for preview and print) */}
        <div className="border-b-2 border-slate-800 pb-5 mb-6">
          <div className="flex justify-between items-start text-xs text-slate-600 uppercase">
            <div>
              <p className="font-extrabold text-slate-900 text-sm">DEPARTMENT OF EDUCATION & TRAINING</p>
              <p>English Language Assessment</p>
              <p className="mt-1">Class: ____________ | Date: ____________</p>
            </div>
            <div className="text-right">
              <p className="font-extrabold text-blue-900 text-sm">ENGLISH PROGRESS EXAMINATION</p>
              <p>Time allowed: 45 minutes</p>
              <p className="mt-1">Student's Name: _______________________</p>
            </div>
          </div>
        </div>

        {/* Exercises Content */}
        {exercises.map((ex, exIndex) => (
          <div key={ex.id || exIndex} className="space-y-4">
            {/* Exercise Title & Meta */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-slate-200 gap-2">
              <div className="flex items-center space-x-2">
                <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-800 font-extrabold text-xs flex items-center justify-center">
                  {ex.order || exIndex + 1}
                </span>
                <h3 className="font-extrabold text-slate-900 text-base">
                  {ex.title || `Exercise ${ex.order || exIndex + 1}: ${ex.exerciseType}`}
                </h3>
              </div>

              <div className="flex items-center space-x-2">
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                  {ex.cefrLevel}
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                  Bloom: {ex.cognitiveLevel}
                </span>
                <button
                  onClick={() => onOpenAdjustment(ex.id)}
                  className="text-[11px] text-amber-700 hover:text-amber-900 hover:underline flex items-center space-x-1"
                >
                  <Sliders className="w-3 h-3" />
                  <span>Chỉnh bài này</span>
                </button>
              </div>
            </div>

            {/* Instruction */}
            <p className="text-xs sm:text-sm font-semibold text-slate-700 italic">
              Instruction: {ex.instruction}
            </p>

            {/* Reading Passage – nền trắng, không tô màu theme */}
            {ex.readingPassage && ex.readingPassage.trim() && (
              <div className="py-3 px-4 bg-white rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 leading-relaxed space-y-2">
                <span className="font-bold text-slate-800 block flex items-center space-x-1">
                  <BookOpen className="w-4 h-4 text-blue-600" />
                  <span>Reading Passage:</span>
                </span>
                <p className="whitespace-pre-line">{ex.readingPassage}</p>
              </div>
            )}

            {/* Audio Script (shown in script mode or teacher mode if listening) */}
            {(viewMode === 'script' || viewMode === 'teacher') &&
              ex.audioScript &&
              ex.audioScript.trim() && (
                <div className="p-4 bg-amber-50/70 rounded-2xl border-l-4 border-amber-500 text-xs sm:text-sm text-amber-950 leading-relaxed space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-900 flex items-center space-x-1.5">
                      <Headphones className="w-4 h-4 text-amber-600" />
                      <span>Audio Script (Lời dẫn nghe sư phạm & từ khóa):</span>
                    </span>
                    <span className="text-[11px] text-amber-700 bg-amber-100/70 px-2 py-0.5 rounded-md">
                      Dành cho Giáo viên & Kỹ năng Nghe
                    </span>
                  </div>
                  <p className="whitespace-pre-line italic font-serif leading-relaxed">
                    {ex.audioScript}
                  </p>
                </div>
              )}

            {/* Questions List */}
            <div className="space-y-4 pt-1">
              {ex.questions.map((q) => {
                const mcqValidation = isReviewableSingleAnswerMcq(ex)
                  ? getCurrentMcqValidation(ex, q)
                  : undefined;
                const answerVerified =
                  mcqValidation?.status === 'PASS' ||
                  q.semanticValidation?.status === 'passed';
                const isEditing = editingQuestionId === q.id;
                const draft = isEditing && editingDraft ? editingDraft : q;

                return (
                  <div
                    key={q.id || q.number}
                    className={`p-3.5 rounded-2xl transition border ${
                      isEditing
                        ? 'bg-blue-50/50 border-blue-300 shadow-xs'
                        : 'hover:bg-slate-50/70 border-transparent hover:border-slate-200'
                    } relative group`}
                  >
                    {isEditing ? (
                      /* Full Direct Inline Editor (0 AI calls - 0đ) */
                      <div className="space-y-3 animate-in fade-in duration-150">
                        <div className="flex items-center justify-between text-xs font-bold text-blue-900 border-b border-blue-200/80 pb-2">
                          <span className="flex items-center space-x-1.5">
                            <Edit3 className="w-4 h-4 text-blue-600" />
                            <span>Chỉnh sửa thủ công Câu {q.number} (Lưu trực tiếp • 0 token AI)</span>
                          </span>
                          <div className="flex items-center space-x-2">
                            <button
                              onClick={() => {
                                setEditingQuestionId(null);
                                setEditingDraft(null);
                                setEditError(null);
                              }}
                              className="text-[11px] text-slate-600 hover:text-slate-800 px-2 py-1 rounded-lg font-semibold transition"
                            >
                              Hủy
                            </button>
                            <button
                              onClick={() => saveEditingQuestion(ex, q)}
                              className="text-[11px] bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded-lg font-semibold transition shadow-xs"
                            >
                              Xong & Đóng
                            </button>
                          </div>
                        </div>

                        {/* Prompt Input */}
                        <div>
                          <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                            Nội dung câu hỏi (Prompt):
                          </label>
                          <textarea
                            rows={2}
                            value={draft.prompt}
                            onChange={(e) =>
                              setEditingDraft((current) =>
                                current ? { ...current, prompt: e.target.value } : current
                              )
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>

                        {/* Options if Multiple Choice */}
                        {draft.options && draft.options.length > 0 && (
                          <div className="space-y-1.5">
                            <label className="text-[11px] font-semibold text-slate-700 block">
                              Các phương án lựa chọn:
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {draft.options.map((opt) => (
                                <div key={opt.id || opt.key} className="flex items-center space-x-1.5">
                                  <span className="font-bold text-xs text-blue-800 w-5 text-right shrink-0">
                                    {opt.key}.
                                  </span>
                                  <input
                                    type="text"
                                    value={opt.text}
                                    onChange={(e) => {
                                      const updatedOpts = draft.options!.map((o) =>
                                        o.key === opt.key ? { ...o, text: e.target.value } : o
                                      );
                                      setEditingDraft((current) =>
                                        current ? { ...current, options: updatedOpts } : current
                                      );
                                    }}
                                    className="flex-1 px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Correct Answer & Bloom Tag */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                              Đáp án đúng:
                            </label>
                            <input
                              type="text"
                              value={draft.correctAnswer}
                              onChange={(e) =>
                                setEditingDraft((current) =>
                                  current ? { ...current, correctAnswer: e.target.value } : current
                                )
                              }
                              placeholder="VD: A. Phương án đúng"
                              className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white font-medium text-emerald-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                            />
                          </div>

                          <div>
                            <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                              Mức độ Bloom:
                            </label>
                            <input
                              type="text"
                              value={draft.cognitiveTag || ''}
                              onChange={(e) =>
                                setEditingDraft((current) =>
                                  current
                                    ? { ...current, cognitiveTag: e.target.value as any }
                                    : current
                                )
                              }
                              placeholder="Nhận biết / Thông hiểu / Vận dụng"
                              className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
                            />
                          </div>
                        </div>

                        {/* Explanation */}
                        <div>
                          <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                            Giải thích sư phạm:
                          </label>
                          <textarea
                            rows={2}
                            value={draft.explanation}
                            onChange={(e) =>
                              setEditingDraft((current) =>
                                current ? { ...current, explanation: e.target.value } : current
                              )
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>

                        {editError && (
                          <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-[11px] text-rose-700">
                            {editError}
                          </div>
                        )}
                      </div>
                    ) : (
                      /* Normal Display Mode */
                      <>
                        {/* Prompt – render HTML để hiển thị gạch chân <u> từ AI */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start space-x-2 text-xs sm:text-sm text-slate-900 font-medium">
                            <span className="font-bold text-blue-700 shrink-0">{q.number}.</span>
                            <span
                              dangerouslySetInnerHTML={{
                                __html: formatUnderlineHtml(q.prompt || ''),
                              }}
                            />
                          </div>
                          {mcqValidation && (
                            <span
                              className={`shrink-0 rounded px-2 py-1 text-[10px] font-bold ${
                                mcqValidation.status === 'PASS'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : mcqValidation.status === 'REJECT'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {mcqValidation.status}
                            </span>
                          )}

                          {/* Quick Edit Trigger */}
                          <div className="opacity-0 group-hover:opacity-100 transition flex items-center space-x-1">
                            <button
                              onClick={() => startEditingQuestion(q)}
                              className="px-2 py-0.8 rounded-lg text-slate-600 hover:text-blue-700 hover:bg-blue-50 text-[11px] font-semibold flex items-center space-x-1 border border-slate-200 bg-white shadow-2xs"
                              title="Chỉnh sửa câu hỏi, đáp án, giải thích trực tiếp (0 token AI)"
                            >
                              <Edit3 className="w-3 h-3 text-blue-600" />
                              <span>Sửa trực tiếp (0đ)</span>
                            </button>
                            <button
                              onClick={() => onOpenAdjustment(ex.id, q.number)}
                              className="px-2 py-0.8 rounded-lg text-slate-600 hover:text-amber-700 hover:bg-amber-50 text-[11px] font-semibold flex items-center space-x-1 border border-slate-200 bg-white shadow-2xs"
                              title="Yêu cầu AI viết lại hoặc nâng độ khó câu này"
                            >
                              <Sparkles className="w-3 h-3 text-amber-500" />
                              <span>AI chỉnh câu</span>
                            </button>
                          </div>
                        </div>

                        {/* Options if Multiple Choice */}
                        {q.options && q.options.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 mt-2.5 text-xs text-slate-700 pl-5">
                            {q.options.map((opt) => {
                              const isCorrect =
                                viewMode === 'teacher' &&
                                answerVerified &&
                                (q.correctAnswer.startsWith(opt.key) ||
                                  q.correctAnswer.includes(` ${opt.key}.`) ||
                                  q.correctAnswer === opt.key);

                              return (
                                <div
                                  key={opt.id || opt.key}
                                  className={`p-2 rounded-lg border transition ${
                                    isCorrect
                                      ? 'bg-emerald-50 border-emerald-300 font-bold text-emerald-800'
                                      : 'bg-white border-slate-200'
                                  }`}
                                >
                                  <span className="font-bold mr-1">{opt.key}.</span>
                                  <span
                                    dangerouslySetInnerHTML={{
                                      __html: formatUnderlineHtml(opt.text || ''),
                                    }}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Open Ended response line for student view */}
                        {(!q.options || q.options.length === 0) && viewMode === 'student' && (
                          <div className="mt-2 text-xs text-slate-400 italic pl-5">
                            Answer: __________________________________________________________________
                          </div>
                        )}

                        {/* Teacher Explanation & Correct Answer */}
                        {viewMode === 'teacher' && (
                          <div className="mt-2.5 p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200/80 text-xs space-y-1">
                            <div className="flex items-center space-x-2">
                              <span className="font-extrabold text-emerald-800">
                                {answerVerified
                                  ? `Đáp án đã kiểm định: ${q.correctAnswer}`
                                  : `Đáp án khai báo, chưa xác minh: ${q.correctAnswer}`}
                              </span>
                              {q.cognitiveTag && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                                  Bloom: {q.cognitiveTag}
                                </span>
                              )}
                            </div>
                            <p className="text-slate-700 text-[11px] leading-relaxed">
                              <strong className="text-slate-900">Giải thích:</strong>{' '}
                              <span
                                dangerouslySetInnerHTML={{
                                  __html: formatUnderlineHtml(q.explanation || ''),
                                }}
                              />
                            </p>
                            {q.semanticValidation && (
                              <p
                                className={`text-[11px] font-semibold ${
                                  q.semanticValidation.status === 'passed'
                                    ? 'text-emerald-800'
                                    : q.semanticValidation.status === 'manual_review'
                                      ? 'text-amber-800'
                                      : 'text-rose-700'
                                }`}
                              >
                                {q.semanticValidation.message}
                              </p>
                            )}
                            {mcqValidation && (
                              <div
                                className={`rounded-md border p-2 text-[11px] ${
                                  mcqValidation.status === 'PASS'
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                    : mcqValidation.status === 'REJECT'
                                      ? 'border-rose-200 bg-rose-50 text-rose-800'
                                      : 'border-amber-200 bg-amber-50 text-amber-900'
                                }`}
                              >
                                <strong>MCQ: {mcqValidation.status}</strong>
                                <p>{mcqValidation.message}</p>
                                {mcqValidation.reviewerFinding && (
                                  <div className="space-y-0.5">
                                    <p>
                                      Clarity: {mcqValidation.reviewerFinding.clarity}.{' '}
                                      {mcqValidation.reviewerFinding.clarityEvidence}
                                    </p>
                                    <p>
                                      English: {mcqValidation.reviewerFinding.languageQuality}.{' '}
                                      {mcqValidation.reviewerFinding.languageEvidence}
                                    </p>
                                    {mcqValidation.reviewerFinding.languageFindings.map(
                                      (finding) => <p key={finding}>{finding}</p>
                                    )}
                                    <p>
                                      CEFR: {mcqValidation.reviewerFinding.cefrFit}.{' '}
                                      {mcqValidation.reviewerFinding.cefrEvidence}
                                    </p>
                                    <p>
                                      Evidence summary: {mcqValidation.reviewerFinding.evidenceSummary}
                                    </p>
                                  </div>
                                )}
                                {mcqValidation.optionAnalyses?.map((analysis) => (
                                  <p key={analysis.key}>
                                    {analysis.key} — {analysis.judgment}: {analysis.rationale}
                                    {` Option fit: ${analysis.fit}. ${analysis.fitEvidence}`}
                                    {analysis.evidence ? ` Bằng chứng: ${analysis.evidence}` : ''}
                                  </p>
                                ))}
                                {mcqValidation.status !== 'PASS' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onApproveMcqQuestion(ex.id, q.id)
                                    }
                                    className="mt-1 rounded bg-white px-2 py-1 font-semibold text-slate-700 border border-current"
                                  >
                                    Giáo viên đã tự kiểm tra — xác nhận PASS
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {/* Matrix Answer Key Summary Table */}
        {(viewMode === 'matrix' || viewMode === 'teacher') && (
          <div className="pt-6 border-t-2 border-slate-200 space-y-4">
            <h4 className="font-extrabold text-slate-900 text-sm flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>BẢNG ĐÁP ÁN TỔNG HỢP (ANSWER KEY MATRIX)</span>
            </h4>

            {exercises.map((ex) => (
              <div key={ex.id} className="space-y-1.5">
                <span className="text-xs font-bold text-slate-700">
                  {ex.title}:
                </span>
                <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                  {ex.questions.map((q) => {
                    const validation = isReviewableSingleAnswerMcq(ex)
                      ? getCurrentMcqValidation(ex, q)
                      : undefined;
                    const answerVerified =
                      validation?.status === 'PASS' ||
                      q.semanticValidation?.status === 'passed';
                    return (
                      <div
                        key={q.number}
                        className="text-center p-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                      >
                        <span className="text-[10px] text-slate-500 block font-semibold">
                          C.{q.number}
                        </span>
                        <span
                          className={`font-bold block truncate ${
                            answerVerified ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {q.correctAnswer.split('.')[0] || q.correctAnswer}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Floating Bottom Action Bar */}
      <div className="sticky bottom-4 max-w-4xl mx-auto bg-slate-900/95 backdrop-blur-md text-white p-4 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3 shadow-2xl border border-slate-800">
        <div>
          <span className="text-xs font-semibold text-slate-300 block">
            Cơ chế phản hồi sư phạm:
          </span>
          <span className="text-[11px] text-slate-400">
            Chọn <strong>"Điều chỉnh"</strong> để đổi độ khó/dạng bài, hoặc <strong>"Hoàn tất"</strong> để tải file Word .docx chuẩn.
          </span>
        </div>

        <div className="flex items-center space-x-2">
          {onSaveTemplate && (
            <button
              onClick={onSaveTemplate}
              className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition border border-white/20"
              title="Lưu cấu hình bài tập thành mẫu (0 AI calls)"
            >
              <Bookmark className="w-3.5 h-3.5 text-indigo-300" />
              <span>Lưu mẫu</span>
            </button>
          )}
          <button
            onClick={() => onOpenAdjustment()}
            className="flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white transition shadow-md"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>AI Điều chỉnh</span>
          </button>
          <button
            onClick={() => {
              if (!canOpenWordExport) {
                alert('Chưa có câu hỏi để xuất file Word.');
                return;
              }
              onExportWord();
            }}
            disabled={!canOpenWordExport}
            title={
              canOpenWordExport
                ? 'Mở xuất Word; REVIEW_REQUIRED vẫn được xuất và câu REJECT sẽ bị loại'
                : 'Chưa có câu hỏi để xuất'
            }
            className={`flex items-center space-x-2 px-6 py-2 rounded-xl text-xs font-extrabold text-white transition shadow-lg ${
              canOpenWordExport
                ? 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 shadow-emerald-500/30'
                : 'bg-slate-400 cursor-not-allowed shadow-none'
            }`}
          >
            <Download className="w-4 h-4" />
            <span>Hoàn tất & Tải file Word (.docx)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
