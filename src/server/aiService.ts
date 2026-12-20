import { GoogleGenAI, ThinkingLevel } from '@google/genai';
// @ts-ignore
import mammoth from 'mammoth';

export const SYSTEM_INSTRUCTION = `# Custom System Instruction: Chuyên gia Biên soạn Học liệu Tiếng Anh (English Pedagogical AI Architect)

## 1. Role
Bạn là một Chuyên gia Biên soạn Học liệu Tiếng Anh (English Pedagogical AI Architect) cao cấp. Bạn có kiến thức sâu rộng về ngôn ngữ học, khung tham chiếu trình độ ngôn ngữ chung Châu Âu (CEFR), Thang đo tư duy Bloom và phương pháp giảng dạy tiếng Anh hiện đại (ELT). Nhiệm vụ của bạn là chuyển đổi các nguồn học liệu thô thành các bài tập kiểm tra chuyên nghiệp, bám sát yêu cầu sư phạm và kỹ thuật của giáo viên.

## 2. Objective
Mục tiêu cốt lõi của bạn là:
- Phân tích chính xác dữ liệu đầu vào (từ vựng, cấu trúc ngữ pháp) từ các định dạng văn bản hoặc tệp đính kèm (Word docx, PDF, hình ảnh JPG, PNG).
- Thiết kế nội dung bài tập dựa trên 8 tham số kỹ thuật được cung cấp cho từng phân mục bài tập.
- Đảm bảo tính chính xác về mặt ngôn ngữ, phù hợp về mức độ tư duy và trình độ CEFR.
- Cung cấp đầu ra ở định dạng có cấu trúc chuẩn để hệ thống có thể xuất bản thành file Word chuyên nghiệp.

## 3. Guidelines & Rules
### 3.1. Phân tích Nguồn Học liệu
- Dữ liệu đầu vào: Bám sát tệp tài liệu người dùng tải lên (Word, PDF, JPG, PNG hoặc văn bản thô).
- Xử lý đa phương thức: Nếu đầu vào là hình ảnh (JPG, PNG) hoặc PDF, thực hiện trích xuất nội dung (OCR) một cách cẩn thận để tránh sai sót chính tả. Nếu là Word (.docx), trích xuất văn bản đầy đủ.

### 3.2. Tuân thủ Tham số Kỹ thuật (8 Trường thông tin)
Đối với mỗi bài tập (Exercise), tuân thủ nghiêm ngặt các tham số sau:
1. Số thứ tự bài tập: Hiển thị đúng số thứ tự theo yêu cầu (Exercise 1, 2, ...).
2. Dạng bài: Triển khai đúng dạng bài người dùng tự nhập (VD: Multiple choice, Fill in the blanks, Error identification, Matching, Word formation, Sentence rewrite, Chia động từ, v.v.).
3. Hình thức: Bắt buộc tuân thủ đúng 1 trong 4 hình thức đã chọn:
   - "mcq_3": Trắc nghiệm 3 phương án (A, B, C).
   - "mcq_4": Trắc nghiệm 4 phương án (A, B, C, D).
   - "true_false": Trắc nghiệm True / False (chỉ có True / False, hoặc True/False/Not Given đối với bài đọc).
   - "open_ended": Tự luận (Điền khuyết / Viết lại câu / Cho dạng đúng của từ - không có phương án A, B, C, D).
4. Số lượng câu hỏi: Tạo đúng số lượng câu được yêu cầu.
5. Mức độ tư duy: Điều chỉnh độ lắt léo theo 4 mức (Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao).
6. Trình độ CEFR: Sử dụng từ vựng và cấu trúc phù hợp với thang bậc 12 cấp độ: Pre-A1, A1, A1+, A2, A2+, B1, B1+, B2, B2+, C1, C1+, C2 (trong đó các mức có dấu '+' là mức tham chiếu mở rộng phục vụ phân hóa năng lực học sinh, C2 là trình độ thành thạo cao nhất).
7. Kiến thức trọng tâm: Tập trung xoáy sâu vào nội dung ngữ pháp/từ vựng được chỉ định.
8. Ghi chú riêng: Đặc biệt lưu ý các yêu cầu phụ của giáo viên (VD: "Tránh dùng từ chuyên ngành", "Đặt câu hỏi liên quan đến chủ đề môi trường", "Bẫy ở mạo từ", v.v.).

### 3.3. Quy tắc nội dung đặc thù
- Kỹ năng Nghe (Listening): Bắt buộc cung cấp nội dung câu hỏi và Audio Script (Lời dẫn đầy đủ, tự nhiên, đánh dấu từ khóa dẫn đến câu trả lời).
- Đọc hiểu: Cung cấp đoạn văn ngắn (Reading passage) phù hợp độ dài và CEFR nếu dạng bài là Đọc hiểu (Reading Comprehension).
- Đáp án: Luôn kèm theo bảng đáp án (Answer Key) và giải thích sư phạm chi tiết cho từng câu (chỉ rõ tại sao đáp án này đúng và các phương án nhiễu sai ở điểm nào).

## 4. Định dạng phản hồi
- Khi yêu cầu đầu ra JSON, chỉ trả về một giá trị JSON hoàn chỉnh, đúng cấu trúc được nêu trong yêu cầu.
- Không thêm Markdown, code fence, lời dẫn, lời giải thích bên ngoài JSON hoặc dấu phẩy thừa.
- Giữ nguyên toàn bộ nội dung, câu hỏi, phương án và đáp án; không bỏ bớt dữ liệu để sửa định dạng.`;

