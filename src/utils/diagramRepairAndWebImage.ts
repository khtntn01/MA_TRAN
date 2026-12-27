import type { Type as GeminiSchemaType } from '@google/genai';

const Type = {
  TYPE_UNSPECIFIED: 'TYPE_UNSPECIFIED',
  STRING: 'STRING',
  NUMBER: 'NUMBER',
  INTEGER: 'INTEGER',
  BOOLEAN: 'BOOLEAN',
  ARRAY: 'ARRAY',
  OBJECT: 'OBJECT',
} as unknown as typeof GeminiSchemaType;
import {
  sanitizeAndFixSvg,
  isQuestionWithDiagram,
  isAnswerWithDiagram,
} from './vietnameseHelper';

export interface WebImageSearchResult {
  title: string;
  thumbUrl: string;
  originalUrl: string;
  mime: string;
  descriptionUrl: string;
}

export interface DiagramRepairTarget {
  key: string; // e.g. "part1:0", "mc:2", "part4:1:answer"
  questionNumber: number;
  isAnswer: boolean;
  questionText: string;
  extraContext: string;
  imageDescription?: string;
}

/**
 * Tìm kiếm hình ảnh / sơ đồ giáo dục chính xác trên Wikimedia Commons (miễn phí, hỗ trợ CORS).
 */
export async function searchWikimediaCommonsImages(
  query: string,
  limit = 6
): Promise<WebImageSearchResult[]> {
  const cleanQuery = (query || '').trim();
  if (!cleanQuery) return [];

  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: `${cleanQuery} filetype:bitmap|drawing`,
    gsrlimit: String(Math.min(12, Math.max(4, limit * 2))),
    prop: 'imageinfo',
    iiprop: 'url|mime|size',
    iiurlwidth: '640',
    format: 'json',
    origin: '*',
  });

  const apiUrl = `https://commons.wikimedia.org/w/api.php?${params.toString()}`;
  const res = await fetch(apiUrl);
  if (!res.ok) return [];

  const json: any = await res.json();
  const pages = json?.query?.pages;
  if (!pages || typeof pages !== 'object') return [];

  const results: WebImageSearchResult[] = [];
  for (const page of Object.values<any>(pages)) {
    const info = Array.isArray(page?.imageinfo) ? page.imageinfo[0] : null;
    if (!info) continue;
    const mime = String(info.mime || '').toLowerCase();
    const isSupported =
      mime === 'image/png' ||
      mime === 'image/jpeg' ||
      mime === 'image/webp' ||
      mime === 'image/svg+xml';
    if (!isSupported) continue;

    const thumbUrl = String(info.thumburl || info.url || '');
    const originalUrl = String(info.url || thumbUrl);
    if (!thumbUrl) continue;

    // Bỏ qua ảnh quá nhỏ hoặc icon
    const w = Number(info.width || 0);
    const h = Number(info.height || 0);
    if (w > 0 && h > 0 && (w < 80 || h < 80)) continue;

    results.push({
      title: String(page.title || '').replace(/^File:/i, ''),
      thumbUrl,
      originalUrl,
      mime,
      descriptionUrl: String(info.descriptionurl || ''),
    });
  }

  return results.slice(0, limit);
}

/**
 * Kiểm tra xem SVG hiện có bị trống, thiếu dữ liệu (không có nhãn số/chữ), hỏng cú pháp hoặc sai môn học hay không.
 */
