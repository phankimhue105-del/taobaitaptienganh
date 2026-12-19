import { generateExercisesService, parseAndFormatAIError } from '../src/server/aiService.js';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '4.5mb',
    },
  },
};

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed. Vui lòng sử dụng phương thức POST.' });
  }

  const requestStartedAt = Date.now();
  let variantNum = 1;
  let totalNum = 1;

  try {
    const bodyParseStartedAt = Date.now();
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    console.info(
      `[api/generate-exercises] stage=body_parse elapsed_ms=${Date.now() - bodyParseStartedAt}`
    );
    const { rawMaterial, extractedData, parameters, examVariant = 1, totalExams = 1 } = body;
    variantNum = Number(examVariant) || 1;
    totalNum = Number(totalExams) || 1;

    console.info(
      `[api/generate-exercises] stage=validation variant=${variantNum}/${totalNum} forms=${parameters?.length || 0}`
    );

    if (!parameters || !Array.isArray(parameters) || parameters.length === 0) {
      return res.status(400).json({
        error: 'Chưa có bài tập nào. Vui lòng cấu hình ít nhất một bài tập.',
      });
    }

    const serviceStartedAt = Date.now();
    const result = await generateExercisesService({ rawMaterial, extractedData, parameters, examVariant: variantNum, totalExams: totalNum });
    console.info(
      `[api/generate-exercises] stage=service_complete elapsed_ms=${Date.now() - serviceStartedAt} total_ms=${Date.now() - requestStartedAt} exercises=${result.exercises?.length || 0}`
    );
    return res.status(200).json(result);
  } catch (error: any) {
    console.error(
      `[api/generate-exercises] stage=request_failed variant=${variantNum}/${totalNum} total_ms=${Date.now() - requestStartedAt}`,
      error?.message || error
    );
    const formatted = parseAndFormatAIError(error);
    return res.status(formatted.status).json({
      error: formatted.message,
      code: formatted.code,
      quotaType: formatted.quotaType,
      model: formatted.model,
      isDailyQuotaExhausted: formatted.isDailyQuotaExhausted,
    });
  }
}
