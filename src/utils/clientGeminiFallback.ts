import type {
  GoogleGenAI,
  Type as GeminiSchemaType,
  ThinkingLevel as GeminiThinkingLevel,
} from '@google/genai';

const Type = {
  TYPE_UNSPECIFIED: 'TYPE_UNSPECIFIED',
  STRING: 'STRING',
  NUMBER: 'NUMBER',
  INTEGER: 'INTEGER',
  BOOLEAN: 'BOOLEAN',
  ARRAY: 'ARRAY',
  OBJECT: 'OBJECT',
} as unknown as typeof GeminiSchemaType;

const ThinkingLevel = {
  THINKING_LEVEL_UNSPECIFIED: 'THINKING_LEVEL_UNSPECIFIED',
  MINIMAL: 'MINIMAL',
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
} as unknown as typeof GeminiThinkingLevel;

let _clientMammothMod: any = null;
async function getClientMammoth() {
  if (!_clientMammothMod) {
    const mod = await import('mammoth');
    _clientMammothMod = (mod as any).default || mod;
  }
  return _clientMammothMod;
}
import { sanitizeExamObject, isAnswerWithDiagram, generateSvgForQuestion } from './vietnameseHelper';
import { loadSavedLicenseInfo } from './licenseManager';
import {
  ensureTraditionalLearningObjectives,
  ensureCV7991LearningObjectives,
  inferKnowledgeUnitsForTopic,
  buildStrictCurriculumLockInstruction,
  buildTextbookReferenceInstruction,
} from './gdpt2018';

function buildClientContentsWithTextbookPdf(userPrompt: string, textbookData?: any): any {
  const hasBase64 = Boolean(textbookData?.base64Data);
  const extractedLen = (textbookData?.extractedText || '').trim().length;
  if (hasBase64 && extractedLen < 200) {
    return [
      {
        inlineData: {
          data: textbookData.base64Data,
          mimeType: textbookData.mimeType || 'application/pdf',
        },
      },
      { text: userPrompt },
    ];
  }
  return userPrompt;
}
import {
  normalizeAndSyncTraditionalMatrix,
  syncConfiguredTopicsFromMatrixItems,
  buildQuestionBlueprintFromSpec,
  enforceExamPaperMatchesBlueprint,
} from './traditionalCalculations';
import {
  parseQuestionsFromOriginalExamText,
  normalizeAndEnsureSimilarExamQuestions,
} from './examVariantHelper';
import {
  buildMatrixSlotBlueprint,
  extractImagesFromHtmlAndConvertMarkers,
} from './matrixDocumentExtractor';
import {
  ANALYZE_MATRIX_SYSTEM_PROMPT,
  ANALYZE_MATRIX_RESPONSE_SCHEMA,
  buildAnalyzeMatrixContents,
  normalizeAnalyzedMatrix,
  buildDynamicUploadedExamSchema,
  buildGenerateFromUploadedMatrixSystemPrompt,
  buildGenerateExamFromMatrixContents,
  finalizeGeneratedMatrixExam,
  fillMissingAnswerDiagramsOnExam,
} from './uploadedMatrixPrompts';
import {
  repairExamDiagramsUsingCaller,
  searchWikimediaCommonsImages,
  generateGoogleEducationalImage,
  REGENERATE_DIAGRAM_SYSTEM_PROMPT,
  buildRegenerateDiagramUserPrompt,
} from './diagramRepairAndWebImage';

export function safeParseJsonText(rawText: string, fallback: any = {}): any {
  if (!rawText || typeof rawText !== 'string') return fallback;
  const trimmed = rawText.trim();
  if (!trimmed) return fallback;

  try {
    return JSON.parse(trimmed);
  } catch (_) {
    // Strip markdown code fences if present
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
      try {
        return JSON.parse(fenceMatch[1].trim());
      } catch (_) {}
    }

    // Try extracting outermost JSON object or array
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    const firstBracket = trimmed.indexOf('[');
    const lastBracket = trimmed.lastIndexOf(']');

    if (
      firstBracket !== -1 &&
      lastBracket > firstBracket &&
      (firstBrace === -1 || firstBracket < firstBrace)
    ) {
      try {
        return JSON.parse(trimmed.slice(firstBracket, lastBracket + 1));
      } catch (_) {}
    }

    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
      } catch (_) {}
    }
  }

  throw new Error('Không thể phân tích cú pháp JSON từ phản hồi của AI.');
}

let _ClientGoogleGenAICtor: any = null;
async function getClientGenAI(apiKey: string): Promise<GoogleGenAI> {
  if (!_ClientGoogleGenAICtor) {
    const mod = await import('@google/genai');
    _ClientGoogleGenAICtor = mod.GoogleGenAI;
  }
  return new _ClientGoogleGenAICtor({ apiKey: apiKey.trim() });
}

const CLIENT_STRONGEST_GEMINI_MODELS = [
  'gemini-helium',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.1-pro-preview',
  'gemini-2.5-flash',
];

const clientUnavailableModelUntil = new Map<string, number>();

async function callClientGeminiWithFallback(
  ai: GoogleGenAI,
  options: {
    systemInstruction?: string;
    contents: any;
    responseMimeType?: string;
    responseSchema?: any;
    preferredModel?: string;
    fastMode?: boolean;
    timeoutMs?: number;
  }
) {
  if (typeof window !== 'undefined') {
    const lic = loadSavedLicenseInfo();
    if (!lic.accessAllowed) {
      throw new Error(
        lic.message ||
          'Bản quyền hoặc thời gian dùng thử đã hết hạn. Vui lòng nhập Mã Key mới hoặc liên hệ tác giả để gia hạn.'
      );
    }
  }
  const preferred = options.preferredModel || 'gemini-helium';
  const orderedModels = [preferred, ...CLIENT_STRONGEST_GEMINI_MODELS].filter(
    (m, i, a) => Boolean(m) && a.indexOf(m) === i
  );
  const now = Date.now();
  const activeModels = orderedModels.filter((m) => (clientUnavailableModelUntil.get(m) || 0) <= now);
  const modelsToTry = activeModels.length > 0 ? activeModels : orderedModels;

  let lastError: any = null;

  for (const model of modelsToTry) {
    let stripThinking = false;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const config: any = {};
        if (options.systemInstruction) config.systemInstruction = options.systemInstruction;
        if (options.responseMimeType) config.responseMimeType = options.responseMimeType;
        if (options.responseSchema) config.responseSchema = options.responseSchema;
        if (!stripThinking) {
          if (
            model === 'gemini-helium' ||
            model === 'gemini-4-neon' ||
            model === 'gemini-4-carbon' ||
            model === 'gemini-4-hydrogen' ||
            model === 'gemini-3.8-flash'
          ) {
            config.thinkingConfig = {
              thinkingLevel: options.fastMode ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
            };
          } else if (model === 'gemini-3.1-pro-preview') {
            config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          }
        }

        const abortController = options.timeoutMs && options.timeoutMs > 0 ? new AbortController() : null;
        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        if (abortController && options.timeoutMs) {
          config.abortSignal = abortController.signal;
          timeoutId = setTimeout(() => abortController.abort(), options.timeoutMs);
        }

        let response: any;
        try {
          response = await ai.models.generateContent({
            model,
            contents: options.contents,
            config,
          });
        } finally {
          if (timeoutId) clearTimeout(timeoutId);
        }

        if (response && response.text) {
          return response;
        }
      } catch (err: any) {
        lastError = err;
        const msg = String(err?.message || err);
        const lowerMsg = msg.toLowerCase();
        if (err?.name === 'AbortError' || lowerMsg.includes('aborted') || lowerMsg.includes('timeout')) {
          clientUnavailableModelUntil.set(model, Date.now() + 60 * 1000);
          break;
        }
        if (
          !stripThinking &&
          attempt < 2 &&
          (lowerMsg.includes('thinkingconfig') || lowerMsg.includes('thinking_level') || lowerMsg.includes('thinking level'))
        ) {
          stripThinking = true;
          continue;
        }
        if (lowerMsg.includes('404') || lowerMsg.includes('not_found') || lowerMsg.includes('is not found')) {
          clientUnavailableModelUntil.set(model, Date.now() + 30 * 60 * 1000);
        } else if (lowerMsg.includes('429') || lowerMsg.includes('resource_exhausted')) {
          clientUnavailableModelUntil.set(model, Date.now() + 60 * 1000);
        }
        const isTransientServer =
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('500');
        if (isTransientServer && attempt < 2) {
          await new Promise((r) => setTimeout(r, 600));
          continue;
        }
        break;
      }
    }
  }

  throw lastError || new Error('Không thể kết nối tới dịch vụ Gemini AI.');
}

function cleanObjectivesClient(text: string): string {
  if (!text) return '';
  const cleaned = text
    .replace(/\s*[\(\[]\s*(\d+(\.\d+)+[a-z]?(\s*[,;]\s*\d+(\.\d+)+[a-z]?)*)\s*[\)\]]/gi, '')
    .replace(/\s*[\(\[]\s*[a-z0-9]+(\.[a-z0-9]+){2,}\s*[\)\]]/gi, '')
    .replace(/\s*[\(\[]\s*\d+\.\d+.*?\s*[\)\]]/gi, '')
    .replace(/[-•+*]?\s*Nhận biết,\s*nêu được các kiến thức trọng tâm theo yêu cầu cần đạt\s*:\s*/gi, '- ')
    .replace(/[-•+*]?\s*Hiểu,\s*giải thích và phân tích được các nội dung theo yêu cầu cần đạt\s*:\s*/gi, '- ')
    .replace(/[-•+*]?\s*Vận dụng giải bài tập và xử lí tình huống thực tế theo yêu cầu cần đạt\s*:\s*/gi, '- ')
    .replace(/[-•+*]?\s*Vận dụng cao giải quyết tình huống thực tiễn về\s*:\s*/gi, '- ')
    .replace(/[-•+*]?\s*Nhận biết,\s*nêu được kiến thức cốt lõi\s*:\s*/gi, '- ');
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const resultLines: string[] = [];
  for (const line of lines) {
    const subItems = line.split(/(?<=[.;])\s*(?=[-•+*]|\b[A-ZÀ-Ỹ])/);
    for (let item of subItems) {
      item = item
        .trim()
        .replace(/^[-•+*]\s*/, '')
        .replace(/^(Nhận biết,\s*nêu được các kiến thức trọng tâm theo yêu cầu cần đạt|Hiểu,\s*giải thích và phân tích được các nội dung theo yêu cầu cần đạt|Vận dụng giải bài tập và xử lí tình huống thực tế theo yêu cầu cần đạt|Vận dụng cao giải quyết tình huống thực tiễn về|Nhận biết,\s*nêu được kiến thức cốt lõi)\s*:\s*/i, '')
        .trim();
      if (item) resultLines.push(`- ${item}`);
    }
  }
  return resultLines.join('\n');
}