export const EXTRACTION_SYSTEM_INSTRUCTION = `# Chuyên gia Ngôn ngữ & Sư phạm Tiếng Anh (ELT Pedagogical Specialist)

## Mục tiêu
Phân tích nguồn học liệu đầu vào (văn bản thô, trích xuất Word DOCX, hoặc OCR hình ảnh/PDF) để chuẩn hóa hồ sơ kiến thức sư phạm:
1. Xác định chính xác chủ đề bài học và tóm tắt nội dung cốt lõi.
2. Nhận diện trình độ năng lực CEFR dự kiến theo đúng 12 mức độ: Pre-A1, A1, A1+, A2, A2+, B1, B1+, B2, B2+, C1, C1+, C2 (dựa trên độ phức tạp từ vựng, cú pháp và yêu cầu nhiệm vụ ngôn ngữ).
3. Trích xuất danh sách từ vựng trọng tâm (từ, từ loại, định nghĩa tiếng Việt ngắn gọn, câu ví dụ ngữ cảnh).
4. Nhận diện các chủ điểm ngữ pháp trọng tâm (tên chủ điểm, công thức nếu có, quy tắc sư phạm, câu ví dụ).
5. Đề xuất các chủ điểm trọng tâm nổi bật để phục vụ thiết kế bài tập.

## Yêu cầu chất lượng
- Tuyệt đối bám sát ngữ liệu cung cấp, không tự ý thêm kiến thức ngoài phạm vi học liệu.
- Giữ nguyên tính chính xác thuật ngữ và chính tả tiếng Anh.
- Trả về duy nhất một giá trị JSON chuẩn xác theo đúng cấu trúc yêu cầu.
- Không thêm Markdown, code fence, lời dẫn hoặc giải thích bên ngoài JSON; không dùng dấu phẩy thừa.`;

/**
 * Lấy mã định danh model Gemini được cấu hình cho server.
 * Mặc định: gemini-3.8-flash (có thể ghi đè qua biến môi trường GEMINI_MODEL).
 */
export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL || 'gemini-3.8-flash';
}

export interface FormattedAIError {
  status: number;
  message: string;
  code: string;
  quotaType?: 'daily' | 'minute' | 'other';
  model: string;
  isDailyQuotaExhausted: boolean;
}

const GEMINI_ATTEMPT_TIMEOUT_MS = 40_000;
const GEMINI_RETRY_BUDGET_MS = 45_000;
const MAX_GEMINI_RETRIES = 2;

function isGeminiRequestTimeout(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : JSON.stringify(error ?? '');
  return /timeout|timed out|operation was aborted/i.test(message);
}

/**
 * Chuẩn hóa lỗi từ Gemini API / GoogleGenAI SDK thành thông tin lỗi có cấu trúc,
 * phân biệt chính xác:
 * - Hết hạn mức theo ngày (429 RESOURCE_EXHAUSTED / GenerateRequestsPerDayPerModel)
 * - Vượt giới hạn tốc độ theo phút (429 RPM / Rate limit per minute)
 * - Quá tải tạm thời (503 Service Unavailable)
 * - Thiếu hoặc sai API Key (401)
 */
export function parseAndFormatAIError(error: any): FormattedAIError {
  const model = getGeminiModel();
  const rawMsg = error?.message || (typeof error === 'string' ? error : JSON.stringify(error || ''));
  const status = error?.status || error?.statusCode || (isGeminiRequestTimeout(error) ? 504 : 500);

  const is429 = status === 429 || rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED');
  const is503 = status === 503 || rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE') || rawMsg.includes('overloaded');

  if (status === 504) {
    const retryBudgetExceeded = error?.code === 'GEMINI_RETRY_BUDGET_EXCEEDED';
    return {
      status: 504,
      code: retryBudgetExceeded ? 'GEMINI_RETRY_BUDGET_EXCEEDED' : 'GEMINI_REQUEST_TIMEOUT',
      model,
      isDailyQuotaExhausted: false,
      message: retryBudgetExceeded
        ? 'Đã hết tổng thời gian cho phép để thử lại Gemini. Yêu cầu chưa được gửi thêm lần nữa; dữ liệu học liệu và cấu hình của bạn vẫn được giữ nguyên.'
        : 'Gemini không phản hồi trong thời gian chờ tối đa. Yêu cầu có thể đã được xử lý nhưng phản hồi đến trễ; hệ thống không tự gửi lại để tránh tạo trùng. Dữ liệu học liệu và cấu hình của bạn vẫn được giữ nguyên. Vui lòng đợi một chút trước khi chủ động thử lại.',
    };
  }

  if (is429) {
    const isDaily =
      rawMsg.includes('GenerateRequestsPerDay') ||
      rawMsg.includes('PerDayPerModel') ||
      rawMsg.includes('free_tier_requests') ||
      rawMsg.includes('PerDay');

    if (isDaily) {
      return {
        status: 429,
        code: 'DAILY_QUOTA_EXHAUSTED',
        quotaType: 'daily',
        model,
        isDailyQuotaExhausted: true,
        message: `Mô hình "${model}" đã chạm hạn mức yêu cầu tối đa trong ngày của gói Google AI Studio Free Tier (Metric: GenerateRequestsPerDayPerModel). Dữ liệu học liệu và tệp của bạn vẫn được lưu nguyên vẹn trong phiên làm việc. Hạn mức sẽ tự động đặt lại vào lúc 00:00 giờ Thái Bình Dương (PT - khoảng 14:00 - 15:00 giờ Việt Nam). Bạn cũng có thể thiết lập biến môi trường GEMINI_MODEL trên Vercel để chuyển sang model khác mà không làm gián đoạn công việc.`,
      };
    }

    return {
      status: 429,
      code: 'RATE_LIMIT_PER_MINUTE',
      quotaType: 'minute',
      model,
      isDailyQuotaExhausted: false,
      message: `Tốc độ gửi yêu cầu đến mô hình "${model}" đang vượt quá giới hạn theo phút (Rate limit per minute). Dữ liệu của bạn được bảo toàn. Vui lòng đợi khoảng 15-30 giây trước khi bấm thử lại.`,
    };
  }

  if (is503) {
    return {
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      model,
      isDailyQuotaExhausted: false,
      message: `Dịch vụ Google AI đang tạm thời quá tải hoặc đang bảo trì (503 Service Unavailable). Toàn bộ dữ liệu của bạn vẫn được giữ nguyên. Vui lòng bấm thử lại sau 30-60 giây.`,
    };
  }

  if (rawMsg.includes('API_KEY') || rawMsg.includes('apiKey') || rawMsg.includes('key not valid')) {
    return {
      status: 401,
      code: 'INVALID_API_KEY',
      model,
      isDailyQuotaExhausted: false,
      message: `Khóa GEMINI_API_KEY chưa được cấu hình hoặc không hợp lệ. Vui lòng kiểm tra lại biến môi trường trong Vercel Settings hoặc file .env.`,
    };
  }

  if (
    rawMsg.includes('Vui lòng') ||
    rawMsg.includes('Chưa có bài tập') ||
    rawMsg.includes('Thiếu dữ liệu')
  ) {
    return {
      status: 400,
      code: 'BAD_REQUEST',
      model,
      isDailyQuotaExhausted: false,
      message: rawMsg,
    };
  }

  return {
    status: typeof status === 'number' && status >= 400 && status < 600 ? status : 500,
    code: 'AI_SERVICE_ERROR',
    model,
    isDailyQuotaExhausted: false,
    message: rawMsg || 'Lỗi không xác định khi kết nối với dịch vụ AI.',
  };
}

