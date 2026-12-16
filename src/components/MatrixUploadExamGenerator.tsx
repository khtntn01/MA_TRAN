import React, { useState, useRef } from 'react';
import {
  Upload,
  FileText,
  FileSpreadsheet,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Download,
  Copy,
  Printer,
  Sliders,
  ImagePlus,
  Trash2,
  Plus,
  Settings,
  BookOpen,
  ShieldCheck,
  Check,
  FileCheck2,
  ChevronDown,
  ChevronUp,
  Layers,
  X,
  Link2,
} from 'lucide-react';
import {
  UploadedDocItem,
  UploadedMatrixAnalysis,
  UploadedMatrixRow,
  MatrixExamGenerationConfig,
  GeneratedExamPaper,
  FullExamPlan,
} from '../types';
import {
  extractDocumentForAI,
  formatFileSize,
  recalculateUploadedMatrixTotals,
  computeMatrixComplianceReport,
  buildMatrixSlotBlueprint,
} from '../utils/matrixDocumentExtractor';
import { fetchTextbookLinkClient } from '../utils/textbookExtractor';
import { safeApiCall } from '../utils/apiHelper';
import {
  COMMON_SUBJECTS,
  COMMON_GRADES,
  COMMON_DURATIONS,
  COMMON_ACADEMIC_YEARS,
  COMMON_EXAM_TITLES,
  DEFAULT_ACADEMIC_YEAR,
} from '../utils/examPresets';
import {
  sanitizeAndFixSvg,
  fixVietnameseText,
  generateSvgForQuestion,
  isQuestionWithDiagram,
  isAnswerWithDiagram,
} from '../utils/vietnameseHelper';
import { exportExamPaperToWord } from '../utils/exportExamPaperWord';
import { exportAllSimilarExamsToWord } from '../utils/exportSimilarExamWord';
import { EditDiagramModal } from './EditDiagramModal';

const SAMPLE_MATRIX_TEXT = `MA TRẬN ĐỀ KIỂM TRA GIỮA HỌC KÌ I - MÔN KHOA HỌC TỰ NHIÊN 7 (Thời gian: 90 phút, Thang điểm: 10,0)
| Chủ đề | Nội dung / Đơn vị kiến thức | TNKQ Nhiều lựa chọn (0.25đ/câu) | TNKQ Đúng - Sai (4 ý/câu, 1.0đ/câu) | TNKQ Trả lời ngắn (0.5đ/câu) | Tự luận |
| Chủ đề 1: Nguyên tử. Nguyên tố hóa học | Nguyên tử. Hạt nhân nguyên tử | NB: 2, TH: 1, VD: 0 | NB: 2 ý, TH: 1 ý, VD: 1 ý | NB: 0, TH: 1, VD: 0 | 0 |
| Chủ đề 1: Nguyên tử. Nguyên tố hóa học | Nguyên tố hóa học. Bảng tuần hoàn | NB: 2, TH: 2, VD: 0 | 0 | NB: 0, TH: 0, VD: 1 | NB: 0, TH: 1 (1.0đ), VD: 0 |
| Chủ đề 2: Tốc độ | Tốc độ chuyển động | NB: 2, TH: 1, VD: 0 | NB: 1 ý, TH: 2 ý, VD: 1 ý | NB: 1, TH: 0, VD: 1 | 0 |
| Chủ đề 2: Tốc độ | Đồ thị quãng đường - thời gian | NB: 1, TH: 1, VD: 0 | 0 | 0 | NB: 0, TH: 0, VD: 1 (2.0đ) |
Tổng: 12 câu TN Nhiều lựa chọn (3,0đ) + 2 câu Đúng/Sai = 8 ý (2,0đ) + 4 câu Trả lời ngắn (2,0đ) + 2 câu Tự luận (3,0đ) = 10,0 điểm.`;

const SAMPLE_SPEC_TEXT = `BẢN ĐẶC TẢ ĐỀ KIỂM TRA GIỮA HỌC KÌ I - KHTN 7
1. Nguyên tử. Hạt nhân nguyên tử:
- Nhận biết: Nêu được khái niệm nguyên tử, các hạt cấu tạo nên nguyên tử (proton, neutron, electron) và điện tích của chúng.
- Thông hiểu: Mô tả được mô hình nguyên tử Rutherford - Bohr, tính được khối lượng nguyên tử theo đơn vị amu.
- Vận dụng: Xác định được số hạt p, n, e dựa vào tổng số hạt hoặc điện tích hạt nhân.
2. Nguyên tố hóa học. Bảng tuần hoàn:
- Nhận biết: Phát biểu được khái niệm nguyên tố hóa học, đọc được tên và kí hiệu hóa học của 20 nguyên tố đầu.
- Thông hiểu: Xác định được vị trí (ô, chu kì, nhóm) của nguyên tố trong bảng tuần hoàn khi biết cấu tạo nguyên tử.
- Vận dụng: Phân loại được kim loại, phi kim, khí hiếm dựa vào bảng tuần hoàn.
3. Tốc độ chuyển động:
- Nhận biết: Nêu được ý nghĩa vật lí của tốc độ, công thức v = s/t và đơn vị đo tốc độ (m/s, km/h).
- Thông hiểu: Đổi được đơn vị tốc độ, so sánh chuyển động nhanh hay chậm qua tốc độ.
- Vận dụng: Tính được tốc độ, quãng đường hoặc thời gian trong bài toán thực tế.
4. Đồ thị quãng đường - thời gian:
- Nhận biết: Đọc được giá trị quãng đường và thời gian tại một điểm trên đồ thị s-t.
- Thông hiểu: Mô tả được tính chất chuyển động qua hình dạng đoạn đồ thị s-t.
- Vận dụng: Vẽ hoặc khai thác đồ thị s-t để tính tốc độ trên từng giai đoạn chuyển động.`;

const SAMPLE_REFERENCE_TEXT = `Đề tham khảo phong cách SGK Kết nối tri thức với cuộc sống:
- Câu hỏi ngắn gọn, rõ ràng, gắn với tình huống thực tế đời sống (tốc độ xe đạp/ô tô, ứng dụng nguyên tố hóa học trong đời sống như Oxygen, Iron, Calcium).
- Câu đồ thị s-t có các điểm mốc tọa độ số nguyên chẵn dễ đọc (ví dụ t = 2s, s = 4m hoặc t = 4s, s = 8m).`;

function renderQuestionSvgBox(
  hasImage?: boolean,
  imageSvg?: string,
  imageDescription?: string,
  questionNumber?: number,
  questionText = '',
  subject = '',
  onEdit?: (currentSvg: string) => void,
  items?: Array<{ label?: string; text?: string }>,
  forceRender = false,
  imageUrl?: string
) {
  const hasWebImg = Boolean(imageUrl && imageUrl.trim().length > 5);
  const needsImage =
    forceRender ||
    hasWebImg ||
    isQuestionWithDiagram(
      {
        hasImage,
        imageSvg,
        imageUrl,
        imageDescription,
        questionText,
        contextText: questionText,
        items,
      },
      subject
    );
  if (!needsImage) return null;

  const fullText = `${questionText} ${items ? items.map((i) => i.text || '').join(' ') : ''}`.trim();
  let targetSvg = imageSvg;
  if (!hasWebImg && (!targetSvg || targetSvg.trim().length < 20 || !targetSvg.includes('<svg'))) {
    targetSvg = generateSvgForQuestion(fullText, imageDescription || '', subject);
  }
  const cleanSvg = hasWebImg ? '' : sanitizeAndFixSvg(targetSvg || '');
  if (!hasWebImg && (!cleanSvg || cleanSvg.trim().length === 0)) {
    return null;
  }
  const cleanDesc = fixVietnameseText(
    imageDescription ||
      (questionNumber ? `Hình vẽ / Đồ thị minh họa Câu ${questionNumber}` : 'Hình vẽ minh họa')
  );

  return (
    <div className="my-4 relative group flex flex-col items-center justify-center p-3 sm:p-4 bg-white border border-slate-300 rounded-lg shadow-2xs font-times">
      {onEdit && (
        <button
          type="button"
          onClick={() => onEdit(targetSvg || cleanSvg || '')}
          className="absolute top-2 right-2 flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-md text-xs font-sans font-medium transition-all shadow-xs cursor-pointer z-10 print:hidden"
        >
          <Sliders className="w-3.5 h-3.5 text-blue-600" />
          <span>Chỉnh sửa hình ảnh</span>
        </button>
      )}
      {hasWebImg ? (
        <img
          src={imageUrl}
          alt={cleanDesc}
          className="max-w-md max-h-64 w-auto object-contain rounded py-1"
        />
      ) : (
        <div
          className="max-w-md w-full overflow-hidden flex justify-center py-1"
          dangerouslySetInnerHTML={{ __html: cleanSvg }}
        />
      )}
      <div
        style={{ fontFamily: "'Times New Roman', 'Tinos', serif" }}
        className="text-[13pt] italic text-slate-700 mt-2 font-normal text-center"
      >
        (Hình: {cleanDesc})
      </div>
    </div>
  );
}

