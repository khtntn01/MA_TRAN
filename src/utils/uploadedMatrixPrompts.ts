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
  UploadedMatrixAnalysis,
  MatrixExamGenerationConfig,
  GeneratedExamPaper,
} from '../types';
import {
  buildMatrixSlotBlueprint,
  recalculateUploadedMatrixTotals,
  enforceUploadedMatrixCompliance,
} from './matrixDocumentExtractor';
import {
  sanitizeExamObject,
  isAnswerWithDiagram,
  generateSvgForQuestion,
} from './vietnameseHelper';

export interface UploadedDocPayload {
  fileName: string;
  fileType: 'docx' | 'xlsx' | 'pdf' | 'txt';
  extractedText?: string;
  base64Data?: string;
}

export const ANALYZE_MATRIX_SYSTEM_PROMPT = `Bạn là chuyên gia khảo thí của Bộ Giáo dục và Đào tạo Việt Nam.

NHIỆM VỤ DUY NHẤT:
ĐỌC VÀ ÁNH XẠ NGUYÊN VĂN 100% BẢNG MA TRẬN ĐỀ KIỂM TRA (và BẢN ĐẶC TẢ, TÀI LIỆU THAM KHẢO nếu có) mà người dùng đã tải lên.

QUY TẮC SỐNG CÒN - TUYỆT ĐỐI KHÔNG ĐƯỢC VI PHẠM:
1. TUYỆT ĐỐI KHÔNG ĐƯỢC TỰ QUY ĐỔI HAY ÉP MA TRẬN GỐC VỀ MẪU CÔNG VĂN 7991:
   - Nếu ma trận gốc người dùng đưa lên là ma trận truyền thống (chỉ có Trắc nghiệm + Tự luận), ma trận Tiểu học theo Thông tư 27 (Mức 1, Mức 2, Mức 3), ma trận 100% Tự luận, ma trận 100% Trắc nghiệm, ma trận 4 mức độ (NB, TH, VD, VDC), hoặc ma trận tự thiết kế của trường/Sở -> BẮT BUỘC GIỮ NGUYÊN CẤU TRÚC ĐÓ 100%, KHÔNG ĐƯỢC ĐỔI SANG MẪU CÔNG VĂN 7991!
   - TUYỆT ĐỐI KHÔNG tự thêm phần Trắc nghiệm Đúng/Sai (tf) hoặc Trả lời ngắn (sa) nếu ma trận gốc KHÔNG có các cột/phần đó!
   - TUYỆT ĐỐI KHÔNG tự ép điểm về 0.25đ / 1.0đ / 0.5đ hay tỉ lệ 40% - 30% - 30% của Công văn 7991; phải đọc đúng điểm từng câu / điểm từng phần được ghi trong tài liệu gốc (VD: 0.5đ/câu TN, 0.4đ/câu, 1.5đ câu TL...).
   - Giữ đúng matrixFormat theo thực tế ma trận gốc: 'traditional_mc_essay' (nếu chỉ có Trắc nghiệm & Tự luận hoặc chỉ 1 trong 2), 'cv7991' (CHỈ KHI file gốc thực sự dùng 3-4 phần của CV 7991), 'mixed', hoặc 'custom'.
2. GIỮ NGUYÊN 100% TỪNG HÀNG VÀ TỪNG Ô CỦA MA TRẬN GỐC:
   - KHÔNG tự ý thêm hàng, bớt hàng, gộp hàng hoặc tách hàng so với bảng ma trận gốc của người dùng.
   - KHÔNG tự ý đổi tên Chủ đề (topicName) hay tên Nội dung / Đơn vị kiến thức (unitName); giữ nguyên văn đúng như bảng ma trận gốc.
   - KHÔNG tự ý tăng, giảm hoặc "cân đối lại" số câu hỏi và số điểm; bảng gốc ghi bao nhiêu câu ở ô nào thì đọc đúng bấy nhiêu:
     + mc (Trắc nghiệm nhiều lựa chọn): rec (Nhận biết / Mức 1), comp (Thông hiểu / Mức 2), app (Vận dụng / Mức 3), adv (Vận dụng cao / Mức 4 - đặt 0 nếu bảng gốc chỉ có 3 mức).
     + tf (Đúng - Sai - CHỈ ĐIỀN nếu ma trận gốc có mục Đúng/Sai): nếu bảng gốc ghi số ý/lệnh hỏi -> tfCountsAsSubItems = true; nếu ghi số câu nguyên vẹn -> tfCountsAsSubItems = false và điền questionCount.
     + sa (Trả lời ngắn / Điền khuyết - CHỈ ĐIỀN nếu ma trận gốc có mục này): rec, comp, app, adv.
     + es (Tự luận): rec, comp, app, adv và points (tổng điểm tự luận của hàng đó theo đúng bảng gốc).
   - Ô nào trống hoặc không có phần đó trong bảng gốc -> đặt 0.
3. ĐỌC NGUYÊN BẢN TÊN PHẦN & THANG MỨC ĐỘ (detectedPartTitles, detectedLevelScheme):
   - Trích xuất đúng tên các phần nếu có trong tài liệu gốc (ví dụ: "A. TRẮC NGHIỆM (7,0 điểm)", "B. TỰ LUẬN (3,0 điểm)", "I. ĐỌC HIỂU", "II. LÀM VĂN"...).
   - Nhận diện thang mức độ của bảng gốc (detectedLevelScheme: VD "Mức 1 - Mức 2 - Mức 3", "NB - TH - VD", "NB - TH - VD - VDC").
4. Kết hợp Bản đặc tả & Tài liệu tham khảo (nếu có):
   - Trích xuất nguyên văn Yêu cầu cần đạt (learningObjectives) cho từng hàng; tóm tắt chuẩn xác yêu cầu từ tài liệu tham khảo (referenceSummary) và metadata (detectedMetadata).`;

