import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { MaterialInputSection } from './components/MaterialInputSection';
import { ExerciseConfigMatrix } from './components/ExerciseConfigMatrix';
import { ExercisePreview, ExamVariantItem } from './components/ExercisePreview';
import { AdjustmentModal } from './components/AdjustmentModal';
import { ExportWordModal } from './components/ExportWordModal';
import { SavedTemplatesModal } from './components/SavedTemplatesModal';
import { SaveTemplateMiniModal } from './components/SaveTemplateMiniModal';
import {
  ExerciseParameter,
  ExerciseResult,
  ExtractedMaterial,
  McqReviewerFinding,
  QuestionItem,
  CefrLevel,
} from './types';
import { CheckCircle2, AlertCircle, AlertTriangle, Loader2, RotateCcw } from 'lucide-react';
import {
  extractExercisesPayload,
  fetchGenerateExercises,
  fetchMcqReviewerFindings,
} from './utils/apiClient';
import {
  computeStringHash,
  computeExerciseSignature,
  getCachedExercises,
  setCachedExercises,
  getSavedTemplates,
} from './utils/storage';
import {
  getExerciseExportBlockers,
  formatQualityMessage,
  mergeValidatedExerciseUpdate,
  validateAndFixMcqBalance,
} from './utils/mcqQuality';
import {
  applyMcqReviewerFindings,
  approveMcqReviewByTeacher,
  invalidateMcqReviewerFindings,
} from './utils/mcqReview';