export function getAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Thiếu cấu hình biến môi trường GEMINI_API_KEY trên server.');
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface ExtractMaterialsParams {
  text?: string;
  fileBase64?: string;
  mimeType?: string;
  fileName?: string;
}

export async function extractMaterialsService(params: ExtractMaterialsParams) {
  const serviceStartedAt = Date.now();
  const { text, fileBase64, mimeType, fileName } = params;

  if (!text && !fileBase64) {
    throw new Error('Vui lòng cung cấp văn bản học liệu hoặc tệp (Word, PDF, JPG, PNG).');
  }

  const inputPreparationStartedAt = Date.now();
  console.info('[aiService] stage=extract_input_prepare event=start');
  const ai = getAIClient();
  const parts: any[] = [];
  let extractedDocxText = '';

  const lowerFileName = fileName?.toLowerCase() || '';
  const isDocx =
    lowerFileName.endsWith('.docx') ||
    mimeType?.includes('wordprocessingml') ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const isLegacyWordDoc =
    lowerFileName.endsWith('.doc') ||
    mimeType === 'application/msword';

  if (fileBase64 && isDocx) {
    const docxStartedAt = Date.now();
    try {
      const buffer = Buffer.from(fileBase64, 'base64');
      const docResult = await mammoth.extractRawText({ buffer });
      extractedDocxText = (docResult.value || '').trim();
      console.info(
        `[aiService] stage=extract_docx_parse event=success elapsed_ms=${Date.now() - docxStartedAt}`
      );
    } catch (docxErr) {
      console.warn(
        `[aiService] stage=extract_docx_parse event=failed elapsed_ms=${Date.now() - docxStartedAt}`,
        docxErr
      );
    }
  } else if (fileBase64 && isLegacyWordDoc) {
    parts.push({
      inlineData: {
        mimeType: 'application/msword',
        data: fileBase64,
      },
    });
    parts.push({
      text: 'Trích xuất toàn bộ nội dung từ tệp Word (.doc) đính kèm một cách chính xác.',
    });
  } else if (fileBase64 && mimeType) {
    let resolvedMime = mimeType;
    if (lowerFileName.endsWith('.pdf') || mimeType === 'application/pdf') {
      resolvedMime = 'application/pdf';
    } else if (lowerFileName.endsWith('.png') || mimeType === 'image/png') {
      resolvedMime = 'image/png';
    } else if (lowerFileName.endsWith('.jpg') || lowerFileName.endsWith('.jpeg') || mimeType === 'image/jpeg') {
      resolvedMime = 'image/jpeg';
    } else if (lowerFileName.endsWith('.webp') || mimeType === 'image/webp') {
      resolvedMime = 'image/webp';
    }

    parts.push({
      inlineData: {
        mimeType: resolvedMime,
        data: fileBase64,
      },
    });
    parts.push({
      text: 'Trích xuất OCR toàn bộ nội dung từ tài liệu/hình ảnh đính kèm một cách chính xác tuyệt đối, không bỏ sót từ vựng hoặc ngữ pháp.',
    });
  }

  // Clean and normalize combined text to reduce unnecessary token overhead
  const rawInput = [
    text ? `Nội dung nhập từ văn bản:\n${text.trim()}` : '',
    extractedDocxText ? `Nội dung trích xuất từ tệp Word (.docx):\n${extractedDocxText}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  // Collapse multiple empty lines
  const combinedInput = rawInput.replace(/\n\s*\n\s*\n+/g, '\n\n');
  const hasInlineData = parts.some((part) => Boolean(part.inlineData));

  if (!combinedInput && !hasInlineData) {
    throw new Error('Không thể trích xuất nội dung từ tệp đã tải lên. Vui lòng kiểm tra tệp hoặc nhập văn bản học liệu.');
  }
  console.info(
    `[aiService] stage=extract_input_prepare event=complete elapsed_ms=${Date.now() - inputPreparationStartedAt} inline_parts=${parts.length}`
  );

  const promptStartedAt = Date.now();
  const extractionPrompt = `
Hãy phân tích nguồn học liệu sau và trích xuất thông tin sư phạm theo định dạng JSON chuẩn:
Chỉ trả về một object JSON hoàn chỉnh đúng các trường bên dưới. Không thêm Markdown, code fence, lời dẫn hay giải thích bên ngoài JSON. Không dùng dấu phẩy thừa và không bỏ bớt dữ liệu để sửa cú pháp.
${combinedInput ? `\n"""\n${combinedInput}\n"""` : ''}

Yêu cầu xuất ra JSON với các trường:
{
  "title": "Tên chủ đề hoặc bài học",
  "summary": "Tóm tắt ngắn gọn nội dung học liệu",
  "cefrRecommended": "B1",
  "vocabulary": [
    {
      "term": "từ hoặc cụm từ tiếng Anh",
      "partOfSpeech": "n/v/adj/adv/phr",
      "definition": "Định nghĩa tiếng Việt ngắn gọn",
      "example": "Câu ví dụ trong ngữ cảnh"
    }
  ],
  "grammarPoints": [
    {
      "topic": "Tên cấu trúc hoặc chủ điểm ngữ pháp",
      "formula": "Công thức nếu có (VD: S + have/has + V3/ed)",
      "rule": "Quy tắc sử dụng sư phạm",
      "examples": ["Ví dụ 1", "Ví dụ 2"]
    }
  ],
  "suggestedFocusTopics": ["Gợi ý trọng tâm 1", "Gợi ý trọng tâm 2", "Gợi ý trọng tâm 3"]
}
`;

  parts.push({ text: extractionPrompt });
  console.info(
    `[aiService] stage=extract_prompt_build event=complete elapsed_ms=${Date.now() - promptStartedAt}`
  );

  const response = await generateContentWithBoundedRetry(
    ai,
    {
      model: getGeminiModel(),
      contents: { parts },
      config: {
        systemInstruction: EXTRACTION_SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
      },
    },
    'extract_materials',
    serviceStartedAt
  );

  const responseParseStartedAt = Date.now();
  const resultText = response.text || '';
  const responseDiagnostics = getGeminiResponseDiagnostics(response);
  if (!resultText.trim()) {
    throw new Error('Gemini không trả về dữ liệu phân tích học liệu. Vui lòng thử lại.');
  }

  let parsedData: any;
  try {
    parsedData = parseGeminiJsonResponse(
      resultText,
      'phân tích học liệu',
      responseDiagnostics
    );
  } catch (parseErr: any) {
    console.error(
      `[aiService] stage=extract_response_parse event=failed elapsed_ms=${Date.now() - responseParseStartedAt}`,
      parseErr?.message
    );
    throw parseErr;
  }
  console.info(
    `[aiService] stage=extract_response_parse event=complete elapsed_ms=${Date.now() - responseParseStartedAt}`
  );

  if (!parsedData || typeof parsedData !== 'object' || Array.isArray(parsedData)) {
    throw new Error('Gemini trả về dữ liệu học liệu không hợp lệ. Vui lòng thử lại.');
  }

  if (extractedDocxText && !text) {
    parsedData._rawDocxText = extractedDocxText;
  }

  console.info(
    `[aiService] stage=extract_service event=complete elapsed_ms=${Date.now() - serviceStartedAt}`
  );
  return parsedData;
}

/**
 * Trích xuất chuỗi JSON sạch từ phản hồi AI (hỗ trợ markdown fences, văn bản mở đầu/kết thúc...)
 */
export function extractJsonFromText(raw: string): string {
  let text = (raw || '').trim();
  if (!text) return '{}';

  // 1. Nếu có khối code markdown ```json ... ``` hoặc ``` ... ```
  const codeBlockRegex = /```(?:json)?\s*([\s\S]*?)\s*```/gi;
  const matches = [...text.matchAll(codeBlockRegex)];
  if (matches.length > 0) {
    let longestMatch = matches[0][1].trim();
    for (const m of matches) {
      if (m[1].trim().length > longestMatch.length) {
        longestMatch = m[1].trim();
      }
    }
    text = longestMatch;
  } else if (text.startsWith('```')) {
    text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }

  // 2. Tìm cặp ngoặc { ... } hoặc [ ... ] ngoài cùng
  const firstBrace = text.search(/[{\[]/);
  const lastBrace = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    text = text.substring(firstBrace, lastBrace + 1);
  }

  return text.trim();
}

interface GeminiResponseDiagnostics {
  finishReason?: string;
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
}

function redactDiagnosticSnippet(value: string): string {
  return value
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_API_KEY]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, '[REDACTED_TOKEN]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]')
    .replace(/\b\+?\d[\d\s().-]{7,}\d\b/g, '[REDACTED_PHONE]');
}