export const ANALYZE_MATRIX_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: {
      type: Type.STRING,
      description: 'Tóm tắt ngắn gọn đúng cấu trúc thực tế của ma trận vừa phân tích (số chủ đề, các phần thực tế có trong ma trận, tổng số câu, tổng điểm)',
    },
    matrixFormat: {
      type: Type.STRING,
      enum: ['cv7991', 'traditional_mc_essay', 'mixed', 'custom'],
    },
    detectedLevelScheme: {
      type: Type.STRING,
      description: 'Thang mức độ thực tế dùng trong bảng gốc, VD: NB-TH-VD, NB-TH-VD-VDC, Mức 1-Mức 2-Mức 3',
    },
    detectedPartTitles: {
      type: Type.OBJECT,
      properties: {
        part1Title: { type: Type.STRING },
        part2Title: { type: Type.STRING },
        part3Title: { type: Type.STRING },
        part4Title: { type: Type.STRING },
      },
    },
    detectedMetadata: {
      type: Type.OBJECT,
      properties: {
        departmentName: { type: Type.STRING },
        schoolName: { type: Type.STRING },
        examTitle: { type: Type.STRING },
        subject: { type: Type.STRING },
        grade: { type: Type.STRING },
        academicYear: { type: Type.STRING },
        durationMinutes: { type: Type.INTEGER },
        totalScore: { type: Type.NUMBER },
      },
    },
    scoreStructure: {
      type: Type.OBJECT,
      properties: {
        mcTotalQuestions: { type: Type.INTEGER },
        mcTotalScore: { type: Type.NUMBER },
        pointPerMC: { type: Type.NUMBER },
        tfTotalQuestions: { type: Type.INTEGER },
        tfTotalSubItems: { type: Type.INTEGER },
        tfTotalScore: { type: Type.NUMBER },
        pointPerTF: { type: Type.NUMBER },
        saTotalQuestions: { type: Type.INTEGER },
        saTotalScore: { type: Type.NUMBER },
        pointPerSA: { type: Type.NUMBER },
        esTotalQuestions: { type: Type.INTEGER },
        esTotalScore: { type: Type.NUMBER },
        totalScore: { type: Type.NUMBER },
        tfCountsAsSubItems: { type: Type.BOOLEAN },
      },
      required: [
        'mcTotalQuestions',
        'mcTotalScore',
        'tfTotalQuestions',
        'tfTotalScore',
        'saTotalQuestions',
        'saTotalScore',
        'esTotalQuestions',
        'esTotalScore',
        'totalScore',
      ],
    },
    rows: {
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
              advanced: { type: Type.STRING },
            },
            required: ['recognition', 'comprehension', 'application'],
          },
          mc: {
            type: Type.OBJECT,
            properties: {
              rec: { type: Type.INTEGER },
              comp: { type: Type.INTEGER },
              app: { type: Type.INTEGER },
              adv: { type: Type.INTEGER },
            },
            required: ['rec', 'comp', 'app'],
          },
          tf: {
            type: Type.OBJECT,
            properties: {
              rec: { type: Type.INTEGER },
              comp: { type: Type.INTEGER },
              app: { type: Type.INTEGER },
              adv: { type: Type.INTEGER },
              questionCount: { type: Type.INTEGER },
            },
            required: ['rec', 'comp', 'app'],
          },
          sa: {
            type: Type.OBJECT,
            properties: {
              rec: { type: Type.INTEGER },
              comp: { type: Type.INTEGER },
              app: { type: Type.INTEGER },
              adv: { type: Type.INTEGER },
            },
            required: ['rec', 'comp', 'app'],
          },
          es: {
            type: Type.OBJECT,
            properties: {
              rec: { type: Type.INTEGER },
              comp: { type: Type.INTEGER },
              app: { type: Type.INTEGER },
              adv: { type: Type.INTEGER },
              points: { type: Type.NUMBER },
            },
            required: ['rec', 'comp', 'app'],
          },
          allocatedScore: { type: Type.NUMBER },
          note: { type: Type.STRING },
        },
        required: ['topicName', 'unitName', 'learningObjectives', 'mc', 'tf', 'sa', 'es'],
      },
    },
    referenceSummary: { type: Type.STRING },
    warnings: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ['summary', 'matrixFormat', 'scoreStructure', 'rows'],
};

