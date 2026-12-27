import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  FileText,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Download,
  Copy,
  Printer,
  Edit3,
  Image as ImageIcon,
  BookOpen,
  ArrowRight,
  Sliders,
  Layers,
  FileCheck,
  Check,
  HelpCircle,
  FileUp,
  X,
  Eye,
  Settings,
  ChevronDown,
  ChevronRight,
  FolderDown,
} from 'lucide-react';
import {
  GeneratedExamPaper,
  OriginalExamAnalysis,
  SimilarExamSettings,
  GeneratedMCQuestion,
  GeneratedTFQuestion,
  GeneratedSAQuestion,
  GeneratedEssayQuestion,
} from '../types';
import { exportSingleSimilarExamToWord, exportAllSimilarExamsToWord } from '../utils/exportSimilarExamWord';
import { EditDiagramModal } from './EditDiagramModal';
import { safeApiCall } from '../utils/apiHelper';
import { buildLocalExamAnalysisFallback } from '../utils/clientGeminiFallback';
import { extractImagesFromHtmlAndConvertMarkers } from '../utils/matrixDocumentExtractor';
import {
  cleanQuestionStem,
  cleanOptionText,
  cleanTFItemText,
  parseQuestionsFromOriginalExamText,
  normalizeAndEnsureSimilarExamQuestions,
} from '../utils/examVariantHelper';
import { isQuestionWithDiagram, isAnswerWithDiagram, generateSvgForQuestion, sanitizeAndFixSvg, fixVietnameseText } from '../utils/vietnameseHelper';
import { COMMON_SUBJECTS, COMMON_GRADES, COMMON_DURATIONS, COMMON_ACADEMIC_YEARS, DEFAULT_ACADEMIC_YEAR } from '../utils/examPresets';

const SAMPLE_ORIGINAL_EXAM = `SỞ GIÁO DỤC VÀ ĐÀO TẠO HÀ NỘI
TRƯỜNG THPT CHUYÊN HÀ NỘI - AMSTERDAM
ĐỀ THI KIỂM TRA ĐỊNH KÌ CUỐI HỌC KÌ I - NĂM HỌC 2024 - 2025
Môn: TOÁN - Lớp 12 (Chương trình GDPT 2018)
Thời gian làm bài: 90 phút (không kể thời gian giao đề)
Mã đề thi gốc: 101

PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn. Thí sinh trả lời từ câu 1 đến câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án đúng. (3,0 điểm)
Câu 1: Cho hàm số y = f(x) có bảng xét dấu đạo hàm f'(x): f'(x) mang dấu dương trên (-∞; -1) và (2; +∞), mang dấu âm trên (-1; 2). Hàm số đã cho đồng biến trên khoảng nào sau đây?
A. (-1; 2).
B. (-∞; -1).
C. (-∞; 2).
D. (0; 3).
Câu 2: Đồ thị hàm số y = (2x + 1)/(x - 1) có đường tiệm cận đứng và tiệm cận ngang lần lượt là:
A. x = 1 và y = 2.
B. x = -1 và y = 2.
C. x = 1 và y = 1/2.
D. x = 2 và y = 1.
Câu 3: Cho hàm số bậc ba y = ax^3 + bx^2 + cx + d có đồ thị cắt trục tung tại điểm (0; 2) và có hai điểm cực trị là A(1; 4) và B(3; 0). Điểm cực đại của đồ thị hàm số là:
A. (3; 0).
B. (1; 4).
C. (0; 2).
D. (2; 2).
Câu 4: Giá trị lớn nhất của hàm số f(x) = x^3 - 3x + 2 trên đoạn [0; 2] bằng:
A. 2.
B. 4.
C. 0.
D. 6.
Câu 5: Cho hình hộp chữ nhật ABCD.A'B'C'D' có AB = a, AD = 2a, AA' = 3a. Khoảng cách giữa hai đường thẳng AB và C'D' bằng:
A. a.
B. 2a.
C. 3a.
D. a√13.
Câu 6: Trong không gian Oxyz, cho hai điểm A(1; 2; -1) và B(3; 0; 3). Toạ độ trung điểm M của đoạn thẳng AB là:
A. M(2; 1; 1).
B. M(4; 2; 2).
C. M(2; -2; 4).
D. M(1; -1; 2).

PHẦN II. Câu trắc nghiệm đúng sai. Thí sinh trả lời từ câu 13 đến câu 16. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai. (4,0 điểm)
Câu 13: Cho hàm số y = f(x) = (x^2 - 3x + 2)/(x - 2) với x ≠ 2. Xét tính đúng sai của các mệnh đề sau:
a) Tập xác định của hàm số là D = R \\ {2}.
b) Rút gọn biểu thức hàm số ta được f(x) = x - 1 với mọi x ≠ 2.
c) Đồ thị hàm số có đường tiệm cận đứng x = 2.
d) Giới hạn lim_{x -> 2} f(x) = 1.
Câu 14: Một vật chuyển động thẳng với phương trình quãng đường s(t) = -t^3 + 6t^2 + 15t (t tính bằng giây, s tính bằng mét).
a) Vận tốc tức thời của vật tại thời điểm t là v(t) = -3t^2 + 12t + 15 (m/s).
b) Tại thời điểm t = 1s, vận tốc của vật là 24 m/s.
c) Gia tốc tức thời của vật triệt tiêu tại thời điểm t = 2s.
d) Trong khoảng thời gian từ t = 0s đến khi vật dừng lại (v = 0), vận tốc lớn nhất vật đạt được là 27 m/s.

PHẦN III. Câu trắc nghiệm trả lời ngắn. Thí sinh trả lời từ câu 17 đến câu 20. (2,0 điểm)
Câu 17: Một bác nông dân muốn rào một khu vườn hình chữ nhật có một cạnh giáp bờ sông thẳng (không cần rào cạnh này). Bác có 120 mét lưới thép. Diện tích lớn nhất của khu vườn mà bác có thể rào được là bao nhiêu mét vuông?
Câu 18: Trong không gian Oxyz, cho mặt phẳng (P): 2x - y + 2z - 6 = 0 và điểm A(1; 2; 3). Tính khoảng cách từ điểm A đến mặt phẳng (P).

PHẦN IV. Tự luận. (1,0 điểm)
Câu 21 (1,0 điểm): Trong không gian với hệ toạ độ Oxyz, cho hình chóp S.ABCD có đáy ABCD là hình vuông cạnh 2, SA vuông góc với đáy (ABCD) và SA = 2√2.
a) (0,5 điểm) Chọn hệ trục toạ độ Oxyz sao cho gốc toạ độ O trùng với đỉnh A, trục Ox chứa tia AB, Oy chứa tia AD, Oz chứa tia AS. Viết toạ độ các đỉnh S, B, C, D.
b) (0,5 điểm) Tính cosin của góc giữa hai mặt phẳng (SBC) và (SCD).
`;

interface SimilarExamGeneratorProps {
  onBackToMatrix?: () => void;
}