export function needsDiagramRepair(
  svg: string | undefined,
  imageUrl: string | undefined,
  questionText: string,
  imageDescription = '',
  subject = ''
): boolean {
  if (imageUrl && imageUrl.trim().length > 5) return false;
  if (!svg || svg.trim().length < 40 || !svg.includes('<svg')) return true;

  const qLower = `${questionText} ${imageDescription}`.toLowerCase();
  const subLower = (subject || '').toLowerCase();

  // Trích xuất toàn bộ text nhãn hiển thị bên trong SVG
  const textLabels = Array.from(svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi))
    .map((m) => m[1].replace(/<[^>]+>/g, '').trim())
    .filter(Boolean);

  // Phát hiện SVG không có dữ liệu (chỉ có trục/đường vẽ trơ trọi, thiếu nhãn chữ/số như đồ thị thiếu mốc tọa độ)
  const expectsDataLabels =
    textLabels.length < 2 &&
    /(?:đồ\s*thị|tọa\s*độ|toạ\s*độ|biểu\s*đồ|bảng\s*biến\s*thiên|tam\s*giác|hình\s*chóp|lăng\s*trụ|đường\s*tròn|mạch\s*điện|thấu\s*kính|gương|lực|hình\s*chiếu|nguyên\s*tử|s\s*-\s*t|v\s*-\s*t|\d+)/i.test(
      qLower
    );
  if (expectsDataLabels) return true;

  // Nếu là đồ thị (s-t, v-t, Oxy) mà câu hỏi/mô tả có số liệu cụ thể nhưng SVG lại thiếu sạch số liệu đó
  const isGraphQuestion = /(?:đồ\s*thị|trục\s*tung|trục\s*hoành|s\s*-\s*t|v\s*-\s*t|oxy|tọa\s*độ)/i.test(qLower);
  if (isGraphQuestion) {
    const joinedSvgLabels = textLabels.join(' ');
    const numsInQuestion = Array.from(qLower.matchAll(/\b\d+(?:[.,]\d+)?\b/g)).map((m) => m[0].replace(',', '.'));
    if (numsInQuestion.length >= 2) {
      const hasAnyMatchingNum = numsInQuestion.some((n) => joinedSvgLabels.includes(n));
      if (!hasAnyMatchingNum) return true;
    }
    if (textLabels.length < 4) return true;
  }

  // Phát hiện hình chiếu Công nghệ bị gán nhầm cho câu hỏi thuộc môn khác không liên quan hình chiếu
  const hasTechProjectionSvg =
    svg.includes('HÌNH CHIẾU VUÔNG GÓC') || svg.includes('Hình chiếu đứng');
  if (
    hasTechProjectionSvg &&
    !qLower.includes('hình chiếu') &&
    !qLower.includes('chiếu đứng') &&
    !subLower.includes('công nghệ') &&
    !subLower.includes('mĩ thuật')
  ) {
    return true;
  }

  const hasDummyA24 =
    svg.includes('A(2, 4)') &&
    !/\(\s*2\s*[;,]\s*4\s*\)/.test(questionText) &&
    !/\bt\s*=\s*2\b/.test(questionText);
  if (hasDummyA24) return true;

  // Phát hiện SVG chứa HTML entities lỗi XML hoặc mẫu mặc định sai dữ kiện câu hỏi
  if (/&(?:deg|nbsp|times|alpha|beta|gamma|Delta|Omega|amp;deg);/i.test(svg)) {
    return true;
  }

  // Phát hiện Bảng biến thiên dùng mẫu mặc định [-1, 2, 3, -1] khi đề bài không có -1 và 2
  const hasDummyBbt =
    textLabels.includes('-∞') &&
    textLabels.includes('-1') &&
    textLabels.includes('2') &&
    textLabels.includes('3') &&
    !qLower.includes('-1');
  if (hasDummyBbt) return true;

  // Phát hiện Hóa học hiển thị nhầm nguyên tố Carbon (C) khi câu hỏi hỏi nguyên tố khác
  if (
    /CARBON\s*\(C/i.test(svg) &&
    /(?:magnesium|magie|oxygen|oxi|sodium|natri|calcium|canxi|nitrogen|nitơ|chlorine|clo|hydrogen|hiđro|nhôm|aluminium|aluminum|lưu huỳnh|sulfur|kali|potassium|neon|argon|helium|heli|\bZ\s*=\s*(?:1[0-9]|20|[1-5]|[7-9])\b)/i.test(
      qLower
    )
  ) {
    return true;
  }

  // Phát hiện Gương phẳng chưa hiển thị số đo góc thực tế khi câu hỏi cho góc cụ thể
  if (svg.includes('GƯƠNG PHẲNG') && /\b\d{1,2}\s*(?:°|độ)/i.test(qLower)) {
    const joinedLabels = textLabels.join(' ');
    if (!/\d{1,2}\s*°/.test(joinedLabels)) return true;
  }

  return false;
}

/**
 * Gom tất cả các câu hỏi cần vẽ hình / tìm ảnh trong đề thi (hỗ trợ cả CV 7991 và Cấu trúc mẫu).
 */