function pushDocumentToContents(
  parts: any[],
  label: string,
  doc?: UploadedDocPayload | null,
  extraText?: string,
  textLimit = 32000
) {
  const hasDocText = Boolean(doc?.extractedText && doc.extractedText.trim().length > 0);
  const hasPdfBase64 = Boolean(doc?.base64Data && doc.fileType === 'pdf');
  const hasExtra = Boolean(extraText && extraText.trim().length > 0);

  if (!hasDocText && !hasPdfBase64 && !hasExtra) return;

  parts.push({
    text: `\n==================== ${label}${doc?.fileName ? ` (File: ${doc.fileName})` : ''} ====================\n`,
  });

  if (hasDocText) {
    parts.push({ text: doc!.extractedText!.slice(0, textLimit) });
  }
  if (hasPdfBase64) {
    parts.push({
      inlineData: {
        data: doc!.base64Data!,
        mimeType: 'application/pdf',
      },
    });
  }
  if (hasExtra) {
    parts.push({
      text: `\n[Nội dung văn bản bổ sung cho ${label}]:\n${extraText!.trim().slice(0, textLimit)}`,
    });
  }
}

export function buildAnalyzeMatrixContents(input: {
  matrixFile?: UploadedDocPayload | null;
  matrixText?: string;
  specFile?: UploadedDocPayload | null;
  specText?: string;
  referenceFiles?: UploadedDocPayload[];
  referenceText?: string;
}): any[] {
  const parts: any[] = [
    {
      text: 'Hãy phân tích toàn bộ dữ liệu Ma trận đề kiểm tra, Bản đặc tả và Tài liệu tham khảo đính kèm dưới đây, trả về cấu trúc JSON chính xác tuyệt đối theo bảng ma trận gốc.',
    },
  ];

  pushDocumentToContents(parts, 'TÀI LIỆU MA TRẬN ĐỀ KIỂM TRA (BẮT BUỘC BÁM SÁT)', input.matrixFile, input.matrixText, 38000);
  pushDocumentToContents(parts, 'TÀI LIỆU BẢN ĐẶC TẢ ĐỀ KIỂM TRA', input.specFile, input.specText, 38000);

  const refs = Array.isArray(input.referenceFiles) ? input.referenceFiles : [];
  refs.forEach((refDoc, idx) => {
    pushDocumentToContents(parts, `TÀI LIỆU THAM KHẢO ${idx + 1}`, refDoc, undefined, 25000);
  });

  if (input.referenceText && input.referenceText.trim().length > 0) {
    parts.push({
      text: `\n==================== GHI CHÚ / ĐỀ THAM KHẢO DẠNG VĂN BẢN ====================\n${input.referenceText.trim().slice(0, 25000)}`,
    });
  }

  return parts;
}

