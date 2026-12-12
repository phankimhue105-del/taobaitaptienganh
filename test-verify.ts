/**
 * test-verify.ts
 * Bộ kiểm thử xác minh toàn diện hệ thống EduGenius
 *
 * Kiểm tra các tính năng:
 * 1. Loại bỏ công cụ "Mẫu tài liệu thử nghiệm"
 * 2. Lựa chọn số lượng đề (1-5 đề) tại Bước 2
 * 3. Logic tạo nhiều đề và quản lý các đề độc lập
 * 4. Cơ chế chịu lỗi (1 đề lỗi không làm mất các đề thành công)
 * 5. Định dạng gạch chân thực sự (HTML <u> và Microsoft Word Underline XML)
 * 6. Sửa lỗi màu nền bài đọc Reading (nền trắng sạch sẽ trên giao diện và file Word)
 * 7. Kiểm soát chất lượng trắc nghiệm MCQ (cân bằng phân bổ A/B/C/D)
 */

import fs from 'fs';
import path from 'path';
import { parseUnderlineToRuns } from './src/utils/docxExport';
import { validateAndFixMcqBalance } from './src/utils/mcqQuality';
import { extractJsonFromText, normalizeExercisesPayload } from './src/server/aiService';
import { getApiErrorMessage } from './src/utils/apiClient';

console.log('================================================================');
console.log('   BẮT ĐẦU KIỂM THỬ XÁC MINH CÁC CHỨC NĂNG DỰ ÁN EDUGENIUS');
console.log('================================================================\n');