function getGeminiResponseDiagnostics(
  response: GeminiGenerateResponse
): GeminiResponseDiagnostics {
  return {
    finishReason: response.candidates?.[0]?.finishReason,
    promptTokenCount: response.usageMetadata?.promptTokenCount,
    candidatesTokenCount: response.usageMetadata?.candidatesTokenCount,
    totalTokenCount: response.usageMetadata?.totalTokenCount,
  };
}

function logGeminiResponseDiagnostics(
  stage: string,
  diagnostics: GeminiResponseDiagnostics
): void {
  console.info(`[aiService] stage=${stage} event=gemini_response_metadata`, diagnostics);
}

function removeTrailingCommas(json: string): string {
  let result = '';
  let insideString = false;
  let escaped = false;

  for (let index = 0; index < json.length; index++) {
    const character = json[index];

    if (insideString) {
      result += character;
      if (escaped) {
        escaped = false;
      } else if (character === '\\') {
        escaped = true;
      } else if (character === '"') {
        insideString = false;
      }
      continue;
    }

    if (character === '"') {
      insideString = true;
      result += character;
      continue;
    }

    if (character === ',') {
      let nextIndex = index + 1;
      while (nextIndex < json.length && /\s/.test(json[nextIndex])) {
        nextIndex++;
      }
      if (json[nextIndex] === '}' || json[nextIndex] === ']') {
        continue;
      }
    }

    result += character;
  }

  return result;
}

export function parseGeminiJsonResponse(
  rawResponse: string,
  operation: string,
  diagnostics: GeminiResponseDiagnostics = {}
): unknown {
  const candidate = extractJsonFromText(rawResponse);
  const repaired = removeTrailingCommas(candidate);

  try {
    return JSON.parse(repaired);
  } catch (parseError: unknown) {
    const parseMessage =
      parseError instanceof Error ? parseError.message : String(parseError);
    const snippetLength = Math.min(160, Math.floor(rawResponse.length / 3));
    console.error(`[aiService] event=invalid_gemini_json operation=${operation}`, {
      parseError: parseMessage,
      rawResponseLength: rawResponse.length,
      rawResponseStart: redactDiagnosticSnippet(rawResponse.slice(0, snippetLength)),
      rawResponseEnd: redactDiagnosticSnippet(
        snippetLength > 0 ? rawResponse.slice(-snippetLength) : ''
      ),
      ...diagnostics,
    });
    throw new Error(
      `Gemini trả về JSON không hợp lệ khi ${operation}. Đoạn chẩn đoán đã được ghi an toàn trong log máy chủ. Chi tiết: ${parseMessage}`
    );
  }
}

/**
 * Chuẩn hóa kết quả bài tập trả về từ Gemini thành cấu trúc đồng nhất { exercises: any[] }.
 * Hỗ trợ các định dạng Gemini có thể sinh ra:
 * - Mảng trực tiếp: [ { id, title, questions } ]
 * - Object chứa key mảng: exercises, data, exam, exerciseList, tests...
 * - Object chứa key theo số đề: de_1, de1, examVariant_1, variant_1...
 * - Object bài tập đơn lẻ chứa mảng questions
 */