export async function executeClientSideGeminiFallback(
  endpoint: string,
  body: any,
  apiKey: string
): Promise<{ ok: boolean; status: number; data?: any; error?: string }> {
  try {
    if (!apiKey || apiKey.trim().length < 5) {
      return {
        ok: false,
        status: 400,
        error: 'Vui lòng nhập mã Gemini API Key hợp lệ trong mục "API Key" trên thanh công cụ.',
      };
    }

    const ai = await getClientGenAI(apiKey);

    // 1. Verify API key
    if (endpoint.includes('/api/verify-api-key')) {
      const response = await callClientGeminiWithFallback(ai, {
        preferredModel: 'gemini-helium',
        fastMode: true,
        contents: 'Ping: trả về duy nhất chữ "PONG".',
      });
      return {
        ok: true,
        status: 200,
        data: {
          success: true,
          message: 'Kết nối API Key thành công! Mã khóa hoàn toàn hợp lệ và hoạt động tốt.',
          reply: response.text?.trim() || 'PONG',
        },
      };
    }

    // 1b. Extract Textbook PDF Content (client Gemini fallback)
    if (endpoint.includes('/api/extract-textbook-content')) {
      const { fileName, base64Data, fileText, subject, grade, bookSeries } = body || {};
      let extractedText = typeof fileText === 'string' ? fileText.trim() : '';
      if (!extractedText && base64Data) {
        const res = await callClientGeminiWithFallback(ai, {
          preferredModel: 'gemini-helium',
          contents: [
            {
              inlineData: {
                data: base64Data,
                mimeType: 'application/pdf',
              },
            },
            {
              text: `Hãy trích xuất nguyên văn các mục, tên bài học, khái niệm cốt lõi, phân loại, tính chất, công thức, ví dụ và Yêu cầu cần đạt có trong tài liệu Sách giáo khoa này (${bookSeries || ''} ${subject || ''} ${grade ? `Lớp ${grade}` : ''}). Giữ nguyên thuật ngữ và phân loại đúng theo sách giáo khoa, trình bày gọn gàng theo từng bài/mục.`,
            },
          ],
        });
        extractedText = (res.text || '').trim();
      }
      if (!extractedText) {
        return { ok: false, status: 400, error: 'Không thể trích xuất văn bản từ file Sách giáo khoa.' };
      }
      return {
        ok: true,
        status: 200,
        data: {
          success: true,
          data: {
            fileName: fileName || 'sgk',
            extractedText: extractedText.slice(0, 60000),
            charCount: Math.min(extractedText.length, 60000),
          },
        },
      };
    }

    // 1c. Fetch Textbook Link (static hosting client fallback)
    if (endpoint.includes('/api/fetch-textbook-link')) {
      const { url, title } = body || {};
      const rawUrl = String(url || '').trim();
      if (!rawUrl) {
        return { ok: false, status: 400, error: 'Thiếu đường dẫn URL tài liệu.' };
      }
      let hostname = '';
      try {
        hostname = new URL(rawUrl).hostname;
      } catch {
        return { ok: false, status: 400, error: 'Đường dẫn URL không hợp lệ.' };
      }
      try {
        const resp = await fetch(rawUrl, { method: 'GET' });
        if (resp.ok && (resp.headers.get('content-type') || '').includes('text')) {
          const text = (await resp.text())
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 30000);
          if (text.length > 50) {
            return {
              ok: true,
              status: 200,
              data: { success: true, data: { url: rawUrl, title: title || hostname, status: 'fetched', extractedText: text } },
            };
          }
        }
      } catch (_) {
        // External sites often block browser CORS requests on static hosting; preserve the attached URL cleanly
      }
      return {
        ok: true,
        status: 200,
        data: {
          success: true,
          data: {
            url: rawUrl,
            title: title || hostname,
            status: 'saved_only',
            extractedText: '',
            warning: 'Trang web ngoài chặn đọc tự động qua trình duyệt (CORS). Link vẫn đã được gắn vào hồ sơ để tham chiếu.',
          },
        },
      };
    }

    // 2. Generate GDPT 2018 Objectives
    if (endpoint.includes('/api/generate-gdpt-objectives')) {
      const { subject, grade, topicName, unitName, coreObjectives, includeAdvanced = false, textbookData } = body || {};
      const cleanCore = typeof coreObjectives === 'string' ? coreObjectives.trim() : '';
      if (cleanCore) {
        const guardedDirect = includeAdvanced
          ? ensureTraditionalLearningObjectives(
              { unitName: unitName || '', topicName: topicName || '', customObjectivesRaw: cleanCore, userProvidedObjectives: true },
              subject || '',
              grade || ''
            )
          : ensureCV7991LearningObjectives(
              { unitName: unitName || '', topicName: topicName || '', customObjectivesRaw: cleanCore, userProvidedObjectives: true },
              subject || '',
              grade || ''
            );
        return { ok: true, status: 200, data: { success: true, data: guardedDirect } };
      }

      const schemaProps: Record<string, any> = {
        recognition: { type: Type.STRING },
        comprehension: { type: Type.STRING },
        application: { type: Type.STRING },
      };
      const reqFields = ['recognition', 'comprehension', 'application'];
      if (includeAdvanced) {
        schemaProps.advanced = { type: Type.STRING };
        reqFields.push('advanced');
      }
      const textbookNote = buildTextbookReferenceInstruction(textbookData, subject || '', grade || '');
      const promptText = `Hãy phân tích và viết Yêu cầu cần đạt chuẩn CT GDPT 2018 cho:\n- Môn học: ${subject || 'Khoa học tự nhiên'}\n- Khối lớp: ${grade || '7'}\n- Chủ đề: ${topicName || ''}\n- Đơn vị kiến thức / Bài học: ${unitName || ''}${textbookNote ? `\n\n${textbookNote}` : ''}`;
      const response = await callClientGeminiWithFallback(ai, {
        systemInstruction: `Bạn là chuyên gia thẩm định chương trình giáo dục phổ thông Việt Nam (CT GDPT 2018 và CV 7991/BGDĐT-GDTrH). Nếu có tài liệu Sách giáo khoa hoặc file chứa Yêu cầu cần đạt đính kèm, BẮT BUỘC dựa trực tiếp vào nội dung tài liệu đó để viết Bản đặc tả Yêu cầu cần đạt cho môn học "${subject || ''}", khối lớp "${grade || ''}", đơn vị kiến thức "${unitName || ''}" với các mức độ: recognition (Nhận biết), comprehension (Thông hiểu), application (Vận dụng)${includeAdvanced ? ', advanced (Vận dụng cao)' : ''}. Viết bằng ngôn ngữ phổ thông cụ thể, dễ hiểu theo SGK hiện hành (cấm dùng từ ngữ hàn lâm, quá cấp độ hoặc nhầm sang môn/lớp khác). Mỗi ý bắt đầu bằng dấu '- '.
${buildStrictCurriculumLockInstruction(subject || 'Khoa học tự nhiên', grade || '7')}`,
        contents: buildClientContentsWithTextbookPdf(promptText, textbookData),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: schemaProps,
          required: reqFields,
        },
      });
      const parsedData = safeParseJsonText(response.text || '{}', {});
      const guarded = includeAdvanced
        ? ensureTraditionalLearningObjectives(
            { unitName: unitName || '', topicName: topicName || '', learningObjectives: parsedData },
            subject || '',
            grade || ''
          )
        : ensureCV7991LearningObjectives(
            { unitName: unitName || '', topicName: topicName || '', learningObjectives: parsedData },
            subject || '',
            grade || ''
          );
      return { ok: true, status: 200, data: { success: true, data: guarded } };
    }

    // 3. Regenerate Diagram
    if (endpoint.includes('/api/regenerate-diagram')) {
      const { userPrompt, questionText = '', subject = '', grade = '', currentSvg = '', currentCaption = '' } = body || {};
      const response = await callClientGeminiWithFallback(ai, {
        systemInstruction: REGENERATE_DIAGRAM_SYSTEM_PROMPT,
        contents: buildRegenerateDiagramUserPrompt({
          userPrompt,
          questionText,
          subject,
          grade,
          currentSvg,
          currentCaption,
        }),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            imageSvg: { type: Type.STRING },
            imageDescription: { type: Type.STRING },
          },
          required: ['imageSvg', 'imageDescription'],
        },
        preferredModel: 'gemini-helium',
        timeoutMs: 22000,
      });
      const parsed = safeParseJsonText(response.text || '{}', {});
      return {
        ok: true,
        status: 200,
        data: {
          success: true,
          imageSvg: parsed.imageSvg,
          imageDescription: parsed.imageDescription || 'Hình vẽ minh họa theo yêu cầu',
        },
      };
    }

    // 4. Solve Traditional Answers
    if (endpoint.includes('/api/solve-traditional-answers')) {
      const { multipleChoiceQuestions, essayQuestions, subject, grade } = body || {};
      const response = await callClientGeminiWithFallback(ai, {
        systemInstruction: `Bạn là chuyên gia thẩm định và giải đề thi hàng đầu Việt Nam môn ${subject || 'Khoa học tự nhiên'} Lớp ${grade || '7'}.
Giải chính xác từng câu hỏi trắc nghiệm và viết lời giải chi tiết cụ thể cho từng câu tự luận (detailedSolution và guideSteps).
TUYỆT ĐỐI KHÔNG viết chung chung kiểu "Liệt kê đầy đủ 04 quy tắc", mà phải liệt kê trực tiếp đầy đủ nội dung câu trả lời hoặc công thức, thay số, kết quả. Nếu câu hỏi yêu cầu vẽ hình chiếu/mạch điện/tia sáng/biểu diễn lực/đồ thị, bắt buộc cung cấp mã SVG trong answerImageSvg.`,
        contents: `PHẦN TRẮC NGHIỆM:\n${JSON.stringify(multipleChoiceQuestions || [])}\n\nPHẦN TỰ LUẬN:\n${JSON.stringify(essayQuestions || [])}`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            multipleChoiceAnswers: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNumber: { type: Type.INTEGER },
                  correctAnswer: { type: Type.STRING, enum: ['A', 'B', 'C', 'D'] },
                  explanation: { type: Type.STRING },
                },
                required: ['questionNumber', 'correctAnswer'],
              },
            },
            essayAnswers: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNumber: { type: Type.INTEGER },
                  detailedSolution: { type: Type.STRING },
                  answerImageSvg: { type: Type.STRING },
                  answerImageDescription: { type: Type.STRING },
                  guideSteps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        stepText: { type: Type.STRING },
                        points: { type: Type.NUMBER },
                      },
                      required: ['stepText', 'points'],
                    },
                  },
                },
                required: ['questionNumber', 'detailedSolution', 'guideSteps'],
              },
            },
          },
          required: ['multipleChoiceAnswers', 'essayAnswers'],
        },
      });
      const parsedData = safeParseJsonText(response.text || '{}', {});
      if (Array.isArray(parsedData.essayAnswers) && Array.isArray(essayQuestions)) {
        parsedData.essayAnswers.forEach((ans: any) => {
          const origQ = essayQuestions.find((q: any) => q.questionNumber === ans.questionNumber);
          const mergedQ = { ...(origQ || {}), ...ans };
          if (isAnswerWithDiagram(mergedQ, subject) && (!ans.answerImageSvg || !ans.answerImageSvg.includes('<svg'))) {
            ans.answerImageSvg = generateSvgForQuestion(
              `${origQ?.questionText || ''} ${ans.detailedSolution || ''}`,
              ans.answerImageDescription || origQ?.imageDescription || '',
              subject || 'Khoa học tự nhiên',
              grade || '7'
            );
            ans.answerImageDescription = ans.answerImageDescription || `Hình vẽ đáp án Câu ${ans.questionNumber}`;
          }
        });
      }
      return { ok: true, status: 200, data: { success: true, data: parsedData } };
    }

    // 5. Generate Traditional Exam / Matrix
    if (endpoint.includes('/api/generate-traditional-exam')) {
      const {
        subject,
        grade,
        academicYear = '2026 - 2027',
        examType,
        duration,
        schoolName,
        departmentName = 'UBND PHƯỜNG BÁCH QUANG',
        topicsText,
        configuredTopics,
        totalScore = 10.0,
        multipleChoiceScore = 7.0,
        essayScore = 3.0,
        pointPerMC = 0.25,
        mcCount: inputMCCount,
        essayCount = 3,
        ratioRecognition = 40,
        ratioComprehension = 30,
        ratioApplication = 20,
        ratioAdvancedApplication = 10,
        additionalNotes,
        onlyMatrixAndSpec = false,
        textbookData,
      } = body || {};

      const actualPointPerMC = Number(pointPerMC) || 0.25;
      const actualMCScore = Number(multipleChoiceScore) || 7.0;
      const actualEssayScore = Number(essayScore) || 3.0;
      const actualTotalScore = Number(totalScore) || 10.0;
      const mcCount = inputMCCount || Math.round(actualMCScore / actualPointPerMC);

      let topicsPrompt = '';
      if (configuredTopics && Array.isArray(configuredTopics) && configuredTopics.length > 0) {
        topicsPrompt = configuredTopics
          .map((ct: any, idx: number) => {
            const units = Array.isArray(ct.units)
              ? ct.units
                  .map((u: any) => (typeof u === 'string' ? u : u.unitName || '').trim())
                  .filter(Boolean)
                  .join('; ')
              : (ct.unitName || '').trim();
            const userObjStr =
              ct.learningObjectives && String(ct.learningObjectives).trim().length > 0
                ? ` - Yêu cầu cần đạt do người dùng nhập cho chủ đề này (TUYỆT ĐỐI GIỮ NGUYÊN NGUYÊN VĂN 100%, KHÔNG ĐƯỢC TỰ Ý THÊM BỚT HAY VIẾT LẠI): ${String(ct.learningObjectives).trim()}`
                : '';
            const suggestedUnits = !units ? inferKnowledgeUnitsForTopic(ct.topicName || `Chủ đề ${idx + 1}`, subject, grade) : [];
            return `Chủ đề ${idx + 1}: "${ct.topicName}" (${ct.allocatedScore} điểm)${
              units
                ? ` - Đơn vị kiến thức: ${units}`
                : ` - Đơn vị kiến thức: (Để trống -> Tự động phân tích thành các đơn vị kiến thức ${idx + 1}.1, ${idx + 1}.2... phù hợp CT GDPT 2018. Gợi ý: ${suggestedUnits.join('; ')})`
            }${userObjStr}`;
          })
          .join('\n');
      } else {
        topicsPrompt = topicsText || 'Tự động chọn các chủ đề trọng tâm chuẩn SGK GDPT 2018';
      }

      const schema: any = {
        type: Type.OBJECT,
        properties: {
          titleInfo: {
            type: Type.OBJECT,
            properties: {
              departmentName: { type: Type.STRING },
              schoolName: { type: Type.STRING },
              examTitle: { type: Type.STRING },
              subject: { type: Type.STRING },
              grade: { type: Type.STRING },
              academicYear: { type: Type.STRING },
              durationMinutes: { type: Type.INTEGER },
            },
            required: ['departmentName', 'schoolName', 'examTitle', 'subject', 'grade', 'durationMinutes'],
          },
          scoreConfig: {
            type: Type.OBJECT,
            properties: {
              totalScore: { type: Type.NUMBER },
              multipleChoiceScore: { type: Type.NUMBER },
              multipleChoiceCount: { type: Type.INTEGER },
              pointPerMC: { type: Type.NUMBER },
              essayScore: { type: Type.NUMBER },
              essayCount: { type: Type.INTEGER },
              ratioRecognition: { type: Type.NUMBER },
              ratioComprehension: { type: Type.NUMBER },
              ratioApplication: { type: Type.NUMBER },
              ratioAdvancedApplication: { type: Type.NUMBER },
            },
            required: ['totalScore', 'multipleChoiceScore', 'essayScore'],
          },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                topicIndex: { type: Type.INTEGER },
                topicName: { type: Type.STRING },
                unitCode: { type: Type.STRING },
                unitName: { type: Type.STRING },
                recognition: {
                  type: Type.OBJECT,
                  properties: { tn: { type: Type.INTEGER }, tl: { type: Type.INTEGER } },
                  required: ['tn', 'tl'],
                },
                comprehension: {
                  type: Type.OBJECT,
                  properties: { tn: { type: Type.INTEGER }, tl: { type: Type.INTEGER } },
                  required: ['tn', 'tl'],
                },
                application: {
                  type: Type.OBJECT,
                  properties: { tn: { type: Type.INTEGER }, tl: { type: Type.INTEGER } },
                  required: ['tn', 'tl'],
                },
                advanced: {
                  type: Type.OBJECT,
                  properties: { tn: { type: Type.INTEGER }, tl: { type: Type.INTEGER } },
                  required: ['tn', 'tl'],
                },
                rowScore: { type: Type.NUMBER },
                learningObjectives: {
                  type: Type.OBJECT,
                  properties: {
                    recognition: { type: Type.STRING },
                    comprehension: { type: Type.STRING },
                    application: { type: Type.STRING },
                    advanced: { type: Type.STRING },
                  },
                  required: ['recognition', 'comprehension', 'application', 'advanced'],
                },
                questionCodes: {
                  type: Type.OBJECT,
                  properties: {
                    recognition: { type: Type.STRING },
                    comprehension: { type: Type.STRING },
                    application: { type: Type.STRING },
                    advanced: { type: Type.STRING },
                  },
                },
              },
              required: ['topicIndex', 'topicName', 'unitCode', 'unitName', 'recognition', 'comprehension', 'application', 'advanced', 'learningObjectives'],
            },
          },
        },
        required: ['titleInfo', 'scoreConfig', 'items'],
      };

      if (!onlyMatrixAndSpec) {
        schema.properties.examPaper = {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            departmentHeader: { type: Type.STRING },
            schoolHeader: { type: Type.STRING },
            subjectTitle: { type: Type.STRING },
            academicYear: { type: Type.STRING },
            durationMinutes: { type: Type.INTEGER },
            multipleChoicePartTitle: { type: Type.STRING },
            multipleChoiceQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNumber: { type: Type.INTEGER },
                  questionText: { type: Type.STRING },
                  hasImage: { type: Type.BOOLEAN },
                  imageDescription: { type: Type.STRING },
                  imageSvg: { type: Type.STRING },
                  optionA: { type: Type.STRING },
                  optionB: { type: Type.STRING },
                  optionC: { type: Type.STRING },
                  optionD: { type: Type.STRING },
                  correctAnswer: { type: Type.STRING, enum: ['A', 'B', 'C', 'D'] },
                  explanation: { type: Type.STRING },
                  level: { type: Type.STRING },
                  unitCode: { type: Type.STRING },
                },
                required: ['questionNumber', 'questionText', 'optionA', 'optionB', 'optionC', 'optionD', 'correctAnswer'],
              },
            },
            essayPartTitle: { type: Type.STRING },
            essayQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNumber: { type: Type.INTEGER },
                  points: { type: Type.NUMBER },
                  questionText: { type: Type.STRING },
                  hasImage: { type: Type.BOOLEAN },
                  imageDescription: { type: Type.STRING },
                  imageSvg: { type: Type.STRING },
                  answerImageSvg: { type: Type.STRING },
                  answerImageDescription: { type: Type.STRING },
                  level: { type: Type.STRING },
                  unitCode: { type: Type.STRING },
                  detailedSolution: { type: Type.STRING },
                  guideSteps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        stepText: { type: Type.STRING },
                        points: { type: Type.NUMBER },
                      },
                      required: ['stepText', 'points'],
                    },
                  },
                },
                required: ['questionNumber', 'points', 'questionText', 'detailedSolution', 'guideSteps'],
              },
            },
          },
          required: ['title', 'multipleChoiceQuestions', 'essayQuestions'],
        };
        schema.required.push('examPaper');
      }

      const textbookNoteTrad = buildTextbookReferenceInstruction(textbookData, subject, grade);
      const tradPromptText = `Môn: ${subject} - Lớp: ${grade} - Năm học: ${academicYear}\nKì kiểm tra: ${examType} - Thời gian: ${duration} phút\nTrường: ${schoolName} - Đơn vị: ${departmentName}\nTổng điểm: ${actualTotalScore}đ (TN: ${actualMCScore}đ - ${mcCount} câu; TL: ${actualEssayScore}đ - ${essayCount} câu)\nTỉ lệ: Nhận biết ${ratioRecognition}%, Thông hiểu ${ratioComprehension}%, Vận dụng ${ratioApplication}%, Vận dụng cao ${ratioAdvancedApplication}%\nChủ đề:\n${topicsPrompt}\nGhi chú: ${additionalNotes || 'Không'}${textbookNoteTrad ? `\n\n${textbookNoteTrad}` : ''}`;

      const response = await callClientGeminiWithFallback(ai, {
        systemInstruction: `Bạn là chuyên gia khảo thí Bộ GD&ĐT Việt Nam. Hãy xây dựng Ma trận và Bản đặc tả theo đúng CT GDPT 2018 (môn ${subject}, lớp ${grade}):
- ĐỐI VỚI CHỦ ĐỀ / ĐƠN VỊ KIẾN THỨC MÀ NGƯỜI DÙNG ĐÃ NHẬP YÊU CẦU CẦN ĐẠT: TUYỆT ĐỐI GIỮ NGUYÊN NGUYÊN VĂN 100% nội dung người dùng đã nhập, KHÔNG ĐƯỢC TỰ Ý THÊM, BỚT hay viết lại.
- ĐỐI VỚI CHỦ ĐỀ / ĐƠN VỊ KIẾN THỨC MÀ NGƯỜI DÙNG KHÔNG NHẬP YÊU CẦU CẦN ĐẠT: Nếu có file Sách giáo khoa hoặc tài liệu chứa Yêu cầu cần đạt đính kèm, BẮT BUỘC dựa trực tiếp vào nội dung tài liệu đó để viết Bản đặc tả 4 mức độ (Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao) phù hợp đúng môn học, khối lớp, đơn vị kiến thức bằng ngôn ngữ phổ thông cụ thể, dễ hiểu (TUYỆT ĐỐI CẤM TỪ NGỮ HÀN LÂM hay nhầm môn/lớp, cấm ghi các câu dẫn chung chung như "Nhận biết, nêu được các kiến thức trọng tâm theo yêu cầu cần đạt:").${onlyMatrixAndSpec ? '' : ' Kèm Đề kiểm tra và Hướng dẫn chấm chi tiết cụ thể (detailedSolution liệt kê trực tiếp đầy đủ nội dung câu trả lời, kèm answerImageSvg nếu câu hỏi yêu cầu vẽ hình).'}
BẮT BUỘC TUYỆT ĐỐI VỀ ĐIỂM CHỦ ĐỀ: Điểm tổng của TỪNG chủ đề (tổng điểm TN + TL các đơn vị kiến thức thuộc chủ đề đó) PHẢI BẰNG ĐÚNG CHÍNH XÁC điểm allocatedScore do người dùng nhập. TUYỆT ĐỐI KHÔNG tự ý tăng, giảm hay san điểm từ chủ đề này sang chủ đề khác.
${buildStrictCurriculumLockInstruction(subject, grade)}`,
        contents: buildClientContentsWithTextbookPdf(tradPromptText, textbookData),
        responseMimeType: 'application/json',
        responseSchema: schema,
      });

      const parsedData = safeParseJsonText(response.text || '{}', {});
      const targetScoreConfig = {
        totalScore: actualTotalScore,
        multipleChoiceScore: actualMCScore,
        multipleChoiceCount: mcCount,
        pointPerMC: actualPointPerMC,
        essayScore: actualEssayScore,
        essayCount: Number(essayCount) || 3,
        ratioRecognition: Number(ratioRecognition) || 40,
        ratioComprehension: Number(ratioComprehension) || 30,
        ratioApplication: Number(ratioApplication) || 20,
        ratioAdvancedApplication: Number(ratioAdvancedApplication) || 10,
        ratioMultipleChoice: Math.round((actualMCScore / actualTotalScore) * 100),
        ratioEssay: Math.round((actualEssayScore / actualTotalScore) * 100),
        configuredTopics: Array.isArray(configuredTopics) ? configuredTopics : [],
      };

      if (Array.isArray(parsedData.items)) {
        parsedData.items = parsedData.items.map((it: any) => ({
          ...it,
          learningObjectives: {
            recognition: cleanObjectivesClient(it.learningObjectives?.recognition || ''),
            comprehension: cleanObjectivesClient(it.learningObjectives?.comprehension || ''),
            application: cleanObjectivesClient(it.learningObjectives?.application || ''),
            advanced: cleanObjectivesClient(it.learningObjectives?.advanced || ''),
          },
        }));
      } else {
        parsedData.items = [];
      }

      parsedData.items = normalizeAndSyncTraditionalMatrix(
        parsedData.items,
        targetScoreConfig,
        subject,
        grade
      );

      const syncedConfiguredTopics = syncConfiguredTopicsFromMatrixItems(
        targetScoreConfig.configuredTopics,
        parsedData.items,
        actualPointPerMC
      );

      parsedData.scoreConfig = {
        ...(parsedData.scoreConfig || {}),
        ...targetScoreConfig,
        configuredTopics: syncedConfiguredTopics,
      };

      if (!onlyMatrixAndSpec) {
        parsedData.examPaper = enforceExamPaperMatchesBlueprint(
          parsedData.examPaper || {},
          parsedData.items,
          parsedData.scoreConfig,
          parsedData.titleInfo || {
            departmentName,
            schoolName,
            examTitle: examType,
            subject,
            grade,
            academicYear,
            durationMinutes: duration || 90,
          }
        );

        parsedData.examPaper = await repairExamDiagramsUsingCaller(
          parsedData.examPaper,
          subject || '',
          grade || '',
          async (opts) => {
            const r = await callClientGeminiWithFallback(ai, {
              systemInstruction: opts.systemInstruction,
              contents: opts.contents,
              responseMimeType: 'application/json',
              responseSchema: opts.responseSchema,
              preferredModel: 'gemini-helium',
            });
            return safeParseJsonText(r.text || '[]', []);
          },
          async (opts) => {
            const r = await generateGoogleEducationalImage(ai, opts);
            return r.ok ? r.dataUrl || null : null;
          }
        );
        parsedData.examPaper = sanitizeExamObject(
          fillMissingAnswerDiagramsOnExam(parsedData.examPaper, subject || '', grade || '')
        );
      }
      return { ok: true, status: 200, data: { success: true, data: parsedData } };
    }

    // 6. Regenerate Traditional Exam Paper from existing Matrix & Spec
    if (endpoint.includes('/api/regenerate-traditional-exam-paper')) {
      const { items, scoreConfig, titleInfo, textbookData: bodyTextbookData } = body || {};
      const textbookData = bodyTextbookData || scoreConfig?.textbookData;
      const subject = titleInfo?.subject || 'Khoa học tự nhiên';
      const grade = titleInfo?.grade || '7';
      const blueprint = buildQuestionBlueprintFromSpec(
        items || [],
        scoreConfig || {
          totalScore: 10,
          multipleChoiceScore: 7,
          multipleChoiceCount: 28,
          pointPerMC: 0.25,
          essayScore: 3,
          essayCount: 3,
          ratioRecognition: 40,
          ratioComprehension: 30,
          ratioApplication: 20,
          ratioAdvancedApplication: 10,
          ratioMultipleChoice: 70,
          ratioEssay: 30,
        },
        subject,
        grade
      );

      const mcBlueprintText = blueprint.mcBlueprint
        .map(
          (b) =>
            `- Câu ${b.questionNumber} (Mã ${b.questionCode}, ${b.points}đ, Mức độ: ${b.levelLabel}): [${b.unitCode}] "${b.unitName}" (${b.topicName}). YCCĐ: ${b.requiredObjective.replace(/\n/g, '; ')}`
        )
        .join('\n');

      const essayBlueprintText = blueprint.essayBlueprint
        .map(
          (b) =>
            `- Câu ${b.questionNumber} (Mã ${b.questionCode}, ${b.points} điểm, Mức độ: ${b.levelLabel}): [${b.unitCode}] "${b.unitName}" (${b.topicName}). YCCĐ: ${b.requiredObjective.replace(/\n/g, '; ')}`
        )
        .join('\n');

      const textbookNoteRegen = buildTextbookReferenceInstruction(textbookData, subject, grade);
      const regenPromptText = `Môn: ${subject} - Lớp: ${grade}\nTiêu đề: ${titleInfo?.examTitle || 'ĐỀ KIỂM TRA ĐỊNH KÌ'}\n\nI. CÂU HỎI TRẮC NGHIỆM (${blueprint.mcBlueprint.length} câu):\n${mcBlueprintText}\n\nII. CÂU HỎI TỰ LUẬN (${blueprint.essayBlueprint.length} câu):\n${essayBlueprintText}${textbookNoteRegen ? `\n\n${textbookNoteRegen}` : ''}`;

      const response = await callClientGeminiWithFallback(ai, {
        systemInstruction: `Bạn là chuyên gia khảo thí Bộ GD&ĐT Việt Nam. Dựa trên Ma trận và Bản đặc tả được cung cấp, hãy biên soạn Đề kiểm tra và Hướng dẫn chấm chi tiết khớp 1-1 với danh sách câu hỏi (detailedSolution và guideSteps phải là lời giải cụ thể đầy đủ cho từng câu hỏi, kèm answerImageSvg nếu câu hỏi yêu cầu vẽ hình chiếu/mạch điện/quang học/biểu diễn lực/đồ thị).
${buildStrictCurriculumLockInstruction(subject, grade)}`,
        contents: buildClientContentsWithTextbookPdf(regenPromptText, textbookData),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            departmentHeader: { type: Type.STRING },
            schoolHeader: { type: Type.STRING },
            subjectTitle: { type: Type.STRING },
            academicYear: { type: Type.STRING },
            durationMinutes: { type: Type.INTEGER },
            multipleChoicePartTitle: { type: Type.STRING },
            multipleChoiceQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNumber: { type: Type.INTEGER },
                  questionText: { type: Type.STRING },
                  hasImage: { type: Type.BOOLEAN },
                  imageDescription: { type: Type.STRING },
                  imageSvg: { type: Type.STRING },
                  optionA: { type: Type.STRING },
                  optionB: { type: Type.STRING },
                  optionC: { type: Type.STRING },
                  optionD: { type: Type.STRING },
                  correctAnswer: { type: Type.STRING, enum: ['A', 'B', 'C', 'D'] },
                  explanation: { type: Type.STRING },
                  level: { type: Type.STRING },
                  unitCode: { type: Type.STRING },
                },
                required: ['questionNumber', 'questionText', 'optionA', 'optionB', 'optionC', 'optionD', 'correctAnswer'],
              },
            },
            essayPartTitle: { type: Type.STRING },
            essayQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNumber: { type: Type.INTEGER },
                  points: { type: Type.NUMBER },
                  questionText: { type: Type.STRING },
                  hasImage: { type: Type.BOOLEAN },
                  imageDescription: { type: Type.STRING },
                  imageSvg: { type: Type.STRING },
                  answerImageSvg: { type: Type.STRING },
                  answerImageDescription: { type: Type.STRING },
                  level: { type: Type.STRING },
                  unitCode: { type: Type.STRING },
                  detailedSolution: { type: Type.STRING },
                  guideSteps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        stepText: { type: Type.STRING },
                        points: { type: Type.NUMBER },
                      },
                      required: ['stepText', 'points'],
                    },
                  },
                },
                required: ['questionNumber', 'points', 'questionText', 'detailedSolution', 'guideSteps'],
              },
            },
          },
          required: ['title', 'multipleChoiceQuestions', 'essayQuestions'],
        },
      });
      const rawParsedData = safeParseJsonText(response.text || '{}', {});
      const parsedData = enforceExamPaperMatchesBlueprint(
        rawParsedData,
        blueprint.syncedItems,
        scoreConfig || {
          totalScore: 10,
          multipleChoiceScore: 7,
          multipleChoiceCount: 28,
          pointPerMC: 0.25,
          essayScore: 3,
          essayCount: 3,
          ratioRecognition: 40,
          ratioComprehension: 30,
          ratioApplication: 20,
          ratioAdvancedApplication: 10,
          ratioMultipleChoice: 70,
          ratioEssay: 30,
        },
        titleInfo
      );
      const repairedPaper = await repairExamDiagramsUsingCaller(
        parsedData,
        subject || '',
        grade || '',
        async (opts) => {
          const r = await callClientGeminiWithFallback(ai, {
            systemInstruction: opts.systemInstruction,
            contents: opts.contents,
            responseMimeType: 'application/json',
            responseSchema: opts.responseSchema,
            preferredModel: 'gemini-helium',
          });
          return safeParseJsonText(r.text || '[]', []);
        },
        async (opts) => {
          const r = await generateGoogleEducationalImage(ai, opts);
          return r.ok ? r.dataUrl || null : null;
        }
      );
      return { ok: true, status: 200, data: { success: true, data: sanitizeExamObject(fillMissingAnswerDiagramsOnExam(repairedPaper, subject || '', grade || '')) } };
    }

    // 7. CV 7991 Matrix generation
    if (endpoint.includes('/api/generate-matrix')) {
      const { subject, grade, examType, duration, schoolName, topics, distributionPreference, additionalRequirements, textbookData } = body || {};
      const textbookNoteMatrix = buildTextbookReferenceInstruction(textbookData, subject, grade);
      const matrixPromptText = `Môn: ${subject} - Lớp: ${grade} - Kì thi: ${examType || 'Cuối học kì 1'} - Thời gian: ${duration || 90} phút - Trường: ${schoolName || ''}\nChủ đề: ${topics ? JSON.stringify(topics) : 'Tự động theo SGK GDPT 2018'}\nPhân phối: ${distributionPreference || ''}\nYêu cầu thêm: ${additionalRequirements || ''}${textbookNoteMatrix ? `\n\n${textbookNoteMatrix}` : ''}`;
      const response = await callClientGeminiWithFallback(ai, {
        systemInstruction: `Bạn là chuyên gia khảo thí Bộ GD&ĐT Việt Nam. Tạo Ma trận và Bản đặc tả đề kiểm tra định kì theo Công văn 7991/BGDĐT-GDTrH (Môn ${subject}, Lớp ${grade}):
- Nếu giáo viên ĐÃ nhập yêu cầu cần đạt cho chủ đề/bài học: GIỮ NGUYÊN NGUYÊN VĂN 100%, TUYỆT ĐỐI KHÔNG tự ý thêm bớt hay viết lại.
- Nếu giáo viên KHÔNG nhập yêu cầu cần đạt mà có tải file Sách giáo khoa hoặc tài liệu chứa Yêu cầu cần đạt: BẮT BUỘC dựa trực tiếp vào nội dung tài liệu đó để viết Bản đặc tả 3 mức độ Nhận biết, Thông hiểu, Vận dụng phù hợp đúng môn học, khối lớp, bằng ngôn ngữ phổ thông cụ thể, dễ hiểu theo SGK hiện hành (TUYỆT ĐỐI CẤM văn phong hàn lâm hay nhầm môn/lớp).
${buildStrictCurriculumLockInstruction(subject, grade)}`,
        contents: buildClientContentsWithTextbookPdf(matrixPromptText, textbookData),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            titleInfo: {
              type: Type.OBJECT,
              properties: {
                departmentName: { type: Type.STRING },
                schoolName: { type: Type.STRING },
                examTitle: { type: Type.STRING },
                subject: { type: Type.STRING },
                grade: { type: Type.STRING },
                academicYear: { type: Type.STRING },
                durationMinutes: { type: Type.INTEGER },
              },
              required: ['departmentName', 'schoolName', 'examTitle', 'subject', 'grade', 'durationMinutes'],
            },
            scoreSettings: {
              type: Type.OBJECT,
              properties: {
                multipleChoiceScore: { type: Type.NUMBER },
                trueFalseScore: { type: Type.NUMBER },
                shortAnswerScore: { type: Type.NUMBER },
                essayScore: { type: Type.NUMBER },
                totalScore: { type: Type.NUMBER },
              },
              required: ['multipleChoiceScore', 'trueFalseScore', 'shortAnswerScore', 'essayScore', 'totalScore'],
            },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  topicName: { type: Type.STRING },
                  unitName: { type: Type.STRING },
                  learningObjectives: {
                    type: Type.OBJECT,
                    properties: {
                      recognition: { type: Type.STRING },
                      comprehension: { type: Type.STRING },
                      application: { type: Type.STRING },
                    },
                    required: ['recognition', 'comprehension', 'application'],
                  },
                  multipleChoice: {
                    type: Type.OBJECT,
                    properties: {
                      recognition: { type: Type.INTEGER },
                      comprehension: { type: Type.INTEGER },
                      application: { type: Type.INTEGER },
                      note: { type: Type.STRING },
                    },
                    required: ['recognition', 'comprehension', 'application'],
                  },
                  trueFalse: {
                    type: Type.OBJECT,
                    properties: {
                      recognition: { type: Type.INTEGER },
                      comprehension: { type: Type.INTEGER },
                      application: { type: Type.INTEGER },
                      note: { type: Type.STRING },
                    },
                    required: ['recognition', 'comprehension', 'application'],
                  },
                  shortAnswer: {
                    type: Type.OBJECT,
                    properties: {
                      recognition: { type: Type.INTEGER },
                      comprehension: { type: Type.INTEGER },
                      application: { type: Type.INTEGER },
                      note: { type: Type.STRING },
                    },
                    required: ['recognition', 'comprehension', 'application'],
                  },
                  essay: {
                    type: Type.OBJECT,
                    properties: {
                      recognition: { type: Type.INTEGER },
                      comprehension: { type: Type.INTEGER },
                      application: { type: Type.INTEGER },
                      note: { type: Type.STRING },
                    },
                    required: ['recognition', 'comprehension', 'application'],
                  },
                },
                required: ['id', 'topicName', 'unitName', 'learningObjectives', 'multipleChoice', 'trueFalse', 'shortAnswer', 'essay'],
              },
            },
            notes: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['titleInfo', 'scoreSettings', 'items'],
        },
      });
      const parsedData = safeParseJsonText(response.text || '{}', {});
      if (Array.isArray(parsedData.items)) {
        parsedData.items = parsedData.items.map((it: any) => ({
          ...it,
          learningObjectives: ensureCV7991LearningObjectives(it, subject, grade),
        }));
      }
      return { ok: true, status: 200, data: { success: true, data: parsedData } };
    }

    // 8. CV 7991 Exam Paper generation
    if (endpoint.includes('/api/generate-exam-paper')) {
      const { plan, numberOfExams = 1, textbookData: bodyTextbookData } = body || {};
      const textbookData = bodyTextbookData || plan?.scoreSettings?.textbookData;
      const countExams = Math.min(4, Math.max(1, parseInt(numberOfExams) || 1));
      const examCodes = Array.from({ length: countExams }, (_, i) => `${101 + i}`);
      const subject = plan?.titleInfo?.subject || 'Khoa học tự nhiên';
      const grade = plan?.titleInfo?.grade || '7';
      const textbookNotePaper = buildTextbookReferenceInstruction(textbookData, subject, grade);

      const exams = await Promise.all(
        examCodes.map(async (code) => {
          const paperPromptText = `Mã đề: ${code}\nMôn: ${subject} - Lớp: ${grade}\nMa trận & Đặc tả:\n${JSON.stringify(plan)}${textbookNotePaper ? `\n\n${textbookNotePaper}` : ''}`;
          const response = await callClientGeminiWithFallback(ai, {
            systemInstruction: `Bạn là chuyên gia khảo thí Bộ GD&ĐT Việt Nam. Biên soạn Đề kiểm tra định kì theo Công văn 7991/BGDĐT-GDTrH kèm đáp án và lời giải tự luận chi tiết cụ thể (detailedSolution liệt kê trực tiếp đầy đủ nội dung câu trả lời, kèm answerImageSvg & answerImageDescription nếu câu hỏi yêu cầu vẽ hình/dựng ảnh/sơ đồ/đồ thị/bảng biến thiên).
${buildStrictCurriculumLockInstruction(subject, grade)}
QUY TẮC HÌNH VẼ: Nếu câu hỏi có hình vẽ/đồ thị/sơ đồ/hình học, đặt hasImage: true và vẽ mã <svg width="420" height="250" viewBox="0 0 420 250" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">...</svg> khớp 100% dữ kiện, tên đỉnh và tọa độ của câu hỏi (KHÔNG dùng scaleY(-1), KHÔNG dùng thực thể HTML &deg;/&times;/&nbsp; mà viết thẳng Unicode ° × ≤ ≥ Ω Δ, dùng font-family="Times New Roman, serif").`,
            contents: buildClientContentsWithTextbookPdf(paperPromptText, textbookData),
            responseMimeType: 'application/json',
          });
          const parsedExam = safeParseJsonText(response.text || '{}', {});
          parsedExam.examCode = code;
          parsedExam.subject = subject;
          parsedExam.grade = grade;
          const repaired = await repairExamDiagramsUsingCaller(
            sanitizeExamObject(parsedExam),
            subject,
            grade,
            async (opts) => {
              const r = await callClientGeminiWithFallback(ai, {
                systemInstruction: opts.systemInstruction,
                contents: opts.contents,
                responseMimeType: 'application/json',
                responseSchema: opts.responseSchema,
                preferredModel: 'gemini-helium',
              });
              return safeParseJsonText(r.text || '[]', []);
            },
            async (opts) => {
              const r = await generateGoogleEducationalImage(ai, opts);
              return r.ok ? r.dataUrl || null : null;
            }
          );
          return sanitizeExamObject(fillMissingAnswerDiagramsOnExam(repaired, subject, grade));
        })
      );

      return { ok: true, status: 200, data: { success: true, data: exams } };
    }

    // 9. Parse Original Exam File (.docx / .pdf / .txt)
    if (endpoint.includes('/api/parse-exam-file')) {
      let { fileText, base64Data, fileName, fileType, extractedImages } = body || {};
      const lowerName = (fileName || '').toLowerCase();
      let extractedHtml = '';
      let collectedImages: Array<{ id?: string; mimeType: string; base64Data: string }> = Array.isArray(extractedImages)
        ? extractedImages.filter((im: any) => im && im.base64Data && im.mimeType)
        : [];

      // Extract rich HTML (with embedded images) + text markers from .docx or .txt on client if needed
      if (base64Data && (fileType === 'docx' || lowerName.endsWith('.docx'))) {
        try {
          const binaryString = window.atob(base64Data);
          const len = binaryString.length;
          const bytes = new Uint8Array(len);
          for (let i = 0; i < len; i++) {
            bytes[i] = binaryString.charCodeAt(i);
          }
          const mammoth = await getClientMammoth();
          const htmlRes = await mammoth.convertToHtml({ arrayBuffer: bytes.buffer });
          if (htmlRes?.value && htmlRes.value.trim().length > 0) {
            const parsedHtml = extractImagesFromHtmlAndConvertMarkers(htmlRes.value);
            extractedHtml = parsedHtml.sanitizedHtml;
            if (collectedImages.length === 0 && parsedHtml.images.length > 0) {
              collectedImages = parsedHtml.images.map((im) => ({
                id: im.id,
                mimeType: im.mimeType,
                base64Data: im.base64Data,
              }));
            }
            if (!fileText || fileText.trim().length < 20) {
              fileText = parsedHtml.textWithMarkers;
            }
          }
          if (!fileText || fileText.trim().length < 20) {
            const mammothRes = await mammoth.extractRawText({ arrayBuffer: bytes.buffer });
            if (mammothRes?.value) fileText = mammothRes.value;
          }
        } catch (mErr) {
          console.warn('Client mammoth extraction error:', mErr);
        }
      } else if ((!fileText || fileText.trim().length === 0) && base64Data && (fileType === 'txt' || lowerName.endsWith('.txt'))) {
        try {
          const binaryString = window.atob(base64Data);
          const bytes = new Uint8Array(binaryString.length);
          for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
          }
          fileText = new TextDecoder('utf-8').decode(bytes);
        } catch (_) {}
      }

      const isPdf = fileType === 'pdf' || lowerName.endsWith('.pdf');
      if ((!fileText || fileText.trim().length === 0) && (!base64Data || !isPdf)) {
        return {
          ok: false,
          status: 400,
          error:
            'Không thể đọc được nội dung văn bản từ file tải lên. Vui lòng thử lại với file .docx, .pdf khác hoặc dán nội dung đề thi trực tiếp.',
        };
      }

      const hasUsableFileText = Boolean(fileText && fileText.trim().length >= 80);
      const systemPrompt = `Bạn là chuyên gia khảo thí và đo lường đánh giá giáo dục hàng đầu của Bộ GD&ĐT Việt Nam theo Chương trình GDPT 2018 (Công văn 7991/BGDĐT-GDTrH, Thông tư 22/2021/TT-BGDĐT).
Nhiệm vụ: Phân tích nhanh & chính xác cấu trúc ĐỀ THI GỐC do giáo viên tải lên (bao gồm cả hình ảnh / đồ thị / sơ đồ có trong đề gốc).
Trả về JSON gọn nhẹ với:
1. Thông tin kỳ thi (detectedSubject, detectedGrade, detectedDuration, detectedTitle, detectedSchool).
2. Cấu trúc câu hỏi (part1MC, part2TF, part3SA, part4Essay, totalEstimatedQuestions, totalEstimatedScore).
3. questionImageMap: Liệt kê TẤT CẢ các câu hỏi trong đề gốc có chứa hình ảnh/đồ thị/sơ đồ hoặc dấu hiệu [HÌNH ẢNH ĐỀ GỐC #k] (questionNumber, part, hasImage, description ngắn gọn, imageIndex).
4. Tóm tắt súc tích: summary (1-2 câu) và topicsList (3-6 chủ đề).${
        hasUsableFileText
          ? '\nKHÔNG cần chép lại toàn bộ đề thi vì hệ thống đã trích xuất sẵn văn bản đầy đủ.'
          : '\n5. cleanExamText: Toàn bộ nội dung đề thi gốc trích xuất từ PDF scan, giữ nguyên các câu hỏi và dấu hiệu [HÌNH ẢNH ĐỀ GỐC #k].'
      }`;

      const canSendPdfInline = Boolean(
        base64Data && isPdf && (!hasUsableFileText || base64Data.length <= 8 * 1024 * 1024)
      );
      let contentsPayload: any;
      if (canSendPdfInline) {
        contentsPayload = [
          { inlineData: { data: base64Data, mimeType: 'application/pdf' } },
          {
            text: hasUsableFileText
              ? `Phân tích cấu trúc đề thi và nhận diện TẤT CẢ hình ảnh/đồ thị trong PDF "${fileName || 'De_thi_goc.pdf'}" (KHÔNG chép lại văn bản đề).\nVăn bản đã trích xuất:\n${(fileText || '').slice(0, 18000)}`
              : `Hãy trích xuất toàn bộ nội dung câu hỏi vào cleanExamText, nhận diện TẤT CẢ hình ảnh/đồ thị vào questionImageMap và phân tích cấu trúc đề thi trong PDF "${fileName || 'De_thi_goc.pdf'}".`,
          },
        ];
      } else if (collectedImages.length > 0) {
        contentsPayload = [
          {
            text: `Dưới đây là nội dung đề thi gốc "${fileName || 'Đề kiểm tra'}" (các dấu [HÌNH ẢNH ĐỀ GỐC #1], [#2]... ứng với các ảnh đính kèm theo thứ tự):\n\n${(fileText || '').slice(0, 22000)}`,
          },
          ...collectedImages.slice(0, 8).map((im) => ({
            inlineData: { data: im.base64Data, mimeType: im.mimeType },
          })),
        ];
      } else {
        contentsPayload = `Dưới đây là nội dung tài liệu đề thi gốc "${fileName || 'Đề kiểm tra'}":\n\n${(fileText || '').slice(0, 24000)}`;
      }

      const baseSchemaProperties: any = {
        detectedSubject: { type: Type.STRING },
        detectedGrade: { type: Type.STRING },
        detectedDuration: { type: Type.INTEGER },
        detectedTitle: { type: Type.STRING },
        detectedSchool: { type: Type.STRING },
        summary: { type: Type.STRING },
        totalEstimatedQuestions: { type: Type.INTEGER },
        partCounts: {
          type: Type.OBJECT,
          properties: {
            part1MC: { type: Type.INTEGER },
            part2TF: { type: Type.INTEGER },
            part3SA: { type: Type.INTEGER },
            part4Essay: { type: Type.INTEGER },
          },
          required: ['part1MC', 'part2TF', 'part3SA', 'part4Essay'],
        },
        totalEstimatedScore: { type: Type.NUMBER },
        topicsList: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        questionImageMap: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              questionNumber: { type: Type.INTEGER },
              part: { type: Type.STRING },
              hasImage: { type: Type.BOOLEAN },
              description: { type: Type.STRING },
              imageIndex: { type: Type.INTEGER },
            },
            required: ['questionNumber', 'hasImage', 'description'],
          },
        },
      };
      if (!hasUsableFileText) {
        baseSchemaProperties.cleanExamText = { type: Type.STRING };
      }
      const responseSchemaObj = {
        type: Type.OBJECT,
        properties: baseSchemaProperties,
        required: hasUsableFileText
          ? ['summary', 'totalEstimatedQuestions', 'partCounts']
          : ['summary', 'totalEstimatedQuestions', 'partCounts', 'cleanExamText'],
      };

      try {
        let response: any;
        try {
          response = await callClientGeminiWithFallback(ai, {
            systemInstruction: systemPrompt,
            contents: contentsPayload,
            responseMimeType: 'application/json',
            responseSchema: responseSchemaObj,
            preferredModel: 'gemini-helium',
            fastMode: true,
            timeoutMs: hasUsableFileText ? (canSendPdfInline ? 15000 : 15000) : 45000,
          });
        } catch (primaryErr) {
          if (hasUsableFileText && (canSendPdfInline || collectedImages.length > 0)) {
            response = await callClientGeminiWithFallback(ai, {
              systemInstruction: systemPrompt,
              contents: `Phân tích cấu trúc đề thi gốc "${fileName || 'Đề kiểm tra'}" (KHÔNG chép lại đề):\n\n${(fileText || '').slice(0, 22000)}`,
              responseMimeType: 'application/json',
              responseSchema: responseSchemaObj,
              preferredModel: 'gemini-helium',
              fastMode: true,
              timeoutMs: 12000,
            });
          } else {
            throw primaryErr;
          }
        }

        const parsedAnalysis = safeParseJsonText(response.text || '{}', {});
        parsedAnalysis.fileName = fileName;
        if (
          fileText &&
          (hasUsableFileText ||
            !parsedAnalysis.cleanExamText ||
            parsedAnalysis.cleanExamText.trim().length < fileText.trim().length * 0.65)
        ) {
          parsedAnalysis.cleanExamText = fileText.slice(0, 30000);
        }

        return {
          ok: true,
          status: 200,
          data: {
            success: true,
            data: parsedAnalysis,
            extractedText: fileText || parsedAnalysis.cleanExamText || '',
            extractedHtml: extractedHtml || undefined,
          },
        };
      } catch (aiErr: any) {
        // Fallback to local regex analysis if fileText is already extracted
        if (fileText && fileText.trim().length > 20) {
          const fallbackAnalysis = buildLocalExamAnalysisFallback(fileText, fileName || 'Đề gốc');
          return {
            ok: true,
            status: 200,
            data: {
              success: true,
              data: fallbackAnalysis,
              extractedText: fileText,
            },
          };
        }
        throw aiErr;
      }
    }

    // 10. Generate Similar Exams (/api/generate-similar-exams)
    if (endpoint.includes('/api/generate-similar-exams')) {
      const { originalExamText, originalPdfBase64, originalImages, questionImageMap, settings } = body || {};
      if (!originalExamText || String(originalExamText).trim().length === 0) {
        return {
          ok: false,
          status: 400,
          error: 'Nội dung đề thi gốc không được để trống.',
        };
      }

      const count = Math.min(4, Math.max(1, Number(settings?.count) || 2));
      const examCodes: string[] =
        settings?.examCodes && Array.isArray(settings.examCodes) && settings.examCodes.length >= count
          ? settings.examCodes.slice(0, count)
          : Array.from({ length: count }, (_, i) => String(101 + i));

      const similarityType = settings?.similarityType || 'parallel';
      const subject = settings?.subject || 'Toán học';
      const grade = settings?.grade || '12';
      const duration = settings?.durationMinutes || 90;
      const school = settings?.schoolName || 'TRƯỜNG THPT';
      const year = settings?.academicYear || '2026 - 2027';
      const examTitle = settings?.examTitle || 'ĐỀ KIỂM TRA ĐỊNH KÌ';

      const parsedOrig = parseQuestionsFromOriginalExamText(String(originalExamText));

      const systemPrompt = `Bạn là chuyên gia khảo thí và đo lường đánh giá giáo dục hàng đầu của Bộ GD&ĐT Việt Nam theo Chương trình GDPT 2018 (Công văn 7991/BGDĐT-GDTrH).
Nhiệm vụ cốt lõi: Dựa trên VĂN BẢN ĐỀ THI GỐC được cung cấp, bạn hãy xây dựng chính xác ${count} BỘ ĐỀ THI TƯƠNG TỰ (Mã đề: ${examCodes.join(', ')}), hoạt động độc lập, có chất lượng sư phạm xuất sắc.

QUY TẮC BẮT BUỘC:
1. ĐẦY ĐỦ 100% CÂU HỎI RÕ RÀNG:
   - BẮT BUỘC tạo đầy đủ toàn bộ danh sách câu hỏi trong các phần tương ứng với đề gốc:
     * Phần I (part1.questions): ${parsedOrig.part1Questions.length > 0 ? `Bắt buộc tạo đủ ${parsedOrig.part1Questions.length} câu hỏi trắc nghiệm 4 lựa chọn A, B, C, D rõ ràng.` : 'Nếu đề gốc có câu trắc nghiệm 4 lựa chọn thì tạo đầy đủ.'}
     * Phần II (part2.questions): ${parsedOrig.part2Questions.length > 0 ? `Bắt buộc tạo đủ ${parsedOrig.part2Questions.length} câu hỏi Đúng/Sai, mỗi câu đủ 4 ý a, b, c, d rõ ràng.` : 'Nếu đề gốc có câu Đúng/Sai thì tạo đầy đủ.'}
     * Phần III (part3.questions): ${parsedOrig.part3Questions.length > 0 ? `Bắt buộc tạo đủ ${parsedOrig.part3Questions.length} câu hỏi trả lời ngắn rõ ràng.` : 'Nếu đề gốc có câu trả lời ngắn thì tạo đầy đủ.'}
     * Phần IV (part4.questions): ${parsedOrig.part4Questions.length > 0 ? `Bắt buộc tạo đủ ${parsedOrig.part4Questions.length} câu hỏi tự luận kèm lời giải chi tiết rõ ràng.` : 'Nếu đề gốc có câu tự luận thì tạo đầy đủ.'}
   - Trong trường questionText KHÔNG ghi lặp lại "Câu 1:", trong trường optionA/B/C/D KHÔNG ghi lặp lại "A.", "B.", "C.", "D.".
   - TUYỆT ĐỐI KHÔNG được bỏ trống mảng questions của bất kỳ phần nào có trong đề gốc!
2. CHẾ ĐỘ TẠO ĐỀ TƯƠNG TỰ (${String(similarityType).toUpperCase()}):
   ${
     similarityType === 'parallel'
       ? '- TƯƠNG ĐỒNG CAO (ĐỔI SỐ LIỆU & NGỮ CẢNH): Giữ nguyên 100% dạng toán, phương pháp tư duy, hiện tượng khoa học của câu gốc; thay đổi số liệu, thông số, hệ số hàm số, tên nhân vật, bối cảnh thực tế sao cho phép tính logic, nghiệm đẹp.'
       : similarityType === 'shuffle_variant'
       ? '- HOÁN ĐỔI & BIẾN THỂ CHỐNG GIAN LẬN: Đổi số liệu tương đương, đồng thời hoán đổi vị trí câu hỏi trong cùng mức độ nhận thức và đảo ngẫu nhiên vị trí các phương án đúng A/B/C/D giữa các mã đề.'
       : '- PHÁT TRIỂN TƯƠNG ĐƯƠNG THEO CHUẨN ĐẦU RA: Giữ nguyên mức độ nhận thức và mạch kiến thức, xây dựng bài toán tương đương nhưng có tình huống sáng tạo mới.'
   }
3. HÌNH VẼ, ĐỒ THỊ VÀ SƠ ĐỒ (SVG CHUẨN ĐẸP):
   - Đối với câu hỏi có hình vẽ, đồ thị, sơ đồ mạch điện, hình học: đặt hasImage: true và cung cấp mã SVG hoàn chỉnh trong imageSvg kèm imageDescription.
4. ĐÁP ÁN VÀ THANG ĐIỂM (BAREM CHẤM) CHI TIẾT:
   - Phần I: correctAnswer ('A' | 'B' | 'C' | 'D') và explanation chi tiết.
   - Phần II: mỗi ý (a, b, c, d) có isCorrect (boolean) và explanation rõ ràng.
   - Phần III: correctAnswer và explanation từng bước.
   - Phần IV (Tự luận): detailedSolution và từng bước stepText trong guideSteps phải là lời giải chi tiết cụ thể cho mỗi câu hỏi, kèm answerImageSvg nếu câu hỏi yêu cầu vẽ hình.`;

      const imageHintLines =
        Array.isArray(questionImageMap) && questionImageMap.length > 0
          ? `\nDANH SÁCH CÂU HỎI CÓ HÌNH ẢNH TRONG ĐỀ GỐC (BẮT BUỘC câu tương tự tương ứng phải có hasImage: true và hình vẽ/đồ thị khớp 100% dữ kiện mới):\n${questionImageMap
              .map((qm: any) => `- Câu ${qm.questionNumber}: ${qm.description || 'Có hình minh họa'}`)
              .join('\n')}`
          : '';

      const userPrompt = `ĐỀ THI GỐC ĐỂ PHÂN TÍCH VÀ TẠO ĐỀ TƯƠNG TỰ:
Môn: ${subject} - Lớp: ${grade} - Thời gian: ${duration} phút
Trường: ${school} - Năm học: ${year}
Tiêu đề: ${examTitle}
${imageHintLines}

NỘI DUNG ĐỀ GỐC:
${String(originalExamText).slice(0, 30000)}

LƯU Ý ĐẶC BIỆT VỀ HÌNH ẢNH TƯƠNG TỰ:
Nếu đề gốc (hoặc file PDF / hình ảnh đính kèm) có câu hỏi sử dụng hình vẽ, đồ thị, mạch điện, hình học hay ảnh minh họa thì câu hỏi tương tự TƯƠNG ỨNG BẮT BUỘC phải đặt hasImage: true, mô tả rõ imageDescription và vẽ imageSvg (hoặc mô tả chính xác để tạo/tìm ảnh) KHỚP TUYỆT ĐỐI VỚI SỐ LIỆU / TÊN ĐỈNH MỚI CỦA ĐỀ TƯƠNG TỰ.

Hãy tạo đầy đủ ${count} mã đề thi tương tự (${examCodes.join(', ')}) với toàn bộ câu hỏi rõ ràng, chi tiết cho từng phần. Trả về định dạng JSON array theo đúng schema.`;

      const hasImageCues =
        (Array.isArray(questionImageMap) && questionImageMap.length > 0) ||
        /(\[HÌNH ẢNH|hình vẽ|hình bên|đồ thị|sơ đồ|hình chiếu|mạch điện|bảng biến thiên|thấu kính|gương|quang tâm|lực tác dụng)/i.test(
          String(originalExamText)
        );

      const validOrigImages =
        hasImageCues && Array.isArray(originalImages)
          ? originalImages.filter((im: any) => im && im.base64Data && im.mimeType).slice(0, 6)
          : [];
      const canAttachPdf = Boolean(
        hasImageCues && originalPdfBase64 && String(originalPdfBase64).length <= 8 * 1024 * 1024
      );
      const perExamSchema = buildSimilarExamSchemaClient({
        hasPart1: parsedOrig.hasPart1,
        hasPart2: parsedOrig.hasPart2,
        hasPart3: parsedOrig.hasPart3,
        hasPart4: parsedOrig.hasPart4,
      });
      const trimmedOrigText = String(originalExamText).slice(0, 26000);

      const buildSingleCodeContents = (targetCode: string, idx: number): any => {
        const singleUserPrompt = `ĐỀ THI GỐC ĐỂ PHÂN TÍCH VÀ TẠO ĐỀ TƯƠNG TỰ:
Môn: ${subject} - Lớp: ${grade} - Thời gian: ${duration} phút
Trường: ${school} - Năm học: ${year}
Tiêu đề: ${examTitle}
${imageHintLines}

NỘI DUNG ĐỀ GỐC:
${trimmedOrigText}

LƯU Ý ĐẶC BIỆT VỀ HÌNH ẢNH TƯƠNG TỰ:
Nếu đề gốc (hoặc file PDF / hình ảnh đính kèm) có câu hỏi sử dụng hình vẽ, đồ thị, mạch điện, hình học hay ảnh minh họa thì câu hỏi tương tự TƯƠNG ỨNG BẮT BUỘC phải đặt hasImage: true, mô tả rõ imageDescription và vẽ imageSvg (hoặc mô tả chính xác để tạo/tìm ảnh) KHỚP TUYỆT ĐỐI VỚI SỐ LIỆU / TÊN ĐỈNH MỚI CỦA ĐỀ TƯƠNG TỰ.

Hãy tạo DUY NHẤT 1 MÃ ĐỀ thi tương tự: Mã đề ${targetCode} (phiên bản ${idx + 1}/${count}${
          count > 1 ? ' — đổi bộ số liệu, tham số, thứ tự phương án A/B/C/D khác biệt rõ rệt với các mã đề khác' : ''
        }) với toàn bộ câu hỏi rõ ràng, đầy đủ đáp án & thang điểm. Trả về mảng JSON chứa đúng 1 phần tử theo schema.`;

        if (canAttachPdf) {
          return [
            { inlineData: { data: originalPdfBase64, mimeType: 'application/pdf' } },
            { text: singleUserPrompt },
          ];
        }
        if (validOrigImages.length > 0) {
          return [
            { text: singleUserPrompt },
            ...validOrigImages.map((im: any) => ({
              inlineData: { data: im.base64Data, mimeType: im.mimeType },
            })),
          ];
        }
        return singleUserPrompt;
      };

      const settledExams = await Promise.allSettled(
        examCodes.map(async (targetCode, idx) => {
          const resp = await callClientGeminiWithFallback(ai, {
            systemInstruction: systemPrompt,
            contents: buildSingleCodeContents(targetCode, idx),
            responseMimeType: 'application/json',
            responseSchema: perExamSchema,
            preferredModel: 'gemini-helium',
            timeoutMs: 65000,
          });
          const parsed = safeParseJsonText(resp.text || '[]', []);
          return Array.isArray(parsed) ? parsed[0] || {} : parsed || {};
        })
      );

      const listData = settledExams.map((r) => (r.status === 'fulfilled' ? r.value : null));
      const firstFulfilled = listData.find((it) => it && typeof it === 'object' && Object.keys(it).length > 0);
      if (!firstFulfilled) {
        const firstErr = settledExams.find((r): r is PromiseRejectedResult => r.status === 'rejected');
        throw firstErr?.reason || new Error('Không thể tạo đề tương tự lúc này. Vui lòng thử lại.');
      }

      // Đảm bảo luôn trả về đúng số lượng mã đề yêu cầu và mỗi đề có đầy đủ câu hỏi rõ ràng
      const finalExams = examCodes.map((targetCode, idx) => {
        const rawItem = listData[idx] || firstFulfilled;
        const normalizedItem = normalizeAndEnsureSimilarExamQuestions(
          { ...rawItem, examCode: targetCode },
          String(originalExamText),
          targetCode,
          idx,
          {
            examTitle,
            subject,
            grade,
            durationMinutes: duration,
            schoolName: school,
            academicYear: year,
          }
        );

        return sanitizeExamObject(normalizedItem);
      });

      const repairedExams = await Promise.all(
        finalExams.map(async (ex: any) => {
          const rep = await repairExamDiagramsUsingCaller(
            ex,
            subject,
            grade,
            async (opts) => {
              const r = await callClientGeminiWithFallback(ai, {
                systemInstruction: opts.systemInstruction,
                contents: opts.contents,
                responseMimeType: 'application/json',
                responseSchema: opts.responseSchema,
                preferredModel: 'gemini-helium',
                timeoutMs: 25000,
              });
              return safeParseJsonText(r.text || '[]', []);
            },
            async (opts) => {
              const r = await generateGoogleEducationalImage(ai, {
                ...opts,
                preferFast: true,
                timeoutMs: 12000,
                overallBudgetMs: 20000,
              });
              return r.ok ? r.dataUrl || null : null;
            }
          );
          return sanitizeExamObject(fillMissingAnswerDiagramsOnExam(rep, subject, grade));
        })
      );

      return {
        ok: true,
        status: 200,
        data: {
          success: true,
          data: repairedExams.map((ex: any) => sanitizeExamObject(ex)),
        },
      };
    }

    // 11. Parse Curriculum File (/api/parse-curriculum-file)
    if (endpoint.includes('/api/parse-curriculum-file')) {
      const { fileText, fileName, subject, grade } = body || {};
      if (!fileText || String(fileText).trim().length === 0) {
        return { ok: false, status: 400, error: 'Nội dung file rỗng' };
      }
      const response = await callClientGeminiWithFallback(ai, {
        systemInstruction: `Bạn là trợ lí chuyên gia giáo dục của Bộ GD&ĐT Việt Nam theo Chương trình GDPT 2018 (CV 7991/BGDĐT-GDTrH). Trích xuất danh sách các Chủ đề (topicName), Bài học / Đơn vị kiến thức (unitName), điểm phân bổ (allocatedScore) và Yêu cầu cần đạt (learningObjectives: recognition, comprehension, application) từ văn bản tài liệu. Nếu tài liệu đã có YCCĐ rõ thì giữ NGUYÊN VĂN không thêm bớt (mức không ghi để ""); nếu tài liệu là Sách giáo khoa/bài giảng thì dựa trực tiếp vào nội dung đó để viết YCCĐ phù hợp đúng môn học, lớp học, không dùng từ ngữ hàn lâm.`,
        contents: `Tài liệu "${fileName || 'Tài liệu'}" (${subject || ''} ${grade || ''}):\n\n${String(fileText).slice(0, 25000)}`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              topicName: { type: Type.STRING },
              unitName: { type: Type.STRING },
              allocatedScore: { type: Type.NUMBER },
              learningObjectives: {
                type: Type.OBJECT,
                properties: {
                  recognition: { type: Type.STRING },
                  comprehension: { type: Type.STRING },
                  application: { type: Type.STRING },
                },
                required: ['recognition', 'comprehension', 'application'],
              },
            },
            required: ['topicName', 'unitName', 'learningObjectives'],
          },
        },
      });
      const parsedData = safeParseJsonText(response.text || '[]', []);
      return { ok: true, status: 200, data: { success: true, data: parsedData } };
    }

    // 12. Analyze Uploaded Matrix (/api/analyze-uploaded-matrix)
    if (endpoint.includes('/api/analyze-uploaded-matrix')) {
      const {
        matrixFile,
        matrixText = '',
        specFile,
        specText = '',
        referenceFiles = [],
        referenceText = '',
      } = body || {};

      if (!matrixFile && (!matrixText || String(matrixText).trim().length < 10)) {
        return {
          ok: false,
          status: 400,
          error: 'Vui lòng tải lên File Ma trận hoặc dán nội dung bảng Ma trận trước khi phân tích.',
        };
      }

      const contents = buildAnalyzeMatrixContents({
        matrixFile,
        matrixText,
        specFile,
        specText,
        referenceFiles: Array.isArray(referenceFiles) ? referenceFiles : [],
        referenceText,
      });

      const response = await callClientGeminiWithFallback(ai, {
        systemInstruction: ANALYZE_MATRIX_SYSTEM_PROMPT,
        contents,
        responseMimeType: 'application/json',
        responseSchema: ANALYZE_MATRIX_RESPONSE_SCHEMA,
        preferredModel: 'gemini-helium',
      });

      const parsed = safeParseJsonText(response.text || '{}', {});
      const normalized = normalizeAnalyzedMatrix(parsed);

      if (!normalized.rows || normalized.rows.length === 0) {
        return {
          ok: false,
          status: 422,
          error: 'AI chưa bóc tách được hàng kiến thức nào từ Ma trận tải lên. Vui lòng kiểm tra lại file hoặc dán rõ nội dung bảng ma trận.',
        };
      }

      return { ok: true, status: 200, data: { success: true, data: normalized } };
    }

    // 13. Generate Exam from Uploaded Matrix (/api/generate-exam-from-uploaded-matrix)
    if (endpoint.includes('/api/generate-exam-from-uploaded-matrix')) {
      const {
        analysis,
        config,
        matrixFile,
        matrixText = '',
        specFile,
        specText = '',
        referenceFiles = [],
        referenceText = '',
      } = body || {};

      if (!analysis || !Array.isArray(analysis.rows) || analysis.rows.length === 0) {
        return { ok: false, status: 400, error: 'Chưa có dữ liệu ma trận đã phân tích để tạo đề.' };
      }

      const blueprint = buildMatrixSlotBlueprint(analysis);
      if (!blueprint.hasMC && !blueprint.hasTF && !blueprint.hasSA && !blueprint.hasES) {
        return { ok: false, status: 400, error: 'Ma trận hiện tại đang có tổng số câu = 0.' };
      }

      const countExams = Math.min(4, Math.max(1, Number(config?.numberOfExams) || 1));
      const rawCodes = String(config?.examCodes || '101, 102, 103, 104')
        .split(/[,;\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const examCodes = Array.from({ length: countExams }, (_, i) => rawCodes[i] || `${101 + i}`);

      const schema = buildDynamicUploadedExamSchema({
        hasMC: blueprint.hasMC,
        hasTF: blueprint.hasTF,
        hasSA: blueprint.hasSA,
        hasES: blueprint.hasES,
      });
      const systemInstruction = buildGenerateFromUploadedMatrixSystemPrompt(config, analysis);

      const exams = await Promise.all(
        examCodes.map(async (code, idx) => {
          const contents = buildGenerateExamFromMatrixContents({
            analysis,
            config,
            matrixFile,
            matrixText,
            specFile,
            specText,
            referenceFiles: Array.isArray(referenceFiles) ? referenceFiles : [],
            referenceText,
            examCode: code,
            variantIndex: idx,
          });

          const response = await callClientGeminiWithFallback(ai, {
            systemInstruction,
            contents,
            responseMimeType: 'application/json',
            responseSchema: schema,
            preferredModel: 'gemini-helium',
          });

          const parsed = safeParseJsonText(response.text || '{}', {});
          const finalized = finalizeGeneratedMatrixExam(parsed, analysis, config, code, {
            skipAnswerSvgFallback: config?.generateDiagrams !== false,
          });
          if (config?.generateDiagrams !== false) {
            const rep = await repairExamDiagramsUsingCaller(
              finalized,
              config?.subject || '',
              config?.grade || '',
              async (opts) => {
                const r = await callClientGeminiWithFallback(ai, {
                  systemInstruction: opts.systemInstruction,
                  contents: opts.contents,
                  responseMimeType: 'application/json',
                  responseSchema: opts.responseSchema,
                  preferredModel: 'gemini-helium',
                });
                return safeParseJsonText(r.text || '[]', []);
              },
              async (opts) => {
                const r = await generateGoogleEducationalImage(ai, opts);
                return r.ok ? r.dataUrl || null : null;
              }
            );
            return sanitizeExamObject(
              fillMissingAnswerDiagramsOnExam(rep, config?.subject || '', config?.grade || '')
            );
          }
          return finalized;
        })
      );

      return { ok: true, status: 200, data: { success: true, data: exams } };
    }

    // 14. Search educational images on Wikimedia Commons
    if (endpoint.includes('/api/search-educational-images')) {
      const { query = '', questionText = '', subject = '' } = body || {};
      const searchQuery = String(query || '').trim();
      const qContext = String(questionText || '').trim();
      let englishQuery = searchQuery;
      try {
        const resp = await callClientGeminiWithFallback(ai, {
          systemInstruction:
            'Convert the Vietnamese school exam question or search keyword into concise English scientific keywords (3-6 words) for Wikimedia Commons image search. Return ONLY the English search query string.',
          contents: `Môn: ${subject}\nTừ khóa: ${searchQuery}\nCâu hỏi: ${qContext.slice(0, 500)}`,
          preferredModel: 'gemini-helium',
        });
        if (resp?.text && resp.text.trim().length > 2) {
          englishQuery = resp.text.trim().replace(/^["']|["']$/g, '');
        }
      } catch (_) {}

      let results = await searchWikimediaCommonsImages(englishQuery || searchQuery, 8);
      if (results.length === 0 && searchQuery && englishQuery !== searchQuery) {
        results = await searchWikimediaCommonsImages(searchQuery, 8);
      }
      return {
        ok: true,
        status: 200,
        data: { success: true, queryUsed: englishQuery || searchQuery, data: results },
      };
    }

    // 15. Generate educational raster image using Google AI Image with Wikimedia Commons fallback
    if (endpoint.includes('/api/generate-question-image')) {
      const { prompt = '', questionText = '', subject = '', grade = '', currentCaption = '', preferFast = true } = body || {};
      const targetPrompt = String(prompt || questionText || '').trim();
      if (!targetPrompt) {
        return { ok: false, status: 400, error: 'Vui lòng nhập mô tả hình ảnh hoặc nội dung câu hỏi.' };
      }

      const genRes = await generateGoogleEducationalImage(ai, {
        prompt: targetPrompt,
        questionText,
        subject,
        grade,
        currentCaption,
        preferFast: Boolean(preferFast),
        timeoutMs: 16000,
        overallBudgetMs: 32000,
      });

      if (genRes.ok && genRes.dataUrl) {
        return {
          ok: true,
          status: 200,
          data: {
            success: true,
            mode: 'ai_image',
            imageUrl: genRes.dataUrl,
            modelUsed: genRes.modelUsed,
          },
        };
      }

      let englishQuery = targetPrompt.slice(0, 80);
      try {
        const qResp = await callClientGeminiWithFallback(ai, {
          systemInstruction:
            'Convert the Vietnamese school exam prompt or question into concise English scientific keywords (3-6 words) for Wikimedia Commons image search. Return ONLY the English search query string.',
          contents: `Môn: ${subject}\nMô tả: ${targetPrompt}\nCâu hỏi: ${String(questionText || '').slice(0, 400)}`,
          preferredModel: 'gemini-helium',
          fastMode: true,
          timeoutMs: 8000,
        });
        if (qResp?.text && qResp.text.trim().length > 2) {
          englishQuery = qResp.text.trim().replace(/^["']|["']$/g, '');
        }
      } catch (_) {}

      const webImgs = await searchWikimediaCommonsImages(englishQuery, 6);
      if (webImgs.length > 0) {
        return {
          ok: true,
          status: 200,
          data: {
            success: true,
            mode: 'web_image',
            imageUrl: webImgs[0].thumbUrl,
            queryUsed: englishQuery,
            webResults: webImgs,
            fallbackNote:
              'Key Gemini hiện tại chưa bật quota tạo ảnh raster trực tiếp, hệ thống đã tự động tìm ảnh chuẩn khoa học từ Wikimedia Commons.',
          },
        };
      }

      return {
        ok: false,
        status: 422,
        error: genRes.error || 'Chưa tạo được ảnh tự động. Thầy/cô vui lòng thử nút "AI Vẽ SVG" hoặc tab "Tìm ảnh trên mạng".',
      };
    }

    return {
      ok: false,
      status: 404,
      error: `Không tìm thấy đường dẫn xử lý cho ${endpoint}.`,
    };
  } catch (err: any) {
    const rawMsg = err?.message || String(err);
    return {
      ok: false,
      status: 500,
      error: `Lỗi kết nối AI: ${rawMsg}`,
    };
  }
}

export function buildLocalExamAnalysisFallback(rawText: string, fileName: string) {
  const cleanText = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // Detect subject
  let detectedSubject = 'Khoa học tự nhiên';
  const subjectPatterns: Array<[RegExp, string]> = [
    [/môn\s*[:\-]?\s*toán/i, 'Toán học'],
    [/môn\s*[:\-]?\s*(khtn|khoa học tự nhiên)/i, 'Khoa học tự nhiên'],
    [/môn\s*[:\-]?\s*vật\s*l[íý]/i, 'Vật lí'],
    [/môn\s*[:\-]?\s*hóa\s*học/i, 'Hóa học'],
    [/môn\s*[:\-]?\s*sinh\s*học/i, 'Sinh học'],
    [/môn\s*[:\-]?\s*ngữ\s*văn/i, 'Ngữ văn'],
    [/môn\s*[:\-]?\s*tiếng\s*anh/i, 'Tiếng Anh'],
    [/môn\s*[:\-]?\s*lịch\s*sử\s*và\s*địa\s*l[íý]/i, 'Lịch sử và Địa lí'],
    [/môn\s*[:\-]?\s*lịch\s*sử/i, 'Lịch sử'],
    [/môn\s*[:\-]?\s*địa\s*l[íý]/i, 'Địa lí'],
    [/môn\s*[:\-]?\s*tin\s*học/i, 'Tin học'],
    [/môn\s*[:\-]?\s*công\s*nghệ/i, 'Công nghệ'],
    [/môn\s*[:\-]?\s*gdcd|giáo dục công dân/i, 'Giáo dục công dân'],
  ];
  for (const [regex, name] of subjectPatterns) {
    if (regex.test(cleanText) || regex.test(fileName)) {
      detectedSubject = name;
      break;
    }
  }

  // Detect grade
  const gradeMatch =
    cleanText.match(/(?:lớp|khối)\s*(\d{1,2})/i) || fileName.match(/(?:lop|khoi|khtn|toan|van|anh)[_\-\s]*(\d{1,2})/i);
  const detectedGrade = gradeMatch ? gradeMatch[1] : '9';

  // Detect duration
  const durMatch = cleanText.match(/(\d{2,3})\s*phút/i);
  const detectedDuration = durMatch ? parseInt(durMatch[1], 10) : 90;

  // Count questions
  const questionMatches = cleanText.match(/(?:^|\n)\s*Câu\s+\d+\s*[.:(\-]/gi) || [];
  const totalQ = Math.max(1, questionMatches.length);
  const hasTFSection = /đúng\s*[\-–/]\s*sai|trắc nghiệm đúng sai/i.test(cleanText);
  const hasSASection = /trả lời ngắn/i.test(cleanText);
  const hasEssaySection = /tự luận/i.test(cleanText);

  let part1MC = totalQ;
  let part2TF = 0;
  let part3SA = 0;
  let part4Essay = 0;

  if (hasTFSection || hasSASection) {
    part2TF = hasTFSection ? 4 : 0;
    part3SA = hasSASection ? 4 : 0;
    part4Essay = hasEssaySection ? 2 : 0;
    part1MC = Math.max(1, totalQ - part2TF - part3SA - part4Essay);
  } else if (hasEssaySection) {
    part4Essay = Math.min(4, Math.max(1, Math.round(totalQ * 0.15)));
    part1MC = Math.max(1, totalQ - part4Essay);
  }

  return {
    fileName,
    detectedSubject,
    detectedGrade,
    detectedDuration,
    detectedTitle: 'ĐỀ KIỂM TRA ĐỊNH KÌ',
    detectedSchool: 'TRƯỜNG THCS / THPT',
    summary: `Đã trích xuất nội dung đề gốc (${totalQ} câu hỏi, môn ${detectedSubject} lớp ${detectedGrade}, thời gian ${detectedDuration} phút).`,
    totalEstimatedQuestions: totalQ,
    partCounts: {
      part1MC,
      part2TF,
      part3SA,
      part4Essay,
    },
    totalEstimatedScore: 10.0,
    topicsList: [`Nội dung kiến thức môn ${detectedSubject} lớp ${detectedGrade}`],
    cleanExamText: cleanText,
  };
}

function buildSimilarExamSchemaClient(flags?: {
  hasPart1?: boolean;
  hasPart2?: boolean;
  hasPart3?: boolean;
  hasPart4?: boolean;
}) {
  const requiredFields = ['examCode', 'title', 'scoreScale'];
  if (flags?.hasPart1) requiredFields.push('part1');
  if (flags?.hasPart2) requiredFields.push('part2');
  if (flags?.hasPart3) requiredFields.push('part3');
  if (flags?.hasPart4) requiredFields.push('part4');
  // Nếu không nhận diện được phần nào cụ thể thì bắt buộc ít nhất part1
  if (requiredFields.length === 3) {
    requiredFields.push('part1');
  }

  return {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        examCode: { type: Type.STRING },
        title: { type: Type.STRING },
        subject: { type: Type.STRING },
        grade: { type: Type.STRING },
        durationMinutes: { type: Type.INTEGER },
        academicYear: { type: Type.STRING },
        schoolName: { type: Type.STRING },
        departmentName: { type: Type.STRING },
        scoreScale: {
          type: Type.OBJECT,
          properties: {
            part1Score: { type: Type.NUMBER },
            part2Score: { type: Type.NUMBER },
            part3Score: { type: Type.NUMBER },
            part4Score: { type: Type.NUMBER },
            totalScore: { type: Type.NUMBER },
          },
        },
        part1: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            instructions: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNumber: { type: Type.INTEGER },
                  questionText: { type: Type.STRING },
                  hasImage: { type: Type.BOOLEAN },
                  imageDescription: { type: Type.STRING },
                  imageSvg: { type: Type.STRING },
                  optionA: { type: Type.STRING },
                  optionB: { type: Type.STRING },
                  optionC: { type: Type.STRING },
                  optionD: { type: Type.STRING },
                  correctAnswer: { type: Type.STRING, enum: ['A', 'B', 'C', 'D'] },
                  explanation: { type: Type.STRING },
                  topic: { type: Type.STRING },
                  level: { type: Type.STRING },
                },
                required: ['questionNumber', 'questionText', 'optionA', 'optionB', 'optionC', 'optionD', 'correctAnswer'],
              },
            },
          },
          required: ['title', 'questions'],
        },
        part2: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            instructions: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNumber: { type: Type.INTEGER },
                  contextText: { type: Type.STRING },
                  hasImage: { type: Type.BOOLEAN },
                  imageDescription: { type: Type.STRING },
                  imageSvg: { type: Type.STRING },
                  items: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING, enum: ['a', 'b', 'c', 'd'] },
                        text: { type: Type.STRING },
                        isCorrect: { type: Type.BOOLEAN },
                        explanation: { type: Type.STRING },
                      },
                      required: ['label', 'text', 'isCorrect'],
                    },
                  },
                  topic: { type: Type.STRING },
                  level: { type: Type.STRING },
                },
                required: ['questionNumber', 'contextText', 'items'],
              },
            },
          },
          required: ['title', 'questions'],
        },
        part3: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            instructions: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNumber: { type: Type.INTEGER },
                  questionText: { type: Type.STRING },
                  hasImage: { type: Type.BOOLEAN },
                  imageDescription: { type: Type.STRING },
                  imageSvg: { type: Type.STRING },
                  correctAnswer: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  topic: { type: Type.STRING },
                  level: { type: Type.STRING },
                },
                required: ['questionNumber', 'questionText', 'correctAnswer'],
              },
            },
          },
          required: ['title', 'questions'],
        },
        part4: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            instructions: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNumber: { type: Type.INTEGER },
                  points: { type: Type.NUMBER },
                  questionText: { type: Type.STRING },
                  hasImage: { type: Type.BOOLEAN },
                  imageDescription: { type: Type.STRING },
                  imageSvg: { type: Type.STRING },
                  answerImageSvg: { type: Type.STRING },
                  answerImageDescription: { type: Type.STRING },
                  detailedSolution: { type: Type.STRING },
                  guideSteps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        stepText: { type: Type.STRING },
                        points: { type: Type.NUMBER },
                      },
                      required: ['stepText', 'points'],
                    },
                  },
                  topic: { type: Type.STRING },
                  level: { type: Type.STRING },
                },
                required: ['questionNumber', 'points', 'questionText', 'detailedSolution', 'guideSteps'],
              },
            },
          },
          required: ['title', 'questions'],
        },
      },
      required: requiredFields,
    },
  };
}