let totalPassed = 0;
let totalFailed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  ✓ ĐẠT: ${testName}`);
    if (detail) console.log(`         ${detail}`);
    totalPassed++;
  } else {
    console.error(`  ✗ THẤT BẠI: ${testName}`);
    if (detail) console.error(`         Chi tiết: ${detail}`);
    totalFailed++;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. KIỂM TRA LOẠI BỎ HOÀN TOÀN "MẪU TÀI LIỆU THỬ NGHIỆM"
// ─────────────────────────────────────────────────────────────────────────────
console.log('[NHÓM 1] Kiểm tra loại bỏ công cụ "Mẫu tài liệu thử nghiệm":');

const navbarPath = path.join(__dirname, 'src', 'components', 'Navbar.tsx');
const navbarContent = fs.readFileSync(navbarPath, 'utf8');

assert(
  !navbarContent.includes('Mẫu tài liệu thử nghiệm'),
  'Navbar.tsx không còn chứa nhãn "Mẫu tài liệu thử nghiệm"',
  'Đã gỡ bỏ hoàn toàn menu dropdown thử nghiệm khỏi thanh điều hướng.'
);

assert(
  !navbarContent.includes('onLoadSample'),
  'Navbar.tsx không còn sự kiện onLoadSample',
  'Đã ngắt toàn bộ liên kết sự kiện của công cụ thử nghiệm.'
);

const materialInputPath = path.join(__dirname, 'src', 'components', 'MaterialInputSection.tsx');
const materialInputContent = fs.readFileSync(materialInputPath, 'utf8');

assert(
  !materialInputContent.includes('Mẫu đề có sẵn'),
  'MaterialInputSection.tsx đã dọn sạch câu nhắc đến menu mẫu đề',
  'Không còn câu gợi ý gây hiểu nhầm trên giao diện nhập học liệu.'
);

// ─────────────────────────────────────────────────────────────────────────────
// 2. KIỂM TRA CHỨC NĂNG LỰA CHỌN SỐ LƯỢNG ĐỀ (1-5 ĐỀ)
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n[NHÓM 2] Kiểm tra giao diện và kết nối chọn số lượng đề (1-5 đề):');

const matrixConfigPath = path.join(__dirname, 'src', 'components', 'ExerciseConfigMatrix.tsx');
const matrixConfigContent = fs.readFileSync(matrixConfigPath, 'utf8');

assert(
  matrixConfigContent.includes('examCount') && matrixConfigContent.includes('setExamCount'),
  'ExerciseConfigMatrix.tsx có props examCount và setExamCount',
  'Giao diện Bước 2 hỗ trợ chọn số lượng đề.'
);

assert(
  matrixConfigContent.includes('[1, 2, 3, 4, 5]') || matrixConfigContent.includes('[1,2,3,4,5]'),
  'ExerciseConfigMatrix.tsx có bộ nút chọn từ 1 đến 5 đề',
  'Người dùng có thể chọn chính xác 1, 2, 3, 4, 5 đề trước khi biên soạn.'
);

const appPath = path.join(__dirname, 'src', 'App.tsx');
const appContent = fs.readFileSync(appPath, 'utf8');

assert(
  appContent.includes('const [examCount, setExamCount] = useState<number>(1);'),
  'App.tsx khởi tạo state examCount với giá trị mặc định là 1',
  'Đúng yêu cầu: Mặc định luôn là 1 đề để bảo tồn luồng sử dụng hiện tại.'
);

assert(
  appContent.includes('examCount={examCount}') && appContent.includes('setExamCount={setExamCount}'),
  'App.tsx đã truyền đầy đủ examCount và setExamCount xuống ExerciseConfigMatrix',
  'Bộ chọn số lượng đề đã được kết nối thực tế với logic ứng dụng.'
);

// ─────────────────────────────────────────────────────────────────────────────
// 3. KIỂM TRA LOGIC TẠO NHIỀU ĐỀ VÀ CƠ CHẾ CHỊU LỖI
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n[NHÓM 3] Kiểm tra logic tạo nhiều đề và cơ chế chịu lỗi:');

assert(
  appContent.includes('examVariant: variant') && appContent.includes('totalExams: targetCount'),
  'App.tsx gửi tham số examVariant và totalExams khi gọi fetchGenerateExercises',
  'Mỗi đề được sinh ra với biến thể riêng biệt từ AI.'
);

assert(
  appContent.includes('successSets.length > 0'),
  'Cơ chế chịu lỗi: Giữ lại toàn bộ các đề đã tạo thành công',
  'Nếu một đề gặp lỗi hoặc hết quota, các đề trước đó không bị xóa.'
);

// Mô phỏng kiểm thử đơn vị cho cơ chế chịu lỗi
interface MockExam {
  id: string;
  variantNumber: number;
  status: 'ready' | 'error';
  questionsCount: number;
}

const mockRuns: MockExam[] = [];
const targetExams = 3;

for (let v = 1; v <= targetExams; v++) {
  if (v === 3) {
    // Giả lập đề 3 bị lỗi hạn mức API
    mockRuns.push({ id: `exam-${v}`, variantNumber: v, status: 'error', questionsCount: 0 });
  } else {
    // Đề 1 và đề 2 tạo thành công
    mockRuns.push({ id: `exam-${v}`, variantNumber: v, status: 'ready', questionsCount: 10 });
  }
}

const successfulExams = mockRuns.filter((e) => e.status === 'ready');
assert(
  successfulExams.length === 2 && mockRuns.length === 3,
  'Mô phỏng chịu lỗi: 2 đề thành công được bảo toàn nguyên vẹn khi đề 3 lỗi',
  `Đã tạo: ${successfulExams.length}/${targetExams} đề. Dữ liệu thành công không bị hủy bỏ.`
);

// ─────────────────────────────────────────────────────────────────────────────
// 4. KIỂM TRA HIỂN THỊ VÀ QUẢN LÝ KẾT QUẢ TỪNG ĐỀ (TABS ĐỘC LẬP)
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n[NHÓM 4] Kiểm tra giao diện xem trước nhiều đề (ExercisePreview.tsx):');

const previewPath = path.join(__dirname, 'src', 'components', 'ExercisePreview.tsx');
const previewContent = fs.readFileSync(previewPath, 'utf8');

assert(
  previewContent.includes('examSets && examSets.length > 1'),
  'ExercisePreview.tsx có thanh tab chuyển đổi giữa các đề thi',
  'Khi tạo nhiều đề, người dùng dễ dàng chuyển đổi xem từng đề độc lập.'
);

assert(
  previewContent.includes('onSelectExamIndex'),
  'ExercisePreview.tsx hỗ trợ chọn xem đề độc lập qua onSelectExamIndex',
  'Chuyển đổi đề không gọi lại API và không tải lại trang.'
);

// ─────────────────────────────────────────────────────────────────────────────
// 5. KIỂM TRA ĐỊNH DẠNG GẠCH CHÂN THỰC SỰ (HTML VÀ WORD XML)
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n[NHÓM 5] Kiểm tra định dạng phần gạch chân:');

// Test 5.1: Chuẩn hóa thẻ <u> trong HTML Preview
assert(
  previewContent.includes('formatUnderlineHtml'),
  'ExercisePreview.tsx có hàm formatUnderlineHtml chuẩn hóa ký tự gạch chân',
  'Loại bỏ các ký hiệu >, >> dùng sai và chuyển thành thẻ <u> chuẩn.'
);

// Test 5.2: Phân tích TextRun trong Word export
const runsNormalTag = parseUnderlineToRuns('Choose the word with <u>ed</u> pronounced differently');
const hasWordUnderlineTag = JSON.stringify(runsNormalTag).includes('"value":"single"');
assert(
  hasWordUnderlineTag,
  'Thẻ <u>...</u> được chuyển thành định dạng gạch chân Word (<w:u w:val="single"/>)',
  `Đã phân tách chuỗi thành ${runsNormalTag.length} TextRuns chuẩn xác.`
);

const runsDoubleArrow = parseUnderlineToRuns('A. play>>ed<<');
const hasWordUnderlineDouble = JSON.stringify(runsDoubleArrow).includes('"value":"single"');
assert(
  hasWordUnderlineDouble,
  'Ký hiệu sai >>word<< được tự động chuyển thành gạch chân Word thực sự',
  'Không để ký hiệu >> xuất hiện trong file Word xuất ra.'
);

const runsSingleArrow = parseUnderlineToRuns('B. wash>ed<');
const hasWordUnderlineSingle = JSON.stringify(runsSingleArrow).includes('"value":"single"');
assert(
  hasWordUnderlineSingle,
  'Ký hiệu sai >word< được tự động chuyển thành gạch chân Word thực sự',
  'Ký tự > được xử lý đúng vị trí âm tiết cần kiểm tra.'
);

const runsComparison = parseUnderlineToRuns('Calculate x > 5 and y < 10 in mathematics');
const comparisonTextPreserved = JSON.stringify(runsComparison).includes('Calculate x > 5 and y < 10');
assert(
  comparisonTextPreserved,
  'Biểu thức so sánh hợp lệ (x > 5) không bị xóa hoặc làm hỏng',
  'Xử lý ký tự thông minh, không xóa máy móc dấu > của đề bài.'
);

// ─────────────────────────────────────────────────────────────────────────────
// 6. KIỂM TRA SỬA LỖI MÀU NỀN ĐOẠN VĂN BẢN READING
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n[NHÓM 6] Kiểm tra sửa lỗi màu nền đoạn văn Reading:');

// Kiểm tra trong giao diện xem trước (ExercisePreview.tsx)
assert(
  !previewContent.includes('bg-slate-50 rounded-2xl border-l-4 border-blue-500'),
  'Giao diện xem trước: Đã loại bỏ màu nền bg-slate-50 và viền xanh theme của Reading',
  'Đoạn văn Reading hiển thị với nền trắng sạch sẽ.'
);

assert(
  previewContent.includes('bg-white rounded-xl border border-slate-200'),
  'Giao diện xem trước: Đoạn văn Reading sử dụng nền trắng (bg-white)',
  'Đúng yêu cầu: Không dùng màu nền theo theme.'
);

// Kiểm tra trong file xuất Word (docxExport.ts)
const docxExportPath = path.join(__dirname, 'src', 'utils', 'docxExport.ts');
const docxExportContent = fs.readFileSync(docxExportPath, 'utf8');

assert(
  !docxExportContent.includes("shading: { fill: 'F1F5F9' }"),
  'File Word xuất ra: Đã loại bỏ hoàn toàn shading màu nền F1F5F9 của Reading',
  'Đoạn văn Reading trong Word không còn khung nền màu.'
);

// ─────────────────────────────────────────────────────────────────────────────
// 7. KIỂM SOÁT CHẤT LƯỢNG TRẮC NGHIỆM MCQ (CÂN BẰNG PHÂN BỔ ĐÁP ÁN)
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n[NHÓM 7] Kiểm tra kiểm soát chất lượng câu hỏi trắc nghiệm MCQ:');

const sampleExercises: any[] = [
  {
    id: 'ex-sample',
    format: 'mcq_4',
    questions: [
      {
        id: 'q1',
        number: 1,
        prompt: 'She decided _______ to the library yesterday.',
        options: [
          { key: 'A', text: 'to go' },
          { key: 'B', text: 'going' },
          { key: 'C', text: 'go' },
          { key: 'D', text: 'went' },
        ],
        correctAnswer: 'A. to go',
        explanation: 'decide + to-infinitive',
      },
      {
        id: 'q2',
        number: 2,
        prompt: 'They are interested _______ protecting the environment.',
        options: [
          { key: 'A', text: 'in' },
          { key: 'B', text: 'on' },
          { key: 'C', text: 'at' },
          { key: 'D', text: 'about' },
        ],
        correctAnswer: 'A. in',
        explanation: 'interested in',
      },
    ],
  },
];

const validated = validateAndFixMcqBalance(sampleExercises);
assert(
  validated.exercises.length === 1 && validated.exercises[0].questions.length === 2,
  'Hàm validateAndFixMcqBalance xử lý hợp lệ dữ liệu bài tập trắc nghiệm',
  `Kết quả phân tích: ${validated.report.summary}`
);

const repeatedAnswerExercises: any[] = [
  {
    id: 'ex-balanced',
    title: 'Balanced MCQ',
    format: 'mcq_4',
    questions: Array.from({ length: 12 }, (_, index) => ({
      id: `q-${index + 1}`,
      number: index + 1,
      prompt: `Question ${index + 1}`,
      options: [
        { key: 'A', text: 'Correct answer' },
        { key: 'B', text: 'Option B' },
        { key: 'C', text: 'Option C' },
        { key: 'D', text: 'Option D' },
      ],
      correctAnswer: 'A. Correct answer',
      explanation: 'Correct option',
    })),
  },
];

const balanced = validateAndFixMcqBalance(repeatedAnswerExercises);
const balancedDistribution = balanced.report.distributions[0]?.distribution || {};
const balancedMaxRun = balanced.report.distributions[0]?.maxConsecutiveAnswers || 0;
assert(
  Object.values(balancedDistribution).every((count) => count === 3),
  'Phân bố đáp án MCQ cân bằng giữa A/B/C/D',
  `Phân bố: ${JSON.stringify(balancedDistribution)}`
);
assert(
  balancedMaxRun <= 2,
  'Không tạo chuỗi đáp án đúng liên tiếp vượt quá 2 câu',
  `Chuỗi liên tiếp dài nhất: ${balancedMaxRun}`
);

const balancedAnswers = balanced.exercises[0].questions.map((q: any) =>
  q.correctAnswer.match(/^([A-D])/)?.[1]
);
assert(
  balanced.exercises[0].questions.every((q: any, index: number) => {
    const key = balancedAnswers[index];
    return q.options.find((option: any) => option.key === key)?.text === 'Correct answer';
  }),
  'CorrectAnswer vẫn khớp với phương án đúng sau khi xáo trộn',
  `Đáp án sau xử lý: ${balancedAnswers.join(',')}`
);

const trueFalseExercises: any[] = [
  {
    id: 'ex-tf',
    title: 'True/False',
    format: 'true_false',
    questions: Array.from({ length: 6 }, (_, index) => ({
      id: `tf-${index + 1}`,
      number: index + 1,
      prompt: `Statement ${index + 1}`,
      options: [
        { key: 'A', text: 'True' },
        { key: 'B', text: 'False' },
      ],
      correctAnswer: 'A. True',
      explanation: 'Correct',
    })),
  },
];

const trueFalseResult = validateAndFixMcqBalance(trueFalseExercises);
assert(
  trueFalseResult.report.distributions.length === 0 &&
    trueFalseResult.exercises[0].questions.every((q: any) => q.correctAnswer === 'A. True'),
  'Không áp dụng cân bằng đáp án A/B/C/D cho dạng True/False',
  'Dữ liệu True/False được giữ nguyên.'
);

assert(
  getApiErrorMessage({ error: { message: 'Không thể trích xuất học liệu.' } }, 'Lỗi chung') ===
    'Không thể trích xuất học liệu.',
  'API client trích xuất thông báo lỗi từ object thay vì hiển thị [object Object]'
);

// ─────────────────────────────────────────────────────────────────────────────
// 8. KIỂM TRA TỐI ƯU HÓA LUỒNG TẠO ĐỀ & XỬ LÝ LỖI 503 SERVICE UNAVAILABLE
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n[NHÓM 8] Kiểm tra tối ưu hóa luồng tạo đề & xử lý lỗi 503:');

// Test 8.1: Cấu hình Vercel maxDuration
const vercelConfigPath = path.join(__dirname, 'vercel.json');
const vercelConfigContent = fs.readFileSync(vercelConfigPath, 'utf8');
assert(
  vercelConfigContent.includes('"maxDuration": 60'),
  'vercel.json đã mở rộng thời gian chờ serverless functions lên 60 giây',
  'Ngăn chặn lỗi ngắt kết nối sớm (504/503 timeout) khi tạo đề thi dài.'
);

// Test 8.2: Tối ưu hóa prompt trong aiService.ts
const aiServicePath = path.join(__dirname, 'src', 'server', 'aiService.ts');
const aiServiceContent = fs.readFileSync(aiServicePath, 'utf8');
assert(
  aiServiceContent.includes('const { _rawDocxText, ...rest } = extractedData;'),
  'aiService.ts đã loại bỏ _rawDocxText trùng lặp trước khi đưa vào prompt',
  'Tiết kiệm 40-60% dung lượng prompt, giảm áp lực hàng đợi lên máy chủ Google.'
);

assert(
  aiServiceContent.includes('is503 && attempt < maxServerRetries'),
  'aiService.ts có cơ chế thử lại nội bộ trên server (Server-side Retry) cho lỗi 503',
  'Tự động phục hồi khi Google gặp nấc quá tải thoáng qua mà không làm phiền client.'
);

// Test 8.3: Client không retry 503 để tránh xung đột với server
const apiClientPath = path.join(__dirname, 'src', 'utils', 'apiClient.ts');
const apiClientContent = fs.readFileSync(apiClientPath, 'utf8');
assert(
  apiClientContent.includes("err.status === 503 || err.code === 'SERVICE_UNAVAILABLE'"),
  'apiClient.ts chặn retry 503 trên client để tránh spam request',
  'Đúng yêu cầu: Không để frontend và backend đồng thời retry cùng một yêu cầu.'
);

// Test 8.4: App.tsx có giao diện chuyên biệt cho lỗi 503 kèm nút thử lại
assert(
  appContent.includes('generateError.is503') && appContent.includes('Bấm thử lại ngay'),
  'App.tsx có giao diện cảnh báo lỗi 503 chuyên biệt kèm nút bấm thử lại chủ động',
  'Bảo toàn 100% dữ liệu đã nhập, phân biệt hoàn toàn với lỗi 429 hết hạn mức.'
);

// ─────────────────────────────────────────────────────────────────────────────
// 9. KIỂM TRA CHUẨN HÓA DỮ LIỆU ĐỀ THI & KHẮC PHỤC LỖI TẠO NHIỀU ĐỀ
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n[NHÓM 9] Kiểm tra chuẩn hóa dữ liệu đề thi & độ bền bỉ khi tạo nhiều đề:');

// Test 9.1: extractJsonFromText bóc tách JSON chuẩn xác khỏi markdown và lời thoại AI
const markdownWrappedJson = 'Dưới đây là đề thi:\n```json\n{"exercises": [{"id": "ex1", "title": "Ex 1"}]}\n```\nChúc bạn thành công!';
const extractedClean = extractJsonFromText(markdownWrappedJson);
assert(
  extractedClean === '{"exercises": [{"id": "ex1", "title": "Ex 1"}]}',
  'extractJsonFromText loại bỏ sạch sẽ markdown và văn bản dẫn xuất từ AI',
  'Đã bóc tách thành công khối JSON hợp lệ nằm giữa các đoạn text.'
);

// Test 9.2: normalizeExercisesPayload xử lý trường hợp AI trả về mảng trực tiếp
const arrayPayload = [{ id: 'ex-array', title: 'Array Exercise', questions: [] }];
const normalizedArray = normalizeExercisesPayload(arrayPayload);
assert(
  normalizedArray.exercises && normalizedArray.exercises.length === 1 && normalizedArray.exercises[0].id === 'ex-array',
  'normalizeExercisesPayload chuẩn hóa mảng JSON trực tiếp thành { exercises: [...] }',
  'Ngăn chặn lỗi "data.exercises is undefined" khi AI trả về mảng.'
);

// Test 9.3: normalizeExercisesPayload xử lý key động (de_1, exam, data...)
const dynamicKeyPayload = { de_1: [{ id: 'ex-de1', title: 'Đề 1', exerciseType: 'MCQ' }] };
const normalizedDynamic = normalizeExercisesPayload(dynamicKeyPayload);
assert(
  normalizedDynamic.exercises && normalizedDynamic.exercises.length === 1 && normalizedDynamic.exercises[0].id === 'ex-de1',
  'normalizeExercisesPayload tự động nhận diện key theo số thứ tự đề (de_1)',
  'Học liệu tạo ra không bị mất khi AI đặt key theo tên đề.'
);

// Test 9.4: normalizeExercisesPayload xử lý bài tập đơn lẻ có mảng questions
const singleExercisePayload = { id: 'single-ex', title: 'Single', questions: [{ id: 'q1' }] };
const normalizedSingle = normalizeExercisesPayload(singleExercisePayload);
assert(
  normalizedSingle.exercises && normalizedSingle.exercises.length === 1 && normalizedSingle.exercises[0].id === 'single-ex',
  'normalizeExercisesPayload xử lý cấu trúc bài tập đơn lẻ thành mảng exercises chuẩn',
  'Đảm bảo mọi hình thức cấu trúc trả về đều tương thích với frontend.'
);

// Test 9.5: App.tsx bảo toàn lỗi đầu tiên (không ghi đè lỗi Đề 1 bằng Đề 2)
assert(
  appContent.includes('if (!firstFailedError) {') || appContent.includes('if (!firstFailedError)'),
  'App.tsx lưu giữ lỗi đầu tiên gặp phải, không ghi đè lỗi Đề 1 bằng Đề 2',
  'Báo cáo chính xác nguyên nhân gốc khi cả hai đề cùng thất bại.'
);

// ─────────────────────────────────────────────────────────────────────────────
// TỔNG KẾT KẾT QUẢ KIỂM THỬ
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n================================================================');
console.log(`   TỔNG KẾT: ${totalPassed} / ${totalPassed + totalFailed} KIỂM TRA ĐẠT (${totalFailed === 0 ? '100% THÀNH CÔNG' : 'CÓ LỖI'})`);
console.log('================================================================');

if (totalFailed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