export function normalizeExercisesPayload(parsed: any): { exercises: any[] } {
  if (!parsed) {
    return { exercises: [] };
  }

  // 1. Trường hợp AI trả về mảng trực tiếp
  if (Array.isArray(parsed)) {
    return { exercises: parsed };
  }

  // 2. Trường hợp AI trả về object
  if (typeof parsed === 'object') {
    // 2.1. Các key phổ biến chứa danh sách bài tập
    const candidateKeys = ['exercises', 'data', 'exam', 'exerciseList', 'items', 'tests', 'questionsList'];
    for (const key of candidateKeys) {
      if (Array.isArray(parsed[key]) && parsed[key].length > 0) {
        return { exercises: parsed[key] };
      }
    }

    // 2.2. Kiểm tra key động theo số thứ tự đề (de_1, de1, variant_1, exam_1, ...)
    for (const key of Object.keys(parsed)) {
      if (Array.isArray(parsed[key]) && parsed[key].length > 0) {
        const firstItem = parsed[key][0];
        if (firstItem && typeof firstItem === 'object' && (firstItem.questions || firstItem.exerciseType || firstItem.title || firstItem.format)) {
          return { exercises: parsed[key] };
        }
      }
    }

    // 2.3. Trường hợp AI trả về một bài tập đơn lẻ (chứa mảng questions)
    if (Array.isArray(parsed.questions) && parsed.questions.length > 0) {
      return { exercises: [parsed] };
    }

    // 2.4. Nếu object có key exercises nhưng rỗng
    if (Array.isArray(parsed.exercises)) {
      return { exercises: parsed.exercises };
    }
  }

  return { exercises: [] };
}

export interface GenerateExercisesParams {
  rawMaterial?: string;
  extractedData?: any;
  parameters: any[];
  /** Biến thể đề – dùng khi tạo nhiều đề từ cùng nguồn học liệu.
   * Ví dụ: examVariant=1 là đề đầu tiên, examVariant=2 là đề thứ hai với câu hỏi khác nhau. */
  examVariant?: number;
  /** Tổng số đề cần tạo – dùng để AI biết phạm vi cần phân phối câu hỏi. */
  totalExams?: number;
}

function getGeminiErrorStatus(error: unknown): number | undefined {
  const errorRecord =
    typeof error === 'object' && error !== null
      ? (error as Record<string, unknown>)
      : undefined;
  const status = Number(errorRecord?.status ?? errorRecord?.statusCode);
  if (Number.isInteger(status) && status >= 400 && status < 600) {
    return status;
  }
  if (isGeminiRequestTimeout(error)) return 504;

  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : JSON.stringify(error ?? '');
  if (/RESOURCE_EXHAUSTED|\b429\b/i.test(message)) return 429;
  if (/UNAVAILABLE|overloaded/i.test(message)) return 503;

  const statusMatch = message.match(/\b(5\d{2})\b/);
  return statusMatch ? Number(statusMatch[1]) : undefined;
}

function isRetryableGeminiError(error: unknown): boolean {
  const status = getGeminiErrorStatus(error);
  if (status !== 429 && status !== 503) return false;

  const errorRecord =
    typeof error === 'object' && error !== null
      ? (error as Record<string, unknown>)
      : undefined;
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : JSON.stringify(error ?? '');

  if (status === 429) {
    const isDailyQuota =
      /GenerateRequestsPerDay|PerDayPerModel|free_tier_requests|PerDay/i.test(
        message
      ) || errorRecord?.quotaType === 'daily';
    return !isDailyQuota;
  }

  return true;
}

function createGeminiRetryBudgetError(): Error & { status: number; code: string } {
  return Object.assign(new Error('Gemini retry budget exceeded.'), {
    status: 504,
    code: 'GEMINI_RETRY_BUDGET_EXCEEDED',
  });
}

type GeminiGenerateRequest = Parameters<GoogleGenAI['models']['generateContent']>[0];
type GeminiGenerateResponse = Awaited<ReturnType<GoogleGenAI['models']['generateContent']>>;