export const MatrixUploadExamGenerator: React.FC = () => {
  // Uploaded documents
  const [matrixFile, setMatrixFile] = useState<UploadedDocItem | null>(null);
  const [matrixText, setMatrixText] = useState<string>('');
  const [showMatrixTextArea, setShowMatrixTextArea] = useState<boolean>(false);

  const [specFile, setSpecFile] = useState<UploadedDocItem | null>(null);
  const [specText, setSpecText] = useState<string>('');
  const [showSpecTextArea, setShowSpecTextArea] = useState<boolean>(false);

  const [referenceFiles, setReferenceFiles] = useState<UploadedDocItem[]>([]);
  const [referenceText, setReferenceText] = useState<string>('');
  const [refLinkUrl, setRefLinkUrl] = useState<string>('');
  const [isFetchingRefLink, setIsFetchingRefLink] = useState<boolean>(false);
  const [isReadingFiles, setIsReadingFiles] = useState<boolean>(false);

  // Test metadata & generation config
  const [config, setConfig] = useState<MatrixExamGenerationConfig>({
    departmentName: 'ỦY BAN NHÂN DÂN PHƯỜNG BÁCH QUANG',
    schoolName: 'TRƯỜNG TH & THCS BÁCH QUANG',
    examTitle: 'KIỂM TRA GIỮA HỌC KÌ I',
    subject: 'Khoa học tự nhiên',
    grade: '7',
    academicYear: DEFAULT_ACADEMIC_YEAR,
    durationMinutes: 90,
    totalScore: 10.0,
    numberOfExams: 1,
    examCodes: '101, 102',
    referenceUsageMode: 'strict_style_new_questions',
    generateDiagrams: true,
    includeAnswerKey: true,
    customInstructions: '',
  });

  // Analysis state
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analyzeStatus, setAnalyzeStatus] = useState<string>('');
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<UploadedMatrixAnalysis | null>(null);
  const [isRowsExpanded, setIsRowsExpanded] = useState<boolean>(true);
  const [isMatrixEditingUnlocked, setIsMatrixEditingUnlocked] = useState<boolean>(false);
  const [showOriginalMatrixPreview, setShowOriginalMatrixPreview] = useState<boolean>(true);

  // Generation state
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [genStatus, setGenStatus] = useState<string>('');
  const [genError, setGenError] = useState<string | null>(null);
  const [generatedExams, setGeneratedExams] = useState<GeneratedExamPaper[]>([]);
  const [activeExamIndex, setActiveExamIndex] = useState<number>(0);
  const [viewMode, setViewMode] = useState<'both' | 'exam' | 'answers'>('both');

  // Export & Edit diagram
  const [isExportingWord, setIsExportingWord] = useState<boolean>(false);
  const [isExportingAllWord, setIsExportingAllWord] = useState<boolean>(false);
  const [copiedSuccess, setCopiedSuccess] = useState<boolean>(false);
  const [editingDiagram, setEditingDiagram] = useState<{
    partKey: 'part1' | 'part2' | 'part3' | 'part4' | 'part4-answer';
    questionIndex: number;
    questionNumber: number;
    questionText: string;
    imageSvg?: string;
    imageUrl?: string;
    imageDescription?: string;
  } | null>(null);

  const matrixInputRef = useRef<HTMLInputElement>(null);
  const specInputRef = useRef<HTMLInputElement>(null);
  const refInputRef = useRef<HTMLInputElement>(null);

  const handleUploadSingleDoc = async (
    file: File,
    target: 'matrix' | 'spec'
  ) => {
    setIsReadingFiles(true);
    setAnalyzeError(null);
    try {
      const parsed = await extractDocumentForAI(file);
      if (parsed.status === 'error') {
        setAnalyzeError(`${file.name}: ${parsed.errorMessage}`);
        return;
      }
      if (target === 'matrix') {
        setMatrixFile(parsed);
        if (parsed.extractedText) {
          setMatrixText(parsed.extractedText);
        }
      } else {
        setSpecFile(parsed);
        if (parsed.extractedText) {
          setSpecText(parsed.extractedText);
        }
      }
    } finally {
      setIsReadingFiles(false);
    }
  };

  const handleUploadReferenceDocs = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsReadingFiles(true);
    setAnalyzeError(null);
    try {
      const results: UploadedDocItem[] = [];
      for (const f of Array.from(files)) {
        const parsed = await extractDocumentForAI(f);
        if (parsed.status === 'error') {
          setAnalyzeError(`${f.name}: ${parsed.errorMessage}`);
        } else {
          results.push(parsed);
        }
      }
      if (results.length > 0) {
        setReferenceFiles((prev) => [...prev, ...results]);
      }
    } finally {
      setIsReadingFiles(false);
    }
  };

  const handleAddReferenceLink = async () => {
    if (!refLinkUrl.trim()) return;
    setIsFetchingRefLink(true);
    setAnalyzeError(null);
    try {
      const linkData = await fetchTextbookLinkClient(refLinkUrl, '', config.subject, config.grade);
      const docText = linkData.extractedText
        ? `Nguồn link tham khảo: ${linkData.url}\nTiêu đề: ${linkData.title || ''}\n\n${linkData.extractedText}`
        : `Nguồn link tài liệu tham khảo do giáo viên gắn: ${linkData.url}${linkData.title ? ` (${linkData.title})` : ''}`;
      setReferenceFiles((prev) => [
        ...prev,
        {
          id: linkData.id,
          fileName: `[LINK] ${linkData.title || linkData.url}`,
          fileType: 'txt',
          fileSize: docText.length,
          extractedText: docText,
          status: 'ready',
        },
      ]);
      if (linkData.errorMessage) {
        setAnalyzeError(linkData.errorMessage);
      }
      setRefLinkUrl('');
    } catch (err: any) {
      setAnalyzeError(err?.message || 'Không thể gắn đường dẫn tài liệu.');
    } finally {
      setIsFetchingRefLink(false);
    }
  };

  const handleLoadSample = () => {
    setMatrixFile(null);
    setSpecFile(null);
    setReferenceFiles([]);
    setMatrixText(SAMPLE_MATRIX_TEXT);
    setSpecText(SAMPLE_SPEC_TEXT);
    setReferenceText(SAMPLE_REFERENCE_TEXT);
    setShowMatrixTextArea(true);
    setShowSpecTextArea(true);
    setAnalyzeError(null);
    setGenError(null);
  };

  const handleClearAllInputs = () => {
    setMatrixFile(null);
    setMatrixText('');
    setSpecFile(null);
    setSpecText('');
    setReferenceFiles([]);
    setReferenceText('');
    setAnalysis(null);
    setGeneratedExams([]);
    setAnalyzeError(null);
    setGenError(null);
  };

  const serializeDoc = (doc: UploadedDocItem | null) => {
    if (!doc) return null;
    return {
      fileName: doc.fileName,
      fileType: doc.fileType,
      extractedText: doc.extractedText,
      base64Data: doc.base64Data,
    };
  };

  const handleAnalyzeMatrix = async () => {
    if (!matrixFile && matrixText.trim().length < 10) {
      setAnalyzeError('Vui lòng tải lên File Ma trận hoặc dán nội dung Ma trận trước khi phân tích.');
      return;
    }

    setIsAnalyzing(true);
    setAnalyzeError(null);
    setAnalyzeStatus('Đang gửi dữ liệu Ma trận, Đặc tả & Tài liệu tham khảo cho AI phân tích...');

    try {
      const apiRes = await safeApiCall(
        '/api/analyze-uploaded-matrix',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            matrixFile: serializeDoc(matrixFile),
            matrixText,
            specFile: serializeDoc(specFile),
            specText,
            referenceFiles: referenceFiles.map(serializeDoc).filter(Boolean),
            referenceText,
          }),
        },
        {
          onStatusUpdate: (msg) => setAnalyzeStatus(msg),
        }
      );

      if (!apiRes.ok || !apiRes.data?.success || !apiRes.data?.data) {
        throw new Error(apiRes.error || 'Không thể phân tích ma trận tải lên. Vui lòng kiểm tra lại.');
      }

      const analyzed: UploadedMatrixAnalysis = recalculateUploadedMatrixTotals(apiRes.data.data);
      setAnalysis(analyzed);
      setIsRowsExpanded(true);
      setIsMatrixEditingUnlocked(false);

      // Chỉ đồng bộ môn/lớp/thời gian/điểm tổng nếu file có ghi rõ, tuyệt đối giữ nguyên Sở/Phòng và Trường mặc định
      const meta = analyzed.detectedMetadata || {};
      setConfig((prev) => ({
        ...prev,
        examTitle: meta.examTitle || prev.examTitle,
        subject: meta.subject || prev.subject,
        grade: meta.grade ? String(meta.grade).replace(/\D/g, '') || meta.grade : prev.grade,
        academicYear: meta.academicYear || prev.academicYear,
        durationMinutes:
          meta.durationMinutes && Number(meta.durationMinutes) > 0
            ? Number(meta.durationMinutes)
            : prev.durationMinutes,
        totalScore:
          analyzed.scoreStructure?.totalScore > 0
            ? analyzed.scoreStructure.totalScore
            : prev.totalScore,
      }));
    } catch (err: any) {
      setAnalyzeError(err?.message || 'Đã xảy ra lỗi khi phân tích ma trận.');
    } finally {
      setIsAnalyzing(false);
      setAnalyzeStatus('');
    }
  };

  const updateRowField = (
    rowIndex: number,
    updater: (row: UploadedMatrixRow) => UploadedMatrixRow
  ) => {
    if (!analysis) return;
    const nextRows = analysis.rows.map((r, i) => (i === rowIndex ? updater(r) : r));
    const recalculated = recalculateUploadedMatrixTotals({ ...analysis, rows: nextRows });
    setAnalysis(recalculated);
    setConfig((prev) => ({ ...prev, totalScore: recalculated.scoreStructure.totalScore }));
  };

  const handleAddRow = () => {
    if (!analysis) return;
    const newRow: UploadedMatrixRow = {
      id: `row_${Date.now()}`,
      topicName: 'Chủ đề bổ sung',
      unitName: 'Nội dung kiến thức mới',
      learningObjectives: {
        recognition: '- Nhận biết kiến thức trọng tâm.',
        comprehension: '- Hiểu và giải thích được nội dung.',
        application: '- Vận dụng giải bài tập.',
      },
      mc: { rec: 1, comp: 0, app: 0, adv: 0 },
      tf: { rec: 0, comp: 0, app: 0, adv: 0 },
      sa: { rec: 0, comp: 0, app: 0, adv: 0 },
      es: { rec: 0, comp: 0, app: 0, adv: 0, points: 0 },
    };
    const recalculated = recalculateUploadedMatrixTotals({
      ...analysis,
      rows: [...analysis.rows, newRow],
    });
    setAnalysis(recalculated);
    setConfig((prev) => ({ ...prev, totalScore: recalculated.scoreStructure.totalScore }));
  };

  const handleDeleteRow = (rowIndex: number) => {
    if (!analysis || analysis.rows.length <= 1) return;
    const nextRows = analysis.rows.filter((_, idx) => idx !== rowIndex);
    const recalculated = recalculateUploadedMatrixTotals({ ...analysis, rows: nextRows });
    setAnalysis(recalculated);
    setConfig((prev) => ({ ...prev, totalScore: recalculated.scoreStructure.totalScore }));
  };

  const handleGenerateExam = async () => {
    if (!analysis || analysis.rows.length === 0) {
      setGenError('Vui lòng thực hiện Bước 1 (Phân tích Ma trận) trước khi tạo đề.');
      return;
    }

    const blueprint = buildMatrixSlotBlueprint(analysis);
    if (!blueprint.hasMC && !blueprint.hasTF && !blueprint.hasSA && !blueprint.hasES) {
      setGenError('Tổng số câu hỏi trong Ma trận đang bằng 0. Vui lòng kiểm tra lại các ô số câu.');
      return;
    }

    setIsGenerating(true);
    setGenError(null);
    setGenStatus('Đang khóa cấu trúc từng câu hỏi theo Ma trận & Bản đặc tả...');

    const t1 = setTimeout(() => {
      setGenStatus('AI đang biên soạn từng câu hỏi bám sát tuyệt đối Ma trận và Tài liệu tham khảo...');
    }, 3000);
    const t2 = setTimeout(() => {
      setGenStatus('Đang hoàn thiện Đáp án chi tiết, Barem chấm điểm và Hình vẽ minh họa...');
    }, 8000);

    try {
      const apiRes = await safeApiCall(
        '/api/generate-exam-from-uploaded-matrix',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            analysis,
            config,
            matrixFile: serializeDoc(matrixFile),
            matrixText,
            specFile: serializeDoc(specFile),
            specText,
            referenceFiles: referenceFiles.map(serializeDoc).filter(Boolean),
            referenceText,
          }),
        },
        {
          onStatusUpdate: (msg) => setGenStatus(msg),
        }
      );

      clearTimeout(t1);
      clearTimeout(t2);

      if (!apiRes.ok || !apiRes.data?.success || !Array.isArray(apiRes.data?.data)) {
        throw new Error(apiRes.error || 'Không thể tạo đề kiểm tra từ ma trận. Vui lòng thử lại.');
      }

      setGeneratedExams(apiRes.data.data);
      setActiveExamIndex(0);
      setViewMode('both');
    } catch (err: any) {
      clearTimeout(t1);
      clearTimeout(t2);
      setGenError(err?.message || 'Lỗi khi tạo đề kiểm tra.');
    } finally {
      setIsGenerating(false);
      setGenStatus('');
    }
  };

  const currentExam = generatedExams[activeExamIndex] || null;
  const complianceReport =
    currentExam && analysis ? computeMatrixComplianceReport(currentExam, analysis) : null;

  const buildVirtualPlanForWord = (): FullExamPlan => ({
    titleInfo: {
      departmentName: config.departmentName,
      schoolName: config.schoolName,
      examTitle: config.examTitle,
      subject: config.subject,
      grade: config.grade,
      academicYear: config.academicYear,
      durationMinutes: config.durationMinutes,
    },
    scoreSettings: {
      multipleChoiceScore: analysis?.scoreStructure.mcTotalScore || 0,
      trueFalseScore: analysis?.scoreStructure.tfTotalScore || 0,
      shortAnswerScore: analysis?.scoreStructure.saTotalScore || 0,
      essayScore: analysis?.scoreStructure.esTotalScore || 0,
      totalScore: config.totalScore || 10.0,
      ratioRecognition: 40,
      ratioComprehension: 30,
      ratioApplication: 30,
      pointPerMC: analysis?.scoreStructure.pointPerMC || 0.25,
      pointPerTF: analysis?.scoreStructure.pointPerTF || 1.0,
      pointPerSA: analysis?.scoreStructure.pointPerSA || 0.5,
    },
    items: [],
    notes: [],
  });

  const handleExportSingleWord = async () => {
    if (!currentExam) return;
    try {
      setIsExportingWord(true);
      await exportExamPaperToWord(currentExam, buildVirtualPlanForWord());
    } catch (err) {
      alert('Lỗi khi xuất file Word: ' + err);
    } finally {
      setIsExportingWord(false);
    }
  };

  const handleExportAllWord = async () => {
    if (!generatedExams.length) return;
    try {
      setIsExportingAllWord(true);
      await exportAllSimilarExamsToWord(generatedExams);
    } catch (err) {
      alert('Lỗi khi xuất trọn bộ các mã đề: ' + err);
    } finally {
      setIsExportingAllWord(false);
    }
  };

  const handleSaveDiagram = (newSvg: string, newCaption: string, newImageUrl?: string) => {
    if (!editingDiagram || !generatedExams[activeExamIndex]) return;
    const hasWebUrl = !!newImageUrl && newImageUrl.trim().length > 5;
    const hasSvg = !hasWebUrl && !!newSvg && newSvg.trim().length > 25 && newSvg.includes('<svg');
    const isImagePresent = hasWebUrl || hasSvg;

    setGeneratedExams((prev) => {
      const next = [...prev];
      const exam = { ...next[activeExamIndex] };
      if (editingDiagram.partKey === 'part1' && exam.part1) {
        const questions = [...exam.part1.questions];
        questions[editingDiagram.questionIndex] = {
          ...questions[editingDiagram.questionIndex],
          hasImage: isImagePresent,
          imageSvg: hasSvg ? newSvg : '',
          imageUrl: hasWebUrl ? newImageUrl!.trim() : '',
          imageDescription: isImagePresent ? newCaption : '',
        };
        exam.part1 = { ...exam.part1, questions };
      } else if (editingDiagram.partKey === 'part2' && exam.part2) {
        const questions = [...exam.part2.questions];
        questions[editingDiagram.questionIndex] = {
          ...questions[editingDiagram.questionIndex],
          hasImage: isImagePresent,
          imageSvg: hasSvg ? newSvg : '',
          imageUrl: hasWebUrl ? newImageUrl!.trim() : '',
          imageDescription: isImagePresent ? newCaption : '',
        };
        exam.part2 = { ...exam.part2, questions };
      } else if (editingDiagram.partKey === 'part3' && exam.part3) {
        const questions = [...exam.part3.questions];
        questions[editingDiagram.questionIndex] = {
          ...questions[editingDiagram.questionIndex],
          hasImage: isImagePresent,
          imageSvg: hasSvg ? newSvg : '',
          imageUrl: hasWebUrl ? newImageUrl!.trim() : '',
          imageDescription: isImagePresent ? newCaption : '',
        };
        exam.part3 = { ...exam.part3, questions };
      } else if (editingDiagram.partKey === 'part4-answer' && exam.part4) {
        const questions = [...exam.part4.questions];
        questions[editingDiagram.questionIndex] = {
          ...questions[editingDiagram.questionIndex],
          answerImageSvg: hasSvg ? newSvg : '',
          answerImageUrl: hasWebUrl ? newImageUrl!.trim() : '',
          answerImageDescription: isImagePresent ? newCaption : '',
        };
        exam.part4 = { ...exam.part4, questions };
      } else if (editingDiagram.partKey === 'part4' && exam.part4) {
        const questions = [...exam.part4.questions];
        questions[editingDiagram.questionIndex] = {
          ...questions[editingDiagram.questionIndex],
          hasImage: isImagePresent,
          imageSvg: hasSvg ? newSvg : '',
          imageUrl: hasWebUrl ? newImageUrl!.trim() : '',
          imageDescription: isImagePresent ? newCaption : '',
        };
        exam.part4 = { ...exam.part4, questions };
      }
      next[activeExamIndex] = exam;
      return next;
    });
  };

  const handleCopyText = () => {
    const el = document.getElementById('uploaded-matrix-exam-paper-container');
    if (el) {
      navigator.clipboard.writeText(el.innerText);
      setCopiedSuccess(true);
      setTimeout(() => setCopiedSuccess(false), 2000);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Intro Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-violet-900 via-indigo-900 to-blue-900 text-white shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="p-2 rounded-xl bg-white/10 text-amber-300">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight uppercase">
              Tạo Đề Kiểm Tra Từ File Ma Trận, Đặc Tả &amp; Tài Liệu Tham Khảo
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-400 text-slate-950">
              Khớp 100% Ma trận
            </span>
          </div>
          <p className="text-xs text-indigo-100 max-w-3xl leading-relaxed">
            Tải lên <strong>File Ma trận</strong> (.xlsx, .docx, .pdf), <strong>File Bản đặc tả</strong> và các <strong>Tài liệu / Đề tham khảo</strong> (.pdf, .docx). AI sẽ phân tích cấu trúc từng ô ma trận, cho phép thầy/cô kiểm tra lại và biên soạn đề kiểm tra bám sát tuyệt đối số câu, mức độ nhận thức và thang điểm.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/25 transition-colors cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-amber-300" />
            <span>Dùng thử dữ liệu mẫu</span>
          </button>
          <button
            type="button"
            onClick={handleClearAllInputs}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-rose-500/80 text-white border border-white/20 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* BƯỚC 1: TẢI LÊN TÀI LIỆU ĐẦU VÀO */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-5 print:hidden">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-violet-600 text-white font-extrabold text-xs flex items-center justify-center">
              1
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 uppercase">
                Tải lên File Ma trận, Bản đặc tả &amp; Tài liệu tham khảo
              </h3>
              <p className="text-xs text-slate-500">
                Hỗ trợ định dạng Word (.docx), Excel (.xlsx, .xls), PDF (.pdf) và văn bản (.txt)
              </p>
            </div>
          </div>
          {isReadingFiles && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 bg-violet-50 px-3 py-1 rounded-full">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              Đang đọc file...
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* 1A. File Ma trận */}
          <div className="rounded-xl border-2 border-dashed border-violet-300 bg-violet-50/40 p-4 flex flex-col justify-between space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase text-violet-900 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-violet-600" />
                  1. File Ma trận
                </span>
                <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold uppercase">
                  Bắt buộc
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Chứa bảng ma trận các chủ đề, số câu theo mức độ (NB, TH, VD, VDC) và điểm số.
              </p>

              <input
                ref={matrixInputRef}
                type="file"
                accept=".docx,.xlsx,.xls,.pdf,.txt,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadSingleDoc(f, 'matrix');
                  e.target.value = '';
                }}
              />

              {matrixFile ? (
                <div className="p-2.5 bg-white rounded-lg border border-violet-200 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">{matrixFile.fileName}</div>
                    <div className="text-[11px] text-emerald-700 font-medium">
                      {matrixFile.fileType.toUpperCase()} • {formatFileSize(matrixFile.fileSize)} • Đã nạp
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMatrixFile(null);
                      setMatrixText('');
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                    title="Xóa file ma trận"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => matrixInputRef.current?.click()}
                  className="w-full py-4 px-3 rounded-lg bg-white hover:bg-violet-50 border border-violet-200 text-violet-800 flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Upload className="w-5 h-5 text-violet-600" />
                  <span className="text-xs font-bold">Chọn File Ma trận (.xlsx, .docx, .pdf)</span>
                </button>
              )}
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowMatrixTextArea((v) => !v)}
                className="text-[11px] font-semibold text-violet-700 hover:underline flex items-center gap-1 cursor-pointer"
              >
                {showMatrixTextArea ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                <span>{showMatrixTextArea ? 'Ẩn ô dán / xem nội dung Ma trận' : 'Hoặc dán / xem nội dung Ma trận'}</span>
              </button>
              {showMatrixTextArea && (
                <textarea
                  value={matrixText}
                  onChange={(e) => setMatrixText(e.target.value)}
                  rows={5}
                  placeholder="Dán nội dung bảng ma trận vào đây (nếu không tải file)..."
                  className="mt-2 w-full rounded-lg border border-violet-200 bg-white p-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-violet-400"
                />
              )}
            </div>
          </div>

          {/* 1B. File Bản đặc tả */}
          <div className="rounded-xl border-2 border-dashed border-blue-300 bg-blue-50/40 p-4 flex flex-col justify-between space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase text-blue-900 flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-blue-600" />
                  2. File Bản đặc tả
                </span>
                <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px] font-bold uppercase">
                  Khuyến nghị
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Chứa Yêu cầu cần đạt (YCCĐ) chi tiết của từng chủ đề/mức độ. (Nếu chung file Ma trận có thể bỏ trống).
              </p>

              <input
                ref={specInputRef}
                type="file"
                accept=".docx,.xlsx,.xls,.pdf,.txt,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadSingleDoc(f, 'spec');
                  e.target.value = '';
                }}
              />

              {specFile ? (
                <div className="p-2.5 bg-white rounded-lg border border-blue-200 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">{specFile.fileName}</div>
                    <div className="text-[11px] text-emerald-700 font-medium">
                      {specFile.fileType.toUpperCase()} • {formatFileSize(specFile.fileSize)} • Đã nạp
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSpecFile(null);
                      setSpecText('');
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                    title="Xóa file bản đặc tả"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => specInputRef.current?.click()}
                  className="w-full py-4 px-3 rounded-lg bg-white hover:bg-blue-50 border border-blue-200 text-blue-800 flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Upload className="w-5 h-5 text-blue-600" />
                  <span className="text-xs font-bold">Chọn File Đặc tả (.docx, .xlsx, .pdf)</span>
                </button>
              )}
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowSpecTextArea((v) => !v)}
                className="text-[11px] font-semibold text-blue-700 hover:underline flex items-center gap-1 cursor-pointer"
              >
                {showSpecTextArea ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                <span>{showSpecTextArea ? 'Ẩn ô dán / xem Bản đặc tả' : 'Hoặc dán / xem Bản đặc tả'}</span>
              </button>
              {showSpecTextArea && (
                <textarea
                  value={specText}
                  onChange={(e) => setSpecText(e.target.value)}
                  rows={5}
                  placeholder="Dán nội dung bản đặc tả vào đây..."
                  className="mt-2 w-full rounded-lg border border-blue-200 bg-white p-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
              )}
            </div>
          </div>

          {/* 1C. Tài liệu tham khảo (Đề tham khảo, PDF...) */}
          <div className="rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 p-4 flex flex-col justify-between space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase text-emerald-900 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-emerald-600" />
                  3. Tài liệu tham khảo (Đề mẫu, PDF)
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold uppercase">
                  Nhiều file
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Tải 1 hoặc nhiều file Đề tham khảo, PDF sách giáo khoa, đề cương ôn tập để AI tham chiếu ngữ liệu &amp; phong cách.
              </p>

              <input
                ref={refInputRef}
                type="file"
                multiple
                accept=".pdf,.docx,.xlsx,.xls,.txt,.csv"
                className="hidden"
                onChange={(e) => {
                  handleUploadReferenceDocs(e.target.files);
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                onClick={() => refInputRef.current?.click()}
                className="w-full py-3 px-3 rounded-lg bg-white hover:bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4 text-emerald-600" />
                <span className="text-xs font-bold">Thêm Đề tham khảo / PDF lớn (.pdf tới 300MB, .docx...)</span>
              </button>

              <div className="flex items-center gap-1.5 bg-white p-1.5 rounded-lg border border-emerald-200">
                <Link2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 ml-1" />
                <input
                  type="url"
                  value={refLinkUrl}
                  onChange={(e) => setRefLinkUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddReferenceLink();
                    }
                  }}
                  placeholder="Hoặc gắn link tài liệu / SGK (https://...)"
                  className="flex-1 min-w-0 text-[11px] px-1.5 py-0.5 text-slate-800 focus:outline-hidden"
                />
                <button
                  type="button"
                  disabled={isFetchingRefLink || !refLinkUrl.trim()}
                  onClick={handleAddReferenceLink}
                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isFetchingRefLink ? 'Đang đọc...' : '+ Gắn link'}
                </button>
              </div>

              {referenceFiles.length > 0 && (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {referenceFiles.map((rf) => (
                    <div
                      key={rf.id}
                      className="p-2 bg-white rounded-lg border border-emerald-200 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 truncate">{rf.fileName}</div>
                        <div className="text-[10px] text-emerald-700">
                          {rf.fileType.toUpperCase()} • {formatFileSize(rf.fileSize)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setReferenceFiles((prev) => prev.filter((item) => item.id !== rf.id))
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                        title="Xóa tài liệu này"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <textarea
                value={referenceText}
                onChange={(e) => setReferenceText(e.target.value)}
                rows={3}
                placeholder="Ghi chú / dán thêm câu hỏi hoặc ngữ liệu tham khảo (tùy chọn)..."
                className="w-full rounded-lg border border-emerald-200 bg-white p-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>
          </div>
        </div>

        {/* Xem nguyên bản Bảng Ma trận người dùng đưa vào (Giữ nguyên 100%) */}
        {(matrixFile || matrixText.trim().length > 0) && (
          <div className="rounded-xl border border-violet-200 bg-violet-50/30 overflow-hidden">
            <div className="px-4 py-2.5 bg-violet-100/70 border-b border-violet-200 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 text-xs font-extrabold text-violet-950">
                <ShieldCheck className="w-4 h-4 text-violet-700" />
                <span>
                  NGUYÊN BẢN MA TRẬN NGƯỜI DÙNG ĐƯA VÀO
                  {matrixFile ? ` (${matrixFile.fileName})` : ''} — GIỮ NGUYÊN 100%
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowOriginalMatrixPreview((v) => !v)}
                className="text-xs font-semibold text-violet-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                {showOriginalMatrixPreview ? 'Thu gọn bản gốc' : 'Xem lại bản gốc'}
                {showOriginalMatrixPreview ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
            {showOriginalMatrixPreview && (
              <div className="p-3 bg-white max-h-72 overflow-auto space-y-3 text-xs">
                {matrixFile?.previewTables && matrixFile.previewTables.length > 0 ? (
                  matrixFile.previewTables.map((table, tIdx) => (
                    <div key={tIdx} className="overflow-x-auto border border-slate-300 rounded-lg">
                      <table className="w-full text-[11px] border-collapse">
                        <tbody>
                          {table.map((row, rIdx) => (
                            <tr
                              key={rIdx}
                              className={rIdx < 2 ? 'bg-slate-100 font-bold text-slate-900' : 'hover:bg-slate-50'}
                            >
                              {row.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  className="border border-slate-300 px-2 py-1 text-slate-800 align-top"
                                >
                                  {cell || '\u00A0'}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))
                ) : matrixFile?.fileType === 'pdf' && !matrixText ? (
                  <div className="p-3 rounded-lg bg-violet-50 border border-violet-200 text-violet-900 text-xs">
                    Đã nạp nguyên bản file PDF <strong>{matrixFile.fileName}</strong> ({formatFileSize(matrixFile.fileSize)}). AI sẽ đọc trực tiếp toàn bộ bảng ma trận trong file PDF này mà không thay đổi hay tạo lại.
                  </div>
                ) : (
                  <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 leading-relaxed">
                    {matrixText}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* BƯỚC 2: CẤU HÌNH THÔNG TIN BÀI KIỂM TRA */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4 print:hidden">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <span className="w-7 h-7 rounded-lg bg-blue-600 text-white font-extrabold text-xs flex items-center justify-center">
            2
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 uppercase flex items-center gap-2">
              <span>Cấu hình thông tin bài kiểm tra</span>
              <Settings className="w-4 h-4 text-slate-400" />
            </h3>
            <p className="text-xs text-slate-500">
              Thông tin hành chính in trên đầu đề thi và tùy chọn biên soạn đề từ tài liệu tham khảo
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Sở / Phòng GD&amp;ĐT (UBND)</label>
            <input
              type="text"
              value={config.departmentName}
              onChange={(e) => setConfig({ ...config, departmentName: e.target.value })}
              placeholder="ỦY BAN NHÂN DÂN PHƯỜNG BÁCH QUANG"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-400 focus:outline-none font-medium"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Tên Trường</label>
            <input
              type="text"
              value={config.schoolName}
              onChange={(e) => setConfig({ ...config, schoolName: e.target.value })}
              placeholder="TRƯỜNG TH & THCS BÁCH QUANG"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-400 focus:outline-none font-medium"
            />
          </div>

          <div className="sm:col-span-2">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="font-bold text-slate-700">Tên kì kiểm tra</label>
              <select
                value={COMMON_EXAM_TITLES.includes(config.examTitle) ? config.examTitle : ''}
                onChange={(e) => e.target.value && setConfig({ ...config, examTitle: e.target.value })}
                className="text-[11px] text-blue-700 bg-blue-50 border border-blue-200 rounded px-2 py-0.5 font-bold cursor-pointer hover:bg-blue-100 max-w-[230px]"
                title="Chọn nhanh tên kì kiểm tra"
              >
                <option value="">-- Chọn nhanh kì kiểm tra --</option>
                {COMMON_EXAM_TITLES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              list="matrix-upload-exam-titles"
              value={config.examTitle}
              onChange={(e) => setConfig({ ...config, examTitle: e.target.value })}
              placeholder="Nhập hoặc chọn nhanh tên kì kiểm tra"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-400 focus:outline-none font-medium"
            />
            <datalist id="matrix-upload-exam-titles">
              {COMMON_EXAM_TITLES.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
            <div className="flex flex-wrap gap-1 mt-1.5">
              {COMMON_EXAM_TITLES.slice(0, 4).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setConfig({ ...config, examTitle: t })}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                    config.examTitle === t
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="font-bold text-slate-700">Môn học</label>
              <select
                value={COMMON_SUBJECTS.includes(config.subject) ? config.subject : ''}
                onChange={(e) => e.target.value && setConfig({ ...config, subject: e.target.value })}
                className="text-[11px] text-blue-700 bg-blue-50 border border-blue-200 rounded px-1.5 py-0.5 font-bold cursor-pointer hover:bg-blue-100 max-w-[155px]"
                title="Chọn nhanh môn học"
              >
                <option value="">-- Chọn nhanh --</option>
                {COMMON_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              list="matrix-upload-subjects"
              value={config.subject}
              onChange={(e) => setConfig({ ...config, subject: e.target.value })}
              placeholder="Nhập hoặc chọn nhanh môn học"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-400 focus:outline-none font-medium"
            />
            <datalist id="matrix-upload-subjects">
              {COMMON_SUBJECTS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Năm học</label>
            <input
              type="text"
              list="matrix-upload-years"
              value={config.academicYear}
              onChange={(e) => setConfig({ ...config, academicYear: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-400 focus:outline-none"
            />
            <datalist id="matrix-upload-years">
              {COMMON_ACADEMIC_YEARS.map((y) => (
                <option key={y} value={y} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Khối lớp</label>
            <select
              value={config.grade}
              onChange={(e) => setConfig({ ...config, grade: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:ring-2 focus:ring-blue-400 focus:outline-none"
            >
              {['1', '2', '3', '4', '5', ...COMMON_GRADES].map((g) => (
                <option key={g} value={g}>
                  Lớp {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Thời gian làm bài (phút)</label>
            <div className="flex gap-1.5">
              <input
                type="number"
                min={5}
                max={240}
                value={config.durationMinutes}
                onChange={(e) =>
                  setConfig({ ...config, durationMinutes: Math.max(5, Number(e.target.value) || 45) })
                }
                className="w-24 px-2.5 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-400 focus:outline-none"
              />
              <div className="flex items-center gap-1 flex-wrap">
                {COMMON_DURATIONS.slice(0, 4).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setConfig({ ...config, durationMinutes: d })}
                    className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                      config.durationMinutes === d
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {d}'
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Tổng thang điểm</label>
            <input
              type="number"
              step="0.5"
              min={1}
              max={100}
              value={config.totalScore}
              onChange={(e) =>
                setConfig({ ...config, totalScore: Math.max(1, Number(e.target.value) || 10) })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-400 focus:outline-none font-bold text-blue-900"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Số lượng mã đề cần tạo</label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    const defaultCodes = Array.from({ length: n }, (_, i) => `${101 + i}`).join(', ');
                    setConfig({ ...config, numberOfExams: n, examCodes: defaultCodes });
                  }}
                  className={`flex-1 py-2 rounded-lg font-bold border transition-colors cursor-pointer ${
                    config.numberOfExams === n
                      ? 'bg-violet-600 text-white border-violet-600 shadow-2xs'
                      : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {n} đề
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Mã đề (cách nhau dấu phẩy)</label>
            <input
              type="text"
              value={config.examCodes}
              onChange={(e) => setConfig({ ...config, examCodes: e.target.value })}
              placeholder="101, 102"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-400 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Cách sử dụng Tài liệu tham khảo</label>
            <select
              value={config.referenceUsageMode}
              onChange={(e) =>
                setConfig({
                  ...config,
                  referenceUsageMode: e.target.value as MatrixExamGenerationConfig['referenceUsageMode'],
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:ring-2 focus:ring-blue-400 focus:outline-none"
            >
              <option value="strict_style_new_questions">
                Học phong cách &amp; độ khó từ tài liệu tham khảo — Viết câu hỏi MỚI 100% bám Ma trận
              </option>
              <option value="adapt_reference">
                Biến đổi tương đương (thay số liệu/ngữ cảnh) từ Đề tham khảo — Khớp 100% Ma trận
              </option>
              <option value="extract_and_supplement">
                Tận dụng ngữ liệu/câu hỏi phù hợp trong tài liệu tham khảo + Bổ sung cho đủ Ma trận
              </option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1 text-xs">
          <div className="flex flex-wrap items-center gap-4 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.generateDiagrams}
                onChange={(e) => setConfig({ ...config, generateDiagrams: e.target.checked })}
                className="w-4 h-4 accent-violet-600 rounded"
              />
              <span>Tự động vẽ hình/đồ thị SVG minh họa khi câu hỏi yêu cầu</span>
            </label>
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.includeAnswerKey}
                onChange={(e) => setConfig({ ...config, includeAnswerKey: e.target.checked })}
                className="w-4 h-4 accent-violet-600 rounded"
              />
              <span>Kèm đáp án &amp; hướng dẫn chấm chi tiết từng bước</span>
            </label>
          </div>

          <div>
            <input
              type="text"
              value={config.customInstructions}
              onChange={(e) => setConfig({ ...config, customInstructions: e.target.value })}
              placeholder="Yêu cầu bổ sung cho AI (VD: Ưu tiên câu hỏi gắn với thực tiễn, bộ sách Kết nối tri thức...)"
              className="w-full h-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Action: Analyze */}
        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            Bước 1: AI bóc tách bảng Ma trận để thầy/cô kiểm tra số câu &amp; điểm trước khi sinh đề.
          </div>
          <button
            type="button"
            disabled={isAnalyzing || isReadingFiles}
            onClick={handleAnalyzeMatrix}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 disabled:opacity-50 shadow-md transition-all cursor-pointer"
          >
            {isAnalyzing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Đang phân tích Ma trận...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>{analysis ? 'Phân tích lại Ma trận & Tài liệu' : '1. Phân tích Ma trận & Tài liệu bằng AI'}</span>
              </>
            )}
          </button>
        </div>

        {isAnalyzing && analyzeStatus && (
          <div className="p-3 rounded-xl bg-violet-50 border border-violet-200 text-xs text-violet-900 flex items-center gap-2.5">
            <RefreshCw className="w-4 h-4 animate-spin text-violet-600 shrink-0" />
            <span>{analyzeStatus}</span>
          </div>
        )}

        {analyzeError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{analyzeError}</span>
            </div>
            <button
              type="button"
              onClick={() => setAnalyzeError(null)}
              className="p-1 hover:bg-rose-100 rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* BƯỚC 3: KIỂM TRA & KHÓA MA TRẬN ĐÃ BÓC TÁCH */}
      {analysis && (
        <section className="bg-white rounded-2xl border-2 border-violet-200 shadow-xs overflow-hidden print:hidden">
          <div className="p-4 sm:p-5 bg-gradient-to-r from-violet-50 to-indigo-50 border-b border-violet-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white font-extrabold text-xs flex items-center justify-center">
                  3
                </span>
                <h3 className="text-sm font-extrabold text-slate-900 uppercase">
                  Cấu trúc đọc nguyên bản từ Ma trận người dùng (Giữ nguyên 100% — Không tạo lại)
                </h3>
                <button
                  type="button"
                  onClick={() => setIsRowsExpanded((v) => !v)}
                  className="text-xs font-semibold text-violet-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  {isRowsExpanded ? 'Thu gọn bảng' : 'Mở rộng bảng'}
                  {isRowsExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsMatrixEditingUnlocked((v) => !v)}
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border cursor-pointer ${
                    isMatrixEditingUnlocked
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {isMatrixEditingUnlocked ? 'Đang mở khóa sửa (bấm để khóa lại)' : 'Khóa nguyên bản (sửa nếu đọc nhầm)'}
                </button>
              </div>
              <p className="text-xs text-slate-700">{analysis.summary}</p>
              {analysis.referenceSummary && (
                <p className="text-xs text-emerald-800 bg-emerald-100/70 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                  <strong>Phân tích tài liệu tham khảo:</strong> {analysis.referenceSummary}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                <span className="px-2.5 py-1 rounded-lg bg-violet-100 text-violet-950 font-extrabold border border-violet-300">
                  {analysis.matrixFormat === 'cv7991'
                    ? 'Cấu trúc gốc: CV 7991'
                    : analysis.matrixFormat === 'traditional_mc_essay'
                    ? 'Cấu trúc gốc: Trắc nghiệm / Tự luận'
                    : 'Cấu trúc gốc: Tự thiết kế (giữ nguyên)'}
                  {analysis.detectedLevelScheme ? ` (${analysis.detectedLevelScheme})` : ''}
                </span>
                {(() => {
                  const labels: Array<{ show: boolean; label: string; countText: string; cls: string }> = [];
                  if (analysis.scoreStructure.mcTotalQuestions > 0) {
                    labels.push({
                      show: true,
                      label: analysis.detectedPartTitles?.part1Title || 'Trắc nghiệm 4 lựa chọn',
                      countText: `${analysis.scoreStructure.mcTotalQuestions} câu (${analysis.scoreStructure.mcTotalScore}đ)`,
                      cls: 'bg-blue-100 text-blue-900 border-blue-200',
                    });
                  }
                  if (analysis.scoreStructure.tfTotalQuestions > 0) {
                    labels.push({
                      show: true,
                      label: analysis.detectedPartTitles?.part2Title || 'Đúng - Sai',
                      countText: `${analysis.scoreStructure.tfTotalQuestions} câu (${analysis.scoreStructure.tfTotalScore}đ)`,
                      cls: 'bg-indigo-100 text-indigo-900 border-indigo-200',
                    });
                  }
                  if (analysis.scoreStructure.saTotalQuestions > 0) {
                    labels.push({
                      show: true,
                      label: analysis.detectedPartTitles?.part3Title || 'Trả lời ngắn',
                      countText: `${analysis.scoreStructure.saTotalQuestions} câu (${analysis.scoreStructure.saTotalScore}đ)`,
                      cls: 'bg-purple-100 text-purple-900 border-purple-200',
                    });
                  }
                  if (analysis.scoreStructure.esTotalQuestions > 0) {
                    labels.push({
                      show: true,
                      label: analysis.detectedPartTitles?.part4Title || 'Tự luận',
                      countText: `${analysis.scoreStructure.esTotalQuestions} câu (${analysis.scoreStructure.esTotalScore}đ)`,
                      cls: 'bg-emerald-100 text-emerald-900 border-emerald-200',
                    });
                  }
                  return labels.map((item, idx) => (
                    <span key={idx} className={`px-2.5 py-1 rounded-lg font-bold border ${item.cls}`}>
                      {labels.length > 1 ? `Phần ${idx + 1} (${item.label})` : item.label}: {item.countText}
                    </span>
                  ));
                })()}
                <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-extrabold">
                  Tổng: {analysis.scoreStructure.totalScore} điểm
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={isGenerating}
              onClick={handleGenerateExam}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-black text-slate-950 bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-500 hover:to-orange-600 disabled:opacity-50 shadow-lg transition-all cursor-pointer shrink-0"
            >
              {isGenerating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Đang tạo đề theo Ma trận...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>2. Tạo Đề Kiểm Tra Theo Ma Trận</span>
                </>
              )}
            </button>
          </div>

          {analysis.warnings && analysis.warnings.length > 0 && (
            <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 space-y-0.5">
              {analysis.warnings.map((w, idx) => (
                <div key={idx} className="flex items-start gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {isRowsExpanded && (
            <div className="p-4 space-y-3">
              {/* Quick point settings */}
              <div className="flex flex-wrap items-center gap-4 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-700 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-violet-600" />
                  Thang điểm đơn vị:
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-slate-600">TN 4 lựa chọn:</span>
                  <input
                    type="number"
                    step="0.05"
                    min={0.1}
                    value={analysis.scoreStructure.pointPerMC}
                    onChange={(e) => {
                      const val = Math.max(0.05, Number(e.target.value) || 0.25);
                      const next = recalculateUploadedMatrixTotals({
                        ...analysis,
                        scoreStructure: { ...analysis.scoreStructure, pointPerMC: val },
                      });
                      setAnalysis(next);
                      setConfig((p) => ({ ...p, totalScore: next.scoreStructure.totalScore }));
                    }}
                    className="w-16 px-2 py-1 rounded border border-slate-300 bg-white font-bold"
                  />
                  <span>đ/câu</span>
                </label>

                <label className="inline-flex items-center gap-1.5">
                  <span className="text-slate-600">Đúng-Sai:</span>
                  <input
                    type="number"
                    step="0.25"
                    min={0.25}
                    value={analysis.scoreStructure.pointPerTF}
                    onChange={(e) => {
                      const val = Math.max(0.25, Number(e.target.value) || 1.0);
                      const next = recalculateUploadedMatrixTotals({
                        ...analysis,
                        scoreStructure: { ...analysis.scoreStructure, pointPerTF: val },
                      });
                      setAnalysis(next);
                      setConfig((p) => ({ ...p, totalScore: next.scoreStructure.totalScore }));
                    }}
                    className="w-16 px-2 py-1 rounded border border-slate-300 bg-white font-bold"
                  />
                  <span>đ/câu</span>
                </label>

                <label className="inline-flex items-center gap-1.5">
                  <span className="text-slate-600">Trả lời ngắn:</span>
                  <input
                    type="number"
                    step="0.05"
                    min={0.1}
                    value={analysis.scoreStructure.pointPerSA}
                    onChange={(e) => {
                      const val = Math.max(0.05, Number(e.target.value) || 0.5);
                      const next = recalculateUploadedMatrixTotals({
                        ...analysis,
                        scoreStructure: { ...analysis.scoreStructure, pointPerSA: val },
                      });
                      setAnalysis(next);
                      setConfig((p) => ({ ...p, totalScore: next.scoreStructure.totalScore }));
                    }}
                    className="w-16 px-2 py-1 rounded border border-slate-300 bg-white font-bold"
                  />
                  <span>đ/câu</span>
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={analysis.scoreStructure.tfCountsAsSubItems !== false}
                    onChange={(e) => {
                      const next = recalculateUploadedMatrixTotals({
                        ...analysis,
                        scoreStructure: {
                          ...analysis.scoreStructure,
                          tfCountsAsSubItems: e.target.checked,
                        },
                      });
                      setAnalysis(next);
                      setConfig((p) => ({ ...p, totalScore: next.scoreStructure.totalScore }));
                    }}
                    className="accent-violet-600"
                  />
                  <span className="text-slate-700 font-medium">Cột Đúng-Sai tính theo số ý (4 ý = 1 câu)</span>
                </label>
              </div>

              {/* Editable Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 border-b border-slate-300">
                      <th rowSpan={2} className="p-2 border-r border-slate-300 text-left min-w-[140px]">Chủ đề</th>
                      <th rowSpan={2} className="p-2 border-r border-slate-300 text-left min-w-[170px]">Nội dung / Yêu cầu cần đạt</th>
                      <th colSpan={4} className="p-1.5 border-r border-slate-300 text-center bg-blue-50 text-blue-900">
                        TN Nhiều lựa chọn
                      </th>
                      <th colSpan={4} className="p-1.5 border-r border-slate-300 text-center bg-indigo-50 text-indigo-900">
                        Đúng - Sai
                      </th>
                      <th colSpan={4} className="p-1.5 border-r border-slate-300 text-center bg-purple-50 text-purple-900">
                        Trả lời ngắn
                      </th>
                      <th colSpan={5} className="p-1.5 border-r border-slate-300 text-center bg-emerald-50 text-emerald-900">
                        Tự luận
                      </th>
                      {isMatrixEditingUnlocked && <th rowSpan={2} className="p-1.5 text-center w-10">Xóa</th>}
                    </tr>
                    <tr className="bg-slate-50 text-slate-700 border-b border-slate-300 text-center">
                      {['mc', 'tf', 'sa'].map((k) => (
                        <React.Fragment key={k}>
                          <th className="p-1 border-r border-slate-200 w-9">NB</th>
                          <th className="p-1 border-r border-slate-200 w-9">TH</th>
                          <th className="p-1 border-r border-slate-200 w-9">VD</th>
                          <th className="p-1 border-r border-slate-300 w-9">VDC</th>
                        </React.Fragment>
                      ))}
                      <th className="p-1 border-r border-slate-200 w-9">NB</th>
                      <th className="p-1 border-r border-slate-200 w-9">TH</th>
                      <th className="p-1 border-r border-slate-200 w-9">VD</th>
                      <th className="p-1 border-r border-slate-200 w-9">VDC</th>
                      <th className="p-1 border-r border-slate-300 w-12">Điểm</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {analysis.rows.map((row, idx) => (
                      <tr key={row.id || idx} className="hover:bg-slate-50/70 align-top">
                        <td className="p-1.5 border-r border-slate-200">
                          {isMatrixEditingUnlocked ? (
                            <input
                              type="text"
                              value={row.topicName}
                              onChange={(e) =>
                                updateRowField(idx, (r) => ({ ...r, topicName: e.target.value }))
                              }
                              className="w-full px-1.5 py-1 rounded border border-slate-200 bg-white font-semibold"
                            />
                          ) : (
                            <div className="font-semibold text-slate-800">{row.topicName}</div>
                          )}
                        </td>
                        <td className="p-1.5 border-r border-slate-200 space-y-1">
                          {isMatrixEditingUnlocked ? (
                            <>
                              <input
                                type="text"
                                value={row.unitName}
                                onChange={(e) =>
                                  updateRowField(idx, (r) => ({ ...r, unitName: e.target.value }))
                                }
                                className="w-full px-1.5 py-1 rounded border border-slate-200 bg-white font-bold text-slate-900"
                              />
                              <textarea
                                rows={2}
                                value={`NB: ${row.learningObjectives.recognition}\nTH: ${row.learningObjectives.comprehension}\nVD: ${row.learningObjectives.application}`}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const nbMatch = val.match(/NB:\s*([\s\S]*?)(?=\nTH:|$)/i);
                                  const thMatch = val.match(/TH:\s*([\s\S]*?)(?=\nVD:|$)/i);
                                  const vdMatch = val.match(/VD:\s*([\s\S]*)/i);
                                  updateRowField(idx, (r) => ({
                                    ...r,
                                    learningObjectives: {
                                      ...r.learningObjectives,
                                      recognition: nbMatch ? nbMatch[1].trim() : val,
                                      comprehension: thMatch ? thMatch[1].trim() : r.learningObjectives.comprehension,
                                      application: vdMatch ? vdMatch[1].trim() : r.learningObjectives.application,
                                    },
                                  }));
                                }}
                                className="w-full px-1.5 py-1 rounded border border-slate-200 bg-slate-50 text-[10px] text-slate-600"
                              />
                            </>
                          ) : (
                            <>
                              <div className="font-bold text-slate-900">{row.unitName}</div>
                              <div className="text-[10px] text-slate-600 space-y-0.5">
                                {row.learningObjectives.recognition && <div><strong>NB:</strong> {row.learningObjectives.recognition}</div>}
                                {row.learningObjectives.comprehension && <div><strong>TH:</strong> {row.learningObjectives.comprehension}</div>}
                                {row.learningObjectives.application && <div><strong>VD:</strong> {row.learningObjectives.application}</div>}
                              </div>
                            </>
                          )}
                        </td>
                        {(['mc', 'tf', 'sa'] as const).map((fmt) =>
                          (['rec', 'comp', 'app', 'adv'] as const).map((lvl) => (
                            <td key={`${fmt}_${lvl}`} className="p-1 border-r border-slate-200 text-center">
                              {isMatrixEditingUnlocked ? (
                                <input
                                  type="number"
                                  min={0}
                                  value={row[fmt][lvl] || 0}
                                  onChange={(e) => {
                                    const v = Math.max(0, parseInt(e.target.value, 10) || 0);
                                    updateRowField(idx, (r) => ({
                                      ...r,
                                      [fmt]: { ...r[fmt], [lvl]: v },
                                    }));
                                  }}
                                  className="w-9 text-center py-1 rounded border border-slate-200 bg-white font-semibold"
                                />
                              ) : (
                                <span className={`font-semibold ${(row[fmt][lvl] || 0) > 0 ? 'text-slate-900' : 'text-slate-300'}`}>
                                  {row[fmt][lvl] || 0}
                                </span>
                              )}
                            </td>
                          ))
                        )}
                        {(['rec', 'comp', 'app', 'adv'] as const).map((lvl) => (
                          <td key={`es_${lvl}`} className="p-1 border-r border-slate-200 text-center">
                            {isMatrixEditingUnlocked ? (
                              <input
                                type="number"
                                min={0}
                                value={row.es[lvl] || 0}
                                onChange={(e) => {
                                  const v = Math.max(0, parseInt(e.target.value, 10) || 0);
                                  updateRowField(idx, (r) => ({
                                    ...r,
                                    es: { ...r.es, [lvl]: v },
                                  }));
                                }}
                                className="w-9 text-center py-1 rounded border border-slate-200 bg-white font-semibold"
                              />
                            ) : (
                              <span className={`font-semibold ${(row.es[lvl] || 0) > 0 ? 'text-slate-900' : 'text-slate-300'}`}>
                                {row.es[lvl] || 0}
                              </span>
                            )}
                          </td>
                        ))}
                        <td className="p-1 border-r border-slate-200 text-center">
                          {isMatrixEditingUnlocked ? (
                            <input
                              type="number"
                              step="0.25"
                              min={0}
                              value={row.es.points ?? 0}
                              onChange={(e) => {
                                const v = Math.max(0, Number(e.target.value) || 0);
                                updateRowField(idx, (r) => ({
                                  ...r,
                                  es: { ...r.es, points: v },
                                }));
                              }}
                              className="w-12 text-center py-1 rounded border border-emerald-200 bg-emerald-50/50 font-bold text-emerald-900"
                            />
                          ) : (
                            <span className={`font-bold ${(row.es.points ?? 0) > 0 ? 'text-emerald-800' : 'text-slate-300'}`}>
                              {row.es.points ?? 0}
                            </span>
                          )}
                        </td>
                        {isMatrixEditingUnlocked && (
                          <td className="p-1 text-center">
                            <button
                              type="button"
                              disabled={analysis.rows.length <= 1}
                              onClick={() => handleDeleteRow(idx)}
                              className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                              title="Xóa hàng"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {isMatrixEditingUnlocked ? (
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-violet-700 bg-violet-50 hover:bg-violet-100 border border-violet-200 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm hàng đơn vị kiến thức</span>
                  </button>
                  <span className="text-[11px] text-amber-700 font-medium">
                    Đang bật chế độ chỉnh sửa thủ công (chỉ dùng nếu file scan/PDF bị đọc nhầm).
                  </span>
                </div>
              ) : (
                <div className="text-[11px] text-emerald-800 font-medium flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>
                    Bảng ma trận được giữ nguyên bản từ tài liệu bạn tải lên. AI sẽ tạo đề trực tiếp dựa trên đúng các hàng và số câu này.
                  </span>
                </div>
              )}
            </div>
          )}

          {isGenerating && (
            <div className="p-6 text-center bg-amber-50/70 border-t border-amber-200 animate-pulse">
              <div className="w-10 h-10 mx-auto mb-2.5 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center">
                <Sparkles className="w-5 h-5 animate-spin" />
              </div>
              <h4 className="text-sm font-bold text-slate-900">{genStatus}</h4>
              <p className="text-xs text-slate-600 mt-1">
                Đang đối chiếu từng câu hỏi với {analysis.rows.length} đơn vị kiến thức trong Ma trận...
              </p>
            </div>
          )}

          {genError && (
            <div className="p-4 bg-rose-50 border-t border-rose-200 text-xs text-rose-900 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{genError}</span>
              </div>
              <button
                type="button"
                onClick={handleGenerateExam}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg cursor-pointer shrink-0"
              >
                Thử lại
              </button>
            </div>
          )}
        </section>
      )}

      {/* BƯỚC 4: KẾT QUẢ ĐỀ THI & ĐỐI SOÁT ĐỘ KHỚP MA TRẬN */}
      {currentExam && (
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Matrix Compliance Bar */}
          {complianceReport && (
            <div className="p-4 bg-emerald-50 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-3 print:hidden">
              <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-950">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {complianceReport.isExactMatch
                    ? 'KIỂM ĐỊNH ĐỘ KHỚP MA TRẬN: KHỚP TUYỆT ĐỐI 100%'
                    : 'KIỂM ĐỊNH ĐỘ KHỚP MA TRẬN'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {complianceReport.items.map((it) => (
                  <span
                    key={it.label}
                    className={`px-2.5 py-1 rounded-lg font-bold border ${
                      it.matched
                        ? 'bg-white text-emerald-800 border-emerald-300'
                        : 'bg-amber-50 text-amber-800 border-amber-300'
                    }`}
                  >
                    {it.label}: Đề {it.actual} / Ma trận {it.expected} {it.matched ? '✓' : ''}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Toolbar */}
          <div className="p-3 sm:p-4 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold text-slate-700 mr-1">Mã đề:</span>
              {generatedExams.map((ex, idx) => (
                <button
                  key={ex.examCode || idx}
                  type="button"
                  onClick={() => setActiveExamIndex(idx)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeExamIndex === idx
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-300'
                  }`}
                >
                  Mã {ex.examCode}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-300 text-xs font-semibold">
              {(['both', 'exam', 'answers'] as const).map((vm) => (
                <button
                  key={vm}
                  type="button"
                  onClick={() => setViewMode(vm)}
                  className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                    viewMode === vm ? 'bg-slate-900 text-white font-bold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {vm === 'both' ? 'Cả đề & Đáp án' : vm === 'exam' ? 'Chỉ xem Đề thi' : 'Chỉ xem Đáp án'}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isExportingWord}
                onClick={handleExportSingleWord}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold rounded-lg shadow-2xs cursor-pointer"
              >
                {isExportingWord ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span>Tải Word (Mã {currentExam.examCode})</span>
              </button>

              {generatedExams.length > 1 && (
                <button
                  type="button"
                  disabled={isExportingAllWord}
                  onClick={handleExportAllWord}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-bold rounded-lg shadow-2xs cursor-pointer"
                >
                  {isExportingAllWord ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                  <span>Tải trọn bộ {generatedExams.length} mã đề (.docx)</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyText}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold rounded-lg cursor-pointer"
              >
                {copiedSuccess ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSuccess ? 'Đã chép' : 'Sao chép'}</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>In / PDF</span>
              </button>
            </div>
          </div>

          {/* Printable Exam Document */}
          <div
            id="uploaded-matrix-exam-paper-container"
            style={{ fontFamily: "'Times New Roman', 'Tinos', 'Noto Serif', Times, serif", fontSize: '14pt', lineHeight: '1.6' }}
            className="font-times p-6 sm:p-10 bg-white text-slate-900 max-w-4xl mx-auto space-y-7 leading-relaxed"
          >
            {(viewMode === 'both' || viewMode === 'exam') && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4 pb-4 border-b border-slate-300 text-center">
                  <div>
                    <div className="text-[13pt] uppercase text-slate-700">{config.departmentName}</div>
                    <div className="text-[14pt] font-bold uppercase text-slate-900 mt-0.5">{config.schoolName}</div>
                    <div className="text-[12pt] text-slate-400 mt-0.5">---------------------</div>
                  </div>
                  <div>
                    <div className="text-[14pt] font-black uppercase text-slate-900">{config.examTitle}</div>
                    <div className="text-[14pt] font-bold text-slate-800 mt-0.5">
                      Môn: {config.subject} - Lớp {config.grade}
                    </div>
                    <div className="text-[13pt] italic text-slate-600 mt-0.5">
                      Năm học {config.academicYear} • Thời gian: {config.durationMinutes} phút
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-4 border-2 border-slate-400 rounded-lg p-3.5 text-[14pt] bg-slate-50/60">
                  <div className="col-span-3 space-y-2.5">
                    <div className="flex items-baseline">
                      <span className="font-semibold whitespace-nowrap">Họ và tên thí sinh:</span>
                      <span className="flex-1 mx-2 border-b border-dotted border-slate-400 translate-y-[-4px]" />
                      <span className="font-semibold whitespace-nowrap">Lớp:</span>
                      <span className="w-24 ml-2 border-b border-dotted border-slate-400 translate-y-[-4px]" />
                    </div>
                    <div className="flex items-baseline">
                      <span className="font-semibold whitespace-nowrap">Số báo danh:</span>
                      <span className="flex-1 mx-2 border-b border-dotted border-slate-400 translate-y-[-4px]" />
                      <span className="font-semibold whitespace-nowrap">Phòng thi:</span>
                      <span className="w-24 ml-2 border-b border-dotted border-slate-400 translate-y-[-4px]" />
                    </div>
                  </div>
                  <div className="col-span-1 border-l-2 border-slate-300 pl-3 flex flex-col items-center justify-center">
                    <span className="text-[12pt] font-bold text-slate-600 uppercase">MÃ ĐỀ THI</span>
                    <span className="text-2xl font-black text-blue-900 mt-0.5">{currentExam.examCode}</span>
                  </div>
                </div>

                {/* Part 1: Multiple Choice */}
                {currentExam.part1?.questions && currentExam.part1.questions.length > 0 && (
                  <div className="space-y-3">
                    <div className="bg-slate-100 p-2.5 rounded-md">
                      <h3 className="font-bold text-[14pt] uppercase text-slate-900">
                        {currentExam.part1.title || 'PHẦN I. CÂU TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN'}
                      </h3>
                      <p className="text-[13pt] italic text-slate-600">
                        {currentExam.part1.instructions || 'Mỗi câu hỏi thí sinh chỉ chọn một phương án đúng nhất.'}
                      </p>
                    </div>
                    <div className="space-y-4 pt-1">
                      {currentExam.part1.questions.map((q, qIdx) => {
                        const hasDiag = isQuestionWithDiagram(q, config.subject);
                        return (
                          <div key={q.questionNumber} className="text-[14pt] space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-1.5 flex-1">
                                <span className="font-bold shrink-0">Câu {q.questionNumber}:</span>
                                <span className="font-medium text-slate-900">{q.questionText}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingDiagram({
                                    partKey: 'part1',
                                    questionIndex: qIdx,
                                    questionNumber: q.questionNumber,
                                    questionText: q.questionText,
                                    imageSvg: q.imageSvg || '',
                                    imageUrl: q.imageUrl || '',
                                    imageDescription: q.imageDescription || '',
                                  })
                                }
                                className="shrink-0 flex items-center gap-1 text-[11px] font-sans font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded px-2 py-0.5 cursor-pointer print:hidden"
                              >
                                {hasDiag ? <Sliders className="w-3 h-3" /> : <ImagePlus className="w-3 h-3" />}
                                <span>{hasDiag ? 'Sửa hình' : '+ Hình'}</span>
                              </button>
                            </div>
                            {renderQuestionSvgBox(
                              q.hasImage,
                              q.imageSvg,
                              q.imageDescription,
                              q.questionNumber,
                              q.questionText,
                              config.subject,
                              (svg) =>
                                setEditingDiagram({
                                  partKey: 'part1',
                                  questionIndex: qIdx,
                                  questionNumber: q.questionNumber,
                                  questionText: q.questionText,
                                  imageSvg: svg,
                                  imageUrl: q.imageUrl,
                                  imageDescription: q.imageDescription,
                                }),
                              undefined,
                              hasDiag,
                              q.imageUrl
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 pl-4 text-[14pt]">
                              <div><strong>A.</strong> {q.optionA}</div>
                              <div><strong>B.</strong> {q.optionB}</div>
                              <div><strong>C.</strong> {q.optionC}</div>
                              <div><strong>D.</strong> {q.optionD}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Part 2: True / False */}
                {currentExam.part2?.questions && currentExam.part2.questions.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <div className="bg-slate-100 p-2.5 rounded-md">
                      <h3 className="font-bold text-[14pt] uppercase text-slate-900">
                        {currentExam.part2.title || 'PHẦN II. CÂU TRẮC NGHIỆM ĐÚNG - SAI'}
                      </h3>
                      <p className="text-[13pt] italic text-slate-600">
                        {currentExam.part2.instructions || 'Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn Đúng hoặc Sai.'}
                      </p>
                    </div>
                    <div className="space-y-4 pt-1">
                      {currentExam.part2.questions.map((q, qIdx) => {
                        const hasDiag = isQuestionWithDiagram(q, config.subject);
                        return (
                          <div key={q.questionNumber} className="text-[14pt] space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-1.5 flex-1">
                                <span className="font-bold shrink-0">Câu {q.questionNumber}:</span>
                                <span className="font-medium text-slate-900">{q.contextText}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingDiagram({
                                    partKey: 'part2',
                                    questionIndex: qIdx,
                                    questionNumber: q.questionNumber,
                                    questionText: q.contextText,
                                    imageSvg: q.imageSvg || '',
                                    imageUrl: q.imageUrl || '',
                                    imageDescription: q.imageDescription || '',
                                  })
                                }
                                className="shrink-0 flex items-center gap-1 text-[11px] font-sans font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded px-2 py-0.5 cursor-pointer print:hidden"
                              >
                                {hasDiag ? <Sliders className="w-3 h-3" /> : <ImagePlus className="w-3 h-3" />}
                                <span>{hasDiag ? 'Sửa hình' : '+ Hình'}</span>
                              </button>
                            </div>
                            {renderQuestionSvgBox(
                              q.hasImage,
                              q.imageSvg,
                              q.imageDescription,
                              q.questionNumber,
                              q.contextText,
                              config.subject,
                              (svg) =>
                                setEditingDiagram({
                                  partKey: 'part2',
                                  questionIndex: qIdx,
                                  questionNumber: q.questionNumber,
                                  questionText: q.contextText,
                                  imageSvg: svg,
                                  imageUrl: q.imageUrl,
                                  imageDescription: q.imageDescription,
                                }),
                              q.items,
                              hasDiag,
                              q.imageUrl
                            )}
                            <div className="space-y-1 pl-4">
                              {(q.items || []).map((sub) => (
                                <div key={sub.label} className="flex items-start gap-2">
                                  <span className="font-bold w-6 shrink-0">{sub.label})</span>
                                  <span>{sub.text}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Part 3: Short Answer */}
                {currentExam.part3?.questions && currentExam.part3.questions.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <div className="bg-slate-100 p-2.5 rounded-md">
                      <h3 className="font-bold text-[14pt] uppercase text-slate-900">
                        {currentExam.part3.title || 'PHẦN III. CÂU TRẮC NGHIỆM TRẢ LỜI NGẮN'}
                      </h3>
                      <p className="text-[13pt] italic text-slate-600">
                        {currentExam.part3.instructions || 'Thí sinh điền kết quả vào ô tương ứng.'}
                      </p>
                    </div>
                    <div className="space-y-3 pt-1">
                      {currentExam.part3.questions.map((q, qIdx) => {
                        const hasDiag = isQuestionWithDiagram(q, config.subject);
                        return (
                          <div key={q.questionNumber} className="text-[14pt] space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-1.5 flex-1">
                                <span className="font-bold shrink-0">Câu {q.questionNumber}:</span>
                                <span>{q.questionText}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingDiagram({
                                    partKey: 'part3',
                                    questionIndex: qIdx,
                                    questionNumber: q.questionNumber,
                                    questionText: q.questionText,
                                    imageSvg: q.imageSvg || '',
                                    imageUrl: q.imageUrl || '',
                                    imageDescription: q.imageDescription || '',
                                  })
                                }
                                className="shrink-0 flex items-center gap-1 text-[11px] font-sans font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded px-2 py-0.5 cursor-pointer print:hidden"
                              >
                                {hasDiag ? <Sliders className="w-3 h-3" /> : <ImagePlus className="w-3 h-3" />}
                                <span>{hasDiag ? 'Sửa hình' : '+ Hình'}</span>
                              </button>
                            </div>
                            {renderQuestionSvgBox(
                              q.hasImage,
                              q.imageSvg,
                              q.imageDescription,
                              q.questionNumber,
                              q.questionText,
                              config.subject,
                              (svg) =>
                                setEditingDiagram({
                                  partKey: 'part3',
                                  questionIndex: qIdx,
                                  questionNumber: q.questionNumber,
                                  questionText: q.questionText,
                                  imageSvg: svg,
                                  imageUrl: q.imageUrl,
                                  imageDescription: q.imageDescription,
                                }),
                              undefined,
                              hasDiag,
                              q.imageUrl
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Part 4: Essay */}
                {currentExam.part4?.questions && currentExam.part4.questions.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <div className="bg-slate-100 p-2.5 rounded-md">
                      <h3 className="font-bold text-[14pt] uppercase text-slate-900">
                        {currentExam.part4.title || 'PHẦN IV. TỰ LUẬN'}
                      </h3>
                      <p className="text-[13pt] italic text-slate-600">
                        {currentExam.part4.instructions || 'Thí sinh trình bày chi tiết lời giải vào tờ giấy thi.'}
                      </p>
                    </div>
                    <div className="space-y-4 pt-1">
                      {currentExam.part4.questions.map((q, qIdx) => {
                        const hasDiag = isQuestionWithDiagram(q, config.subject);
                        return (
                          <div key={q.questionNumber} className="text-[14pt] space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-1.5 flex-1">
                                <span className="font-bold shrink-0">
                                  Câu {q.questionNumber} ({String(q.points).replace('.', ',')} điểm):
                                </span>
                                <span>{q.questionText}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingDiagram({
                                    partKey: 'part4',
                                    questionIndex: qIdx,
                                    questionNumber: q.questionNumber,
                                    questionText: q.questionText,
                                    imageSvg: q.imageSvg || '',
                                    imageUrl: q.imageUrl || '',
                                    imageDescription: q.imageDescription || '',
                                  })
                                }
                                className="shrink-0 flex items-center gap-1 text-[11px] font-sans font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded px-2 py-0.5 cursor-pointer print:hidden"
                              >
                                {hasDiag ? <Sliders className="w-3 h-3" /> : <ImagePlus className="w-3 h-3" />}
                                <span>{hasDiag ? 'Sửa hình' : '+ Hình'}</span>
                              </button>
                            </div>
                            {renderQuestionSvgBox(
                              q.hasImage,
                              q.imageSvg,
                              q.imageDescription,
                              q.questionNumber,
                              q.questionText,
                              config.subject,
                              (svg) =>
                                setEditingDiagram({
                                  partKey: 'part4',
                                  questionIndex: qIdx,
                                  questionNumber: q.questionNumber,
                                  questionText: q.questionText,
                                  imageSvg: svg,
                                  imageUrl: q.imageUrl,
                                  imageDescription: q.imageDescription,
                                }),
                              undefined,
                              hasDiag,
                              q.imageUrl
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-6 text-center text-[14pt] text-slate-600 font-bold border-t border-slate-200">
                  -------------------------- HẾT --------------------------
                </div>
              </div>
            )}

            {/* Answer Key & Rubric */}
            {(viewMode === 'both' || viewMode === 'answers') && (
              <div className="pt-8 mt-8 border-t-4 border-slate-900 space-y-6">
                <div className="text-center">
                  <h3 className="text-[16pt] font-black uppercase text-blue-900">
                    ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM CHI TIẾT
                  </h3>
                  <div className="text-[13pt] font-bold text-slate-700 mt-0.5">
                    MÃ ĐỀ THI: {currentExam.examCode} - Môn: {config.subject} Lớp {config.grade}
                  </div>
                </div>

                {currentExam.part1?.questions && currentExam.part1.questions.length > 0 && (
                  <div className="space-y-2.5">
                    <h4 className="font-bold text-[14pt] uppercase text-slate-900 bg-blue-50 px-2.5 py-1.5 rounded border border-blue-200">
                      I. Đáp án Phần I (Trắc nghiệm nhiều lựa chọn)
                    </h4>
                    <table className="w-full text-[13pt] border-collapse border border-black text-center bg-white">
                      <tbody>
                        {Array.from(
                          { length: Math.max(1, Math.ceil(currentExam.part1.questions.length / 10)) },
                          (_, rowIndex) => (
                            <tr key={rowIndex}>
                              {Array.from({ length: 10 }, (_, colIndex) => {
                                const q = currentExam.part1!.questions[rowIndex * 10 + colIndex];
                                return (
                                  <td key={colIndex} className="border border-black py-2.5 px-1 w-[10%]">
                                    {q ? `${q.questionNumber}.${q.correctAnswer}` : '\u00A0'}
                                  </td>
                                );
                              })}
                            </tr>
                          )
                        )}
                      </tbody>
                    </table>
                    <div className="space-y-1 text-[13pt] text-slate-700">
                      {currentExam.part1.questions.map((q) => (
                        <div key={q.questionNumber} className="pl-3 border-l-2 border-blue-400 py-0.5">
                          <strong>Câu {q.questionNumber} ({q.correctAnswer}):</strong>{' '}
                          {q.explanation || 'Theo nội dung bài học trong ma trận.'}
                          {q.topic && <span className="text-slate-500 text-[11pt]"> [{q.topic} - {q.level}]</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {currentExam.part2?.questions && currentExam.part2.questions.length > 0 && (
                  <div className="space-y-2.5">
                    <h4 className="font-bold text-[14pt] uppercase text-slate-900 bg-indigo-50 px-2.5 py-1.5 rounded border border-indigo-200">
                      II. Đáp án Phần II (Trắc nghiệm Đúng - Sai)
                    </h4>
                    <div className="space-y-2.5">
                      {currentExam.part2.questions.map((q) => (
                        <div key={q.questionNumber} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                          <div className="font-bold mb-1">Câu {q.questionNumber}:</div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[13pt]">
                            {(q.items || []).map((sub) => (
                              <div key={sub.label} className="flex items-start gap-1.5">
                                <span className="font-bold">{sub.label})</span>
                                <span
                                  className={`font-bold px-1.5 rounded text-[11pt] ${
                                    sub.isCorrect ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                                  }`}
                                >
                                  {sub.isCorrect ? 'ĐÚNG' : 'SAI'}
                                </span>
                                <span className="text-slate-600 text-[12pt]">{sub.explanation}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {currentExam.part3?.questions && currentExam.part3.questions.length > 0 && (
                  <div className="space-y-2.5">
                    <h4 className="font-bold text-[14pt] uppercase text-slate-900 bg-purple-50 px-2.5 py-1.5 rounded border border-purple-200">
                      III. Đáp án Phần III (Trả lời ngắn)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {currentExam.part3.questions.map((q) => (
                        <div key={q.questionNumber} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-start gap-2">
                          <span className="font-bold">Câu {q.questionNumber}:</span>
                          <div>
                            <span className="font-bold text-purple-900 bg-purple-100 px-2 py-0.5 rounded">
                              {q.correctAnswer}
                            </span>
                            {q.explanation && <p className="text-[12pt] text-slate-600 mt-1">{q.explanation}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {currentExam.part4?.questions && currentExam.part4.questions.length > 0 && (
                  <div className="space-y-3">
                    <h4 className="font-bold text-[14pt] uppercase text-slate-900 bg-emerald-50 px-2.5 py-1.5 rounded border border-emerald-300">
                      IV. Lời giải chi tiết &amp; Hướng dẫn chấm Phần Tự luận
                    </h4>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[13pt] border-collapse border border-slate-400 bg-white">
                        <thead>
                          <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-400">
                            <th className="p-2.5 text-center w-28 border-r border-slate-400">Số câu</th>
                            <th className="p-2.5 text-left border-r border-slate-400">Nội dung</th>
                            <th className="p-2.5 w-24 text-center">Điểm</th>
                          </tr>
                        </thead>
                        <tbody>
                          {currentExam.part4.questions.map((q, qIdx) => {
                            const hasAnsDiag = isAnswerWithDiagram(q, config.subject);
                            const cleanAnsSvg = hasAnsDiag && q.answerImageSvg ? sanitizeAndFixSvg(q.answerImageSvg) : '';
                            const steps =
                              q.guideSteps && q.guideSteps.length > 0
                                ? q.guideSteps
                                : [
                                    {
                                      stepText:
                                        q.detailedSolution || 'Lời giải chi tiết theo các bước chuẩn mực giáo khoa.',
                                      points: q.points,
                                    },
                                  ];
                            const joinedStepsText = steps.map((st) => (st.stepText || '').trim()).join('\n');
                            const showDistinctSolution = Boolean(
                              q.detailedSolution &&
                                q.detailedSolution.trim().length > 0 &&
                                q.guideSteps &&
                                q.guideSteps.length > 0 &&
                                q.detailedSolution.trim() !== joinedStepsText.trim()
                            );

                            return steps.map((st, sIdx) => {
                              const isFirstStep = sIdx === 0;
                              const isLastStep = sIdx === steps.length - 1;
                              return (
                                <tr key={`${q.questionNumber}_${sIdx}`} className="border-b border-slate-300 hover:bg-slate-50/60">
                                  {isFirstStep && (
                                    <td
                                      rowSpan={steps.length}
                                      className="p-2.5 text-center font-bold text-slate-900 bg-slate-50/70 border-r border-slate-400 align-top"
                                    >
                                      <div>Câu {q.questionNumber}</div>
                                      <div className="text-[11pt] font-normal text-slate-600 mt-0.5">
                                        ({String(q.points).replace('.', ',')}đ)
                                      </div>
                                      <div className="mt-2 print:hidden flex justify-center">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setEditingDiagram({
                                              partKey: 'part4-answer',
                                              questionIndex: qIdx,
                                              questionNumber: q.questionNumber,
                                              questionText: `Đáp án Câu ${q.questionNumber}: ${q.questionText}`,
                                              imageSvg: q.answerImageSvg || cleanAnsSvg,
                                              imageUrl: q.answerImageUrl || '',
                                              imageDescription: q.answerImageDescription || '',
                                            })
                                          }
                                          className="text-[11px] font-sans font-semibold text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 rounded px-2 py-0.5 cursor-pointer"
                                        >
                                          {hasAnsDiag ? 'Sửa hình' : '+ Hình ĐA'}
                                        </button>
                                      </div>
                                    </td>
                                  )}
                                  <td className="p-2.5 text-slate-800 leading-relaxed border-r border-slate-400 align-top whitespace-pre-line">
                                    {isFirstStep && showDistinctSolution && (
                                      <div className="mb-2.5 pb-2 border-b border-emerald-200/80 bg-emerald-50/40 p-2 rounded">
                                        <div className="font-bold text-emerald-950 text-[12pt] mb-0.5">
                                          Lời giải chi tiết:
                                        </div>
                                        <div className="text-slate-800 font-serif">{q.detailedSolution}</div>
                                      </div>
                                    )}
                                    <div>{st.stepText}</div>
                                    {isLastStep && (q.answerImageUrl || cleanAnsSvg) && (
                                      <div className="mt-3 p-2.5 bg-white border border-slate-300 rounded-lg flex flex-col items-center">
                                        {q.answerImageUrl ? (
                                          <img
                                            src={q.answerImageUrl}
                                            alt={q.answerImageDescription || ''}
                                            className="max-h-60 max-w-full object-contain rounded"
                                          />
                                        ) : (
                                          <div
                                            className="max-w-md w-full flex justify-center"
                                            dangerouslySetInnerHTML={{ __html: cleanAnsSvg }}
                                          />
                                        )}
                                        {q.answerImageDescription && (
                                          <div className="text-[12pt] italic text-slate-600 mt-1 text-center font-normal">
                                            ({q.answerImageDescription})
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                  <td className="p-2.5 text-center font-bold text-emerald-800 bg-emerald-50/30 align-top">
                                    {String(st.points).replace('.', ',')} đ
                                  </td>
                                </tr>
                              );
                            });
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {editingDiagram && (
        <EditDiagramModal
          isOpen={true}
          onClose={() => setEditingDiagram(null)}
          onSave={handleSaveDiagram}
          questionNumber={editingDiagram.questionNumber}
          initialSvg={editingDiagram.imageSvg}
          initialImageUrl={editingDiagram.imageUrl}
          initialCaption={editingDiagram.imageDescription}
          questionText={editingDiagram.questionText}
          subject={config.subject}
        />
      )}
    </div>
  );
};