export const SimilarExamGenerator: React.FC<SimilarExamGeneratorProps> = ({ onBackToMatrix }) => {
  const [file, setFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [examText, setExamText] = useState<string>('');
  const [isExamTextExpanded, setIsExamTextExpanded] = useState<boolean>(true);
  const [origPreviewTab, setOrigPreviewTab] = useState<'visual' | 'text'>('visual');
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [originalPdfBase64, setOriginalPdfBase64] = useState<string>('');

  useEffect(() => {
    return () => {
      if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
    };
  }, [pdfPreviewUrl]);

  const [isParsing, setIsParsing] = useState<boolean>(false);
  const [parseStep, setParseStep] = useState<string>('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<OriginalExamAnalysis | null>(null);

  // Settings
  const [count, setCount] = useState<number>(2);
  const [similarityType, setSimilarityType] = useState<'parallel' | 'equivalent' | 'shuffle_variant'>('parallel');
  const [examCodes, setExamCodes] = useState<string>('101, 102');
  const [subject, setSubject] = useState<string>('Toán học');
  const [grade, setGrade] = useState<string>('12');
  const [duration, setDuration] = useState<number>(90);
  const [examTitle, setExamTitle] = useState<string>('ĐỀ KIỂM TRA ĐỊNH KÌ');
  const [schoolName, setSchoolName] = useState<string>('TRƯỜNG THPT');
  const [academicYear, setAcademicYear] = useState<string>(DEFAULT_ACADEMIC_YEAR);

  // Generation state
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generationStep, setGenerationStep] = useState<string>('');
  const [generatedExams, setGeneratedExams] = useState<GeneratedExamPaper[]>([]);
  const [activeExamIndex, setActiveExamIndex] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'exam' | 'comparison' | 'rubric'>('exam');
  const [viewMode, setViewMode] = useState<'both' | 'exam' | 'answers'>('both');
  const [genError, setGenError] = useState<string | null>(null);

  // Export & copy status
  const [isExportingSingle, setIsExportingSingle] = useState<boolean>(false);
  const [isExportingAll, setIsExportingAll] = useState<boolean>(false);
  const [copiedSuccess, setCopiedSuccess] = useState<boolean>(false);

  // Edit diagram modal
  const [editingDiagram, setEditingDiagram] = useState<{
    partKey: string;
    questionIndex: number;
    svg: string;
    imageUrl?: string;
    caption: string;
    questionNumber: number;
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Resize embedded images into compact JPEG thumbnails for fast AI analysis without touching originals
  const createCompactImageForParse = async (img: {
    id: string;
    mimeType: string;
    base64Data: string;
    dataUrl: string;
  }): Promise<{ id: string; mimeType: string; base64Data: string }> => {
    try {
      if (img.mimeType.includes('svg') || img.base64Data.length < 40 * 1024) {
        return { id: img.id, mimeType: img.mimeType, base64Data: img.base64Data };
      }
      const el = await new Promise<HTMLImageElement>((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = img.dataUrl;
      });
      const maxDim = 768;
      const scale = Math.min(1, maxDim / Math.max(el.naturalWidth || 1, el.naturalHeight || 1));
      const w = Math.max(1, Math.round((el.naturalWidth || 1) * scale));
      const h = Math.max(1, Math.round((el.naturalHeight || 1) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return { id: img.id, mimeType: img.mimeType, base64Data: img.base64Data };
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(el, 0, 0, w, h);
      const compactUrl = canvas.toDataURL('image/jpeg', 0.72);
      const compactB64 = compactUrl.split(',')[1] || img.base64Data;
      return { id: img.id, mimeType: 'image/jpeg', base64Data: compactB64 };
    } catch {
      return { id: img.id, mimeType: img.mimeType, base64Data: img.base64Data };
    }
  };

  // Handle file upload
  const handleFileUpload = async (uploadedFile: File) => {
    setFile(uploadedFile);
    setFileName(uploadedFile.name);
    setParseError(null);
    setIsParsing(true);
    setParseStep('Đang đọc nhanh nội dung tệp đề gốc...');
    setPdfPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setOriginalPdfBase64('');

    let clientExtractedText = '';
    let clientExtractedHtml = '';
    let clientExtractedImages: Array<{ id: string; mimeType: string; base64Data: string; dataUrl: string }> = [];

    try {
      const lower = uploadedFile.name.toLowerCase();
      let fileType: 'docx' | 'pdf' | 'txt' = 'txt';
      if (lower.endsWith('.docx')) fileType = 'docx';
      else if (lower.endsWith('.pdf')) fileType = 'pdf';

      if (fileType === 'pdf') {
        const objUrl = URL.createObjectURL(uploadedFile);
        setPdfPreviewUrl(objUrl);
        setOrigPreviewTab('visual');
        // Extract text layer directly in browser so AI doesn't waste time re-typing PDF text
        try {
          const { extractPdfTextInBrowser } = await import('../utils/pdfClientExtractor');
          const parsedPdf = await extractPdfTextInBrowser(uploadedFile, undefined, 30000);
          if (parsedPdf?.text && parsedPdf.text.trim().length >= 40) {
            clientExtractedText = parsedPdf.text.trim();
            setExamText(clientExtractedText);
          }
        } catch (pdfErr) {
          console.warn('Trích xuất text PDF cục bộ bỏ qua (dùng OCR AI):', pdfErr);
        }
      }

      // Extract rich HTML (keeping embedded images/tables) + text markers for .docx
      if (fileType === 'docx') {
        try {
          const mammothMod = await import('mammoth');
          const mammoth = (mammothMod as any).default || mammothMod;
          const arrayBuffer = await uploadedFile.arrayBuffer();
          const htmlRes = await mammoth.convertToHtml({ arrayBuffer });
          if (htmlRes?.value && htmlRes.value.trim().length > 0) {
            const parsedHtml = extractImagesFromHtmlAndConvertMarkers(htmlRes.value);
            clientExtractedHtml = parsedHtml.sanitizedHtml;
            clientExtractedImages = parsedHtml.images;
            if (parsedHtml.textWithMarkers) {
              clientExtractedText = parsedHtml.textWithMarkers;
              setExamText(clientExtractedText);
            }
          }
          if (!clientExtractedText || clientExtractedText.trim().length < 20) {
            const mammothRes = await mammoth.extractRawText({ arrayBuffer });
            if (mammothRes?.value && mammothRes.value.trim().length > 0) {
              clientExtractedText = mammothRes.value;
              setExamText(clientExtractedText);
            }
          }
          if (clientExtractedHtml) {
            setOrigPreviewTab('visual');
          }
        } catch (mErr) {
          console.warn('Lỗi đọc Mammoth cục bộ:', mErr);
        }
      } else if (fileType === 'txt') {
        try {
          clientExtractedText = await uploadedFile.text();
          if (clientExtractedText.trim().length > 0) {
            setExamText(clientExtractedText);
          }
          setOrigPreviewTab('text');
        } catch (tErr) {
          console.warn('Lỗi đọc file text cục bộ:', tErr);
        }
      }

      // Read as base64 if PDF or if clientExtractedText is empty
      let base64Data = '';
      if (fileType === 'pdf' || !clientExtractedText || clientExtractedText.trim().length < 20) {
        const reader = new FileReader();
        const base64Promise = new Promise<string>((resolve, reject) => {
          reader.onload = () => {
            const res = reader.result as string;
            const base64 = res.split(',')[1] || '';
            resolve(base64);
          };
          reader.onerror = reject;
        });
        reader.readAsDataURL(uploadedFile);
        base64Data = await base64Promise;
        if (fileType === 'pdf' && base64Data) {
          setOriginalPdfBase64(base64Data);
        }
      }

      const compactImages =
        clientExtractedImages.length > 0
          ? await Promise.all(clientExtractedImages.slice(0, 8).map((img) => createCompactImageForParse(img)))
          : [];

      setParseStep('AI đang phân tích nhanh cấu trúc câu hỏi & hình ảnh...');

      const apiRes = await safeApiCall('/api/parse-exam-file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: uploadedFile.name,
          fileType,
          fileText: clientExtractedText || undefined,
          base64Data: base64Data || undefined,
          extractedImages: compactImages,
        }),
      });

      if (!apiRes.ok || !apiRes.data || !apiRes.data.success || !apiRes.data.data) {
        if (clientExtractedText && clientExtractedText.trim().length > 20) {
          const localAnalyzed = buildLocalExamAnalysisFallback(
            clientExtractedText,
            uploadedFile.name
          ) as OriginalExamAnalysis;
          localAnalyzed.fileType = fileType;
          localAnalyzed.cleanExamHtml = clientExtractedHtml || undefined;
          localAnalyzed.originalImages = clientExtractedImages.map((img) => ({
            id: img.id,
            dataUrl: img.dataUrl,
            mimeType: img.mimeType,
          }));
          setAnalysis(localAnalyzed);
          setExamText(localAnalyzed.cleanExamText || clientExtractedText);
          if (localAnalyzed.detectedSubject) setSubject(localAnalyzed.detectedSubject);
          if (localAnalyzed.detectedGrade) setGrade(localAnalyzed.detectedGrade);
          if (localAnalyzed.detectedDuration) setDuration(localAnalyzed.detectedDuration);
          if (localAnalyzed.detectedTitle) setExamTitle(localAnalyzed.detectedTitle);
          if (localAnalyzed.detectedSchool) setSchoolName(localAnalyzed.detectedSchool);
          return;
        }
        throw new Error(
          apiRes.error ||
            apiRes.data?.error ||
            'Không thể phân tích file đề thi này. Vui lòng thử lại.'
        );
      }

      const json = apiRes.data;
      const analyzed: OriginalExamAnalysis = json.data;
      analyzed.fileType = fileType;
      if (clientExtractedHtml) {
        analyzed.cleanExamHtml = clientExtractedHtml;
      } else if (json.extractedHtml) {
        analyzed.cleanExamHtml = json.extractedHtml;
      }
      if (clientExtractedImages.length > 0) {
        analyzed.originalImages = clientExtractedImages.map((img) => ({
          id: img.id,
          dataUrl: img.dataUrl,
          mimeType: img.mimeType,
        }));
      }
      setAnalysis(analyzed);
      const bestFullText =
        clientExtractedText &&
        (!analyzed.cleanExamText || analyzed.cleanExamText.trim().length < clientExtractedText.trim().length * 0.65)
          ? clientExtractedText
          : analyzed.cleanExamText || json.extractedText || clientExtractedText || '';
      setExamText(bestFullText);
      setIsExamTextExpanded(true);

      // Auto populate settings
      if (analyzed.detectedSubject) setSubject(analyzed.detectedSubject);
      if (analyzed.detectedGrade) setGrade(analyzed.detectedGrade);
      if (analyzed.detectedDuration) setDuration(analyzed.detectedDuration);
      if (analyzed.detectedTitle) setExamTitle(analyzed.detectedTitle);
      if (analyzed.detectedSchool) setSchoolName(analyzed.detectedSchool);
    } catch (err: any) {
      console.error('Lỗi khi đọc file đề gốc:', err);
      if (clientExtractedText && clientExtractedText.trim().length > 20) {
        const localAnalyzed = buildLocalExamAnalysisFallback(
          clientExtractedText,
          uploadedFile.name
        ) as OriginalExamAnalysis;
        localAnalyzed.cleanExamHtml = clientExtractedHtml || undefined;
        localAnalyzed.originalImages = clientExtractedImages.map((img) => ({
          id: img.id,
          dataUrl: img.dataUrl,
          mimeType: img.mimeType,
        }));
        setAnalysis(localAnalyzed);
        setExamText(localAnalyzed.cleanExamText || clientExtractedText);
        setIsExamTextExpanded(true);
        if (localAnalyzed.detectedSubject) setSubject(localAnalyzed.detectedSubject);
        if (localAnalyzed.detectedGrade) setGrade(localAnalyzed.detectedGrade);
        if (localAnalyzed.detectedDuration) setDuration(localAnalyzed.detectedDuration);
      } else {
        setParseError(err.message || 'Đã có lỗi xảy ra khi đọc tệp tin.');
      }
    } finally {
      setIsParsing(false);
      setParseStep('');
    }
  };

  // Load sample exam
  const handleLoadSample = () => {
    setFile(null);
    setPdfPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setOriginalPdfBase64('');
    setOrigPreviewTab('text');
    setFileName('De_Thi_Mau_Toan_12_KTHK1.docx');
    setExamText(SAMPLE_ORIGINAL_EXAM);
    setAnalysis({
      fileName: 'Đề mẫu Toán 12 (CV 7991)',
      detectedSubject: 'Toán học',
      detectedGrade: '12',
      detectedDuration: 90,
      detectedTitle: 'ĐỀ KIỂM TRA ĐỊNH KÌ CUỐI HỌC KÌ I',
      detectedSchool: 'TRƯỜNG THPT CHUYÊN HÀ NỘI - AMSTERDAM',
      summary: 'Đề kiểm tra chuẩn CV 7991 gồm 12 câu TN nhiều lựa chọn (3.0đ), 4 câu Đúng/Sai (4.0đ), 4 câu Trả lời ngắn (2.0đ), 1 câu Tự luận (1.0đ).',
      totalEstimatedQuestions: 21,
      partCounts: {
        part1MC: 12,
        part2TF: 4,
        part3SA: 4,
        part4Essay: 1,
      },
      totalEstimatedScore: 10.0,
      topicsList: ['Ứng dụng đạo hàm khảo sát hàm số', 'Hình học không gian Oxyz'],
      cleanExamText: SAMPLE_ORIGINAL_EXAM,
    });
    setSubject('Toán học');
    setGrade('12');
    setDuration(90);
    setExamTitle('ĐỀ KIỂM TRA ĐỊNH KÌ CUỐI HỌC KÌ I');
    setSchoolName('TRƯỜNG THPT CHUYÊN HÀ NỘI - AMSTERDAM');
    setAcademicYear('2024 - 2025');
  };

  // Generate similar exams via AI
  const handleGenerateSimilar = async () => {
    if (!examText || examText.trim().length < 50) {
      setGenError('Vui lòng tải lên file đề thi gốc (.docx hoặc .pdf) hoặc nhập nội dung đề thi vào khung văn bản.');
      return;
    }

    setIsGenerating(true);
    setGenError(null);
    setGenerationStep(`Đang chuẩn bị tạo song song ${count} mã đề tương tự...`);

    let stepTimer1: ReturnType<typeof setTimeout> | undefined;
    let stepTimer2: ReturnType<typeof setTimeout> | undefined;
    try {
      const parsedCodes = examCodes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const codesToUse = parsedCodes.length >= count
        ? parsedCodes.slice(0, count)
        : Array.from({ length: count }, (_, i) => String(101 + i));

      stepTimer1 = setTimeout(() => {
        setGenerationStep(`AI đang tạo song song ${count} mã đề (${codesToUse.join(', ')}) bám sát đề gốc...`);
      }, 2500);

      stepTimer2 = setTimeout(() => {
        setGenerationStep('Đang rà soát nhanh hình minh họa, đáp án chi tiết & barem thang điểm 10.0...');
      }, 8500);

      const hasImageCues =
        (analysis?.questionImageMap?.length || 0) > 0 ||
        /(\[HÌNH ẢNH|hình vẽ|hình bên|đồ thị|sơ đồ|hình chiếu|mạch điện|bảng biến thiên|thấu kính|gương|quang tâm|lực tác dụng)/i.test(
          examText
        );

      const rawOrigImages = hasImageCues ? (analysis?.originalImages || []).slice(0, 6) : [];
      const compactOrigImages =
        rawOrigImages.length > 0
          ? await Promise.all(
              rawOrigImages.map((im) =>
                createCompactImageForParse({
                  id: im.id,
                  mimeType: im.mimeType,
                  base64Data: im.dataUrl.includes(',') ? im.dataUrl.split(',')[1] : '',
                  dataUrl: im.dataUrl,
                })
              )
            )
          : [];

      const shouldSendPdfBase64 =
        hasImageCues && originalPdfBase64 && originalPdfBase64.length <= 8 * 1024 * 1024;

      const apiRes = await safeApiCall('/api/generate-similar-exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalExamText: examText,
          originalPdfBase64: shouldSendPdfBase64 ? originalPdfBase64 : undefined,
          originalImages: compactOrigImages,
          questionImageMap: analysis?.questionImageMap || [],
          settings: {
            count,
            similarityType,
            examCodes: codesToUse,
            subject,
            grade,
            durationMinutes: duration,
            examTitle,
            schoolName,
            academicYear,
            generateDiagrams: true,
            includeRubric: true,
          },
        }),
      });

      if (!apiRes.ok || !apiRes.data) {
        throw new Error(apiRes.error || 'Không thể tạo đề tương tự lúc này. Vui lòng thử lại.');
      }

      const json = apiRes.data;
      if (!json.success) {
        throw new Error(json.error || 'Không thể tạo đề tương tự lúc này. Vui lòng thử lại.');
      }

      if (!json.data || !Array.isArray(json.data) || json.data.length === 0) {
        throw new Error('AI không trả về dữ liệu đề tương tự nào.');
      }

      const normalizedList: GeneratedExamPaper[] = codesToUse.map((targetCode, idx) => {
        const rawPaper = json.data[idx] || json.data[0] || {};
        return normalizeAndEnsureSimilarExamQuestions(
          { ...rawPaper, examCode: targetCode },
          examText,
          targetCode,
          idx,
          {
            examTitle,
            subject,
            grade,
            durationMinutes: duration,
            schoolName,
            academicYear,
          }
        );
      });

      setGeneratedExams(normalizedList);
      setActiveExamIndex(0);
      setActiveTab('exam');
      setViewMode('both');
    } catch (err: any) {
      console.error('Lỗi tạo đề tương tự:', err);
      setGenError(err.message || 'Lỗi kết nối khi gọi AI tạo đề tương tự.');
    } finally {
      if (stepTimer1) clearTimeout(stepTimer1);
      if (stepTimer2) clearTimeout(stepTimer2);
      setIsGenerating(false);
      setGenerationStep('');
    }
  };

  const currentExam = generatedExams[activeExamIndex];
  const parsedOriginalQuestions = React.useMemo(
    () => parseQuestionsFromOriginalExamText(examText),
    [examText]
  );

  // Export single Word
  const handleExportSingleWord = async () => {
    if (!currentExam) return;
    try {
      setIsExportingSingle(true);
      await exportSingleSimilarExamToWord(currentExam);
    } catch (e: any) {
      console.error('Export word error:', e);
      setGenError('Đã xảy ra lỗi khi tải file Word: ' + (e?.message || e));
    } finally {
      setIsExportingSingle(false);
    }
  };

  // Export all Word
  const handleExportAllWord = async () => {
    if (!generatedExams || generatedExams.length === 0) return;
    try {
      setIsExportingAll(true);
      await exportAllSimilarExamsToWord(generatedExams, analysis || undefined);
    } catch (e: any) {
      console.error('Export all word error:', e);
      setGenError('Đã xảy ra lỗi khi tải trọn bộ hồ sơ: ' + (e?.message || e));
    } finally {
      setIsExportingAll(false);
    }
  };

  // Copy text to clipboard
  const handleCopyText = () => {
    if (!currentExam) return;
    let fullText = `${currentExam.schoolName || ''}\n${currentExam.title}\nMÔN: ${currentExam.subject} - LỚP ${currentExam.grade} - THỜI GIAN: ${currentExam.durationMinutes} PHÚT\nMÃ ĐỀ: ${currentExam.examCode}\n\n`;

    if (currentExam.part1?.questions) {
      fullText += `=== ${currentExam.part1.title} ===\n`;
      currentExam.part1.questions.forEach((q) => {
        fullText += `Câu ${q.questionNumber}: ${q.questionText}\nA. ${q.optionA}\nB. ${q.optionB}\nC. ${q.optionC}\nD. ${q.optionD}\n-> Đáp án: ${q.correctAnswer}\n\n`;
      });
    }

    if (currentExam.part2?.questions) {
      fullText += `=== ${currentExam.part2.title} ===\n`;
      currentExam.part2.questions.forEach((q) => {
        fullText += `Câu ${q.questionNumber}: ${q.contextText}\n`;
        q.items?.forEach((it) => {
          fullText += `${it.label}) ${it.text} -> [${it.isCorrect ? 'ĐÚNG' : 'SAI'}]\n`;
        });
        fullText += '\n';
      });
    }

    if (currentExam.part3?.questions) {
      fullText += `=== ${currentExam.part3.title} ===\n`;
      currentExam.part3.questions.forEach((q) => {
        fullText += `Câu ${q.questionNumber}: ${q.questionText}\n-> Đáp án: ${q.correctAnswer}\n\n`;
      });
    }

    if (currentExam.part4?.questions) {
      fullText += `=== ${currentExam.part4.title} ===\n`;
      currentExam.part4.questions.forEach((q) => {
        fullText += `Câu ${q.questionNumber} (${q.points} điểm): ${q.questionText}\nLời giải:\n${q.detailedSolution}\n\n`;
      });
    }

    navigator.clipboard.writeText(fullText);
    setCopiedSuccess(true);
    setTimeout(() => setCopiedSuccess(false), 2500);
  };

  // Save edited diagram
  const handleSaveDiagram = (newSvg: string, newCaption: string, newImageUrl?: string) => {
    if (!editingDiagram || !currentExam) return;
    const { partKey, questionIndex } = editingDiagram;
    const hasWebUrl = !!newImageUrl && newImageUrl.trim().length > 5;
    const hasSvg = !hasWebUrl && !!newSvg && newSvg.trim().length > 25 && newSvg.includes('<svg');
    const isPresent = hasWebUrl || hasSvg;

    const updatedExams = [...generatedExams];
    const targetExam = { ...updatedExams[activeExamIndex] };

    const applyUpdate = (q: any) => {
      q.hasImage = isPresent;
      q.imageSvg = hasSvg ? newSvg : '';
      q.imageUrl = hasWebUrl ? newImageUrl!.trim() : '';
      q.imageDescription = isPresent ? newCaption : '';
    };

    if (partKey === 'part1' && targetExam.part1?.questions[questionIndex]) {
      applyUpdate(targetExam.part1.questions[questionIndex]);
    } else if (partKey === 'part2' && targetExam.part2?.questions[questionIndex]) {
      applyUpdate(targetExam.part2.questions[questionIndex]);
    } else if (partKey === 'part3' && targetExam.part3?.questions[questionIndex]) {
      applyUpdate(targetExam.part3.questions[questionIndex]);
    } else if (partKey === 'part4-answer' && targetExam.part4?.questions[questionIndex]) {
      const targetQ = targetExam.part4.questions[questionIndex];
      targetQ.answerImageSvg = hasSvg ? newSvg : '';
      targetQ.answerImageUrl = hasWebUrl ? newImageUrl!.trim() : '';
      targetQ.answerImageDescription = isPresent ? newCaption : '';
    } else if (partKey === 'part4' && targetExam.part4?.questions[questionIndex]) {
      applyUpdate(targetExam.part4.questions[questionIndex]);
    }

    updatedExams[activeExamIndex] = targetExam;
    setGeneratedExams(updatedExams);
    setEditingDiagram(null);
  };

  // Helper render question SVG or Web Image
  const renderSvgPreview = (q: any, partKey: string, qIdx: number) => {
    const hasWebImg = Boolean(q.imageUrl && q.imageUrl.trim().length > 5);
    const hasDiag = hasWebImg || isQuestionWithDiagram(q, subject);
    if (!hasDiag) return null;

    let cleanSvg = hasWebImg ? '' : sanitizeAndFixSvg(q.imageSvg || '');
    if (!hasWebImg && !cleanSvg) {
      const qText = q.questionText || q.contextText || '';
      cleanSvg = sanitizeAndFixSvg(generateSvgForQuestion(qText, q.imageDescription || '', subject, grade));
    }

    if (!hasWebImg && !cleanSvg) {
      return (
        <div className="my-2">
          <button
            type="button"
            onClick={() =>
              setEditingDiagram({
                partKey,
                questionIndex: qIdx,
                svg: '',
                imageUrl: '',
                caption: q.imageDescription || `Hình vẽ câu ${q.questionNumber}`,
                questionNumber: q.questionNumber,
                text: q.questionText || q.contextText || '',
              })
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Chưa có hình minh họa — bấm để vẽ hoặc tìm ảnh trên mạng</span>
          </button>
        </div>
      );
    }

    return (
      <div className="my-3 p-3 bg-white border border-slate-200 rounded-xl max-w-lg shadow-2xs">
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 text-xs">
          <span className="font-semibold text-slate-700 flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
            <span>Hình vẽ minh họa</span>
          </span>
          <button
            type="button"
            onClick={() =>
              setEditingDiagram({
                partKey,
                questionIndex: qIdx,
                svg: cleanSvg,
                imageUrl: q.imageUrl || '',
                caption: q.imageDescription || `Hình vẽ câu ${q.questionNumber}`,
                questionNumber: q.questionNumber,
                text: q.questionText || q.contextText || '',
              })
            }
            className="text-blue-700 hover:text-blue-900 font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Edit3 className="w-3 h-3" />
            <span>Chỉnh sửa hình ảnh</span>
          </button>
        </div>
        {hasWebImg ? (
          <div className="flex justify-center py-1">
            <img src={q.imageUrl} alt={q.imageDescription || ''} className="max-h-60 max-w-full object-contain rounded" />
          </div>
        ) : (
          <div
            className="flex justify-center overflow-x-auto py-1"
            dangerouslySetInnerHTML={{ __html: cleanSvg }}
          />
        )}
        {q.imageDescription && (
          <p className="text-center text-xs text-slate-500 italic mt-1.5">{q.imageDescription}</p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Mode Identity */}
      <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 opacity-10 bg-[radial-gradient(circle_at_center,white_1px,transparent_1px)] bg-[size:16px_16px] pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-400 text-slate-950 uppercase tracking-wide">
                <Sparkles className="w-3 h-3" /> Tính năng độc lập
              </span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-white/20 text-blue-100">
                Chương trình GDPT 2018
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              TẠO ĐỀ KIỂM TRA TƯƠNG TỰ BẰNG AI
            </h2>
            <p className="text-xs sm:text-sm text-blue-100 mt-1 max-w-3xl leading-relaxed">
              Hoạt động độc lập không cần tạo ma trận trước: Thầy/cô chỉ cần tải đề gốc lên (file Word .docx hoặc PDF .pdf). AI tự động phân tích cấu trúc, tạo các mã đề tương đương, kèm bảng đáp án chi tiết và thang điểm chấm điểm chuẩn Bộ GD&ĐT.
            </p>
          </div>

          {onBackToMatrix && (
            <button
              type="button"
              onClick={onBackToMatrix}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/20 active:bg-white/30 text-white rounded-xl text-xs font-semibold backdrop-blur-xs transition-colors shrink-0 cursor-pointer border border-white/20"
            >
              <BookOpen className="w-4 h-4 text-amber-300" />
              <span>Chuyển sang Tạo Ma Trận & Bản Đặc Tả</span>
            </button>
          )}
        </div>
      </div>

      {/* Step 1: Upload or Input Original Exam */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <div className="flex items-center justify-between flex-wrap gap-3 pb-4 mb-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm shrink-0">
              1
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Tải lên file đề thi gốc (.docx hoặc .pdf)</h3>
              <p className="text-xs text-slate-500">Hỗ trợ nhận diện tự động cấu trúc Phần I, II, III, IV và hình vẽ</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 active:bg-blue-200 border border-blue-200 rounded-xl transition-colors cursor-pointer"
            title="Thử nghiệm nhanh tính năng với đề thi Toán 12 có sẵn mà không cần chuẩn bị file"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Dùng đề mẫu thử nghiệm (Toán 12)</span>
          </button>
        </div>

        {/* Drag and Drop Zone */}
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.dataTransfer.files && e.dataTransfer.files[0]) {
              handleFileUpload(e.dataTransfer.files[0]);
            }
          }}
          className="border-2 border-dashed border-blue-200 hover:border-blue-400 bg-blue-50/40 hover:bg-blue-50/70 transition-all rounded-2xl p-6 sm:p-8 text-center cursor-pointer group"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".docx,.pdf,.doc,.txt"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                handleFileUpload(e.target.files[0]);
              }
            }}
            className="hidden"
          />

          <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-100 text-blue-700 group-hover:scale-105 transition-transform flex items-center justify-center shadow-xs mb-3">
            <FileUp className="w-7 h-7" />
          </div>

          <h4 className="text-sm sm:text-base font-bold text-slate-800">
            Kéo thả file đề gốc vào đây, hoặc <span className="text-blue-700 underline">bấm để chọn file từ máy</span>
          </h4>
          <p className="text-xs text-slate-500 mt-1">
            Hỗ trợ định dạng Microsoft Word (<strong>.docx</strong>) và tài liệu PDF (<strong>.pdf</strong>)
          </p>

          {fileName && (
            <div className="mt-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Đã chọn: {fileName}</span>
            </div>
          )}
        </div>

        {/* Parsing Indicator */}
        {isParsing && (
          <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-xl flex items-center gap-3 text-xs text-blue-900">
            <RefreshCw className="w-4 h-4 animate-spin text-blue-700 shrink-0" />
            <span>{parseStep || 'AI đang đọc và phân tích nhanh cấu trúc đề thi gốc...'}</span>
          </div>
        )}

        {/* Error */}
        {parseError && (
          <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3 text-xs text-red-900">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Analysis Result Summary */}
        {analysis && !isParsing && (
          <div className="mt-5 p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <FileCheck className="w-4 h-4 text-emerald-600" />
                <span>Kết quả nhận diện đề gốc:</span>
              </span>
              <span className="text-xs font-semibold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-md">
                Tổng cộng ~{analysis.totalEstimatedQuestions} câu hỏi | Thang điểm: {analysis.totalEstimatedScore || 10.0}đ
              </span>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed bg-white p-3 rounded-lg border border-slate-200 font-medium">
              {analysis.summary}
            </p>

            {/* Structure Badges */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs">
              <div className="bg-white p-2.5 rounded-lg border border-slate-200 text-center">
                <span className="text-slate-500 block text-2xs uppercase">Phần I (Nhiều lựa chọn)</span>
                <span className="font-bold text-slate-800 text-sm">{analysis.partCounts.part1MC} câu</span>
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-slate-200 text-center">
                <span className="text-slate-500 block text-2xs uppercase">Phần II (Đúng / Sai)</span>
                <span className="font-bold text-slate-800 text-sm">{analysis.partCounts.part2TF} câu</span>
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-slate-200 text-center">
                <span className="text-slate-500 block text-2xs uppercase">Phần III (Trả lời ngắn)</span>
                <span className="font-bold text-slate-800 text-sm">{analysis.partCounts.part3SA} câu</span>
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-slate-200 text-center">
                <span className="text-slate-500 block text-2xs uppercase">Phần IV (Tự luận)</span>
                <span className="font-bold text-slate-800 text-sm">{analysis.partCounts.part4Essay} câu</span>
              </div>
            </div>

            {/* Hiển thị chuẩn đề gốc (kèm đầy đủ hình ảnh & bảng biểu) hoặc chỉnh sửa văn bản */}
            <div className="pt-1 space-y-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setIsExamTextExpanded(!isExamTextExpanded)}
                  className="text-xs text-blue-700 hover:text-blue-900 font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  {isExamTextExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  <span>
                    {isExamTextExpanded
                      ? 'Thu gọn nội dung đề gốc'
                      : 'Xem đề gốc chuẩn (kèm hình ảnh) / Chỉnh sửa văn bản'}
                  </span>
                </button>

                {isExamTextExpanded && (
                  <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setOrigPreviewTab('visual')}
                      className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                        origPreviewTab === 'visual'
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Bản gốc chuẩn (có hình ảnh)
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrigPreviewTab('text')}
                      className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                        origPreviewTab === 'text'
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Văn bản thô &amp; Chỉnh sửa
                    </button>
                  </div>
                )}
              </div>

              {analysis.questionImageMap && analysis.questionImageMap.length > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-950 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
                    <span>Nhận diện {analysis.questionImageMap.length} câu có hình ảnh/đồ thị trong đề gốc:</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {analysis.questionImageMap.map((qm, qmIdx) => (
                      <span
                        key={qmIdx}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-amber-300 text-slate-800"
                      >
                        <strong>Câu {qm.questionNumber}:</strong> {qm.description}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {isExamTextExpanded && (
                origPreviewTab === 'visual' && (analysis.cleanExamHtml || pdfPreviewUrl) ? (
                  <div className="space-y-3">
                    {pdfPreviewUrl ? (
                      <div className="rounded-lg border border-slate-300 bg-white overflow-hidden">
                        <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-200 text-[11px] font-semibold text-slate-700 flex items-center justify-between">
                          <span>Bản xem nguyên gốc PDF ({fileName}) — Giữ nguyên 100% hình ảnh &amp; công thức</span>
                        </div>
                        <iframe
                          src={pdfPreviewUrl}
                          title="Xem đề thi gốc PDF"
                          className="w-full h-[540px] border-0 bg-white"
                        />
                      </div>
                    ) : (
                      <div className="rounded-lg border border-slate-300 bg-white p-5 max-h-[540px] overflow-y-auto shadow-2xs">
                        <div
                          style={{ fontFamily: "'Times New Roman', 'Tinos', serif" }}
                          className="prose prose-sm max-w-none text-slate-900 leading-relaxed [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-400 [&_td]:p-1.5 [&_th]:border [&_th]:border-slate-400 [&_th]:p-1.5 [&_th]:bg-slate-100"
                          dangerouslySetInnerHTML={{ __html: analysis.cleanExamHtml || '' }}
                        />
                      </div>
                    )}

                    {analysis.originalImages && analysis.originalImages.length > 0 && (
                      <div className="p-3 bg-white rounded-lg border border-slate-200">
                        <div className="text-[11px] font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
                          <span>Thư viện {analysis.originalImages.length} hình ảnh trích xuất trực tiếp từ đề gốc:</span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                          {analysis.originalImages.map((img, iIdx) => (
                            <div key={img.id || iIdx} className="p-2 rounded border border-slate-200 bg-slate-50 flex flex-col items-center">
                              <img
                                src={img.dataUrl}
                                alt={`Hình đề gốc #${iIdx + 1}`}
                                className="max-h-32 w-auto object-contain rounded bg-white"
                              />
                              <span className="text-[10px] font-semibold text-slate-600 mt-1">
                                Hình gốc #{iIdx + 1}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-1">
                    <textarea
                      rows={8}
                      value={examText}
                      onChange={(e) => setExamText(e.target.value)}
                      placeholder="Dán hoặc chỉnh sửa nội dung văn bản đề thi gốc tại đây..."
                      className="w-full text-xs font-mono p-3 border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                    <p className="text-2xs text-slate-400 mt-1">
                      Thầy/cô có thể sửa đổi các câu hỏi hoặc số liệu trong đề gốc trước khi nhấn nút Tạo đề tương tự.
                    </p>
                  </div>
                )
              )}
            </div>
          </div>
        )}
      </div>

      {/* Step 2: Configure Similar Exam Generation */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <div className="flex items-center gap-3 pb-4 mb-5 border-b border-slate-100">
          <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm shrink-0">
            2
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">Cấu hình tạo đề tương tự & Thang điểm</h3>
            <p className="text-xs text-slate-500">Tùy chỉnh số lượng mã đề, mức độ tương đồng và thông tin kỳ thi</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Số lượng đề tương tự */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Số lượng đề tương tự cần tạo:
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setCount(n);
                    const defaultCodes = Array.from({ length: n }, (_, i) => String(101 + i)).join(', ');
                    setExamCodes(defaultCodes);
                  }}
                  className={`py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                    count === n
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {n} đề
                </button>
              ))}
            </div>
            <p className="text-2xs text-slate-400 mt-1">
              Khuyên dùng: 2 đến 4 đề để phân phối các phòng thi.
            </p>
          </div>

          {/* Mức độ tương đồng */}
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Mức độ tương đồng & Phương thức sinh đề:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setSimilarityType('parallel')}
                className={`p-3 text-left rounded-xl border transition-all cursor-pointer ${
                  similarityType === 'parallel'
                    ? 'bg-blue-50/80 border-blue-500 text-blue-900 ring-1 ring-blue-500'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="font-bold text-xs flex items-center justify-between">
                  <span>Tương đồng cao</span>
                  {similarityType === 'parallel' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                </div>
                <p className="text-2xs text-slate-500 mt-1 leading-normal">
                  Đổi số liệu, tham số & tình huống; giữ nguyên dạng toán & phương pháp giải.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSimilarityType('shuffle_variant')}
                className={`p-3 text-left rounded-xl border transition-all cursor-pointer ${
                  similarityType === 'shuffle_variant'
                    ? 'bg-blue-50/80 border-blue-500 text-blue-900 ring-1 ring-blue-500'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="font-bold text-xs flex items-center justify-between">
                  <span>Hoán đổi & Chống gian lận</span>
                  {similarityType === 'shuffle_variant' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                </div>
                <p className="text-2xs text-slate-500 mt-1 leading-normal">
                  Đổi số liệu đồng thời xáo trộn câu và đáp án A/B/C/D giữa các mã đề.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSimilarityType('equivalent')}
                className={`p-3 text-left rounded-xl border transition-all cursor-pointer ${
                  similarityType === 'equivalent'
                    ? 'bg-blue-50/80 border-blue-500 text-blue-900 ring-1 ring-blue-500'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="font-bold text-xs flex items-center justify-between">
                  <span>Phát triển tương đương</span>
                  {similarityType === 'equivalent' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                </div>
                <p className="text-2xs text-slate-500 mt-1 leading-normal">
                  Đồng mức nhận thức GDPT 2018 (Biết, Hiểu, Vận dụng), ngữ liệu mở rộng.
                </p>
              </button>
            </div>
          </div>
        </div>

        {/* Detailed Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5 mt-5 pt-4 border-t border-slate-100 text-xs">
          {/* Mã đề */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">Mã các đề thi:</label>
            <input
              type="text"
              value={examCodes}
              onChange={(e) => setExamCodes(e.target.value)}
              placeholder="VD: 101, 102, 103, 104"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-medium"
            />
          </div>

          {/* Môn học */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700">Môn học:</label>
              <select
                value={COMMON_SUBJECTS.includes(subject) ? subject : ''}
                onChange={(e) => e.target.value && setSubject(e.target.value)}
                className="text-[10px] text-blue-700 bg-blue-50 border border-blue-200 rounded px-1 py-0.5 font-bold cursor-pointer"
              >
                <option value="">Chọn nhanh</option>
                {COMMON_SUBJECTS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <input
              type="text"
              list="similar-subject-list"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="VD: Toán"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-bold uppercase"
            />
            <datalist id="similar-subject-list">
              {COMMON_SUBJECTS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          {/* Khối lớp */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700">Khối lớp:</label>
              <span className="text-[10px] text-slate-400">Khối 6-12</span>
            </div>
            <input
              type="text"
              list="similar-grade-list"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              placeholder="12"
              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg focus:outline-blue-500 text-center font-bold mb-1"
            />
            <datalist id="similar-grade-list">
              {COMMON_GRADES.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
            <div className="flex flex-wrap gap-0.5 justify-center">
              {COMMON_GRADES.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGrade(g)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                    String(grade).trim() === g
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {/* Thời gian làm bài */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700">Thời gian (phút):</label>
              <span className="text-[10px] text-slate-400">Chọn nhanh</span>
            </div>
            <input
              type="number"
              min="15"
              max="180"
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value) || 45)}
              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg focus:outline-blue-500 text-center font-bold mb-1"
              placeholder="90"
            />
            <div className="flex flex-wrap gap-0.5 justify-center">
              {COMMON_DURATIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDuration(d)}
                  className={`px-1 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                    duration === d
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {d}p
                </button>
              ))}
            </div>
          </div>

          {/* Năm học */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700">Năm học:</label>
              <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-1 rounded">2026-2027</span>
            </div>
            <input
              type="text"
              list="similar-year-list"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              placeholder="2026 - 2027"
              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg focus:outline-blue-500 text-center font-medium mb-1"
            />
            <datalist id="similar-year-list">
              {COMMON_ACADEMIC_YEARS.map((y) => (
                <option key={y} value={y} />
              ))}
            </datalist>
            <div className="flex flex-wrap gap-1 justify-center">
              {COMMON_ACADEMIC_YEARS.slice(0, 2).map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setAcademicYear(y)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                    academicYear === y
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {y}
                </button>
              ))}
            </div>
          </div>

          {/* Tên trường */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">Tên trường:</label>
            <input
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="Tên trường THPT"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-medium"
            />
          </div>
        </div>

        {/* Action Button */}
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-100">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Tự động sinh kèm: Đồ thị / hình vẽ SVG chuẩn đẹp, Bảng đáp án & Thang điểm (Barem 10.0đ).</span>
          </div>

          <button
            type="button"
            disabled={isGenerating || !examText}
            onClick={handleGenerateSimilar}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-800 hover:to-indigo-800 disabled:opacity-50 text-white font-bold text-sm rounded-xl shadow-md hover:shadow-lg transition-all cursor-pointer"
          >
            {isGenerating ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>{generationStep || 'Đang tạo đề tương tự bằng AI...'}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Tạo {count} đề tương tự kèm đáp án & thang điểm</span>
              </>
            )}
          </button>
        </div>

        {genError && (
          <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3 text-xs text-red-900">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{genError}</span>
          </div>
        )}
      </div>

      {/* Step 3: Display Generated Similar Exams */}
      {generatedExams && generatedExams.length > 0 && currentExam && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
          {/* Header Controls */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
            {/* Exam Code Tabs */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold text-slate-500 mr-1 uppercase">Mã đề:</span>
              {generatedExams.map((ex, idx) => (
                <button
                  key={ex.examCode || idx}
                  type="button"
                  onClick={() => {
                    setActiveExamIndex(idx);
                    setActiveTab('exam');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeExamIndex === idx && activeTab === 'exam'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Mã {ex.examCode}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setActiveTab('rubric')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'rubric'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                }`}
              >
                📊 Thang điểm & Barem
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('comparison')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'comparison'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                🔄 So sánh với đề gốc
              </button>
            </div>

            {/* View Mode & Export Tools */}
            <div className="flex items-center gap-2 flex-wrap">
              {activeTab === 'exam' && (
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-2xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setViewMode('both')}
                    className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                      viewMode === 'both' ? 'bg-white text-slate-900 font-bold shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    Cả đề & Đáp án
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('exam')}
                    className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                      viewMode === 'exam' ? 'bg-white text-slate-900 font-bold shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    Chỉ đề thi (Học sinh)
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('answers')}
                    className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                      viewMode === 'answers' ? 'bg-white text-slate-900 font-bold shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    Chỉ đáp án & Hướng dẫn
                  </button>
                </div>
              )}

              {/* Single Word Export */}
              <button
                type="button"
                disabled={isExportingSingle}
                onClick={handleExportSingleWord}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-colors shadow-2xs cursor-pointer"
                title={`Tải file Word đề thi tương tự Mã ${currentExam.examCode}`}
              >
                {isExportingSingle ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span>{isExportingSingle ? 'Đang xuất Word...' : `Tải Word Đề ${currentExam.examCode}`}</span>
              </button>

              {/* All Word Export */}
              <button
                type="button"
                disabled={isExportingAll}
                onClick={handleExportAllWord}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-colors shadow-2xs cursor-pointer"
                title="Tải 1 file Word duy nhất chứa toàn bộ các mã đề thi tương tự kèm đáp án và thang điểm"
              >
                {isExportingAll ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FolderDown className="w-3.5 h-3.5" />}
                <span>{isExportingAll ? 'Đang xuất...' : `Tải Trọn bộ ${generatedExams.length} Đề`}</span>
              </button>

              {/* Copy */}
              <button
                type="button"
                onClick={handleCopyText}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                title="Sao chép toàn bộ văn bản đề thi và đáp án"
              >
                {copiedSuccess ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSuccess ? 'Đã chép' : 'Sao chép'}</span>
              </button>

              {/* Print */}
              <button
                type="button"
                onClick={() => window.print()}
                className="p-1.5 text-slate-600 hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer"
                title="In đề thi / Lưu PDF"
              >
                <Printer className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* TAB 1: VIEW EXAM */}
          {activeTab === 'exam' && (
            <div className="space-y-6">
              {/* Paper Header Preview */}
              <div className="border border-slate-200 rounded-xl p-5 bg-slate-50/50">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-center pb-4 border-b border-slate-200">
                  <div>
                    <div className="text-xs uppercase font-semibold text-slate-700">{currentExam.departmentName || 'SỞ GIÁO DỤC VÀ ĐÀO TẠO'}</div>
                    <div className="text-xs uppercase font-bold text-slate-900 mt-0.5">{currentExam.schoolName || 'TRƯỜNG THPT'}</div>
                    <div className="text-2xs text-slate-400 mt-1">--------------------</div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 uppercase">{currentExam.title}</div>
                    <div className="text-xs font-semibold text-blue-900 mt-0.5">
                      MÔN: {currentExam.subject?.toUpperCase()} - KHỐI {currentExam.grade}
                    </div>
                    <div className="text-2xs text-slate-500 italic mt-0.5">
                      Năm học: {currentExam.academicYear} | Thời gian: {currentExam.durationMinutes} phút
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between flex-wrap gap-2 pt-3 text-xs">
                  <div className="text-slate-600">
                    Họ và tên thí sinh: ........................................................... Số báo danh: .....................
                  </div>
                  <div className="px-3 py-1 bg-blue-100 text-blue-900 font-bold rounded-md">
                    MÃ ĐỀ THI: {currentExam.examCode}
                  </div>
                </div>

                {/* Question Count Summary Bar */}
                <div className="mt-3 pt-3 border-t border-slate-200 flex items-center justify-between flex-wrap gap-2 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-700">Cấu trúc câu hỏi Mã đề {currentExam.examCode}:</span>
                    {(currentExam.part1?.questions?.length || 0) > 0 && (
                      <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded font-semibold">
                        Phần I (4 lựa chọn): {currentExam.part1!.questions.length} câu
                      </span>
                    )}
                    {(currentExam.part2?.questions?.length || 0) > 0 && (
                      <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 rounded font-semibold">
                        Phần II (Đúng/Sai): {currentExam.part2!.questions.length} câu
                      </span>
                    )}
                    {(currentExam.part3?.questions?.length || 0) > 0 && (
                      <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded font-semibold">
                        Phần III (Trả lời ngắn): {currentExam.part3!.questions.length} câu
                      </span>
                    )}
                    {(currentExam.part4?.questions?.length || 0) > 0 && (
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-semibold">
                        Phần IV (Tự luận): {currentExam.part4!.questions.length} câu
                      </span>
                    )}
                  </div>
                  <span className="font-bold text-emerald-700">
                    Tổng cộng:{' '}
                    {(currentExam.part1?.questions?.length || 0) +
                      (currentExam.part2?.questions?.length || 0) +
                      (currentExam.part3?.questions?.length || 0) +
                      (currentExam.part4?.questions?.length || 0)}{' '}
                    câu | {currentExam.scoreScale?.totalScore || 10.0} điểm
                  </span>
                </div>
              </div>

              {/* PHẦN I: TRẮC NGHIỆM NHIỀU LỰA CHỌN */}
              {currentExam.part1 && currentExam.part1.questions && currentExam.part1.questions.length > 0 && (
                <div className="space-y-4">
                  <div className="bg-blue-50/70 p-3 rounded-xl border border-blue-200">
                    <h4 className="text-sm font-bold text-blue-950">
                      {currentExam.part1.title || 'PHẦN I. CÂU TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN'}
                    </h4>
                    <p className="text-xs text-blue-800 italic mt-0.5">
                      {currentExam.part1.instructions ||
                        `Thí sinh trả lời từ câu 1 đến câu ${currentExam.part1.questions.length}. Mỗi câu hỏi thí sinh chỉ chọn một phương án.`}
                      {currentExam.scoreScale?.part1Score ? ` (${currentExam.scoreScale.part1Score} điểm)` : ''}
                    </p>
                  </div>

                  <div className="space-y-4">
                    {currentExam.part1.questions.map((q, idx) => (
                      <div key={q.questionNumber || idx} className="p-4 bg-white border border-slate-200 rounded-xl hover:border-slate-300 transition-colors">
                        <div className="text-sm text-slate-900 leading-relaxed font-medium">
                          <strong className="text-blue-950">Câu {q.questionNumber || idx + 1}:</strong>{' '}
                          {cleanQuestionStem(q.questionText)}
                        </div>

                        {renderSvgPreview(q, 'part1', idx)}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3 text-xs sm:text-sm">
                          <div className={`p-2.5 rounded-lg border ${viewMode !== 'exam' && q.correctAnswer === 'A' ? 'bg-emerald-50 border-emerald-400 font-bold text-emerald-950' : 'bg-slate-50 border-slate-200 text-slate-800'}`}>
                            <strong>A.</strong> {cleanOptionText(q.optionA, 'A')}
                          </div>
                          <div className={`p-2.5 rounded-lg border ${viewMode !== 'exam' && q.correctAnswer === 'B' ? 'bg-emerald-50 border-emerald-400 font-bold text-emerald-950' : 'bg-slate-50 border-slate-200 text-slate-800'}`}>
                            <strong>B.</strong> {cleanOptionText(q.optionB, 'B')}
                          </div>
                          <div className={`p-2.5 rounded-lg border ${viewMode !== 'exam' && q.correctAnswer === 'C' ? 'bg-emerald-50 border-emerald-400 font-bold text-emerald-950' : 'bg-slate-50 border-slate-200 text-slate-800'}`}>
                            <strong>C.</strong> {cleanOptionText(q.optionC, 'C')}
                          </div>
                          <div className={`p-2.5 rounded-lg border ${viewMode !== 'exam' && q.correctAnswer === 'D' ? 'bg-emerald-50 border-emerald-400 font-bold text-emerald-950' : 'bg-slate-50 border-slate-200 text-slate-800'}`}>
                            <strong>D.</strong> {cleanOptionText(q.optionD, 'D')}
                          </div>
                        </div>

                        {viewMode !== 'exam' && q.explanation && (
                          <div className="mt-2.5 p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-lg text-xs text-emerald-900 leading-relaxed">
                            <strong>Đáp án đúng: {q.correctAnswer}. Lời giải chi tiết:</strong> {q.explanation}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* PHẦN II: TRẮC NGHIỆM ĐÚNG SAI */}
              {currentExam.part2 && currentExam.part2.questions && currentExam.part2.questions.length > 0 && (
                <div className="space-y-4">
                  <div className="bg-indigo-50/70 p-3 rounded-xl border border-indigo-200">
                    <h4 className="text-sm font-bold text-indigo-950">
                      {currentExam.part2.title || 'PHẦN II. CÂU TRẮC NGHIỆM ĐÚNG SAI'}
                    </h4>
                    <p className="text-xs text-indigo-800 italic mt-0.5">
                      {currentExam.part2.instructions || 'Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.'}
                      {currentExam.scoreScale?.part2Score ? ` (${currentExam.scoreScale.part2Score} điểm)` : ''}
                    </p>
                  </div>

                  <div className="space-y-4">
                    {currentExam.part2.questions.map((q, idx) => (
                      <div key={q.questionNumber || idx} className="p-4 bg-white border border-slate-200 rounded-xl hover:border-slate-300 transition-colors">
                        <div className="text-sm text-slate-900 leading-relaxed font-medium">
                          <strong className="text-indigo-950">Câu {q.questionNumber || idx + 1}:</strong>{' '}
                          {cleanQuestionStem(q.contextText)}
                        </div>

                        {renderSvgPreview(q, 'part2', idx)}

                        <div className="mt-3 space-y-2">
                          {q.items?.map((item, itemIdx) => (
                            <div key={item.label || itemIdx} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs sm:text-sm space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-800 font-medium">
                                  <strong>{item.label})</strong> {cleanTFItemText(item.text)}
                                </span>

                                {viewMode !== 'exam' && (
                                  <span className={`px-2.5 py-0.5 rounded text-xs font-bold uppercase shrink-0 ${item.isCorrect ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                                    {item.isCorrect ? 'ĐÚNG' : 'SAI'}
                                  </span>
                                )}
                              </div>
                              {viewMode !== 'exam' && item.explanation && (
                                <div className="text-xs text-slate-600 italic pl-4">
                                  Giải thích: {item.explanation}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* PHẦN III: TRẢ LỜI NGẮN */}
              {currentExam.part3 && currentExam.part3.questions && currentExam.part3.questions.length > 0 && (
                <div className="space-y-4">
                  <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200">
                    <h4 className="text-sm font-bold text-amber-950">
                      {currentExam.part3.title || 'PHẦN III. CÂU TRẮC NGHIỆM TRẢ LỜI NGẮN'}
                    </h4>
                    <p className="text-xs text-amber-800 italic mt-0.5">
                      {currentExam.part3.instructions || 'Thí sinh điền đáp án số hoặc phân số tối giản vào ô trả lời.'}
                      {currentExam.scoreScale?.part3Score ? ` (${currentExam.scoreScale.part3Score} điểm)` : ''}
                    </p>
                  </div>

                  <div className="space-y-4">
                    {currentExam.part3.questions.map((q, idx) => (
                      <div key={q.questionNumber || idx} className="p-4 bg-white border border-slate-200 rounded-xl hover:border-slate-300 transition-colors">
                        <div className="text-sm text-slate-900 leading-relaxed font-medium">
                          <strong className="text-amber-950">Câu {q.questionNumber || idx + 1}:</strong>{' '}
                          {cleanQuestionStem(q.questionText)}
                        </div>

                        {renderSvgPreview(q, 'part3', idx)}

                        {viewMode !== 'exam' && (
                          <div className="mt-3 p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
                            <div>
                              <strong>Đáp số: </strong>
                              <span className="font-mono font-bold text-emerald-800 text-sm">{q.correctAnswer}</span>
                            </div>
                            {q.explanation && <p className="mt-1 text-2xs text-emerald-800">{q.explanation}</p>}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* PHẦN IV: TỰ LUẬN */}
              {currentExam.part4 && currentExam.part4.questions && currentExam.part4.questions.length > 0 && (
                <div className="space-y-4">
                  <div className="bg-slate-100 p-3 rounded-xl border border-slate-300">
                    <h4 className="text-sm font-bold text-slate-900">
                      {currentExam.part4.title || 'PHẦN IV. TỰ LUẬN'}
                    </h4>
                    <p className="text-xs text-slate-600 italic mt-0.5">
                      {currentExam.part4.instructions || 'Thí sinh trình bày chi tiết lời giải và các bước tính toán vào bài thi.'}
                      {currentExam.scoreScale?.part4Score ? ` (${currentExam.scoreScale.part4Score} điểm)` : ''}
                    </p>
                  </div>

                  <div className="space-y-4">
                    {currentExam.part4.questions.map((q, idx) => {
                      const hasAnsDiag = isAnswerWithDiagram(q, subject);
                      const rawAnsSvg =
                        q.answerImageSvg ||
                        (hasAnsDiag
                          ? generateSvgForQuestion(
                              `${q.questionText} ${q.detailedSolution || ''} ${(q.guideSteps || []).map((s) => s.stepText).join(' ')}`,
                              q.answerImageDescription || q.topic || '',
                              subject,
                              grade
                            )
                          : '');
                      const cleanAnsSvg = hasAnsDiag ? sanitizeAndFixSvg(rawAnsSvg) : '';
                      const ansCaption = fixVietnameseText(
                        q.answerImageDescription || `Hình vẽ đáp án chi tiết Câu ${q.questionNumber}`
                      );

                      return (
                        <div key={q.questionNumber || idx} className="p-4 bg-white border border-slate-200 rounded-xl hover:border-slate-300 transition-colors">
                          <div className="text-sm text-slate-900 leading-relaxed font-medium whitespace-pre-line">
                            <strong className="text-slate-950">Câu {q.questionNumber || idx + 1} ({q.points} điểm):</strong>{' '}
                            {cleanQuestionStem(q.questionText)}
                          </div>

                          {renderSvgPreview(q, 'part4', idx)}

                          {viewMode !== 'exam' && (
                            <div className="mt-3 overflow-x-auto">
                              <table className="w-full text-xs border-collapse border border-slate-300 bg-white rounded-lg overflow-hidden">
                                <thead>
                                  <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                                    <th className="p-2 text-center w-24 border-r border-slate-300">Số câu</th>
                                    <th className="p-2 text-left border-r border-slate-300">Nội dung</th>
                                    <th className="p-2 w-20 text-center">Điểm</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {(() => {
                                    const steps =
                                      q.guideSteps && q.guideSteps.length > 0
                                        ? q.guideSteps
                                        : [{ stepText: q.detailedSolution || 'Trình bày lời giải chi tiết.', points: q.points }];
                                    const joinedSteps = steps.map((st) => (st.stepText || '').trim()).join('\n');
                                    const showDistinctSol = Boolean(
                                      q.detailedSolution &&
                                        q.detailedSolution.trim() &&
                                        q.guideSteps &&
                                        q.guideSteps.length > 0 &&
                                        q.detailedSolution.trim() !== joinedSteps.trim()
                                    );
                                    return steps.map((step, sIdx) => {
                                      const isFirstStep = sIdx === 0;
                                      const isLastStep = sIdx === steps.length - 1;
                                      return (
                                        <tr key={sIdx} className="border-b border-slate-200">
                                          {isFirstStep && (
                                            <td
                                              rowSpan={steps.length}
                                              className="p-2 text-center font-bold text-slate-900 bg-slate-50 border-r border-slate-300 align-top"
                                            >
                                              <div>Câu {q.questionNumber || idx + 1}</div>
                                              <div className="text-[11px] font-normal text-slate-500">
                                                ({q.points}đ)
                                              </div>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setEditingDiagram({
                                                    partKey: 'part4-answer',
                                                    questionIndex: idx,
                                                    questionNumber: q.questionNumber || idx + 1,
                                                    svg: q.answerImageSvg || cleanAnsSvg,
                                                    imageUrl: q.answerImageUrl || '',
                                                    caption: q.answerImageDescription || ansCaption,
                                                    text: `Đáp án Câu ${q.questionNumber || idx + 1}: ${q.questionText}`,
                                                  })
                                                }
                                                className="mt-1.5 print:hidden inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-sans font-semibold text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 cursor-pointer"
                                                title="Chỉnh sửa hoặc vẽ thêm hình minh họa cho phần đáp án"
                                              >
                                                {hasAnsDiag ? 'Sửa hình' : '+ Hình ĐA'}
                                              </button>
                                            </td>
                                          )}
                                          <td className="p-2 text-slate-800 border-r border-slate-300 whitespace-pre-line align-top">
                                            {isFirstStep && showDistinctSol && (
                                              <div className="mb-2 pb-1.5 border-b border-emerald-200 bg-emerald-50/40 p-1.5 rounded">
                                                <div className="font-bold text-emerald-950 text-[11px]">Lời giải chi tiết:</div>
                                                <div className="text-slate-800">{q.detailedSolution}</div>
                                              </div>
                                            )}
                                            <div>{step.stepText}</div>
                                            {isLastStep && hasAnsDiag && (q.answerImageUrl || cleanAnsSvg) && (
                                              <div className="mt-2 p-2 bg-white border border-slate-200 rounded-lg flex flex-col items-center justify-center">
                                                {q.answerImageUrl ? (
                                                  <img
                                                    src={q.answerImageUrl}
                                                    alt={ansCaption}
                                                    className="max-w-md max-h-64 object-contain rounded mx-auto"
                                                  />
                                                ) : (
                                                  <div
                                                    className="max-w-md w-full overflow-hidden flex justify-center py-1"
                                                    dangerouslySetInnerHTML={{ __html: cleanAnsSvg }}
                                                  />
                                                )}
                                                <div className="text-2xs italic text-slate-600 mt-1 text-center">
                                                  ({ansCaption})
                                                </div>
                                              </div>
                                            )}
                                          </td>
                                          <td className="p-2 text-center font-bold text-emerald-700 bg-emerald-50/30 align-top">
                                            {step.points}đ
                                          </td>
                                        </tr>
                                      );
                                    });
                                  })()}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* BẢNG ĐÁP ÁN TRẮC NGHIỆM 10 CỘT CHUẨN KHI XEM ĐÁP ÁN */}
              {viewMode !== 'exam' &&
                currentExam.part1 &&
                currentExam.part1.questions &&
                currentExam.part1.questions.length > 0 && (
                  <div className="pt-6 border-t-2 border-slate-300 space-y-3">
                    <div
                      style={{ fontFamily: "'Times New Roman', 'Tinos', serif", color: '#800000' }}
                      className="text-center font-bold text-base sm:text-lg uppercase tracking-wide"
                    >
                      BẢNG ĐÁP ÁN (MÃ ĐỀ {currentExam.examCode})
                    </div>
                    <div className="overflow-x-auto">
                      <table
                        style={{ fontFamily: "'Times New Roman', 'Tinos', serif" }}
                        className="w-full text-sm sm:text-base text-center border-collapse border border-black bg-white"
                      >
                        <tbody>
                          {Array.from(
                            { length: Math.max(1, Math.ceil(currentExam.part1.questions.length / 10)) },
                            (_, rowIndex) => (
                              <tr key={rowIndex}>
                                {Array.from({ length: 10 }, (_, colIndex) => {
                                  const q = currentExam.part1!.questions[rowIndex * 10 + colIndex];
                                  return (
                                    <td
                                      key={colIndex}
                                      className="border border-black py-3.5 px-1.5 w-[10%] text-black font-normal align-middle"
                                    >
                                      {q ? `${q.questionNumber}.${q.correctAnswer}` : '\u00A0'}
                                    </td>
                                  );
                                })}
                              </tr>
                            )
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
            </div>
          )}

          {/* TAB 2: THANG ĐIỂM & BAREM TỔNG HỢP */}
          {activeTab === 'rubric' && (
            <div className="space-y-5">
              <div className="bg-indigo-50/70 p-4 rounded-xl border border-indigo-200">
                <h4 className="text-sm font-bold text-indigo-950 flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-indigo-700" />
                  <span>BẢNG THANG ĐIỂM & BAREM ĐÁNH GIÁ CHUẨN BỘ GIÁO DỤC VÀ ĐÀO TẠO</span>
                </h4>
                <p className="text-xs text-indigo-800 mt-1">
                  Được xây dựng tự động dựa theo Công văn 7991/BGDĐT-GDTrH và Thông tư 22/2021/TT-BGDĐT.
                </p>
              </div>

              {/* Score scale table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse border border-slate-200 rounded-xl overflow-hidden">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                      <th className="p-3 border-r border-slate-200">Phần thi</th>
                      <th className="p-3 border-r border-slate-200">Định dạng câu hỏi</th>
                      <th className="p-3 border-r border-slate-200">Quy tắc tính điểm chuẩn</th>
                      <th className="p-3 border-r border-slate-200 text-center">Điểm tối đa</th>
                      <th className="p-3 text-center">Tỷ lệ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr>
                      <td className="p-3 font-bold text-slate-900 border-r border-slate-200">Phần I</td>
                      <td className="p-3 border-r border-slate-200">Trắc nghiệm nhiều lựa chọn (4 chọn 1)</td>
                      <td className="p-3 border-r border-slate-200 text-slate-600">0,25 điểm cho mỗi câu trả lời đúng</td>
                      <td className="p-3 text-center font-bold text-blue-700 border-r border-slate-200">{currentExam.scoreScale?.part1Score || 3.0} điểm</td>
                      <td className="p-3 text-center text-slate-600 font-semibold">{Math.round(((currentExam.scoreScale?.part1Score || 3.0) / 10) * 100)}%</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-bold text-slate-900 border-r border-slate-200">Phần II</td>
                      <td className="p-3 border-r border-slate-200">Trắc nghiệm Đúng - Sai (mỗi câu 4 ý a, b, c, d)</td>
                      <td className="p-3 border-r border-slate-200 text-slate-600">Đúng 1 ý = 0,1đ; đúng 2 ý = 0,25đ; đúng 3 ý = 0,5đ; đúng cả 4 ý = 1,0đ</td>
                      <td className="p-3 text-center font-bold text-blue-700 border-r border-slate-200">{currentExam.scoreScale?.part2Score || 4.0} điểm</td>
                      <td className="p-3 text-center text-slate-600 font-semibold">{Math.round(((currentExam.scoreScale?.part2Score || 4.0) / 10) * 100)}%</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-bold text-slate-900 border-r border-slate-200">Phần III</td>
                      <td className="p-3 border-r border-slate-200">Trắc nghiệm Trả lời ngắn</td>
                      <td className="p-3 border-r border-slate-200 text-slate-600">0,25đ hoặc 0,5đ cho mỗi kết quả số chính xác</td>
                      <td className="p-3 text-center font-bold text-blue-700 border-r border-slate-200">{currentExam.scoreScale?.part3Score || 2.0} điểm</td>
                      <td className="p-3 text-center text-slate-600 font-semibold">{Math.round(((currentExam.scoreScale?.part3Score || 2.0) / 10) * 100)}%</td>
                    </tr>
                    {currentExam.scoreScale?.part4Score !== undefined && currentExam.scoreScale.part4Score > 0 && (
                      <tr>
                        <td className="p-3 font-bold text-slate-900 border-r border-slate-200">Phần IV</td>
                        <td className="p-3 border-r border-slate-200">Tự luận & Vận dụng thực tiễn</td>
                        <td className="p-3 border-r border-slate-200 text-slate-600">Chấm theo từng bước giải (bước tính toán, lập luận và đáp số)</td>
                        <td className="p-3 text-center font-bold text-blue-700 border-r border-slate-200">{currentExam.scoreScale.part4Score} điểm</td>
                        <td className="p-3 text-center text-slate-600 font-semibold">{Math.round((currentExam.scoreScale.part4Score / 10) * 100)}%</td>
                      </tr>
                    )}
                    <tr className="bg-slate-50 font-bold">
                      <td colSpan={3} className="p-3 text-right uppercase border-r border-slate-200">TỔNG ĐIỂM TOÀN BÀI</td>
                      <td className="p-3 text-center text-emerald-700 text-sm border-r border-slate-200">{currentExam.scoreScale?.totalScore || 10.0} điểm</td>
                      <td className="p-3 text-center text-emerald-700 font-bold">100%</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* BẢNG ĐÁP ÁN 10 CỘT CHO TỪNG MÃ ĐỀ */}
              {generatedExams.map((ex) =>
                ex.part1 && ex.part1.questions && ex.part1.questions.length > 0 ? (
                  <div key={'ans_grid_' + ex.examCode} className="pt-4 space-y-2.5">
                    <div
                      style={{ fontFamily: "'Times New Roman', 'Tinos', serif", color: '#800000' }}
                      className="text-center font-bold text-base uppercase tracking-wide"
                    >
                      BẢNG ĐÁP ÁN (MÃ ĐỀ {ex.examCode})
                    </div>
                    <div className="overflow-x-auto">
                      <table
                        style={{ fontFamily: "'Times New Roman', 'Tinos', serif" }}
                        className="w-full text-sm text-center border-collapse border border-black bg-white"
                      >
                        <tbody>
                          {Array.from(
                            { length: Math.max(1, Math.ceil(ex.part1.questions.length / 10)) },
                            (_, rowIndex) => (
                              <tr key={rowIndex}>
                                {Array.from({ length: 10 }, (_, colIndex) => {
                                  const q = ex.part1!.questions[rowIndex * 10 + colIndex];
                                  return (
                                    <td
                                      key={colIndex}
                                      className="border border-black py-3 px-1.5 w-[10%] text-black font-normal align-middle"
                                    >
                                      {q ? `${q.questionNumber}.${q.correctAnswer}` : '\u00A0'}
                                    </td>
                                  );
                                })}
                              </tr>
                            )
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null
              )}

              {/* Master Answer Table for all codes */}
              <div className="mt-6">
                <h5 className="text-xs font-bold text-slate-800 uppercase mb-3">
                  Bảng tổng hợp đáp án nhanh giữa tất cả các mã đề ({generatedExams.map((e) => 'Mã ' + e.examCode).join(', ')}):
                </h5>

                <div className="overflow-x-auto">
                  <table className="w-full text-2xs text-left border border-slate-200 rounded-lg">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold">
                        <th className="p-2 border-r border-slate-200">Câu hỏi</th>
                        {generatedExams.map((ex) => (
                          <th key={ex.examCode} className="p-2 border-r border-slate-200 text-center">
                            Mã {ex.examCode}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-mono">
                      {/* Part 1 rows */}
                      {(currentExam.part1?.questions || []).map((_, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="p-2 font-bold font-sans text-slate-700 border-r border-slate-200">Câu {idx + 1} (P.I)</td>
                          {generatedExams.map((ex) => (
                            <td key={ex.examCode} className="p-2 text-center font-bold text-blue-700 border-r border-slate-200">
                              {ex.part1?.questions[idx]?.correctAnswer || '-'}
                            </td>
                          ))}
                        </tr>
                      ))}

                      {/* Part 2 rows */}
                      {(currentExam.part2?.questions || []).map((_, idx) => {
                        const qNum = (currentExam.part1?.questions?.length || 0) + idx + 1;
                        return (
                          <tr key={'p2_' + idx} className="hover:bg-slate-50 bg-indigo-50/20">
                            <td className="p-2 font-bold font-sans text-slate-700 border-r border-slate-200">Câu {qNum} (P.II)</td>
                            {generatedExams.map((ex) => {
                              const q = ex.part2?.questions[idx];
                              const pattern = (q?.items || []).map((it) => (it.isCorrect ? 'Đ' : 'S')).join('');
                              return (
                                <td key={ex.examCode} className="p-2 text-center font-bold text-indigo-700 border-r border-slate-200">
                                  {pattern || '-'}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}

                      {/* Part 3 rows */}
                      {(currentExam.part3?.questions || []).map((_, idx) => {
                        const qNum = (currentExam.part1?.questions?.length || 0) + (currentExam.part2?.questions?.length || 0) + idx + 1;
                        return (
                          <tr key={'p3_' + idx} className="hover:bg-slate-50 bg-amber-50/20">
                            <td className="p-2 font-bold font-sans text-slate-700 border-r border-slate-200">Câu {qNum} (P.III)</td>
                            {generatedExams.map((ex) => (
                              <td key={ex.examCode} className="p-2 text-center font-bold text-amber-800 border-r border-slate-200">
                                {ex.part3?.questions[idx]?.correctAnswer || '-'}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SIDE-BY-SIDE COMPARISON WITH ORIGINAL EXAM */}
          {activeTab === 'comparison' && (
            <div className="space-y-4">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    ĐỐI CHIẾU SONG SONG: ĐỀ GỐC vs ĐỀ TƯƠNG TỰ (MÃ {currentExam.examCode})
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Giúp thầy/cô dễ dàng thẩm định tính tương đương về dạng bài, độ khó và phương pháp giải.
                  </p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-slate-700">
                  Chế độ: {similarityType === 'parallel' ? 'Tương đồng số liệu' : similarityType === 'shuffle_variant' ? 'Hoán đổi & Biến thể' : 'Phát triển tương đương'}
                </span>
              </div>

              {/* Questions Comparison list */}
              <div className="space-y-4">
                {(currentExam.part1?.questions || []).map((q, idx) => {
                  const origQ = parsedOriginalQuestions.part1Questions[idx];
                  return (
                    <div key={'cmp_p1_' + idx} className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 border-b border-slate-200 flex items-center justify-between">
                        <span>Câu {q.questionNumber || idx + 1} (Phần I - Trắc nghiệm 4 chọn 1)</span>
                        <span className="text-2xs font-normal text-slate-500">Mức độ tương đương chuẩn đầu ra</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 p-4 gap-4 text-xs">
                        <div>
                          <div className="font-bold text-slate-500 mb-1.5 flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                            <span>Đề thi gốc (Câu {origQ?.questionNumber || idx + 1}):</span>
                          </div>
                          {origQ ? (
                            <div className="text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-200 leading-relaxed">
                              <div className="font-medium">{origQ.questionText}</div>
                              <div className="grid grid-cols-2 gap-1.5 mt-2 text-2xs">
                                <div><strong>A.</strong> {origQ.optionA}</div>
                                <div><strong>B.</strong> {origQ.optionB}</div>
                                <div><strong>C.</strong> {origQ.optionC}</div>
                                <div><strong>D.</strong> {origQ.optionD}</div>
                              </div>
                            </div>
                          ) : (
                            <p className="text-slate-700 italic bg-slate-50 p-3 rounded-lg border border-slate-200 leading-relaxed">
                              {examText ? examText.slice(0, 350) + '...' : '(Dữ liệu tương ứng trong văn bản đề gốc)'}
                            </p>
                          )}
                        </div>

                        <div>
                          <div className="font-bold text-blue-700 mb-1.5 flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                            <span>Đề tương tự mới tạo (Mã {currentExam.examCode}):</span>
                          </div>
                          <div className="text-slate-800 font-medium bg-blue-50/50 p-3 rounded-lg border border-blue-200 leading-relaxed">
                            {cleanQuestionStem(q.questionText)}
                            <div className="grid grid-cols-2 gap-1.5 mt-2 text-2xs">
                              <div><strong>A.</strong> {cleanOptionText(q.optionA, 'A')}</div>
                              <div><strong>B.</strong> {cleanOptionText(q.optionB, 'B')}</div>
                              <div><strong>C.</strong> {cleanOptionText(q.optionC, 'C')}</div>
                              <div><strong>D.</strong> {cleanOptionText(q.optionD, 'D')}</div>
                            </div>
                            <div className="mt-2 text-2xs text-emerald-800 font-bold">
                              Đáp án: {q.correctAnswer}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {(currentExam.part2?.questions || []).map((q, idx) => {
                  const origQ = parsedOriginalQuestions.part2Questions[idx];
                  return (
                    <div key={'cmp_p2_' + idx} className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="bg-indigo-50 px-4 py-2 text-xs font-bold text-indigo-900 border-b border-indigo-200 flex items-center justify-between">
                        <span>Câu {q.questionNumber || idx + 1} (Phần II - Trắc nghiệm Đúng/Sai)</span>
                        <span className="text-2xs font-normal text-indigo-700">Mỗi câu 4 ý a, b, c, d</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 p-4 gap-4 text-xs">
                        <div>
                          <div className="font-bold text-slate-500 mb-1.5">Đề thi gốc:</div>
                          {origQ ? (
                            <div className="text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-200 leading-relaxed space-y-1">
                              <div className="font-medium">{origQ.contextText}</div>
                              {origQ.items.map((it) => (
                                <div key={it.label} className="text-2xs">
                                  <strong>{it.label})</strong> {it.text}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-slate-600 italic bg-slate-50 p-3 rounded-lg border border-slate-200">
                              Câu hỏi Đúng/Sai tương ứng trong đề gốc
                            </div>
                          )}
                        </div>

                        <div>
                          <div className="font-bold text-blue-700 mb-1.5">Đề tương tự mới tạo (Mã {currentExam.examCode}):</div>
                          <div className="text-slate-800 bg-blue-50/50 p-3 rounded-lg border border-blue-200 leading-relaxed space-y-1">
                            <div className="font-medium">{cleanQuestionStem(q.contextText)}</div>
                            {(q.items || []).map((it) => (
                              <div key={it.label} className="text-2xs flex items-center justify-between gap-2">
                                <span><strong>{it.label})</strong> {cleanTFItemText(it.text)}</span>
                                <span className="font-bold text-emerald-800">{it.isCorrect ? 'Đúng' : 'Sai'}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {(currentExam.part4?.questions || []).map((q, idx) => {
                  const origQ = parsedOriginalQuestions.part4Questions[idx];
                  return (
                    <div key={'cmp_p4_' + idx} className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-900 border-b border-emerald-200 flex items-center justify-between">
                        <span>Câu {q.questionNumber || idx + 1} (Phần IV - Tự luận - {q.points} điểm)</span>
                        <span className="text-2xs font-normal text-emerald-700">Tự luận kèm lời giải chi tiết</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 p-4 gap-4 text-xs">
                        <div>
                          <div className="font-bold text-slate-500 mb-1.5">Đề thi gốc:</div>
                          <div className="text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-200 leading-relaxed whitespace-pre-line">
                            {origQ ? origQ.questionText : 'Câu hỏi tự luận tương ứng trong đề gốc'}
                          </div>
                        </div>

                        <div>
                          <div className="font-bold text-blue-700 mb-1.5">Đề tương tự mới tạo (Mã {currentExam.examCode}):</div>
                          <div className="text-slate-800 bg-blue-50/50 p-3 rounded-lg border border-blue-200 leading-relaxed whitespace-pre-line">
                            <div className="font-medium">{cleanQuestionStem(q.questionText)}</div>
                            <div className="mt-2 pt-2 border-t border-blue-200 text-2xs text-emerald-900">
                              <strong>Hướng dẫn giải:</strong> {q.detailedSolution}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Edit Diagram Modal */}
      {editingDiagram && (
        <EditDiagramModal
          isOpen={true}
          onClose={() => setEditingDiagram(null)}
          onSave={handleSaveDiagram}
          questionNumber={editingDiagram.questionNumber}
          initialSvg={editingDiagram.svg}
          initialImageUrl={editingDiagram.imageUrl}
          initialCaption={editingDiagram.caption}
          questionText={editingDiagram.text}
          subject={subject}
          grade={grade}
        />
      )}
    </div>
  );
};