export function collectDiagramRepairTargets(
  exam: any,
  subject = ''
): DiagramRepairTarget[] {
  const targets: DiagramRepairTarget[] = [];
  if (!exam || typeof exam !== 'object') return targets;

  const inspectList = (list: any[] | undefined, prefix: string, isTraditional = false) => {
    if (!Array.isArray(list)) return;
    list.forEach((q, idx) => {
      if (!q) return;
      const qText = q.questionText || q.contextText || '';
      const optionsOrItems = isTraditional
        ? `A.${q.optionA || ''} B.${q.optionB || ''} C.${q.optionC || ''} D.${q.optionD || ''}`
        : Array.isArray(q.items)
        ? q.items.map((it: any) => `${it.label}) ${it.text}`).join(' | ')
        : q.optionA
        ? `A.${q.optionA} B.${q.optionB} C.${q.optionC} D.${q.optionD}`
        : '';

      if (
        isQuestionWithDiagram(q, subject) &&
        needsDiagramRepair(q.imageSvg, q.imageUrl, qText, q.imageDescription || '', subject)
      ) {
        targets.push({
          key: `${prefix}:${idx}`,
          questionNumber: Number(q.questionNumber || idx + 1),
          isAnswer: false,
          questionText: qText,
          extraContext: optionsOrItems,
          imageDescription: q.imageDescription,
        });
      }

      if (prefix === 'part4' || prefix === 'essay') {
        const ansNeeds =
          isAnswerWithDiagram(q, subject) &&
          needsDiagramRepair(
            q.answerImageSvg,
            q.answerImageUrl,
            `${qText} ${q.detailedSolution || ''}`,
            q.answerImageDescription || q.imageDescription || '',
            subject
          );
        if (ansNeeds) {
          const steps = Array.isArray(q.guideSteps)
            ? q.guideSteps.map((s: any) => s.stepText).join('; ')
            : '';
          targets.push({
            key: `${prefix}:${idx}:answer`,
            questionNumber: Number(q.questionNumber || idx + 1),
            isAnswer: true,
            questionText: qText,
            extraContext: `Lời giải: ${q.detailedSolution || ''} ${steps}`.trim(),
            imageDescription: q.answerImageDescription || q.imageDescription,
          });
        }
      }
    });
  };

  inspectList(exam.part1?.questions, 'part1');
  inspectList(exam.part2?.questions, 'part2');
  inspectList(exam.part3?.questions, 'part3');
  inspectList(exam.part4?.questions, 'part4');
  inspectList(exam.multipleChoiceQuestions, 'mc', true);
  inspectList(exam.essayQuestions, 'essay', true);

  return targets;
}

export const GOOGLE_IMAGE_MODELS = [
  'gemini-nano-banana-3',
  'gemini-nano-banana-2.1',
  'gemini-3.1-flash-image',
  'gemini-3-pro-image',
  'gemini-2.5-flash-image',
  'gemini-3.1-flash-lite-image',
];

const FAST_GOOGLE_IMAGE_MODELS = [
  'gemini-nano-banana-2.1',
  'gemini-nano-banana-3',
  'gemini-3.1-flash-image',
  'gemini-2.5-flash-image',
  'gemini-3-pro-image',
  'gemini-3.1-flash-lite-image',
];

const unavailableImageModelUntil = new Map<string, number>();