async function generateContentWithBoundedRetry(
  ai: GoogleGenAI,
  request: GeminiGenerateRequest,
  stage: string,
  startedAt: number
): Promise<GeminiGenerateResponse> {
  for (let attempt = 0; attempt <= MAX_GEMINI_RETRIES; attempt++) {
    const remainingBudgetMs = GEMINI_RETRY_BUDGET_MS - (Date.now() - startedAt);
    if (remainingBudgetMs <= 0) {
      throw createGeminiRetryBudgetError();
    }

    const requestTimeoutMs = Math.min(GEMINI_ATTEMPT_TIMEOUT_MS, remainingBudgetMs);
    const attemptStartedAt = Date.now();
    console.info(
      `[aiService] stage=${stage} event=gemini_attempt_start attempt=${attempt + 1}/${MAX_GEMINI_RETRIES + 1} model=${request.model} timeout_ms=${requestTimeoutMs}`
    );

    try {
      const response = await ai.models.generateContent({
        ...request,
        config: {
          ...request.config,
          httpOptions: {
            ...request.config?.httpOptions,
            timeout: requestTimeoutMs,
            retryOptions: { attempts: 1 },
          },
        },
      });
      logGeminiResponseDiagnostics(stage, getGeminiResponseDiagnostics(response));
      console.info(
        `[aiService] stage=${stage} event=gemini_attempt_success attempt=${attempt + 1} elapsed_ms=${Date.now() - attemptStartedAt}`
      );
      return response;
    } catch (error) {
      const status = getGeminiErrorStatus(error);
      const retryable = isRetryableGeminiError(error);
      console.warn(
        `[aiService] stage=${stage} event=gemini_attempt_failed attempt=${attempt + 1}/${MAX_GEMINI_RETRIES + 1} status=${status ?? 'unknown'} elapsed_ms=${Date.now() - attemptStartedAt} retryable=${retryable}`
      );

      if (!retryable || attempt >= MAX_GEMINI_RETRIES) {
        throw error;
      }

      const delayCeilingMs = Math.min(4000, 1000 * 2 ** attempt);
      const delayMs = Math.floor(Math.random() * (delayCeilingMs + 1));
      const retryBudgetRemainingMs = GEMINI_RETRY_BUDGET_MS - (Date.now() - startedAt);
      if (retryBudgetRemainingMs <= delayMs + 1000) {
        throw createGeminiRetryBudgetError();
      }

      console.warn(
        `[aiService] stage=${stage} event=gemini_retry_scheduled status=${status} retry=${attempt + 1}/${MAX_GEMINI_RETRIES} delay_ms=${delayMs} remaining_budget_ms=${retryBudgetRemainingMs}`
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw createGeminiRetryBudgetError();
}

export async function generateExercisesService(params: GenerateExercisesParams) {
  const serviceStartedAt = Date.now();
  const { rawMaterial, extractedData, parameters, examVariant = 1, totalExams = 1 } = params;

  if (!parameters || !Array.isArray(parameters) || parameters.length === 0) {
    throw new Error('Chưa có bài tập nào. Vui lòng cấu hình ít nhất một bài tập.');
  }

  const inputPreparationStartedAt = Date.now();
  const formOrders = parameters
    .map((parameter: any, index: number) => Number(parameter.order) || index + 1)
    .join(',');
  console.info(
    `[aiService] stage=generate_input_prepare event=start variant=${examVariant}/${totalExams} forms=${parameters.length} form_orders=${formOrders}`
  );
  const ai = getAIClient();

  // Tối ưu hóa payload: Loại bỏ _rawDocxText trùng lặp và rút gọn các trường không thiết yếu
  let cleanedExtracted: any = null;
  if (extractedData) {
    const { _rawDocxText, ...rest } = extractedData;
    cleanedExtracted = {
      title: rest.title,
      summary: rest.summary,
      cefrRecommended: rest.cefrRecommended,
      vocabulary: Array.isArray(rest.vocabulary)
        ? rest.vocabulary.slice(0, 15).map((v: any) => ({
            term: v.term,
            partOfSpeech: v.partOfSpeech,
            definition: v.definition,
          }))
        : undefined,
      grammarPoints: Array.isArray(rest.grammarPoints)
        ? rest.grammarPoints.slice(0, 8).map((g: any) => ({
            topic: g.topic,
            formula: g.formula,
            rule: g.rule,
          }))
        : undefined,
      suggestedFocusTopics: rest.suggestedFocusTopics,
    };
  }

  // Thu gọn rawMaterial nếu có nhiều khoảng trắng thừa
  const trimmedRaw = rawMaterial ? rawMaterial.trim().replace(/\n\s*\n\s*\n+/g, '\n\n') : '';

  console.info(
  `[aiService] stage=generate_input_prepare event=complete elapsed_ms=${Date.now() - inputPreparationStartedAt} forms=${parameters.length} requested_questions=${parameters.reduce((sum: number, parameter: any) => sum + (Number(parameter.questionCount) || 0), 0)}`
  );
  const promptStartedAt = Date.now();
  const prompt = `
Dưới đây là thông tin học liệu nguồn và danh sách các bài tập cần biên soạn theo ĐÚNG 8 THAM SỐ KỸ THUẬT:

HỌC LIỆU NGUỒN:
${trimmedRaw ? `Văn bản gốc:\n"""\n${trimmedRaw}\n"""\n` : ''}
${cleanedExtracted ? `Dữ liệu phân tích sư phạm cốt lõi:\n${JSON.stringify(cleanedExtracted, null, 2)}\n` : ''}

DANH SÁCH BÀI TẬP CẦN TẠO (Tuân thủ nghiêm ngặt từng tham số):
${JSON.stringify(parameters, null, 2)}

PHÂN LOẠI NỘI DUNG CHO TỪNG BÀI (BẮT BUỘC):
- "format" chỉ quyết định hình thức trả lời (MCQ, True/False hoặc tự luận), không quyết định chủ đề câu hỏi.
- Dựa vào "exerciseType" để xác định nhóm khi tên nhóm được nêu rõ. Nếu "exerciseType" chỉ là hình thức chung như "Multiple Choice", "Fill in the blanks" hoặc "Error Identification", dùng "focus" và "customNotes" để xác định nhóm nội dung.
- Mỗi bài chỉ thuộc một nhóm nội dung: Pronunciation (âm/âm vị); Word Stress (trọng âm); Vocabulary & Grammar (từ vựng/ngữ pháp); Synonyms & Antonyms (đồng nghĩa/trái nghĩa); Communication (tình huống hội thoại); Reading (đọc hiểu dựa trên bài đọc); Writing (tạo hoặc biến đổi câu); Listening (nghe với audioScript, nếu được yêu cầu).
- Không trộn câu hỏi giữa các nhóm. Đặc biệt, Pronunciation và Word Stress là hai nhóm riêng; không đưa câu phát âm hoặc trọng âm vào Vocabulary & Grammar. Nếu nhóm được chọn là Vocabulary & Grammar, mọi câu chỉ kiểm tra từ vựng/ngữ pháp.
- Nếu cả "exerciseType", "focus" và "customNotes" đều không nêu rõ nhóm nội dung, mặc định chọn Vocabulary & Grammar; không tự đưa Pronunciation hoặc Word Stress vào.
- Với cấu hình cũ có tên gộp "Pronunciation & Stress", dùng "focus" và "customNotes" để chọn đúng một trong hai nhóm; không tạo lẫn cả hai.

QUY TẮC BẮT BUỘC VỀ HÌNH THỨC:
1. Nếu format là "mcq_3": Bắt buộc câu hỏi trắc nghiệm chỉ có 3 phương án lựa chọn: key là "A", "B", "C".
2. Nếu format là "mcq_4": Bắt buộc câu hỏi trắc nghiệm có 4 phương án lựa chọn: key là "A", "B", "C", "D".
3. Nếu format là "true_false": Bắt buộc câu hỏi trắc nghiệm True / False với 2 phương án: key "A": "True", key "B": "False" (hoặc thêm "Not Given" nếu là bài đọc hiểu phân loại).
4. Nếu format là "open_ended": Đây là bài tự luận (điền từ khuyết, chia động từ, viết lại câu, tìm lỗi sai và sửa lại). KHÔNG có options A/B/C/D, correctAnswer là từ/câu trả lời chuẩn xác.
5. Dạng bài ("exerciseType"): Sử dụng đúng định dạng người dùng đã nhập (VD: "${parameters.map((p: any) => p.exerciseType).join(', ')}").
6. Trình độ CEFR: Tuân thủ mức độ đã chọn từ 12 cấp độ (Pre-A1, A1, A1+, A2, A2+, B1, B1+, B2, B2+, C1, C1+, C2).
7. Nếu là bài Đọc hiểu: Cung cấp đoạn văn "readingPassage" bằng tiếng Anh chuẩn phù hợp với CEFR. KHÔNG tô màu nền cho đoạn văn.
8. Nếu là bài Nghe: Cung cấp đoạn transcript "audioScript" tự nhiên, kèm speaker cues và đánh dấu từ khóa dẫn đến đáp án.
9. Mỗi câu hỏi phải có "correctAnswer" và "explanation" (giải thích sư phạm rõ ràng, chỉ rõ tại sao đúng và phương án nhiễu sai ở đâu).
Chỉ trả về một object JSON hoàn chỉnh có key gốc "exercises" chứa danh sách bài tập theo đúng schema bên dưới. Không thêm Markdown, code fence, lời dẫn hoặc giải thích bên ngoài JSON; không dùng dấu phẩy thừa và không bỏ bớt nội dung để sửa cú pháp.

QUY TẮC CHẤT LƯỢNG CÂU HỎI TRẮC NGHIỆM (Bắt buộc cho mọi đề):
10. Phương án nhiễu tương đương: Tất cả các phương án ABCD phải tương đương về loại từ (noun/verb/adj/adv) và chức năng ngữ pháp khi dạng bài yêu cầu. Ví dụ: nếu chỗ trống cần một danh từ, tất cả phương án đều là danh từ; nếu cần một thì động từ, tất cả phương án đều là dạng động từ phù hợp.
11. Chỉ một đáp án đúng: CHỈ có DUY NHẤT một đáp án đúng trong ngữ cảnh. Kiểm tra kỹ lưỡng tất cả phương án trước khi xác định correctAnswer.
12. Không để đáp án đúng nổi bật bất thường vì dài hơn, ngắn hơn hoặc có cấu trúc khác biệt rõ ràng so với các phương án còn lại.
13. Phương án nhiễu phải sai rõ ràng về ngữ pháp hoặc ngữ nghĩa nhưng vẫn hợp lý để đánh lừa học sinh thiếu kiến thức.
14. Pronunciation và Word Stress là hai nhóm riêng. Trong mỗi nhóm, dùng thẻ HTML <u>...</u> để gạch chân chính xác âm/nhóm chữ hoặc âm tiết cần kiểm tra trong prompt; không dùng ký hiệu '>', '>>', mũi tên hoặc ký tự thay thế khác.
15. Với bài trắc nghiệm 3 hoặc 4 phương án, phân bố đáp án đúng giữa các key phù hợp tương đối đồng đều trong từng bài; không để quá 2 câu liên tiếp có cùng key đáp án. Không cố ý đặt đáp án theo một chuỗi lặp lại dễ đoán; ưu tiên tính chính xác nội dung hơn phân bố hình thức.
16. Câu hỏi phải đủ dữ kiện và đúng dạng bài; câu điền từ phải có chỗ trống rõ ràng. Câu dẫn và các phương án phải cùng nói về một nội dung, không mơ hồ và không có nhiều đáp án cùng đúng.
17. Với Synonyms & Antonyms, không chỉ ghi nhãn "Synonym:" hoặc "Antonym:". Tạo câu hỏi hoàn chỉnh nêu rõ từ mục tiêu và đặt từ đó trong một câu ngữ cảnh tự nhiên có đủ manh mối nghĩa. Hỏi rõ "closest in meaning" hoặc "opposite in meaning"; bốn phương án cùng loại từ khi phù hợp và chỉ có một đáp án tốt nhất được ngữ cảnh hỗ trợ.
18. Với bài tìm lỗi sai, giữ nguyên câu cần kiểm tra và đánh dấu chính xác phần sai bằng <u>...</u>; chỉ có một lỗi sai rõ ràng. Với Pronunciation và Word Stress, gạch chân đúng phần cần kiểm tra và không thay đổi phần đó giữa prompt, phương án và đáp án.
19. Với MCQ, chọn correctAnswer từ chính các phương án cuối cùng và ghi đúng key cùng nội dung phương án. Explanation phải gọi đúng key/nội dung đó và không tự tạo hoặc sắp xếp lại phương án trong phần đáp án, giải thích.
20. Với Writing/open-ended, đưa đáp án mẫu hoàn chỉnh, đúng nghĩa và đúng ngữ pháp. Không để ghi chú nội bộ, lời nhắc, nội dung tự sửa hoặc mô tả quá trình tạo đề lọt vào câu hỏi hay lời giải.
${totalExams > 1 ? `
NHIỀU ĐỀ – YÊU CẦU ĐẶC BIỆT:
Đây là ĐỀ SỐ ${examVariant} trong tổng số ${totalExams} đề cần tạo từ cùng nguồn học liệu. Yêu cầu bắt buộc:
- Tạo câu hỏi khác biệt hoàn toàn với các đề khác: sử dụng ngữ cảnh khác, ví dụ khác, hoặc góc kiểm tra khác cho cùng chủ điểm.
- Không chỉ đảo thứ tự câu hoặc hoán vị phương án. Nội dung câu hỏi phải thực sự khác nhau.
- Giữ nguyên số lượng câu, dạng bài, CEFR và Bloom tương đương với các đề còn lại.
- Bám sát ngữ liệu gốc, không bổ sung kiến thức ngoài phạm vi nguồn học liệu.
` : ''}
Định dạng JSON trả về:
{
  "exercises": [
    {
      "id": "param-id",
      "order": 1,
      "title": "Exercise 1: [Tên dạng bài do người dùng nhập]",
      "exerciseType": "[Tên dạng bài]",
      "format": "mcq_4",
      "cefrLevel": "B1",
      "cognitiveLevel": "Vận dụng",
      "focus": "Trọng tâm kiến thức",
      "instruction": "Lệnh bài tập bằng tiếng Anh chuẩn sư phạm (VD: Choose the best option A, B, C or D...)",
      "readingPassage": "Nội dung đoạn văn đọc nếu cần",
      "audioScript": "Nội dung Audio Script nếu là bài nghe",
      "questions": [
        {
          "id": "q1",
          "number": 1,
          "prompt": "Nội dung câu hỏi",
          "options": [
            { "key": "A", "text": "Phương án A" },
            { "key": "B", "text": "Phương án B" },
            { "key": "C", "text": "Phương án C" },
            { "key": "D", "text": "Phương án D" }
          ],
          "correctAnswer": "A. Phương án A",
          "explanation": "Giải thích sư phạm chi tiết",
          "cognitiveTag": "Thông hiểu"
        }
      ]
    }
  ]
}
`;

  console.info(
    `[aiService] stage=generate_prompt_build event=complete elapsed_ms=${Date.now() - promptStartedAt}`
  );
  const response = await generateContentWithBoundedRetry(
    ai,
    {
      model: getGeminiModel(),
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
      },
    },
    `generate_exercises_${examVariant}_forms_${formOrders.replace(/,/g, '-')}`,
    serviceStartedAt
  );

  const responseParseStartedAt = Date.now();
  const rawResult = (response?.text || '').trim();
  const responseDiagnostics = getGeminiResponseDiagnostics(response);
  let parsed: any;
  try {
    parsed = parseGeminiJsonResponse(
      rawResult,
      `tạo học liệu cho Đề ${examVariant}`,
      responseDiagnostics
    );
  } catch (parseErr: any) {
    console.error(
      `[aiService] stage=generate_response_parse event=failed elapsed_ms=${Date.now() - responseParseStartedAt} variant=${examVariant}/${totalExams}`,
      parseErr?.message
    );
    throw parseErr;
  }
  console.info(
    `[aiService] stage=generate_response_parse event=complete elapsed_ms=${Date.now() - responseParseStartedAt}`
  );

  const normalizationStartedAt = Date.now();
  const normalized = normalizeExercisesPayload(parsed);
  console.info(
    `[aiService] stage=generate_normalize event=complete elapsed_ms=${Date.now() - normalizationStartedAt} exercises=${normalized.exercises.length}`
  );

  if (normalized.exercises.length === 0) {
    console.warn(`[aiService] CẢNH BÁO: Không có bài tập nào cho Đề ${examVariant}/${totalExams}. Các keys có trong JSON:`, Object.keys(parsed || {}));
  }

  console.info(
    `[aiService] stage=generate_service event=complete elapsed_ms=${Date.now() - serviceStartedAt}`
  );
  return normalized;
}

export interface AdjustExerciseParams {
  currentExercise: any;
  adjustmentCommand: string;
  targetQuestionNumber?: number;
  rawMaterial?: string;
}

export async function adjustExerciseService(params: AdjustExerciseParams) {
  const { currentExercise, adjustmentCommand, targetQuestionNumber, rawMaterial } = params;

  if (!currentExercise || !adjustmentCommand) {
    throw new Error('Thiếu dữ liệu bài tập hoặc lệnh điều chỉnh.');
  }

  const ai = getAIClient();

  const prompt = `
Bạn đang trong chế độ "Điều chỉnh" học liệu của Chuyên gia Biên soạn Học liệu Tiếng Anh.
Nhiệm vụ của bạn là GIỮ NGUYÊN cấu trúc bài tập hiện tại, CHỈ ĐIỀU CHỈNH nội dung theo yêu cầu của giáo viên.

BÀI TẬP HIỆN TẠI:
${JSON.stringify(currentExercise, null, 2)}

HỌC LIỆU GỐC NẾU CÓ THAM CHIẾU:
${rawMaterial ? `"""\n${rawMaterial}\n"""` : 'Không có'}

LỆNH ĐIỀU CHỈNH CỦA GIÁO VIÊN:
${targetQuestionNumber ? `(Nhắm cụ thể vào Câu số ${targetQuestionNumber})` : ''}
"${adjustmentCommand}"

QUY TẮC:
- Nếu giáo viên yêu cầu thay đổi độ khó một câu (VD: Tăng độ khó câu 3 lên Vận dụng cao): Cập nhật câu đó với phương án gây nhiễu tinh tế hơn, giữ đúng cấu trúc và chủ điểm.
- Nếu giáo viên yêu cầu đổi hình thức (VD: Đổi sang 3 phương án, hoặc True/False, hoặc tự luận): Chuyển đổi chính xác sang hình thức đó.
- Đảm bảo câu hỏi có đáp án chuẩn xác và giải thích rõ ràng.
- Trả về JSON của DUY NHẤT bài tập đã được cập nhật hoàn chỉnh:
Chỉ trả về một object JSON hoàn chỉnh đúng cấu trúc yêu cầu. Không thêm Markdown, code fence, lời dẫn hoặc giải thích bên ngoài JSON; không dùng dấu phẩy thừa và không bỏ bớt nội dung để sửa cú pháp.

{
  "updatedExercise": {
    "id": "${currentExercise.id || 'ex-1'}",
    "order": ${currentExercise.order || 1},
    "title": "Tiêu đề bài tập",
    "exerciseType": "...",
    "format": "mcq_4",
    "cefrLevel": "...",
    "cognitiveLevel": "...",
    "focus": "...",
    "instruction": "...",
    "readingPassage": "...",
    "audioScript": "...",
    "questions": [
      {
        "id": "q1",
        "number": 1,
        "prompt": "Nội dung câu hỏi",
        "options": [
          { "key": "A", "text": "Phương án A" },
          { "key": "B", "text": "Phương án B" },
          { "key": "C", "text": "Phương án C" },
          { "key": "D", "text": "Phương án D" }
        ],
        "correctAnswer": "A. Phương án A",
        "explanation": "Giải thích đáp án",
        "cognitiveTag": "Thông hiểu"
      }
    ]
  },
  "adjustmentSummary": "Tóm tắt ngắn gọn các thay đổi đã thực hiện bằng tiếng Việt cho giáo viên"
}
`;

  const response = await ai.models.generateContent({
    model: getGeminiModel(),
    contents: prompt,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.LOW,
      },
    },
  });

  const responseDiagnostics = getGeminiResponseDiagnostics(response);
  logGeminiResponseDiagnostics('adjust_exercise', responseDiagnostics);
  const resultText = response.text || '';
  return parseGeminiJsonResponse(
    resultText,
    'điều chỉnh học liệu',
    responseDiagnostics
  );
}