export function normalizeAnalyzedMatrix(raw: any): UploadedMatrixAnalysis {
  const rows = Array.isArray(raw?.rows)
    ? raw.rows.map((r: any, idx: number) => ({
        id: r?.id || `row_${idx + 1}`,
        topicName: String(r?.topicName || `Chủ đề ${idx + 1}`).trim(),
        unitName: String(r?.unitName || r?.topicName || `Nội dung ${idx + 1}`).trim(),
        learningObjectives: {
          recognition: String(r?.learningObjectives?.recognition || '- Nhận biết kiến thức trọng tâm.').trim(),
          comprehension: String(r?.learningObjectives?.comprehension || '- Hiểu và giải thích được nội dung bài học.').trim(),
          application: String(r?.learningObjectives?.application || '- Vận dụng kiến thức giải bài tập và tình huống thực tế.').trim(),
          advanced: r?.learningObjectives?.advanced ? String(r.learningObjectives.advanced).trim() : '',
        },
        mc: {
          rec: Math.max(0, Number(r?.mc?.rec || 0)),
          comp: Math.max(0, Number(r?.mc?.comp || 0)),
          app: Math.max(0, Number(r?.mc?.app || 0)),
          adv: Math.max(0, Number(r?.mc?.adv || 0)),
        },
        tf: {
          rec: Math.max(0, Number(r?.tf?.rec || 0)),
          comp: Math.max(0, Number(r?.tf?.comp || 0)),
          app: Math.max(0, Number(r?.tf?.app || 0)),
          adv: Math.max(0, Number(r?.tf?.adv || 0)),
          questionCount: r?.tf?.questionCount ? Math.max(0, Number(r.tf.questionCount)) : undefined,
        },
        sa: {
          rec: Math.max(0, Number(r?.sa?.rec || 0)),
          comp: Math.max(0, Number(r?.sa?.comp || 0)),
          app: Math.max(0, Number(r?.sa?.app || 0)),
          adv: Math.max(0, Number(r?.sa?.adv || 0)),
        },
        es: {
          rec: Math.max(0, Number(r?.es?.rec || 0)),
          comp: Math.max(0, Number(r?.es?.comp || 0)),
          app: Math.max(0, Number(r?.es?.app || 0)),
          adv: Math.max(0, Number(r?.es?.adv || 0)),
          points: r?.es?.points !== undefined ? Math.max(0, Number(r.es.points)) : undefined,
        },
        allocatedScore: r?.allocatedScore !== undefined ? Number(r.allocatedScore) : undefined,
        note: r?.note ? String(r.note) : undefined,
      }))
    : [];

  const hasTF = rows.some((r: any) => (r.tf?.rec || 0) + (r.tf?.comp || 0) + (r.tf?.app || 0) + (r.tf?.adv || 0) > 0);
  const hasSA = rows.some((r: any) => (r.sa?.rec || 0) + (r.sa?.comp || 0) + (r.sa?.app || 0) + (r.sa?.adv || 0) > 0);
  const detectedFormat: UploadedMatrixAnalysis['matrixFormat'] =
    raw?.matrixFormat === 'traditional_mc_essay' || raw?.matrixFormat === 'mixed' || raw?.matrixFormat === 'custom'
      ? raw.matrixFormat
      : hasTF || hasSA
      ? 'cv7991'
      : 'traditional_mc_essay';

  const base: UploadedMatrixAnalysis = {
    summary: String(raw?.summary || 'Đã phân tích cấu trúc ma trận đề kiểm tra.').trim(),
    matrixFormat: detectedFormat,
    detectedPartTitles: raw?.detectedPartTitles || undefined,
    detectedLevelScheme: raw?.detectedLevelScheme ? String(raw.detectedLevelScheme).trim() : undefined,
    detectedMetadata: raw?.detectedMetadata || {},
    scoreStructure: raw?.scoreStructure || {
      mcTotalQuestions: 0,
      mcTotalScore: 0,
      pointPerMC: 0.25,
      tfTotalQuestions: 0,
      tfTotalSubItems: 0,
      tfTotalScore: 0,
      pointPerTF: 1.0,
      saTotalQuestions: 0,
      saTotalScore: 0,
      pointPerSA: 0.5,
      esTotalQuestions: 0,
      esTotalScore: 0,
      totalScore: 10.0,
    },
    rows,
    referenceSummary: raw?.referenceSummary ? String(raw.referenceSummary).trim() : '',
    warnings: Array.isArray(raw?.warnings) ? raw.warnings.map(String) : [],
  };

  return recalculateUploadedMatrixTotals(base);
}