export const REGENERATE_DIAGRAM_SYSTEM_PROMPT = `Bạn là chuyên gia đồ họa sư phạm kỹ thuật số và toán/khoa học GDPT 2018. Nhiệm vụ của bạn là tạo mã nguồn SVG đơn lẻ chuẩn mực, CHÍNH XÁC 100% theo đề bài và yêu cầu cụ thể của giáo viên.

QUY TẮC BẮT BUỘC:
1. Trả về JSON gồm:
   - "imageSvg": chuỗi mã <svg ...>...</svg> hoàn chỉnh, độc lập.
   - "imageDescription": chú thích ngắn gọn tiếng Việt có dấu, khớp đúng số liệu trong hình.
2. Chuẩn XML SVG tương thích xuất Word (.docx):
   - Thẻ gốc: <svg width="440" height="270" viewBox="0 0 440 270" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">...</svg>.
   - Nền trắng tinh (#ffffff). Dùng thuộc tính trực tiếp (stroke, stroke-width, fill, text-anchor...), KHÔNG dùng <style> class CSS, KHÔNG nhúng <img> hay liên kết ngoài.
   - Font chữ giáo khoa: font-family="Times New Roman, serif" (KHÔNG lồng nháy đơn bên trong nháy kép).
   - TUYỆT ĐỐI KHÔNG dùng thực thể HTML (&deg;, &times;, &nbsp;, &Delta;...); viết trực tiếp Unicode (° × − ± ≤ ≥ Δ Ω → ₂ ²).
3. QUY TẮC TỌA ĐỘ & ĐỘ CHÍNH XÁC TUYỆT ĐỐI:
   - TUYỆT ĐỐI KHÔNG dùng transform="scale(1,-1)" hay scaleY(-1). Trên SVG, y nhỏ ở trên (giá trị lớn), y lớn ở dưới (giá trị nhỏ).
   - Với đồ thị Oxy / s-t / v-t: chọn gốc (x0, y0) rõ ràng (vd: x0=65, y0=225), độ dài trục plotW=330, plotH=180. Tính chính xác từng điểm theo công thức: x_svg = x0 + (x / xMax) * plotW, y_svg = y0 - (y / yMax) * plotH. Mọi đoạn thẳng, độ dốc, chấm mốc, vạch chia, số trên trục và đường gióng nét đứt (stroke-dasharray="4,4") phải khớp đúng 100% các số liệu trong đề bài & yêu cầu giáo viên!
   - Với hình học: đúng quan hệ song song/vuông góc/tỉ lệ cạnh/số đo góc, nét liền cho cạnh nhìn thấy, nét đứt cho cạnh khuất, đầy đủ nhãn đỉnh (A, B, C, O, H...).
   - Với mạch điện: đúng cách mắc (nối tiếp / song song), kí hiệu chuẩn GDPT (nguồn điện 2 vạch dài/ngắn, R hình chữ nhật, A/V hình tròn, khóa K), ghi đúng trị số U, I, R.
   - Với quang học: trục chính, quang tâm O, tiêu điểm F/F' đối xứng, vật AB và ảnh A'B' (thật ngược chiều / ảo cùng chiều đúng vật lí), tia sáng có mũi tên chỉ chiều truyền.
   - Với biểu diễn lực / bản vẽ hình chiếu: đúng phương, chiều, độ lớn tỉ xích, tên đại lượng & đơn vị; hình chiếu đúng vị trí (đứng trên, bằng dưới, cạnh bên phải).
4. TRƯỚC KHI XUẤT SVG: Tự đối chiếu mọi con số, đơn vị, tên điểm, hướng mũi tên và nhãn trục với đề bài & yêu cầu chỉnh sửa; tuyệt đối không bịa thêm dữ liệu hoặc vẽ hình của môn khác.`;