export default function App() {
  const [activeStep, setActiveStep] = useState<number>(1);
  const [rawText, setRawText] = useState<string>('');
  const [extractedMaterial, setExtractedMaterial] = useState<ExtractedMaterial | null>(null);
  const [parameters, setParameters] = useState<ExerciseParameter[]>([]);
  const [exercises, setExercises] = useState<ExerciseResult[]>([]);

  // Quản lý nhiều đề (1-5 đề)
  const [examCount, setExamCount] = useState<number>(1);
  const [examSets, setExamSets] = useState<ExamVariantItem[]>([]);
  const [activeExamIndex, setActiveExamIndex] = useState<number>(0);
  const [generatingStatus, setGeneratingStatus] = useState<string | null>(null);

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generateError, setGenerateError] = useState<{
    message: string;
    isQuota?: boolean;
    is503?: boolean;
    model?: string;
  } | string | null>(null);

  // Modals state
  const [isAdjustmentModalOpen, setIsAdjustmentModalOpen] = useState(false);
  const [adjustmentTarget, setAdjustmentTarget] = useState<{
    exerciseId?: string;
    questionNumber?: number;
  }>({});
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  // Template modals
  const [isTemplatesModalOpen, setIsTemplatesModalOpen] = useState(false);
  const [isSaveTemplateModalOpen, setIsSaveTemplateModalOpen] = useState(false);
  const [templateCount, setTemplateCount] = useState<number>(0);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [qualityNotice, setQualityNotice] = useState<string | null>(null);

  useEffect(() => {
    setTemplateCount(getSavedTemplates().length);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const independentlyReviewExercises = async (
    rawExercises: unknown[],
    balance: boolean
  ) => {
    const structural = validateAndFixMcqBalance(rawExercises, balance);
    let findings: McqReviewerFinding[] = [];
    let reviewerError: string | undefined;
    try {
      findings = await fetchMcqReviewerFindings(structural.exercises);
    } catch (error) {
      reviewerError =
        error instanceof Error ? error.message : 'Không thể kết nối AI reviewer.';
      console.error('MCQ reviewer unavailable:', reviewerError);
    }

    const withFindings = applyMcqReviewerFindings(structural.exercises, findings);
    return {
      structural,
      result: validateAndFixMcqBalance(withFindings, false),
      reviewerError,
    };
  };

  const applyIndependentQualityGate = async (
    rawExercises: unknown[],
    variant: number,
    balance = true
  ): Promise<ExerciseResult[]> => {
    const { structural, result, reviewerError } =
      await independentlyReviewExercises(rawExercises, balance);
    const rejectedCount =
      structural.rejectedQuestions.length + result.rejectedQuestions.length;
    const reviewCount = result.reviewQuestions.length;

    if (rejectedCount > 0 || reviewCount > 0) {
      const message = formatQualityMessage(
        [...structural.errors, ...result.errors],
        rejectedCount
      );
      const reviewMessage =
        reviewCount > 0
          ? `${reviewCount} câu REVIEW_REQUIRED do thiếu dữ liệu xác minh hoặc còn mơ hồ; cần giáo viên kiểm tra.`
          : '';
      const reviewerMessage = reviewerError
        ? `AI reviewer lỗi: ${reviewerError}.`
        : '';
      setQualityNotice(
        [
          rejectedCount > 0 ? `Đề ${variant}: ${message}` : '',
          reviewMessage ? `Đề ${variant}: ${reviewMessage}` : '',
          reviewerMessage ? `Đề ${variant}: ${reviewerMessage}` : '',
        ]
          .filter(Boolean)
          .join(' ')
      );
    }

    return result.exercises;
  };

  const refreshTemplateCount = () => setTemplateCount(getSavedTemplates().length);

  const generateVariantExercises = async (
    variant: number,
    totalVariants: number,
    variantSignature: string,
    onProgress?: (formNumber: number, formTotal: number) => void
  ): Promise<ExerciseResult[]> => {
    let completedExercises = getCachedExercises(variantSignature) || [];
    if (completedExercises.length > parameters.length) {
      completedExercises = [];
    }

    const cachedExerciseIds = completedExercises.map((exercise) => exercise.id);
    let validatedCacheById = new Map<string, ExerciseResult>();
    if (completedExercises.length > 0) {
      const validatedCache = await applyIndependentQualityGate(completedExercises, variant, false);
      validatedCacheById = new Map(validatedCache.map((exercise) => [exercise.id, exercise]));
    }

    const hasRejectedQuestion = (exercise: ExerciseResult) =>
      exercise.questions.some(
        (question) =>
          question.mcqValidation?.status === 'REJECT' ||
          question.semanticValidation?.status === 'invalid'
      );

    const generateValidatedExercise = async (
      parameter: ExerciseParameter
    ): Promise<ExerciseResult> => {
      let lastError: Error | undefined;
      for (let attempt = 0; attempt < 2; attempt++) {
        const data = await fetchGenerateExercises({
          rawMaterial: rawText,
          extractedData: extractedMaterial,
          parameters: [parameter],
          examVariant: variant,
          totalExams: totalVariants,
        });
        const rawExercises = extractExercisesPayload(data);
        if (rawExercises.length !== 1) {
          throw new Error(
            `AI cần trả về đúng một dạng bài cho "${parameter.exerciseType}", nhưng nhận được ${rawExercises.length}.`
          );
        }

        const validated = await applyIndependentQualityGate(rawExercises, variant);
        const candidate = validated[0];
        if (
          candidate &&
          candidate.questions.length === parameter.questionCount &&
          !hasRejectedQuestion(candidate)
        ) {
          return candidate;
        }

        if (
          candidate &&
          attempt === 1 &&
          candidate.questions.length === parameter.questionCount
        ) {
          return candidate;
        }
        lastError = new Error(
          candidate
            ? `Dạng bài "${parameter.exerciseType}" còn câu REJECT hoặc thiếu câu sau khi tạo lại.`
            : `Dạng bài "${parameter.exerciseType}" không có câu nào đạt kiểm định cấu trúc.`
        );
      }

      throw lastError || new Error(`Không thể tạo dạng bài "${parameter.exerciseType}".`);
    };

    const validatedExercises: ExerciseResult[] = [];
    for (let index = 0; index < parameters.length; index++) {
      const parameter = parameters[index];
      onProgress?.(index + 1, parameters.length);
      const cached = validatedCacheById.get(cachedExerciseIds[index] || '');
      const cacheIsUsable =
        cached &&
        cached.questions.length === parameter.questionCount &&
        !hasRejectedQuestion(cached);
      const exercise = cacheIsUsable
        ? cached
        : await generateValidatedExercise(parameter);
      validatedExercises.push(exercise);
      setCachedExercises(variantSignature, validatedExercises);
    }

    return validatedExercises;
  };

  const handleResetAll = () => {
    if (confirm('Bạn có chắc chắn muốn làm mới và xóa dữ liệu hiện tại không?')) {
      setRawText('');
      setExtractedMaterial(null);
      setParameters([]);
      setExercises([]);
      setExamSets([]);
      setActiveExamIndex(0);
      setExamCount(1);
      setActiveStep(1);
      showToast('Đã làm mới dữ liệu.');
    }
  };

  const handleApplySuggestedFocus = (focus: string, cefr?: CefrLevel) => {
    if (parameters.length === 0) {
      setParameters([
        {
          id: `param-${Date.now()}`,
          order: 1,
          exerciseType: 'Multiple Choice',
          format: 'mcq_4',
          questionCount: 5,
          cognitiveLevel: 'Vận dụng',
          cefrLevel: cefr || 'B1',
          focus,
          customNotes: 'Đặt câu hỏi xoáy sâu vào chủ điểm này.',
        },
      ]);
    } else {
      setParameters((prev) =>
        prev.map((p, idx) =>
          idx === 0
            ? {
                ...p,
                focus,
                cefrLevel: cefr || p.cefrLevel,
              }
            : p
        )
      );
    }
    showToast(`Đã áp dụng chủ điểm: "${focus}" vào Bài tập 1`);
    setActiveStep(2);
  };

  /**
   * Tạo đề thi – hỗ trợ tạo từ 1 đến 5 đề độc lập
   */
  const handleGenerateExercises = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    setGenerateError(null);
    setGeneratingStatus(null);
    setQualityNotice(null);

    const materialSig = computeStringHash(
      `${rawText.trim()}__${extractedMaterial?.title || ''}__${extractedMaterial?.vocabulary?.length || 0}`
    );
    const exerciseSig = computeExerciseSignature(materialSig, parameters);

    const targetCount = Math.max(1, Math.min(5, examCount || 1));
    const newSets: ExamVariantItem[] = [];
    let firstFailedError: any = null;

    for (let variant = 1; variant <= targetCount; variant++) {
      setGeneratingStatus(
        targetCount > 1
          ? `Đang biên soạn Đề ${variant}/${targetCount}...`
          : 'Đang biên soạn đề thi...'
      );

      // Cache signature riêng cho từng đề
      const variantSig = `${exerciseSig}__var_${variant}_of_${targetCount}`;

      try {
        const validatedExercises = await generateVariantExercises(
          variant,
          targetCount,
          variantSig,
          (formNumber, formTotal) =>
            setGeneratingStatus(
              `Đề ${variant}/${targetCount}: đang tạo dạng bài ${formNumber}/${formTotal}...`
            )
        );
        setCachedExercises(variantSig, validatedExercises);

        newSets.push({
          id: `exam-${variant}`,
          variantNumber: variant,
          title: `Đề ${variant}`,
          exercises: validatedExercises,
          status: 'ready',
        });
      } catch (err: any) {
        console.error(`Lỗi tạo Đề ${variant}:`, err);
        // Lưu lỗi đầu tiên gặp phải, không ghi đè lỗi Đề 1 bằng lỗi Đề 2
        if (!firstFailedError) {
          firstFailedError = err;
        }
        const partialExercises = getCachedExercises(variantSig) || [];

        let varErr = err.message || `Lỗi khi gọi API tạo Đề ${variant}.`;
        if (
          varErr.includes('Unexpected end of JSON') ||
          varErr.includes('Failed to execute \'json\'')
        ) {
          varErr = 'Máy chủ phản hồi rỗng hoặc kết nối bị ngắt quãng (Timeout). Dữ liệu được bảo toàn.';
        }

        newSets.push({
          id: `exam-${variant}`,
          variantNumber: variant,
          title: `Đề ${variant}`,
          exercises: partialExercises,
          status: 'error',
          errorMessage: varErr,
        });

        // Nếu là lỗi Quota 429 hoặc daily exhausted, dừng tạo các đề tiếp theo để tránh spam
        const isQuota =
          err.status === 429 ||
          err.isDailyQuotaExhausted ||
          err.quotaType === 'daily' ||
          err.code === 'DAILY_QUOTA_EXHAUSTED' ||
          err.message?.includes('hạn mức') ||
          err.message?.includes('429');

        if (isQuota) {
          // Ghi nhận các đề còn lại vào danh sách chưa tạo
          for (let rem = variant + 1; rem <= targetCount; rem++) {
            newSets.push({
              id: `exam-${rem}`,
              variantNumber: rem,
              title: `Đề ${rem}`,
              exercises: [],
              status: 'error',
              errorMessage: 'Chưa tạo do đã hết hạn mức Gemini API ở lượt trước.',
            });
          }
          break;
        }
      }
    }

    setIsGenerating(false);
    setGeneratingStatus(null);

    const availableSets = newSets.filter((s) => s.exercises.length > 0);

    if (availableSets.length > 0) {
      setExamSets(newSets);
      const firstAvailableIdx = newSets.findIndex((s) => s.exercises.length > 0);
      const chosenIdx = firstAvailableIdx >= 0 ? firstAvailableIdx : 0;
      setActiveExamIndex(chosenIdx);
      setExercises(newSets[chosenIdx].exercises);
      setActiveStep(3);

      const completeSets = newSets.filter((s) => s.status === 'ready').length;
      if (completeSets === targetCount) {
        showToast(
          targetCount > 1
            ? `Đã biên soạn thành công toàn bộ ${targetCount} đề!`
            : 'Đã biên soạn xong đề thi!'
        );
      } else {
        showToast(`Đã tạo xong ${completeSets}/${targetCount} đề; nội dung tạo được đã được lưu để tiếp tục.`);
      }
    } else {
      // Không đề nào thành công
      const err = firstFailedError || new Error('Không thể tạo đề thi.');
      const status = err.status || 500;
      const isQuota =
        status === 429 ||
        err.isDailyQuotaExhausted ||
        err.quotaType === 'daily' ||
        err.code === 'DAILY_QUOTA_EXHAUSTED' ||
        err.message?.includes('hạn mức') ||
        err.message?.includes('429');

      const is503 =
        status === 503 ||
        err.code === 'SERVICE_UNAVAILABLE' ||
        err.message?.includes('503') ||
        err.message?.includes('quá tải') ||
        err.message?.includes('UNAVAILABLE');

      let friendlyMessage = err.message || 'Lỗi không xác định khi biên soạn.';
      if (
        friendlyMessage.includes('Unexpected end of JSON') ||
        friendlyMessage.includes('Failed to execute \'json\'')
      ) {
        friendlyMessage =
          'Máy chủ AI phản hồi rỗng hoặc kết nối bị ngắt quãng giữa chừng (Timeout). Toàn bộ cấu hình 8 tham số bài tập và học liệu của bạn vẫn được lưu nguyên vẹn 100%. Vui lòng bấm thử lại.';
      } else if (targetCount > 1 && newSets.length > 0 && newSets.every((s) => s.status === 'error')) {
        const errCauses = newSets.map((s) => `${s.title}: ${s.errorMessage || 'Lỗi không xác định'}`).join('; ');
        friendlyMessage = `Không thể tạo nội dung cho các đề đã chọn (${errCauses}). Toàn bộ cấu hình và học liệu của bạn được bảo toàn.`;
      }

      setGenerateError({
        message: friendlyMessage,
        isQuota: Boolean(isQuota),
        is503: Boolean(is503),
        model: err.model,
      });
    }
  };

  // ── Template handlers (0 AI calls) ────────────────────────────────────────

  /** Mở modal "Lưu mẫu" – chỉ khi đang ở bước 2 hoặc 3 và có parameters */
  const handleOpenSaveTemplate = () => {
    if (parameters.length === 0) {
      showToast('Chưa có cấu hình bài tập nào để lưu. Hãy thêm bài tập ở Bước 2.');
      return;
    }
    setIsSaveTemplateModalOpen(true);
  };

  /** Callback sau khi lưu mẫu thành công */
  const handleTemplateSaved = (templateName: string) => {
    refreshTemplateCount();
    showToast(`Đã lưu mẫu "${templateName}" vào thư viện (0đ)!`);
  };

  /** Áp dụng mẫu: điền parameters vào bước 2, không gọi AI */
  const handleUseTemplate = (freshParams: ExerciseParameter[]) => {
    setParameters(freshParams);
    setActiveStep(2);
    showToast(`Đã áp dụng mẫu vào Bước 2. Kiểm tra lại tham số và nhấn "Biên soạn đề" khi sẵn sàng.`);
  };

  // ── Exercise editing (độc lập cho từng đề) ──────────────────────────────────

  const handleRetrySingleExam = async (variantNumber: number) => {
    if (isGenerating) return;
    setIsGenerating(true);
    setGeneratingStatus(`Đang thử tạo lại Đề ${variantNumber}...`);
    setGenerateError(null);
    setQualityNotice(null);

    try {
      const materialSig = computeStringHash(
        `${rawText.trim()}__${extractedMaterial?.title || ''}__${extractedMaterial?.vocabulary?.length || 0}`
      );
      const exerciseSig = computeExerciseSignature(materialSig, parameters);
      const variantSig = `${exerciseSig}__var_${variantNumber}_of_${examSets.length}`;
      const validatedExercises = await generateVariantExercises(
        variantNumber,
        examSets.length,
        variantSig,
        (formNumber, formTotal) =>
          setGeneratingStatus(
            `Đề ${variantNumber}: đang tiếp tục dạng bài ${formNumber}/${formTotal}...`
          )
      );

      setExamSets((prev) =>
        prev.map((exam) =>
          exam.variantNumber === variantNumber
            ? {
                ...exam,
                exercises: validatedExercises,
                status: 'ready',
                errorMessage: undefined,
              }
            : exam
        )
      );

      const targetIdx = examSets.findIndex((e) => e.variantNumber === variantNumber);
      if (targetIdx === activeExamIndex) {
        setExercises(validatedExercises);
      }

      showToast(`Đã tạo thành công Đề ${variantNumber}!`);
    } catch (err: any) {
      const materialSig = computeStringHash(
        `${rawText.trim()}__${extractedMaterial?.title || ''}__${extractedMaterial?.vocabulary?.length || 0}`
      );
      const exerciseSig = computeExerciseSignature(materialSig, parameters);
      const variantSig = `${exerciseSig}__var_${variantNumber}_of_${examSets.length}`;
      const partialExercises = getCachedExercises(variantSig) || [];
      setExamSets((prev) =>
        prev.map((exam) =>
          exam.variantNumber === variantNumber
            ? {
                ...exam,
                exercises: partialExercises,
                status: 'error',
                errorMessage: err.message || 'Không thể tiếp tục tạo các dạng bài còn thiếu.',
              }
            : exam
        )
      );
      if (examSets[activeExamIndex]?.variantNumber === variantNumber) {
        setExercises(partialExercises);
      }
      const is503 = err.status === 503 || err.code === 'SERVICE_UNAVAILABLE';
      showToast(
        is503
          ? `Máy chủ AI vẫn đang quá tải (503). Dữ liệu được bảo toàn, vui lòng thử lại sau giây lát.`
          : `Không thể tạo Đề ${variantNumber}: ${err.message || 'Lỗi kết nối'}`
      );
    } finally {
      setIsGenerating(false);
      setGeneratingStatus(null);
    }
  };

  const handleSelectExamIndex = (idx: number) => {
    setActiveExamIndex(idx);
    if (examSets[idx]?.exercises) {
      setExercises(examSets[idx].exercises);
    }
  };

  const replaceCurrentExercise = (updatedExercise: ExerciseResult) => {
    if (examSets.length > 0) {
      setExamSets((prev) =>
        prev.map((exam, idx) =>
          idx === activeExamIndex
            ? {
                ...exam,
                exercises: exam.exercises.map((exercise) =>
                  exercise.id === updatedExercise.id
                    ? updatedExercise
                    : exercise
                ),
              }
            : exam
        )
      );
    }
    setExercises((prev) =>
      prev.map((exercise) =>
        exercise.id === updatedExercise.id ? updatedExercise : exercise
      )
    );
  };

  const reviewChangedExercise = async (
    exercise: ExerciseResult
  ): Promise<ExerciseResult | undefined> => {
    const invalidated = invalidateMcqReviewerFindings([exercise]);
    const structural = validateAndFixMcqBalance(invalidated, false);
    if (structural.exercises.length === 0) {
      showToast(formatQualityMessage(structural.errors, structural.rejectedQuestions.length));
      return undefined;
    }
    let findings: McqReviewerFinding[] = [];
    try {
      findings = await fetchMcqReviewerFindings(structural.exercises);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Không thể kết nối AI reviewer.';
      console.error('MCQ reviewer unavailable after edit:', message);
      setQualityNotice(
        `Chưa hoàn tất kiểm định độc lập sau khi sửa (${message}); MCQ vẫn REVIEW_REQUIRED.`
      );
    }
    return applyMcqReviewerFindings(structural.exercises, findings)[0];
  };

  const handleUpdateExercise = async (
    exerciseId: string,
    updated: Partial<ExerciseResult>
  ) => {
    const original = exercises.find((exercise) => exercise.id === exerciseId);
    if (!original) {
      showToast('Không tìm thấy bài tập cần cập nhật.');
      return;
    }
    const invalidated = invalidateMcqReviewerFindings([
      { ...original, ...updated },
    ]);
    const pending = validateAndFixMcqBalance(invalidated, false).exercises[0];
    if (!pending) {
      showToast('Thay đổi bài tập không đạt kiểm định cấu trúc.');
      return;
    }
    replaceCurrentExercise(pending);
    const changed = await reviewChangedExercise(pending);
    if (!changed) return;
    replaceCurrentExercise(changed);
    showToast('Đã lưu thay đổi; các câu MCQ chưa xác minh sẽ bị chặn xuất.');
  };

  const handleOpenAdjustment = (exerciseId?: string, questionNumber?: number) => {
    setAdjustmentTarget({ exerciseId, questionNumber });
    setIsAdjustmentModalOpen(true);
  };

  const handleExerciseUpdated = async (
    updatedExercise: ExerciseResult,
    summary: string
  ): Promise<boolean> => {
    const originalExercise = exercises.find((exercise) => exercise.id === updatedExercise.id);
    if (!originalExercise) {
      showToast('Không tìm thấy bài tập gốc để áp dụng thay đổi.');
      return false;
    }

    const reviewedExercise = await reviewChangedExercise(updatedExercise);
    if (!reviewedExercise) {
      showToast('Nội dung điều chỉnh không vượt qua kiểm định cấu trúc.');
      return false;
    }
    const updateResult = mergeValidatedExerciseUpdate(
      originalExercise,
      reviewedExercise
    );
    const rejectedUpdateCount = reviewedExercise.questions.filter(
      (question) => question.mcqValidation?.status === 'REJECT'
    ).length;
    if (updateResult.acceptedCount + updateResult.reviewCount === 0) {
      showToast('Câu hỏi điều chỉnh bị REJECT; nội dung gốc được giữ nguyên.');
      return false;
    }

    replaceCurrentExercise(updateResult.exercise);
    showToast(
      rejectedUpdateCount > 0
        ? `${rejectedUpdateCount} câu điều chỉnh bị REJECT; nội dung gốc được giữ nguyên cho các câu đó.`
        : updateResult.reviewCount > 0
          ? `Đã cập nhật; ${updateResult.reviewCount} câu cần giáo viên kiểm tra thủ công.`
          : `Đã cập nhật: ${summary}`
    );
    return true;
  };

  const handleUpdateQuestion = async (
    exerciseId: string,
    questionId: string,
    updated: Partial<QuestionItem>
  ) => {
    const original = exercises.find((exercise) => exercise.id === exerciseId);
    const question = original?.questions.find((item) => item.id === questionId);
    if (!original || !question) {
      showToast('Không tìm thấy câu hỏi cần cập nhật.');
      return;
    }
    const changedExercise: ExerciseResult = {
      ...original,
      questions: original.questions.map((item) =>
        item.id === questionId
          ? { ...item, ...updated, mcqValidation: undefined }
          : item
      ),
    };
    const invalidated = invalidateMcqReviewerFindings([changedExercise]);
    const pending = validateAndFixMcqBalance(invalidated, false).exercises[0];
    if (!pending) {
      showToast('Thay đổi câu hỏi không đạt kiểm định cấu trúc.');
      return;
    }
    replaceCurrentExercise(pending);
    const reviewed = await reviewChangedExercise(pending);
    if (!reviewed) return;
    replaceCurrentExercise(reviewed);
    showToast('Đã lưu và kiểm định lại nội dung câu hỏi.');
  };

  const handleTeacherMcqApproval = (
    exerciseId: string,
    questionId: string
  ) => {
    const exercise = currentDisplayExercises.find(
      (item) => item.id === exerciseId
    );
    const question = exercise?.questions.find(
      (item) => item.id === questionId
    );
    if (!exercise || !question) return;
    const confirmed = confirm(
      'Xác nhận rằng bạn đã tự kiểm tra câu hỏi, từng phương án, đáp án và mức CEFR. Đây là xác nhận của giáo viên, không phải kết quả AI.'
    );
    if (!confirmed) return;
    replaceCurrentExercise({
      ...exercise,
      questions: exercise.questions.map((item) =>
        item.id === questionId
          ? {
              ...item,
              mcqValidation: approveMcqReviewByTeacher(exercise, question),
            }
          : item
      ),
    });
  };

  // Đề hiện tại đang xem
  const currentDisplayExercises =
    examSets.length > 0 && examSets[activeExamIndex]?.exercises?.length > 0
      ? examSets[activeExamIndex].exercises
      : exercises;
  const handleOpenExport = () => {
    if (currentDisplayExercises.length === 0) {
      showToast('Chưa có câu hỏi để xuất file Word.');
      return;
    }

    const blockers = getExerciseExportBlockers(currentDisplayExercises);
    setIsExportModalOpen(true);
    if (blockers.rejectedCount > 0 || blockers.reviewCount > 0) {
      showToast(
        `${blockers.reviewCount} câu REVIEW_REQUIRED vẫn được xuất; ${blockers.rejectedCount} câu REJECT sẽ bị loại khỏi file.`
      );
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* Toast message */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-2xl shadow-xl flex items-center space-x-2 text-xs animate-in slide-in-from-top-2 duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Navigation */}
      <Navbar
        onReset={handleResetAll}
        activeStep={activeStep}
        setActiveStep={setActiveStep}
        hasExercises={exercises.length > 0 || examSets.some((e) => e.exercises?.length > 0)}
        onOpenTemplates={() => setIsTemplatesModalOpen(true)}
        templateCount={templateCount}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* Generating progress alert */}
        {isGenerating && generatingStatus && (
          <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-2xl text-xs text-blue-900 flex items-center space-x-3 shadow-xs animate-pulse">
            <Loader2 className="w-5 h-5 text-blue-600 animate-spin shrink-0" />
            <div className="font-semibold">{generatingStatus}</div>
          </div>
        )}

        {generateError && (
          typeof generateError === 'string' ? (
            <div className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 flex items-start space-x-2.5 shadow-xs">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Đã xảy ra lỗi khi tạo học liệu:</span>
                <span>{generateError}</span>
              </div>
            </div>
          ) : generateError.isQuota ? (
            <div className="mb-6 p-4 bg-amber-50/95 border border-amber-300 rounded-2xl text-xs text-amber-900 shadow-xs space-y-2 animate-in fade-in duration-200">
              <div className="flex items-center space-x-2 font-bold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Hạn mức Gemini API Free Tier (429 RESOURCE_EXHAUSTED)</span>
              </div>
              <p className="text-amber-800 leading-relaxed text-[11.5px]">
                {generateError.message}
              </p>
              <div className="pt-2 border-t border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between text-[11px] gap-2 font-medium">
                <span className="flex items-center space-x-1.5 text-emerald-800">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Cấu hình 8 tham số bài tập của bạn vẫn được lưu nguyên vẹn.</span>
                </span>
                <span className="text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md font-mono text-[10.5px]">
                  Model: {generateError.model || 'gemini-3.8-flash'}
                </span>
              </div>
            </div>
          ) : generateError.is503 ? (
            <div className="mb-6 p-4 bg-sky-50/95 border border-sky-300 rounded-2xl text-xs text-sky-950 shadow-xs space-y-2.5 animate-in fade-in duration-200">
              <div className="flex items-center space-x-2 font-bold text-sky-900">
                <AlertTriangle className="w-4 h-4 text-sky-600 shrink-0" />
                <span>Dịch vụ Google AI tạm thời quá tải (503 Service Unavailable)</span>
              </div>
              <p className="text-sky-800 leading-relaxed text-[11.5px]">
                {generateError.message}
              </p>
              <div className="pt-2 border-t border-sky-200 flex flex-col sm:flex-row items-start sm:items-center justify-between text-[11px] gap-2 font-medium">
                <span className="flex items-center space-x-1.5 text-emerald-800">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Toàn bộ 8 tham số bài tập và học liệu nguồn của bạn vẫn được lưu nguyên vẹn 100%.</span>
                </span>
                <button
                  onClick={handleGenerateExercises}
                  disabled={isGenerating}
                  className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center space-x-1.5 shadow-xs transition"
                  title="Nhấn để thử kết nối lại với máy chủ Google AI"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Bấm thử lại ngay</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 flex items-start space-x-2.5 shadow-xs">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Đã xảy ra lỗi khi tạo học liệu:</span>
                <span>{generateError.message}</span>
              </div>
            </div>
          )
        )}

        {qualityNotice && (
          <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 flex items-start space-x-2.5 shadow-xs">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block">Trạng thái kiểm định câu hỏi:</span>
              <span>{qualityNotice}</span>
            </div>
          </div>
        )}

        {/* Step 1: Nguồn học liệu */}
        {activeStep === 1 && (
          <MaterialInputSection
            rawText={rawText}
            setRawText={setRawText}
            extractedMaterial={extractedMaterial}
            setExtractedMaterial={setExtractedMaterial}
            onProceedToParams={() => setActiveStep(2)}
            onApplySuggestedFocus={handleApplySuggestedFocus}
          />
        )}

        {/* Step 2: Tham số kỹ thuật 8 trường & Chọn số lượng đề (1-5) */}
        {activeStep === 2 && (
          <ExerciseConfigMatrix
            parameters={parameters}
            setParameters={setParameters}
            onGenerate={handleGenerateExercises}
            isGenerating={isGenerating}
            onBackToInput={() => setActiveStep(1)}
            examCount={examCount}
            setExamCount={setExamCount}
          />
        )}

        {/* Step 3: Xem trước Sư phạm & Tinh chỉnh */}
        {activeStep === 3 && (
          <ExercisePreview
            exercises={currentDisplayExercises}
            onComplete={handleOpenExport}
            onOpenAdjustment={handleOpenAdjustment}
            onUpdateQuestion={handleUpdateQuestion}
            onApproveMcqQuestion={handleTeacherMcqApproval}
            onUpdateExercise={handleUpdateExercise}
            onExportWord={handleOpenExport}
            onSaveTemplate={handleOpenSaveTemplate}
            examSets={examSets}
            activeExamIndex={activeExamIndex}
            onSelectExamIndex={handleSelectExamIndex}
            onRetryExam={handleRetrySingleExam}
          />
        )}
      </main>

      {/* Saved Templates Modal */}
      <SavedTemplatesModal
        isOpen={isTemplatesModalOpen}
        onClose={() => {
          setIsTemplatesModalOpen(false);
          refreshTemplateCount();
        }}
        onUseTemplate={handleUseTemplate}
      />

      {/* Save Template Mini Modal */}
      <SaveTemplateMiniModal
        isOpen={isSaveTemplateModalOpen}
        onClose={() => setIsSaveTemplateModalOpen(false)}
        parameters={parameters}
        onSaved={handleTemplateSaved}
      />

      {/* Adjustment Modal */}
      <AdjustmentModal
        isOpen={isAdjustmentModalOpen}
        onClose={() => setIsAdjustmentModalOpen(false)}
        exercises={currentDisplayExercises}
        selectedExerciseId={adjustmentTarget.exerciseId}
        targetQuestionNumber={adjustmentTarget.questionNumber}
        rawMaterialText={rawText}
        onExerciseUpdated={handleExerciseUpdated}
      />

      {/* Export Word Modal */}
      <ExportWordModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        exercises={currentDisplayExercises}
        parameters={parameters}
        examTitle={examSets[activeExamIndex]?.title || 'Đề 1'}
      />

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200/80 py-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>© {new Date().getFullYear()} EduGenius • Thiết kế đề thi và học liệu tiếng Anh với AI · Tham chiếu CEFR &amp; Bloom</p>
          <div className="flex items-center space-x-4 text-slate-400">
            <span>Khung CEFR Pre-A1 - C2</span>
            <span>•</span>
            <span>Bloom's Revised Taxonomy</span>
            <span>•</span>
            <span>Microsoft Word .docx Export</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