export function buildDynamicUploadedExamSchema(flags: {
  hasMC: boolean;
  hasTF: boolean;
  hasSA: boolean;
  hasES: boolean;
}) {
  const properties: Record<string, any> = {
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
      required: ['totalScore'],
    },
  };

  const required: string[] = ['examCode', 'title', 'scoreScale'];

  if (flags.hasMC) {
    properties.part1 = {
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
    };
    required.push('part1');
  }

  if (flags.hasTF) {
    properties.part2 = {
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
    };
    required.push('part2');
  }

  if (flags.hasSA) {
    properties.part3 = {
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
    };
    required.push('part3');
  }

  if (flags.hasES) {
    properties.part4 = {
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
    };
    required.push('part4');
  }

  return {
    type: Type.OBJECT,
    properties,
    required,
  };
}

export function buildGenerateFromUploadedMatrixSystemPrompt(
  config: MatrixExamGenerationConfig,
  analysis: UploadedMatrixAnalysis
): string {
  const blueprint = buildMatrixSlotBlueprint(analysis);
  const refModeDesc =
    config.referenceUsageMode === 'adapt_reference'
      ? 'Kế thừa cấu trúc, dạng bài và biến đổi tương đương (thay số liệu/ngữ cảnh/câu hỏi song song) từ tài liệu tham khảo nhưng PHẢI khớp 100% ma trận.'
      : config.referenceUsageMode === 'extract_and_supplement'
      ? 'Tận dụng ngữ liệu, dạng bài phù hợp từ tài liệu tham khảo khớp với từng ô ma trận và biên soạn bổ sung cho đủ tuyệt đối ma trận.'
      : 'Học hỏi phong cách ngôn ngữ, độ khó và ngữ liệu từ tài liệu tham khảo nhưng biên soạn câu hỏi MỚI hoàn toàn, bám sát 100% ma trận và bản đặc tả.';

  return `Bạn là chuyên gia khảo thí và đo lường đánh giá giáo dục của Bộ Giáo dục và Đào tạo Việt Nam.

NHIỆM VỤ TỐI CAO:
Biên soạn ĐỀ KIỂM TRA hoàn chỉnh (kèm ĐÁP ÁN CHI TIẾT và HƯỚNG DẪN CHẤM) dựa trên DỮ LIỆU MA TRẬN, BẢN ĐẶC TẢ và TÀI LIỆU THAM KHẢO của giáo viên.

QUY TẮC TUYỆT ĐỐI BẮT BUỘC:
1. BÁM SÁT MA TRẬN GỐC 100% — TUYỆT ĐỐI KHÔNG ĐƯA VỀ CẤU TRÚC CÔNG VĂN 7991 NẾU MA TRẬN GỐC KHÁC:
   - Ma trận người dùng đưa vào có cấu trúc thế nào thì PHẢI GIỮ NGUYÊN THẾ ĐÓ (dù là ma trận 2 phần Trắc nghiệm + Tự luận, ma trận Thông tư 27 Mức 1-2-3, ma trận 100% Tự luận, ma trận 100% Trắc nghiệm hay ma trận hỗn hợp).
   - TUYỆT ĐỐI KHÔNG tự thêm các phần của Công văn 7991 (Đúng/Sai, Trả lời ngắn) nếu bảng ma trận gốc có 0 câu ở phần đó!
   - Chi tiết từng phần bắt buộc theo đúng ma trận gốc:
     * Trắc nghiệm nhiều lựa chọn (part1): ${blueprint.hasMC ? `ĐÚNG CHÍNH XÁC ${blueprint.expectedMC} CÂU (${blueprint.mcScore} điểm).` : '0 CÂU -> TUYỆT ĐỐI KHÔNG TẠO part1.'}
     * Trắc nghiệm Đúng - Sai (part2): ${blueprint.hasTF ? `ĐÚNG CHÍNH XÁC ${blueprint.expectedTF} CÂU, mỗi câu 4 ý a,b,c,d (${blueprint.tfScore} điểm).` : '0 CÂU -> TUYỆT ĐỐI KHÔNG TẠO part2.'}
     * Trắc nghiệm Trả lời ngắn (part3): ${blueprint.hasSA ? `ĐÚNG CHÍNH XÁC ${blueprint.expectedSA} CÂU (${blueprint.saScore} điểm).` : '0 CÂU -> TUYỆT ĐỐI KHÔNG TẠO part3.'}
     * Tự luận (part4): ${blueprint.hasES ? `ĐÚNG CHÍNH XÁC ${blueprint.expectedES} CÂU (${blueprint.esScore} điểm).` : '0 CÂU -> TUYỆT ĐỐI KHÔNG TẠO part4.'}
   - Nếu ma trận gốc có tên phần riêng (ví dụ: "${[analysis.detectedPartTitles?.part1Title, analysis.detectedPartTitles?.part2Title, analysis.detectedPartTitles?.part3Title, analysis.detectedPartTitles?.part4Title].filter(Boolean).join(' | ') || 'Giữ tên phần tự nhiên theo các phần có thực'}"), giữ đúng cách đánh số Phần I, Phần II theo đúng thứ tự các phần thực có trong đề, không nhảy cóc thành PHẦN IV nếu đề chỉ có 2 phần!
   - Mỗi câu hỏi tại vị trí Câu 1, Câu 2,... BẮT BUỘC phải kiểm tra đúng Chủ đề, đúng Đơn vị kiến thức, đúng Mức độ (${analysis.detectedLevelScheme || 'đúng mức độ ghi trong ma trận gốc'}) và đúng Yêu cầu cần đạt như trong Bảng phân bổ từng câu hỏi.
   - Với Trắc nghiệm Nhiều lựa chọn: đáp án đúng (A, B, C, D) phân bố ngẫu nhiên đều (~25% mỗi chữ cái).

2. SỬ DỤNG TÀI LIỆU THAM KHẢO:
   - ${refModeDesc}
   - Tuyệt đối không tạo câu hỏi ngoài phạm vi kiến thức của ma trận và bản đặc tả.

3. CHUẨN TIẾNG VIỆT UNICODE DỰNG SẴN (NFC):
   - Viết chuẩn tiếng Việt liền dấu, không tách dấu rời, công thức/ký hiệu toán học rõ ràng dễ đọc.

4. HÌNH VẼ MINH HỌA SVG & ĐỘ CHÍNH XÁC DỮ LIỆU:
   - ${
     config.generateDiagrams
       ? `Nếu câu hỏi có dữ kiện phụ thuộc vào hình vẽ (đồ thị cho sẵn, hình học, mạch điện, thấu kính, thí nghiệm...), đặt hasImage: true, mô tả imageDescription và xuất mã SVG HOÀN CHỈNH (<svg width="440" height="270" viewBox="0 0 440 270" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">...</svg>).
       + MỌI hình vẽ SVG BẮT BUỘC phải hiển thị ĐẦY ĐỦ dữ kiện chữ và số bằng thẻ <text> (tên trục kèm đơn vị như t (h), s (km), các mốc số cụ thể, đường gióng nét đứt, tên đỉnh A, B, C, số đo góc °, tiêu cự f, điện trở R1/R2...). TUYỆT ĐỐI KHÔNG dùng thực thể HTML (&deg;, &nbsp;, &times;) mà viết thẳng Unicode (° × − ≤ ≥ Ω Δ → ₂ ²), dùng font-family="Times New Roman, serif" (không lồng nháy đơn). TUYỆT ĐỐI KHÔNG xuất hình SVG chỉ có trục/nét vẽ trơ trọi mà không có số liệu!
       + TUYỆT ĐỐI KHÔNG dùng scale(1, -1) hay scaleY(-1); trục tung SVG y tăng từ trên xuống dưới (giá trị lớn ở y nhỏ).
       + Nếu câu hỏi tự luận yêu cầu học sinh TỰ VẼ hoặc DỰNG đồ thị/hình chiếu/mạch điện/ảnh thấu kính/lực từ lời văn (vd: "Hãy vẽ đồ thị quãng đường - thời gian...", "Dựng ảnh...", "Biểu diễn lực..."), KHÔNG hiển thị hình đáp án trong đề bài (hasImage: false), mà BẮT BUỘC vẽ hình ĐÁP ÁN HOÀN CHỈNH khớp 100% số liệu đề bài và lời giải trong trường answerImageSvg & answerImageDescription!`
       : 'Hạn chế tối đa câu hỏi phụ thuộc vào hình vẽ phức tạp; chỉ đặt hasImage: false trừ khi thực sự cần thiết.'
   }

5. LỜI GIẢI CHI TIẾT & BAREM ĐIỂM:
   - ${
     config.includeAnswerKey
       ? 'BẮT BUỘC có giải thích ngắn gọn (explanation) cho trắc nghiệm và lời giải chi tiết cụ thể (detailedSolution + guideSteps có tổng điểm từng bước đúng bằng điểm câu tự luận) cho tự luận. Không ghi hướng dẫn chấm chung chung.'
       : 'Vẫn cung cấp đáp án đúng và lời giải ngắn gọn chuẩn xác.'
   }`;
}

export function buildGenerateExamFromMatrixContents(input: {
  analysis: UploadedMatrixAnalysis;
  config: MatrixExamGenerationConfig;
  matrixFile?: UploadedDocPayload | null;
  matrixText?: string;
  specFile?: UploadedDocPayload | null;
  specText?: string;
  referenceFiles?: UploadedDocPayload[];
  referenceText?: string;
  examCode: string;
  variantIndex: number;
}): any[] {
  const blueprint = buildMatrixSlotBlueprint(input.analysis);
  const { config, analysis } = input;

  const headerText = `THÔNG TIN CẤU HÌNH BÀI KIỂM TRA:
- Cơ quan chủ quản (Sở / Phòng / UBND): ${config.departmentName}
- Trường: ${config.schoolName}
- Tên kì kiểm tra: ${config.examTitle}
- Môn học: ${config.subject} - Lớp: ${config.grade}
- Năm học: ${config.academicYear}
- Thời gian làm bài: ${config.durationMinutes} phút
- Tổng thang điểm: ${config.totalScore} điểm
- Mã đề cần tạo: ${input.examCode}
${
  input.variantIndex > 0
    ? `- Lưu ý biến thể mã đề: Đây là mã đề thứ ${input.variantIndex + 1} (${input.examCode}). Giữ nguyên 100% bảng ma trận gốc, chủ đề và mức độ từng câu, chỉ hoán vị phương án A,B,C,D và thay đổi số liệu/tình huống tương đương để chống nhìn bài.`
    : ''
}
${config.customInstructions ? `- Yêu cầu riêng của giáo viên: ${config.customInstructions}` : ''}

CHỈ DẪN QUAN TRỌNG: Bảng ma trận người dùng đưa vào được GIỮ NGUYÊN BẢN GỐC (KHÔNG được tạo lại hay thay đổi ma trận). Phải biên soạn đề kiểm tra bám sát tuyệt đối từng ô của ma trận gốc dưới đây:

${blueprint.blueprintPromptText}

${analysis.referenceSummary ? `\n=== TÓM TẮT TÀI LIỆU THAM KHẢO ===\n${analysis.referenceSummary}` : ''}
`;

  const parts: any[] = [{ text: headerText }];

  pushDocumentToContents(
    parts,
    'NGUYÊN BẢN MA TRẬN NGƯỜI DÙNG ĐƯA VÀO (GIỮ NGUYÊN 100%, KHÔNG TẠO LẠI)',
    input.matrixFile,
    input.matrixText,
    24000
  );

  pushDocumentToContents(
    parts,
    'NGUYÊN BẢN BẢN ĐẶC TẢ NGƯỜI DÙNG ĐƯA VÀO',
    input.specFile,
    input.specText,
    22000
  );

  const refs = Array.isArray(input.referenceFiles) ? input.referenceFiles : [];
  refs.forEach((refDoc, idx) => {
    pushDocumentToContents(parts, `TÀI LIỆU THAM KHẢO ${idx + 1}`, refDoc, undefined, 22000);
  });

  if (input.referenceText && input.referenceText.trim().length > 0) {
    parts.push({
      text: `\n=== ĐỀ / TÀI LIỆU THAM KHẢO BỔ SUNG ===\n${input.referenceText.trim().slice(0, 18000)}`,
    });
  }

  parts.push({
    text: `\nHãy biên soạn hoàn chỉnh Đề kiểm tra Mã đề ${input.examCode} bám sát 100% nguyên bản Ma trận người dùng đưa vào và Bảng phân bổ từng câu hỏi ở trên.`,
  });

  return parts;
}

export function fillMissingAnswerDiagramsOnExam<T extends Record<string, any>>(
  exam: T,
  subject = '',
  grade = ''
): T {
  const applyOnList = (list: any[] | undefined) => {
    if (!Array.isArray(list)) return;
    list.forEach((eq: any) => {
      if (
        eq &&
        isAnswerWithDiagram(eq, subject) &&
        (!eq.answerImageUrl || String(eq.answerImageUrl).trim().length <= 5) &&
        (!eq.answerImageSvg || !String(eq.answerImageSvg).includes('<svg'))
      ) {
        const fallbackSvg = generateSvgForQuestion(
          `${eq.questionText || ''} ${eq.detailedSolution || ''} ${(eq.guideSteps || []).map((s: any) => s.stepText).join(' ')}`,
          eq.answerImageDescription || eq.imageDescription || '',
          subject,
          grade
        );
        if (fallbackSvg) {
          eq.answerImageSvg = fallbackSvg;
          eq.answerImageDescription = eq.answerImageDescription || `Hình vẽ đáp án Câu ${eq.questionNumber}`;
        }
      }
    });
  };
  applyOnList((exam as any)?.part4?.questions);
  applyOnList((exam as any)?.essayQuestions);
  return exam;
}

export function finalizeGeneratedMatrixExam(
  parsedExam: any,
  analysis: UploadedMatrixAnalysis,
  config: MatrixExamGenerationConfig,
  examCode: string,
  options?: { skipAnswerSvgFallback?: boolean }
): GeneratedExamPaper {
  const withCode = {
    ...(parsedExam || {}),
    examCode,
  };

  if (!options?.skipAnswerSvgFallback) {
    fillMissingAnswerDiagramsOnExam(withCode, config.subject, config.grade);
  }

  const enforced = enforceUploadedMatrixCompliance(withCode as GeneratedExamPaper, analysis, config);
  return sanitizeExamObject(enforced);
}