export function buildRegenerateDiagramUserPrompt(opts: {
  userPrompt: string;
  questionText?: string;
  subject?: string;
  grade?: string;
  currentSvg?: string;
  currentCaption?: string;
}): string {
  const rawSvg = String(opts.currentSvg || '').trim();
  // Chỉ đính kèm SVG hiện tại khi trọn vẹn XML (tránh cắt cụt giữa thẻ làm AI vẽ sai)
  const safeCurrentSvg = rawSvg && rawSvg.includes('</svg>') && rawSvg.length <= 4500 ? rawSvg : '';
  return [
    `Môn học: ${opts.subject || 'Khoa học tự nhiên'}${opts.grade ? ` - Lớp ${opts.grade}` : ''}`,
    opts.questionText ? `Nội dung câu hỏi (PHẢI bám sát 100% số liệu & dữ kiện):\n"${String(opts.questionText).slice(0, 1800)}"` : '',
    opts.currentCaption ? `Chú thích hiện tại: "${opts.currentCaption}"` : '',
    `Yêu cầu chỉnh sửa/tạo hình cụ thể của giáo viên (ƯU TIÊN CAO NHẤT):\n"${String(opts.userPrompt || '').trim()}"`,
    safeCurrentSvg ? `Mã SVG hiện tại tham khảo (sửa trực tiếp những điểm sai theo yêu cầu):\n${safeCurrentSvg}` : '',
    'Hãy tính toán cẩn thận tọa độ các điểm và xuất JSON chứa imageSvg hoàn chỉnh, sắc nét, đúng 100% dữ kiện.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Tạo ảnh minh họa giáo dục bằng các model tạo ảnh mạnh nhất & nhanh nhất của Google Gemini Image (Nano Banana).
 * Có giới hạn thời gian (AbortController), bộ nhớ đệm bỏ qua tạm model lỗi/quota và tối ưu kích thước 1K để phản hồi nhanh.
 */
export async function generateGoogleEducationalImage(
  ai: any,
  opts: {
    prompt: string;
    questionText?: string;
    subject?: string;
    grade?: string;
    currentCaption?: string;
    preferFast?: boolean;
    timeoutMs?: number;
    overallBudgetMs?: number;
  }
): Promise<{ ok: boolean; dataUrl?: string; modelUsed?: string; error?: string }> {
  if (!ai?.models?.generateContent) {
    return { ok: false, error: 'Google GenAI client chưa sẵn sàng.' };
  }

  const subjectCtx = opts.subject ? `Subject: ${opts.subject}. ` : '';
  const gradeCtx = opts.grade ? `Grade level: ${opts.grade}. ` : '';
  const captionCtx = opts.currentCaption ? `Caption target: ${String(opts.currentCaption).slice(0, 200)}. ` : '';
  const qSnippet = opts.questionText ? `Exam question context (MUST match 100%): ${String(opts.questionText).slice(0, 1500)}. ` : '';
  const fullPrompt = [
    'Clean, high-contrast educational textbook diagram / scientific illustration on a pure solid white (#FFFFFF) background suitable for printing on a Vietnamese school exam paper.',
    'STRICT DATA ACCURACY: Every numerical value, unit, coordinate, label, arrow direction, anatomical/device part, and visual relationship MUST match the exam question and requirement 100%. Do NOT invent extra numbers, do NOT include unrelated subjects, and do NOT add random gibberish text or watermarks.',
    'Crisp vector-like outlines, balanced proportions, minimal clear labels matching the prompt.',
    subjectCtx + gradeCtx + captionCtx,
    qSnippet,
    `Specific illustration requirement: ${String(opts.prompt || opts.questionText || '').trim()}`,
  ]
    .filter(Boolean)
    .join('\n');

  const ordered = opts.preferFast ? FAST_GOOGLE_IMAGE_MODELS : GOOGLE_IMAGE_MODELS;
  const now = Date.now();
  const activeModels = ordered.filter((m) => (unavailableImageModelUntil.get(m) || 0) <= now);
  const modelsToTry = activeModels.length > 0 ? activeModels : ordered.slice(0, 2);
  const perModelTimeout = opts.timeoutMs && opts.timeoutMs > 0 ? opts.timeoutMs : 16000;
  const budgetMs = opts.overallBudgetMs && opts.overallBudgetMs > 0 ? opts.overallBudgetMs : 32000;
  const deadline = Date.now() + budgetMs;

  let lastErr = '';
  for (const model of modelsToTry) {
    const remaining = deadline - Date.now();
    if (remaining < 2500) break;
    const callTimeout = Math.min(perModelTimeout, remaining);
    let includeImageConfig = !model.includes('2.5-flash-image');

    for (let attempt = 1; attempt <= 2; attempt++) {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), callTimeout) : null;
      try {
        const config: any = {
          responseModalities: ['IMAGE'],
        };
        if (includeImageConfig) {
          config.imageConfig = { imageSize: '1K' };
        }
        if (controller) {
          config.abortSignal = controller.signal;
        }
        const resp = await ai.models.generateContent({
          model,
          contents: fullPrompt,
          config,
        });
        const parts = resp?.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find((p: any) => p?.inlineData?.data);
        if (imgPart?.inlineData?.data) {
          const mime = imgPart.inlineData.mimeType || 'image/png';
          return {
            ok: true,
            dataUrl: `data:${mime};base64,${imgPart.inlineData.data}`,
            modelUsed: model,
          };
        }
        break;
      } catch (err: any) {
        lastErr = String(err?.message || err);
        const lower = lastErr.toLowerCase();
        if (
          includeImageConfig &&
          attempt < 2 &&
          (lower.includes('imageconfig') || lower.includes('imagesize') || lower.includes('image_config'))
        ) {
          includeImageConfig = false;
          continue;
        }
        if (err?.name === 'AbortError' || lower.includes('aborted') || lower.includes('timeout')) {
          unavailableImageModelUntil.set(model, Date.now() + 60 * 1000);
        } else if (lower.includes('404') || lower.includes('not_found') || lower.includes('is not found')) {
          unavailableImageModelUntil.set(model, Date.now() + 30 * 60 * 1000);
        } else if (lower.includes('403') || lower.includes('permission_denied')) {
          unavailableImageModelUntil.set(model, Date.now() + 15 * 60 * 1000);
        } else if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
          unavailableImageModelUntil.set(model, Date.now() + 60 * 1000);
        }
        break;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
  }

  return {
    ok: false,
    error: lastErr || 'API Key hiện tại chưa hỗ trợ tạo ảnh raster trực tiếp hoặc hết hạn mức tạo ảnh.',
  };
}

export const DIAGRAM_REPAIR_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      key: { type: Type.STRING },
      mode: { type: Type.STRING, enum: ['svg', 'ai_image', 'web_image', 'none'] },
      imageSvg: { type: Type.STRING },
      aiImagePrompt: { type: Type.STRING },
      webSearchQuery: { type: Type.STRING },
      imageDescription: { type: Type.STRING },
    },
    required: ['key', 'mode'],
  },
};

export const DIAGRAM_REPAIR_SYSTEM_PROMPT = `Bạn là chuyên gia đồ họa sư phạm & minh họa đề thi GDPT 2018.
Nhiệm vụ: Phân tích CHÍNH XÁC từng câu hỏi trong danh sách và tạo hình minh họa khớp 100% với môn học, khối lớp và toàn bộ dữ kiện số của câu hỏi đó.

QUY TẮC BẮT BUỘC (TUYỆT ĐỐI TUÂN THỦ):
1. Nếu câu hỏi/đáp án là hình vẽ hình học (tam giác, hình tròn, hình chóp, lăng trụ), đồ thị tọa độ Oxy / s-t / v-t, bảng biến thiên, sơ đồ mạch điện, quang học (thấu kính, gương), biểu diễn lực, mô hình nguyên tử Bohr / ô nguyên tố, biểu đồ cột/tròn, bản vẽ kĩ thuật hình chiếu:
   - BẮT BUỘC chọn mode: "svg" (TUYỆT ĐỐI KHÔNG chọn web_image hay ai_image cho đồ thị, hình học, mạch điện).
   - Xuất mã SVG hoàn chỉnh (<svg width="440" height="270" viewBox="0 0 440 270" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">...</svg>).
   - QUY TẮC XML CHUẨN ĐỂ XUẤT WORD KHÔNG BAO GIỜ MẤT HÌNH:
     + KHÔNG dùng thực thể HTML (&deg;, &times;, &nbsp;, &alpha;, &Delta;...); hãy viết trực tiếp kí tự Unicode (° × − ± ≤ ≥ Δ Ω → ₂ ²).
     + Viết thuộc tính trực tiếp font-family="Times New Roman, serif" (KHÔNG lồng nháy đơn bên trong nháy kép).
   - BẮT BUỘC CÓ ĐẦY ĐỦ DỮ LIỆU CHỮ & SỐ BẰNG THẺ <text> KHỚP 100% ĐỀ BÀI:
     + Đồ thị s-t / v-t / Oxy: PHẢI chọn gốc (x0, y0) và tính chính xác từng tọa độ theo công thức x_svg = x0 + (x / xMax) * plotW, y_svg = y0 - (y / yMax) * plotH; vẽ đủ mũi tên trục tọa độ, tên trục kèm đơn vị (vd: "t (h)", "s (km)"), gốc "O" hoặc "0", các vạch chia và GIÁ TRỊ SỐ cụ thể khớp đề bài, đường gióng nét đứt vuông góc tới trục, chấm tròn tại các điểm mốc! TUYỆT ĐỐI KHÔNG vẽ trục và đường gấp khúc trơ trọi không có số liệu!
     + Hình học / Quang học / Điện học / Lực / Hóa học: TẤT CẢ tên đỉnh (A, B, C, M, N, P, S...), số đo góc (°), tiêu cự f & vị trí ảnh A'B' (thật/ảo đúng vật lí), kí hiệu R1/R2/U/A/V, vectơ lực và tỉ xích, nguyên tố (Z, p, n, e) PHẢI ĐÚNG 100% VỚI CÂU HỎI VÀ LỜI GIẢI. Tự đối chiếu lại toàn bộ số liệu trước khi xuất SVG.
   - TUYỆT ĐỐI KHÔNG dùng transform="scale(1, -1)" hay scaleY(-1). Trên trục tung SVG, y nhỏ nằm phía trên (giá trị lớn), y lớn nằm phía dưới (giá trị nhỏ).
2. PHÂN BIỆT RÕ CÂU HỎI YÊU CẦU TỰ VẼ vs ĐÁP ÁN:
   - Nếu mục có loai = "Hình vẽ CÂU HỎI" mà đề bài yêu cầu học sinh tự vẽ từ dữ kiện chữ (vd: "Hãy vẽ đồ thị quãng đường - thời gian...", "Hãy vẽ các hình chiếu...", "Vẽ sơ đồ mạch điện...", "Dựng ảnh...") và KHÔNG cho hình sẵn để quan sát -> chọn mode: "none" (không làm lộ đáp án trên đề thi).
   - Nếu mục có loai = "Hình vẽ ĐÁP ÁN tự luận" -> BẮT BUỘC vẽ hình ĐÁP ÁN HOÀN CHỈNH (đã giải/dựng/vẽ đầy đủ ảnh A'B', 3 hình chiếu với kích thước đề cho, đồ thị đủ điểm tọa độ, đường cao/tiếp tuyến hình học, sơ đồ mạch điện đủ thông số, bảng biến thiên đúng nghiệm cực trị), chính xác tuyệt đối với đề bài và lời giải!
   - TUYỆT ĐỐI KHÔNG vẽ hình thuộc bộ môn khác (vd: không đưa bản vẽ hình chiếu Công nghệ vào câu hỏi Hóa học/Sinh học/Vật lí/Toán học không liên quan).
3. Chỉ chọn mode: "web_image" hoặc "ai_image" khi câu hỏi thực sự cần ảnh thế giới thực (tế bào, giải phẫu, động thực vật, bản đồ địa lí, di tích lịch sử, dụng cụ thí nghiệm thực tế) ĐÚNG MÔN HỌC:
   - webSearchQuery PHẢI là cụm tiếng Anh khoa học chính xác đúng môn (vd: "plant cell structure diagram", "human heart anatomy diagram").
   - Kèm aiImagePrompt tiếng Anh chi tiết mô tả đúng ngữ cảnh môn học.
4. Nếu câu hỏi hoặc lời giải thực chất KHÔNG cần hình minh họa nào -> chọn mode: "none".`;

/**
 * Gọi AI phân tích & sửa chữa hàng loạt hình ảnh bị thiếu/sai cho toàn bộ đề thi,
 * kết hợp Google AI Image (khi được cấp callback & hạn mức) và tìm ảnh thật trên Wikimedia Commons.
 */
export async function repairExamDiagramsUsingCaller(
  exam: any,
  subject: string,
  grade: string,
  callGeminiJson: (opts: {
    systemInstruction: string;
    contents: string;
    responseSchema: any;
  }) => Promise<any[]>,
  generateRasterImage?: (opts: {
    prompt: string;
    questionText: string;
    subject: string;
    grade: string;
  }) => Promise<string | null>
): Promise<any> {
  const targets = collectDiagramRepairTargets(exam, subject);
  if (!targets.length) return exam;

  try {
    const promptPayload = targets.map((t) => ({
      key: t.key,
      loai: t.isAnswer ? 'Hình vẽ ĐÁP ÁN tự luận' : 'Hình vẽ CÂU HỎI',
      cauSo: t.questionNumber,
      noiDung: t.questionText,
      duKienThem: t.extraContext,
      moTaHienTai: t.imageDescription || '',
    }));

    const repaired = await callGeminiJson({
      systemInstruction: DIAGRAM_REPAIR_SYSTEM_PROMPT,
      contents: `Môn học: ${subject || 'Khoa học tự nhiên'} - Lớp ${grade || '7'}\nHãy phân tích từng câu sau và vẽ SVG chính xác, hoặc đề xuất từ khóa Wikimedia + prompt ảnh Google AI:\n${JSON.stringify(promptPayload, null, 2)}`,
      responseSchema: DIAGRAM_REPAIR_SCHEMA,
    });

    if (!Array.isArray(repaired)) return exam;

    let rasterGeneratedCount = 0;
    const MAX_RASTER_PER_EXAM = 3;

    const assignWebOrSvg = async (
      targetQ: any,
      sub: string | undefined,
      item: any,
      qText: string
    ) => {
      const assignImageUrl = (url: string) => {
        if (sub === 'answer') {
          targetQ.answerImageUrl = url;
          targetQ.answerImageSvg = '';
          if (item.imageDescription) targetQ.answerImageDescription = item.imageDescription;
        } else {
          targetQ.hasImage = true;
          targetQ.imageUrl = url;
          targetQ.imageSvg = '';
          if (item.imageDescription) targetQ.imageDescription = item.imageDescription;
        }
      };

      if (
        item.mode === 'ai_image' &&
        generateRasterImage &&
        rasterGeneratedCount < MAX_RASTER_PER_EXAM &&
        (item.aiImagePrompt || item.imageDescription || qText)
      ) {
        rasterGeneratedCount += 1;
        const dataUrl = await generateRasterImage({
          prompt: String(item.aiImagePrompt || item.imageDescription || qText),
          questionText: qText,
          subject,
          grade,
        });
        if (dataUrl) {
          assignImageUrl(dataUrl);
          return true;
        }
      }

      if (item.webSearchQuery) {
        try {
          const imgs = await searchWikimediaCommonsImages(String(item.webSearchQuery), 3);
          if (imgs.length > 0) {
            assignImageUrl(imgs[0].thumbUrl);
            return true;
          }
        } catch (imgErr) {
          console.warn('Web image fetch fallback error:', imgErr);
        }
      }

      if (
        item.mode === 'web_image' &&
        generateRasterImage &&
        rasterGeneratedCount < MAX_RASTER_PER_EXAM &&
        (item.aiImagePrompt || item.webSearchQuery)
      ) {
        rasterGeneratedCount += 1;
        const dataUrl = await generateRasterImage({
          prompt: String(item.aiImagePrompt || item.webSearchQuery),
          questionText: qText,
          subject,
          grade,
        });
        if (dataUrl) {
          assignImageUrl(dataUrl);
          return true;
        }
      }

      if (item.imageSvg && String(item.imageSvg).includes('<svg')) {
        const cleanSvg = sanitizeAndFixSvg(String(item.imageSvg));
        if (cleanSvg) {
          if (sub === 'answer') {
            targetQ.answerImageSvg = cleanSvg;
            if (item.imageDescription) targetQ.answerImageDescription = item.imageDescription;
          } else {
            targetQ.hasImage = true;
            targetQ.imageSvg = cleanSvg;
            if (item.imageDescription) targetQ.imageDescription = item.imageDescription;
          }
          return true;
        }
      }

      return false;
    };

    for (const item of repaired) {
      if (!item || !item.key) continue;
      const [prefix, idxStr, sub] = String(item.key).split(':');
      const idx = parseInt(idxStr, 10);
      if (isNaN(idx)) continue;

      let targetQ: any = null;
      if (prefix === 'part1') targetQ = exam.part1?.questions?.[idx];
      else if (prefix === 'part2') targetQ = exam.part2?.questions?.[idx];
      else if (prefix === 'part3') targetQ = exam.part3?.questions?.[idx];
      else if (prefix === 'part4') targetQ = exam.part4?.questions?.[idx];
      else if (prefix === 'mc') targetQ = exam.multipleChoiceQuestions?.[idx];
      else if (prefix === 'essay') targetQ = exam.essayQuestions?.[idx];

      if (!targetQ) continue;

      if (item.mode === 'none') {
        if (sub === 'answer') {
          targetQ.answerImageSvg = '';
          targetQ.answerImageUrl = '';
        } else {
          targetQ.hasImage = false;
          targetQ.imageSvg = '';
          targetQ.imageUrl = '';
        }
        continue;
      }

      if (item.mode === 'svg' && item.imageSvg && String(item.imageSvg).includes('<svg')) {
        const cleanSvg = sanitizeAndFixSvg(String(item.imageSvg));
        if (cleanSvg) {
          if (sub === 'answer') {
            targetQ.answerImageSvg = cleanSvg;
            targetQ.answerImageUrl = '';
            if (item.imageDescription) targetQ.answerImageDescription = item.imageDescription;
          } else {
            targetQ.hasImage = true;
            targetQ.imageSvg = cleanSvg;
            targetQ.imageUrl = '';
            if (item.imageDescription) targetQ.imageDescription = item.imageDescription;
          }
          continue;
        }
      }

      const qText = targetQ.questionText || targetQ.contextText || '';
      await assignWebOrSvg(targetQ, sub, item, qText);
    }
  } catch (err) {
    console.warn('Diagram repair batch skipped due to error:', err);
  }

  return exam;
}
