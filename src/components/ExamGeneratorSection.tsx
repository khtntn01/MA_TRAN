import React, { useState, useEffect, Suspense } from 'react';
import { FullExamPlan, GeneratedExamPaper } from '../types';
import {
  Sparkles,
  Download,
  Printer,
  Copy,
  Check,
  FileText,
  AlertCircle,
  HelpCircle,
  CheckCircle2,
  RefreshCw,
  BookOpen,
  Sliders,
  Edit3,
  ImagePlus,
} from 'lucide-react';
import { calculateTotals } from '../utils/calculations';
import { sanitizeAndFixSvg, fixVietnameseText, sanitizeExamObject, generateSvgForQuestion, isQuestionWithDiagram, isAnswerWithDiagram } from '../utils/vietnameseHelper';
import { safeApiCall } from '../utils/apiHelper';

const EditDiagramModal = React.lazy(() =>
  import('./EditDiagramModal').then((m) => ({ default: m.EditDiagramModal }))
);

interface ExamGeneratorSectionProps {
  plan: FullExamPlan;
  onExamGenerated?: (exam: GeneratedExamPaper | null) => void;
}

const renderQuestionSvg = (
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
) => {
  const needsImage =
    forceRender ||
    Boolean(imageUrl && imageUrl.trim().length > 5) ||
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
  const hasWebImg = Boolean(imageUrl && imageUrl.trim().length > 5);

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
          className="absolute top-2 right-2 flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-md text-xs font-sans font-medium transition-all shadow-xs cursor-pointer z-10"
          title="Chỉnh sửa hình ảnh hiện tại của câu này"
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
      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-blue-700 bg-blue-50/80 border border-blue-200 rounded px-2.5 py-1 font-sans">
        <Sparkles className="w-3.5 h-3.5 text-blue-500 shrink-0" />
        <span>Bấm <strong>Chỉnh sửa hình ảnh</strong> để tùy chỉnh, yêu cầu AI vẽ lại hoặc tìm ảnh chính xác trên mạng.</span>
      </div>
    </div>
  );
};

export const ExamGeneratorSection: React.FC<ExamGeneratorSectionProps> = ({ plan, onExamGenerated }) => {
  const totals = calculateTotals(plan);
  const [numberOfExams, setNumberOfExams] = useState<number>(1);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generationStep, setGenerationStep] = useState<string>('');
  const [generatedExams, setGeneratedExams] = useState<GeneratedExamPaper[]>([]);
  const [activeExamIndex, setActiveExamIndex] = useState<number>(0);
  const [viewMode, setViewMode] = useState<'both' | 'exam' | 'answers'>('both');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedSuccess, setCopiedSuccess] = useState<boolean>(false);

  // State quản lý chỉnh sửa hình vẽ
  const [editingDiagram, setEditingDiagram] = useState<{
    partKey: 'part1' | 'part2' | 'part3' | 'part4' | 'part4-answer';
    questionIndex: number;
    questionNumber: number;
    questionText: string;
    imageSvg?: string;
    imageUrl?: string;
    imageDescription?: string;
  } | null>(null);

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
        if (questions[editingDiagram.questionIndex]) {
          questions[editingDiagram.questionIndex] = {
            ...questions[editingDiagram.questionIndex],
            hasImage: isImagePresent,
            imageSvg: hasSvg ? newSvg : '',
            imageUrl: hasWebUrl ? newImageUrl!.trim() : '',
            imageDescription: isImagePresent ? newCaption : '',
          };
          exam.part1 = { ...exam.part1, questions };
        }
      } else if (editingDiagram.partKey === 'part2' && exam.part2) {
        const questions = [...exam.part2.questions];
        if (questions[editingDiagram.questionIndex]) {
          questions[editingDiagram.questionIndex] = {
            ...questions[editingDiagram.questionIndex],
            hasImage: isImagePresent,
            imageSvg: hasSvg ? newSvg : '',
            imageUrl: hasWebUrl ? newImageUrl!.trim() : '',
            imageDescription: isImagePresent ? newCaption : '',
          };
          exam.part2 = { ...exam.part2, questions };
        }
      } else if (editingDiagram.partKey === 'part3' && exam.part3) {
        const questions = [...exam.part3.questions];
        if (questions[editingDiagram.questionIndex]) {
          questions[editingDiagram.questionIndex] = {
            ...questions[editingDiagram.questionIndex],
            hasImage: isImagePresent,
            imageSvg: hasSvg ? newSvg : '',
            imageUrl: hasWebUrl ? newImageUrl!.trim() : '',
            imageDescription: isImagePresent ? newCaption : '',
          };
          exam.part3 = { ...exam.part3, questions };
        }
      } else if (editingDiagram.partKey === 'part4-answer' && exam.part4) {
        const questions = [...exam.part4.questions];
        if (questions[editingDiagram.questionIndex]) {
          questions[editingDiagram.questionIndex] = {
            ...questions[editingDiagram.questionIndex],
            answerImageSvg: hasSvg ? newSvg : '',
            answerImageUrl: hasWebUrl ? newImageUrl!.trim() : '',
            answerImageDescription: isImagePresent ? newCaption : '',
          };
          exam.part4 = { ...exam.part4, questions };
        }
      } else if (editingDiagram.partKey === 'part4' && exam.part4) {
        const questions = [...exam.part4.questions];
        if (questions[editingDiagram.questionIndex]) {
          questions[editingDiagram.questionIndex] = {
            ...questions[editingDiagram.questionIndex],
            hasImage: isImagePresent,
            imageSvg: hasSvg ? newSvg : '',
            imageUrl: hasWebUrl ? newImageUrl!.trim() : '',
            imageDescription: isImagePresent ? newCaption : '',
          };
          exam.part4 = { ...exam.part4, questions };
        }
      }

      next[activeExamIndex] = exam;
      return next;
    });
  };

  const handleGenerateExams = async () => {
    if (!plan.items || plan.items.length === 0) {
      setErrorMsg('Vui lòng thêm ít nhất một bài học/chủ đề vào Ma trận trước khi tạo đề kiểm tra.');
      return;
    }

    setIsGenerating(true);
    setErrorMsg(null);
    setGenerationStep('Đang phân tích Ma trận và Bản đặc tả CV 7991...');

    try {
      const stepTimer1 = setTimeout(() => {
        setGenerationStep('Đang biên soạn câu hỏi bám sát chuẩn GDPT 2018 theo từng mức độ nhận thức...');
      }, 2500);

      const stepTimer2 = setTimeout(() => {
        setGenerationStep('Đang xây dựng đáp án chi tiết và barem chấm điểm từng bước...');
      }, 7000);

      const apiRes = await safeApiCall('/api/generate-exam-paper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan,
          numberOfExams,
        }),
      });

      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);

      if (!apiRes.ok || !apiRes.data) {
        throw new Error(apiRes.error || 'Không thể tạo đề kiểm tra lúc này. Vui lòng bấm Thử lại.');
      }

      const result = apiRes.data;

      if (!result.data || result.data.length === 0) {
        throw new Error('AI không trả về dữ liệu đề kiểm tra nào.');
      }

      setGeneratedExams(result.data.map((item: any) => sanitizeExamObject(item)));
      setActiveExamIndex(0);
      setViewMode('both');
    } catch (err: any) {
      console.error('Lỗi khi tạo đề thi:', err);
      let msg = err.message || 'Lỗi kết nối khi tạo đề thi bằng AI.';
      if (msg.includes('503') || msg.includes('high demand') || msg.includes('UNAVAILABLE')) {
        msg = 'Máy chủ AI hiện đang có lưu lượng truy cập cao đột biến (503). Hệ thống đã tự động kết nối kênh dự phòng, thầy/cô vui lòng bấm "Thử lại ngay"!';
      }
      setErrorMsg(msg);
    } finally {
      setIsGenerating(false);
      setGenerationStep('');
    }
  };

  const currentExam = generatedExams[activeExamIndex];

  // Đồng bộ đề thi mới tạo ra ngoài cho App để các nút xuất file toàn trang luôn tải đúng đề mới nhất
  useEffect(() => {
    if (onExamGenerated) {
      onExamGenerated(currentExam || null);
    }
  }, [currentExam, onExamGenerated]);

  const [isExportingWord, setIsExportingWord] = useState(false);
  const [isExportingDossier, setIsExportingDossier] = useState(false);

  const handleExportWord = async () => {
    if (!currentExam) return;
    try {
      setIsExportingWord(true);
      const { exportExamPaperToWord } = await import('../utils/exportExamPaperWord');
      await exportExamPaperToWord(currentExam, plan);
    } catch (err) {
      console.error('Lỗi xuất file Word đề thi:', err);
      alert('Đã xảy ra lỗi khi tải file Word: ' + err);
    } finally {
      setIsExportingWord(false);
    }
  };

  const handleExportFullDossier = async () => {
    if (!currentExam) return;
    try {
      setIsExportingDossier(true);
      const { exportFullExamDossierToWord } = await import('../utils/exportExamPaperWord');
      await exportFullExamDossierToWord(plan, currentExam);
    } catch (err) {
      console.error('Lỗi xuất trọn bộ hồ sơ:', err);
      alert('Đã xảy ra lỗi khi tải trọn bộ hồ sơ: ' + err);
    } finally {
      setIsExportingDossier(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleCopyText = () => {
    if (!currentExam) return;
    const el = document.getElementById('rendered-exam-paper-container');
    if (el) {
      navigator.clipboard.writeText(el.innerText);
      setCopiedSuccess(true);
      setTimeout(() => setCopiedSuccess(false), 2000);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mb-12">
      {/* Header Banner */}
      <div className="p-4 sm:p-5 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-blue-500/20 text-blue-300">
              <Sparkles className="w-5 h-5" />
            </span>
            <h2 className="text-base sm:text-lg font-bold uppercase tracking-tight">
              3. TẠO ĐỀ KIỂM TRA & ĐÁP ÁN CHI TIẾT BẰNG AI
            </h2>
          </div>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
            Hệ thống AI phân tích toàn diện <strong>Bảng ma trận</strong> (số lượng câu từng mức độ, thang điểm câu tự luận) và <strong>Bản đặc tả</strong> (Yêu cầu cần đạt chuẩn GDPT 2018) để biên soạn đề thi hoàn chỉnh kèm đáp án và barem chấm điểm chi tiết.
          </p>
          <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[11px]">
            <span className="text-slate-300 font-semibold">Cấu trúc đề theo ma trận:</span>
            {totals.mcTotal > 0 && (
              <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-200 border border-blue-400/30 font-bold">
                {totals.mcTotal} câu TN Nhiều lựa chọn ({totals.pointsByFormat.multipleChoice.toFixed(1).replace('.', ',')}đ)
              </span>
            )}
            {totals.tfQuestions > 0 && (
              <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-200 border border-indigo-400/30 font-bold">
                {totals.tfQuestions} câu Đúng-Sai ({totals.pointsByFormat.trueFalse.toFixed(1).replace('.', ',')}đ)
              </span>
            )}
            {totals.saTotal > 0 && (
              <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-200 border border-purple-400/30 font-bold">
                {totals.saTotal} câu Trả lời ngắn ({totals.pointsByFormat.shortAnswer.toFixed(1).replace('.', ',')}đ)
              </span>
            )}
            {totals.esTotal > 0 && (
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 font-bold">
                {totals.esTotal} câu Tự luận ({totals.pointsByFormat.essay.toFixed(1).replace('.', ',')}đ)
              </span>
            )}
            <span className="px-2 py-0.5 rounded bg-white/10 text-white font-extrabold border border-white/20">
              Tổng: {totals.grandTotalQuestions} câu ({totals.pointsByFormat.total.toFixed(1).replace('.', ',')}đ)
            </span>
          </div>
        </div>

        {/* Controls: Số đề & Nút tạo đề */}
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-xl border border-white/20">
            <span className="text-xs font-semibold text-slate-200">Số đề cần tạo:</span>
            {[1, 2, 4].map((num) => (
              <button
                key={num}
                type="button"
                disabled={isGenerating}
                onClick={() => setNumberOfExams(num)}
                className={`px-2 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  numberOfExams === num
                    ? 'bg-blue-500 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {num} đề
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={isGenerating || plan.items.length === 0}
            onClick={handleGenerateExams}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 disabled:opacity-50 text-slate-950 font-black text-xs sm:text-sm rounded-xl shadow-lg transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
                <span>Đang tạo đề kiểm tra...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-slate-950" />
                <span>{generatedExams.length > 0 ? 'Tạo lại đề mới bằng AI' : 'Bắt đầu Tạo đề bằng AI'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Progress / Status banner during generation */}
      {isGenerating && (
        <div className="p-6 text-center bg-blue-50/60 border-b border-blue-200 animate-pulse">
          <div className="w-10 h-10 mx-auto mb-3 rounded-full bg-blue-600 text-white flex items-center justify-center">
            <Sparkles className="w-5 h-5 animate-spin" />
          </div>
          <h4 className="text-sm font-bold text-blue-950">{generationStep}</h4>
          <p className="text-xs text-blue-700 mt-1">
            Đang phân tích các chủ đề: {plan.items.map((i) => i.unitName).slice(0, 3).join(', ')}... Quá trình này có thể mất từ 15-30 giây để đảm bảo độ chính xác sư phạm cao nhất.
          </p>
        </div>
      )}

      {/* Error Banner with Direct Retry */}
      {errorMsg && (
        <div className="p-4 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5 sm:mt-0" />
            <div>
              <p className="font-bold text-amber-950">Thông báo từ hệ thống AI:</p>
              <p className="text-amber-800 mt-0.5 leading-relaxed">{errorMsg}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            <button
              type="button"
              onClick={handleGenerateExams}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg shadow-xs cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Thử lại ngay</span>
            </button>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="p-1.5 text-amber-600 hover:text-amber-900 hover:bg-amber-100 rounded cursor-pointer"
              title="Đóng thông báo"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Placeholder khi chưa tạo đề */}
      {!isGenerating && generatedExams.length === 0 && !errorMsg && (
        <div className="p-10 text-center text-slate-500 bg-slate-50/50">
          <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-blue-100/70 text-blue-600 flex items-center justify-center">
            <BookOpen className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-slate-800">Chưa có đề kiểm tra nào được tạo</h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
            Sau khi hoàn tất cài đặt ma trận và bản đặc tả ở các bước trên, hãy bấm nút <strong>"Bắt đầu Tạo đề bằng AI"</strong> để tạo tự động đề thi chuẩn và đáp án chi tiết.
          </p>
        </div>
      )}

      {/* Display Generated Exam Content */}
      {currentExam && (
        <div className="divide-y divide-slate-200">
          {/* Sub-Header Toolbar: Mã đề Tabs & View Mode & Export Buttons */}
          <div className="p-3 sm:p-4 bg-slate-100 flex flex-wrap items-center justify-between gap-3">
            {/* Exam Code Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              <span className="text-xs font-bold text-slate-700 mr-1">Mã đề thi:</span>
              {generatedExams.map((ex, idx) => (
                <button
                  key={ex.examCode || idx}
                  type="button"
                  onClick={() => setActiveExamIndex(idx)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeExamIndex === idx
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-300'
                  }`}
                >
                  <span>Mã {ex.examCode}</span>
                </button>
              ))}
            </div>

            {/* View Mode Switcher */}
            <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-300 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('both')}
                className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                  viewMode === 'both' ? 'bg-slate-900 text-white font-bold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cả đề & Đáp án
              </button>
              <button
                type="button"
                onClick={() => setViewMode('exam')}
                className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                  viewMode === 'exam' ? 'bg-slate-900 text-white font-bold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Chỉ xem Đề thi
              </button>
              <button
                type="button"
                onClick={() => setViewMode('answers')}
                className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                  viewMode === 'answers' ? 'bg-slate-900 text-white font-bold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Chỉ xem Đáp án
              </button>
            </div>

            {/* Quick Export Tools */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isExportingWord}
                onClick={handleExportWord}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-colors shadow-2xs cursor-pointer"
                title={`Tải file Word đề thi Mã ${currentExam.examCode} và đáp án chi tiết vừa tạo`}
              >
                {isExportingWord ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span>{isExportingWord ? 'Đang tạo Word...' : `Tải Word Đề & Đáp án (Mã ${currentExam.examCode})`}</span>
              </button>

              <button
                type="button"
                disabled={isExportingDossier}
                onClick={handleExportFullDossier}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-colors shadow-2xs cursor-pointer"
                title="Tải 1 file Word duy nhất đầy đủ 4 phần: Phụ lục 1 (Ma trận) + Phụ lục 2 (Bản đặc tả) + Đề thi mới tạo + Đáp án & Hướng dẫn chấm"
              >
                {isExportingDossier ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                <span>{isExportingDossier ? 'Đang xuất hồ sơ...' : 'Tải Trọn bộ Hồ sơ (Ma trận + Đặc tả + Đề & Đáp án)'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyText}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                title="Sao chép toàn bộ nội dung"
              >
                {copiedSuccess ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSuccess ? 'Đã sao chép' : 'Sao chép'}</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="p-1.5 text-slate-600 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors cursor-pointer"
                title="In đề thi / Lưu PDF"
              >
                <Printer className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Thông báo hướng dẫn chỉnh sửa đồ thị trong Word & Web */}
          <div className="bg-blue-50/90 border border-blue-200 rounded-lg p-3 text-xs text-blue-900 flex items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
              <span>
                <strong>Bộ công cụ chỉnh sửa hình vẽ & AI thông minh:</strong> Bấm <strong>"Chỉnh sửa hình vẽ"</strong> trên từng câu hỏi để sử dụng công cụ chuyên biệt cho từng loại hình vẽ (Đồ thị toạ độ/chuyển động, sơ đồ mạch điện, thấu kính, hình không gian) hoặc <strong>nhập yêu cầu để AI vẽ lại hình chính xác $100\%$</strong>. File Word tải về hiển thị chuẩn đẹp, sắc nét và không bao giờ bị lỗi.
              </span>
            </div>
          </div>

          {/* Rendered Exam Paper (Font Times New Roman cỡ 14 chuẩn GD&ĐT) */}
          <div
            id="rendered-exam-paper-container"
            style={{ fontFamily: "'Times New Roman', 'Tinos', 'Noto Serif', Times, serif", fontSize: '14pt', lineHeight: '1.6' }}
            className="font-times p-6 sm:p-10 bg-white text-slate-900 max-w-4xl mx-auto space-y-7 leading-relaxed shadow-xs border border-slate-200"
          >
            {/* PHẦN ĐỀ THI */}
            {(viewMode === 'both' || viewMode === 'exam') && (
              <div className="space-y-6">
                {/* Header Tiêu đề đề thi chuẩn */}
                <div className="grid grid-cols-2 gap-4 pb-4 border-b border-slate-300 text-center">
                  <div>
                    <div className="text-[13pt] uppercase tracking-wider text-slate-700">
                      {plan.titleInfo.departmentName || currentExam.departmentName || 'ỦY BAN NHÂN DÂN'}
                    </div>
                    <div className="text-[14pt] font-bold uppercase text-slate-900 mt-0.5">
                      {plan.titleInfo.schoolName || currentExam.schoolName || 'TRƯỜNG TH & THCS'}
                    </div>
                    <div className="text-[12pt] text-slate-400 mt-0.5">---------------------</div>
                  </div>

                  <div>
                    <div className="text-[14pt] font-black uppercase text-slate-900">
                      {plan.titleInfo.examTitle || currentExam.title || 'KIỂM TRA ĐỊNH KÌ'}
                    </div>
                    <div className="text-[14pt] font-bold text-slate-800 mt-0.5">
                      Môn: {plan.titleInfo.subject || currentExam.subject} - Lớp {plan.titleInfo.grade || currentExam.grade}
                    </div>
                    <div className="text-[13pt] italic text-slate-600 mt-0.5">
                      Thời gian làm bài: {plan.titleInfo.durationMinutes || currentExam.durationMinutes} phút (Không kể phát đề)
                    </div>
                  </div>
                </div>

                {/* Khung Họ tên học sinh & Mã đề thi */}
                <div className="grid grid-cols-4 border-2 border-slate-400 rounded-lg p-3.5 text-[14pt] bg-slate-50/60 font-times">
                  <div className="col-span-3 space-y-2.5">
                    <div className="flex items-baseline">
                      <span className="font-semibold whitespace-nowrap">Họ và tên thí sinh:</span>
                      <span className="flex-1 mx-2 border-b border-dotted border-slate-400 translate-y-[-4px]"></span>
                      <span className="font-semibold whitespace-nowrap">Lớp:</span>
                      <span className="w-24 ml-2 border-b border-dotted border-slate-400 translate-y-[-4px]"></span>
                    </div>
                    <div className="flex items-baseline">
                      <span className="font-semibold whitespace-nowrap">Số báo danh:</span>
                      <span className="flex-1 mx-2 border-b border-dotted border-slate-400 translate-y-[-4px]"></span>
                      <span className="font-semibold whitespace-nowrap">Phòng thi:</span>
                      <span className="w-24 ml-2 border-b border-dotted border-slate-400 translate-y-[-4px]"></span>
                    </div>
                  </div>
                  <div className="col-span-1 border-l-2 border-slate-300 pl-3 flex flex-col items-center justify-center">
                    <span className="text-[12pt] font-bold text-slate-600 uppercase tracking-wider">MÃ ĐỀ THI</span>
                    <span className="text-2xl font-black text-blue-900 tracking-wider mt-0.5">{currentExam.examCode}</span>
                  </div>
                </div>

                {/* 1. PHẦN I: TRẮC NGHIỆM NHIỀU LỰA CHỌN */}
                {currentExam.part1 && currentExam.part1.questions && currentExam.part1.questions.length > 0 && (
                  <div className="space-y-3">
                    <div className="bg-slate-100 p-2.5 rounded-md">
                      <h3 className="font-bold text-[14pt] uppercase text-slate-900">
                        {currentExam.part1.title || 'PHẦN I. CÂU TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN'}
                      </h3>
                      <p className="text-[13pt] italic text-slate-600">
                        {currentExam.part1.instructions || 'Thí sinh trả lời từ câu 1 đến câu hết phần I. Mỗi câu hỏi thí sinh chỉ chọn một phương án.'}
                      </p>
                    </div>

                    <div className="space-y-4 pt-1">
                      {currentExam.part1.questions.map((q, qIdx) => {
                        const hasDiagram = isQuestionWithDiagram(q);

                        return (
                          <div key={q.questionNumber} className="text-[14pt] space-y-2">
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="flex items-start gap-1.5 flex-1">
                                <span className="font-bold shrink-0">Câu {q.questionNumber}:</span>
                                <span className="font-medium text-slate-900">{q.questionText}</span>
                              </div>
                              {hasDiagram ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const existingSvg =
                                      q.imageSvg ||
                                      generateSvgForQuestion(
                                        q.questionText,
                                        q.imageDescription || '',
                                        currentExam.subject || plan.titleInfo.subject
                                      );
                                    setEditingDiagram({
                                      partKey: 'part1',
                                      questionIndex: qIdx,
                                      questionNumber: q.questionNumber,
                                      questionText: q.questionText,
                                      imageSvg: existingSvg,
                                      imageDescription: q.imageDescription,
                                    });
                                  }}
                                  className="shrink-0 flex items-center gap-1 text-[11px] font-sans font-medium text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded px-2.5 py-0.5 transition-colors cursor-pointer"
                                  title={`Chỉnh sửa hình ảnh hiện tại của Câu ${q.questionNumber}`}
                                >
                                  <Sliders className="w-3.5 h-3.5 text-blue-600" />
                                  <span>Chỉnh sửa hình ảnh</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingDiagram({
                                      partKey: 'part1',
                                      questionIndex: qIdx,
                                      questionNumber: q.questionNumber,
                                      questionText: q.questionText,
                                      imageSvg: '',
                                      imageDescription: '',
                                    })
                                  }
                                  className="shrink-0 flex items-center gap-1 text-[11px] font-sans font-medium text-slate-500 hover:text-blue-700 bg-slate-50 hover:bg-blue-50 border border-slate-200 rounded px-2.5 py-0.5 transition-colors cursor-pointer"
                                  title={`Thêm hình ảnh cho Câu ${q.questionNumber}`}
                                >
                                  <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
                                  <span>+ Thêm hình ảnh</span>
                                </button>
                              )}
                            </div>

                            {/* Nhúng hình vẽ nếu câu hỏi có dữ kiện hình vẽ */}
                            {renderQuestionSvg(
                              q.hasImage,
                              q.imageSvg,
                              q.imageDescription,
                              q.questionNumber,
                              q.questionText,
                              currentExam.subject || plan.titleInfo.subject,
                              (currentSvg) =>
                                setEditingDiagram({
                                  partKey: 'part1',
                                  questionIndex: qIdx,
                                  questionNumber: q.questionNumber,
                                  questionText: q.questionText,
                                  imageSvg: currentSvg || q.imageSvg,
                                  imageUrl: q.imageUrl,
                                  imageDescription: q.imageDescription,
                                }),
                              undefined,
                              hasDiagram,
                              q.imageUrl
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 pl-4 text-[14pt]">
                              <div>
                                <strong className="font-bold">A.</strong> {q.optionA}
                              </div>
                              <div>
                                <strong className="font-bold">B.</strong> {q.optionB}
                              </div>
                              <div>
                                <strong className="font-bold">C.</strong> {q.optionC}
                              </div>
                              <div>
                                <strong className="font-bold">D.</strong> {q.optionD}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 2. PHẦN II: TRẮC NGHIỆM ĐÚNG - SAI */}
                {currentExam.part2 && currentExam.part2.questions && currentExam.part2.questions.length > 0 && (
                  <div className="space-y-3 pt-3">
                    <div className="bg-slate-100 p-2.5 rounded-md">
                      <h3 className="font-bold text-[14pt] uppercase text-slate-900">
                        {currentExam.part2.title || 'PHẦN II. CÂU TRẮC NGHIỆM ĐÚNG - SAI'}
                      </h3>
                      <p className="text-[13pt] italic text-slate-600">
                        {currentExam.part2.instructions || 'Thí sinh trả lời từ câu 1 đến câu hết phần II. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn Đúng hoặc Sai.'}
                      </p>
                    </div>

                    <div className="space-y-4 pt-1">
                      {currentExam.part2.questions.map((q, qIdx) => {
                        const hasDiagram = isQuestionWithDiagram(q);

                        return (
                          <div key={q.questionNumber} className="text-[14pt] space-y-2">
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="flex items-start gap-1.5 flex-1">
                                <span className="font-bold shrink-0">Câu {q.questionNumber}:</span>
                                <span className="font-medium text-slate-900">{q.contextText}</span>
                              </div>
                              {hasDiagram ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const fullText = `${q.contextText} ${(q.items || []).map((i) => i.text || '').join(' ')}`;
                                    const existingSvg =
                                      q.imageSvg && q.imageSvg.trim().length > 20 && q.imageSvg.includes('<svg')
                                        ? q.imageSvg
                                        : generateSvgForQuestion(
                                            fullText,
                                            q.imageDescription || '',
                                            currentExam.subject || plan.titleInfo.subject
                                          );
                                    setEditingDiagram({
                                      partKey: 'part2',
                                      questionIndex: qIdx,
                                      questionNumber: q.questionNumber,
                                      questionText: fullText,
                                      imageSvg: existingSvg,
                                      imageDescription: q.imageDescription,
                                    });
                                  }}
                                  className="shrink-0 flex items-center gap-1 text-[11px] font-sans font-medium text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded px-2.5 py-0.5 transition-colors cursor-pointer"
                                  title={`Chỉnh sửa hình ảnh hiện tại của Câu ${q.questionNumber}`}
                                >
                                  <Sliders className="w-3.5 h-3.5 text-blue-600" />
                                  <span>Chỉnh sửa hình ảnh</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const fullText = `${q.contextText} ${(q.items || []).map((i) => i.text || '').join(' ')}`;
                                    setEditingDiagram({
                                      partKey: 'part2',
                                      questionIndex: qIdx,
                                      questionNumber: q.questionNumber,
                                      questionText: fullText,
                                      imageSvg: '',
                                      imageDescription: '',
                                    });
                                  }}
                                  className="shrink-0 flex items-center gap-1 text-[11px] font-sans font-medium text-slate-500 hover:text-blue-700 bg-slate-50 hover:bg-blue-50 border border-slate-200 rounded px-2.5 py-0.5 transition-colors cursor-pointer"
                                  title={`Thêm hình ảnh cho Câu ${q.questionNumber}`}
                                >
                                  <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
                                  <span>+ Thêm hình ảnh</span>
                                </button>
                              )}
                            </div>

                            {/* Nhúng hình vẽ nếu câu hỏi có dữ kiện hình vẽ */}
                            {renderQuestionSvg(
                              q.hasImage,
                              q.imageSvg,
                              q.imageDescription,
                              q.questionNumber,
                              q.contextText,
                              currentExam.subject || plan.titleInfo.subject,
                              (currentSvg) =>
                                setEditingDiagram({
                                  partKey: 'part2',
                                  questionIndex: qIdx,
                                  questionNumber: q.questionNumber,
                                  questionText: `${q.contextText} ${(q.items || []).map((i) => i.text || '').join(' ')}`,
                                  imageSvg: currentSvg || q.imageSvg,
                                  imageUrl: q.imageUrl,
                                  imageDescription: q.imageDescription,
                                }),
                              q.items,
                              hasDiagram,
                              q.imageUrl
                            )}

                            <div className="space-y-1 pl-4 text-[14pt]">
                              {q.items.map((sub) => (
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

                {/* 3. PHẦN III: TRẮC NGHIỆM TRẢ LỜI NGẮN */}
                {currentExam.part3 && currentExam.part3.questions && currentExam.part3.questions.length > 0 && (
                  <div className="space-y-3 pt-3">
                    <div className="bg-slate-100 p-2.5 rounded-md">
                      <h3 className="font-bold text-[14pt] uppercase text-slate-900">
                        {currentExam.part3.title || 'PHẦN III. CÂU TRẮC NGHIỆM TRẢ LỜI NGẮN'}
                      </h3>
                      <p className="text-[13pt] italic text-slate-600">
                        {currentExam.part3.instructions || 'Thí sinh trả lời từ câu 1 đến câu hết phần III. Thí sinh điền kết quả vào ô tương ứng.'}
                      </p>
                    </div>

                    <div className="space-y-3 pt-1">
                      {currentExam.part3.questions.map((q, qIdx) => {
                        const hasDiagram = isQuestionWithDiagram(q);

                        return (
                          <div key={q.questionNumber} className="text-[14pt] space-y-2">
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="flex items-start gap-1.5 flex-1">
                                <span className="font-bold shrink-0">Câu {q.questionNumber}:</span>
                                <span>{q.questionText}</span>
                              </div>
                              {hasDiagram ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const existingSvg =
                                      q.imageSvg ||
                                      generateSvgForQuestion(
                                        q.questionText,
                                        q.imageDescription || '',
                                        currentExam.subject || plan.titleInfo.subject
                                      );
                                    setEditingDiagram({
                                      partKey: 'part3',
                                      questionIndex: qIdx,
                                      questionNumber: q.questionNumber,
                                      questionText: q.questionText,
                                      imageSvg: existingSvg,
                                      imageDescription: q.imageDescription,
                                    });
                                  }}
                                  className="shrink-0 flex items-center gap-1 text-[11px] font-sans font-medium text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded px-2.5 py-0.5 transition-colors cursor-pointer"
                                  title={`Chỉnh sửa hình ảnh hiện tại của Câu ${q.questionNumber}`}
                                >
                                  <Sliders className="w-3.5 h-3.5 text-blue-600" />
                                  <span>Chỉnh sửa hình ảnh</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingDiagram({
                                      partKey: 'part3',
                                      questionIndex: qIdx,
                                      questionNumber: q.questionNumber,
                                      questionText: q.questionText,
                                      imageSvg: '',
                                      imageDescription: '',
                                    })
                                  }
                                  className="shrink-0 flex items-center gap-1 text-[11px] font-sans font-medium text-slate-500 hover:text-blue-700 bg-slate-50 hover:bg-blue-50 border border-slate-200 rounded px-2.5 py-0.5 transition-colors cursor-pointer"
                                  title={`Thêm hình ảnh cho Câu ${q.questionNumber}`}
                                >
                                  <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
                                  <span>+ Thêm hình ảnh</span>
                                </button>
                              )}
                            </div>

                            {/* Nhúng hình vẽ nếu câu hỏi có dữ kiện hình vẽ */}
                            {renderQuestionSvg(
                              q.hasImage,
                              q.imageSvg,
                              q.imageDescription,
                              q.questionNumber,
                              q.questionText,
                              currentExam.subject || plan.titleInfo.subject,
                              (currentSvg) =>
                                setEditingDiagram({
                                  partKey: 'part3',
                                  questionIndex: qIdx,
                                  questionNumber: q.questionNumber,
                                  questionText: q.questionText,
                                  imageSvg: currentSvg || q.imageSvg,
                                  imageUrl: q.imageUrl,
                                  imageDescription: q.imageDescription,
                                }),
                              undefined,
                              hasDiagram,
                              q.imageUrl
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 4. PHẦN IV: TỰ LUẬN */}
                {currentExam.part4 && currentExam.part4.questions && currentExam.part4.questions.length > 0 && (
                  <div className="space-y-3 pt-3">
                    <div className="bg-slate-100 p-2.5 rounded-md">
                      <h3 className="font-bold text-[14pt] uppercase text-slate-900">
                        {currentExam.part4.title || 'PHẦN IV. CÂU HỎI TỰ LUẬN'}
                      </h3>
                      <p className="text-[13pt] italic text-slate-600">
                        {currentExam.part4.instructions || 'Thí sinh trình bày chi tiết lời giải vào tờ giấy thi.'}
                      </p>
                    </div>

                    <div className="space-y-4 pt-1">
                      {currentExam.part4.questions.map((q, qIdx) => {
                        const hasDiagram = isQuestionWithDiagram(q);

                        return (
                          <div key={q.questionNumber} className="text-[14pt] space-y-2">
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="flex items-start gap-1.5 flex-1">
                                <span className="font-bold shrink-0">
                                  Câu {q.questionNumber} ({q.points.toString().replace('.', ',')} điểm):
                                </span>
                                <span>{q.questionText}</span>
                              </div>
                              {hasDiagram ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const existingSvg =
                                      q.imageSvg ||
                                      generateSvgForQuestion(
                                        q.questionText,
                                        q.imageDescription || '',
                                        currentExam.subject || plan.titleInfo.subject
                                      );
                                    setEditingDiagram({
                                      partKey: 'part4',
                                      questionIndex: qIdx,
                                      questionNumber: q.questionNumber,
                                      questionText: q.questionText,
                                      imageSvg: existingSvg,
                                      imageDescription: q.imageDescription,
                                    });
                                  }}
                                  className="shrink-0 flex items-center gap-1 text-[11px] font-sans font-medium text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded px-2.5 py-0.5 transition-colors cursor-pointer"
                                  title={`Chỉnh sửa hình ảnh hiện tại của Câu ${q.questionNumber}`}
                                >
                                  <Sliders className="w-3.5 h-3.5 text-blue-600" />
                                  <span>Chỉnh sửa hình ảnh</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingDiagram({
                                      partKey: 'part4',
                                      questionIndex: qIdx,
                                      questionNumber: q.questionNumber,
                                      questionText: q.questionText,
                                      imageSvg: '',
                                      imageDescription: '',
                                    })
                                  }
                                  className="shrink-0 flex items-center gap-1 text-[11px] font-sans font-medium text-slate-500 hover:text-blue-700 bg-slate-50 hover:bg-blue-50 border border-slate-200 rounded px-2.5 py-0.5 transition-colors cursor-pointer"
                                  title={`Thêm hình ảnh cho Câu ${q.questionNumber}`}
                                >
                                  <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
                                  <span>+ Thêm hình ảnh</span>
                                </button>
                              )}
                            </div>

                            {/* Nhúng hình vẽ nếu câu hỏi có dữ kiện hình vẽ */}
                            {renderQuestionSvg(
                              q.hasImage,
                              q.imageSvg,
                              q.imageDescription,
                              q.questionNumber,
                              q.questionText,
                              currentExam.subject || plan.titleInfo.subject,
                              (currentSvg) =>
                                setEditingDiagram({
                                  partKey: 'part4',
                                  questionIndex: qIdx,
                                  questionNumber: q.questionNumber,
                                  questionText: q.questionText,
                                  imageSvg: currentSvg || q.imageSvg,
                                  imageUrl: q.imageUrl,
                                  imageDescription: q.imageDescription,
                                }),
                              undefined,
                              hasDiagram,
                              q.imageUrl
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Chân đề thi */}
                <div className="pt-6 text-center text-[14pt] text-slate-600 font-bold border-t border-slate-200">
                  -------------------------- HẾT --------------------------
                  <div className="text-[12pt] font-normal italic text-slate-500 mt-1">
                    (Cán bộ coi thi không giải thích gì thêm)
                  </div>
                </div>
              </div>
            )}

            {/* PHẦN ĐÁP ÁN & HƯỚNG DẪN CHẤM CHI TIẾT */}
            {(viewMode === 'both' || viewMode === 'answers') && (
              <div className="pt-8 mt-8 border-t-4 border-slate-900 space-y-6">
                <div className="text-center">
                  <h3 className="text-[16pt] font-black uppercase text-blue-900">
                    ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM CHI TIẾT
                  </h3>
                  <div className="text-[13pt] font-bold text-slate-700 mt-0.5">
                    MÃ ĐỀ THI: {currentExam.examCode} - Môn: {currentExam.subject} {currentExam.grade}
                  </div>
                </div>

                {/* 1. Đáp án Phần I */}
                {currentExam.part1 && currentExam.part1.questions && currentExam.part1.questions.length > 0 && (
                  <div className="space-y-2.5">
                    <h4 className="font-bold text-[14pt] uppercase text-slate-900 bg-blue-50 px-2.5 py-1.5 rounded border border-blue-200">
                      I. Đáp án Phần I (Trắc nghiệm nhiều lựa chọn)
                    </h4>

                    {/* Bảng đáp án chuẩn 10 cột theo mẫu */}
                    <div className="py-2">
                      <div
                        style={{ fontFamily: "'Times New Roman', 'Tinos', serif", color: '#800000' }}
                        className="text-center font-bold text-[15pt] uppercase tracking-wide mb-3"
                      >
                        BẢNG ĐÁP ÁN
                      </div>
                      <div className="overflow-x-auto">
                        <table
                          style={{ fontFamily: "'Times New Roman', 'Tinos', serif" }}
                          className="w-full text-[13pt] border-collapse border border-black text-center bg-white"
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

                    {/* Lời giải chi tiết */}
                    <div className="space-y-1.5 pt-2 text-[13pt] text-slate-700">
                      <div className="font-bold text-slate-900">Hướng dẫn giải chi tiết Phần I:</div>
                      {currentExam.part1.questions.map((q) => (
                        <div key={q.questionNumber} className="pl-3 border-l-2 border-blue-400 py-1">
                          <strong>Câu {q.questionNumber} ({q.correctAnswer}):</strong> {q.explanation || 'Đáp án theo SGK chuẩn.'}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 2. Đáp án Phần II (Đúng - Sai) */}
                {currentExam.part2 && currentExam.part2.questions && currentExam.part2.questions.length > 0 && (
                  <div className="space-y-2.5 pt-2">
                    <h4 className="font-bold text-[14pt] uppercase text-slate-900 bg-indigo-50 px-2.5 py-1.5 rounded border border-indigo-200">
                      II. Đáp án Phần II (Trắc nghiệm Đúng – Sai)
                    </h4>

                    <div className="space-y-2.5 text-[14pt]">
                      {currentExam.part2.questions.map((q) => (
                        <div key={q.questionNumber} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                          <div className="font-bold text-slate-900 mb-1.5">
                            Câu {q.questionNumber}:
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[13pt]">
                            {q.items.map((sub) => (
                              <div key={sub.label} className="flex items-start gap-1.5">
                                <span className="font-bold w-6">{sub.label})</span>
                                <span className={`font-bold px-1.5 rounded text-[11pt] ${
                                  sub.isCorrect ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                                }`}>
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

                {/* 3. Đáp án Phần III (Trả lời ngắn) */}
                {currentExam.part3 && currentExam.part3.questions && currentExam.part3.questions.length > 0 && (
                  <div className="space-y-2.5 pt-2">
                    <h4 className="font-bold text-[14pt] uppercase text-slate-900 bg-purple-50 px-2.5 py-1.5 rounded border border-purple-200">
                      III. Đáp án Phần III (Trả lời ngắn)
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[14pt]">
                      {currentExam.part3.questions.map((q) => (
                        <div key={q.questionNumber} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-start gap-2">
                          <span className="font-bold">Câu {q.questionNumber}:</span>
                          <div>
                            <span className="font-bold text-purple-900 bg-purple-100 px-2 py-0.5 rounded">
                              {q.correctAnswer}
                            </span>
                            {q.explanation && (
                              <p className="text-[12pt] text-slate-600 mt-1 leading-normal">{q.explanation}</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 4. Hướng dẫn chấm & Thang điểm Phần IV (Tự luận) - BẢNG GỘP CHUNG 3 CỘT */}
                {currentExam.part4 && currentExam.part4.questions && currentExam.part4.questions.length > 0 && (
                  <div className="space-y-3 pt-2">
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
                            const hasAnsDiag = isAnswerWithDiagram(q, currentExam.subject || plan.titleInfo.subject);
                            const rawAnsSvg =
                              q.answerImageSvg ||
                              (hasAnsDiag
                                ? generateSvgForQuestion(
                                    `${q.questionText} ${q.detailedSolution || ''}`,
                                    q.answerImageDescription || q.topic || '',
                                    currentExam.subject || plan.titleInfo.subject,
                                    currentExam.grade || plan.titleInfo.grade
                                  )
                                : '');
                            const cleanAnsSvg = hasAnsDiag ? sanitizeAndFixSvg(rawAnsSvg) : '';
                            const ansCaption = fixVietnameseText(
                              q.answerImageDescription || `Hình vẽ đáp án chi tiết Câu ${q.questionNumber}`
                            );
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

                            return steps.map((step, sIdx) => {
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
                                        ({q.points.toString().replace('.', ',')}đ)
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
                                              imageDescription: q.answerImageDescription || ansCaption,
                                            })
                                          }
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-sans font-semibold text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 transition-colors cursor-pointer"
                                          title="Thêm hoặc chỉnh sửa hình vẽ trong phần Đáp án của câu này"
                                        >
                                          {hasAnsDiag ? (
                                            <>
                                              <Sliders className="w-3 h-3 text-blue-600" />
                                              <span>Sửa hình</span>
                                            </>
                                          ) : (
                                            <>
                                              <ImagePlus className="w-3 h-3 text-blue-600" />
                                              <span>+ Hình ĐA</span>
                                            </>
                                          )}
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
                                    <div>{step.stepText}</div>
                                    {isLastStep && (q.answerImageUrl || (hasAnsDiag && cleanAnsSvg)) && (
                                      <div className="mt-3 p-2.5 bg-white border border-slate-300 rounded-lg flex flex-col items-center justify-center">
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
                                        <div className="text-[12pt] italic text-slate-600 mt-1 text-center font-normal">
                                          ({ansCaption})
                                        </div>
                                      </div>
                                    )}
                                  </td>
                                  <td className="p-2.5 text-center font-bold text-emerald-800 bg-emerald-50/30 align-top">
                                    {step.points.toString().replace('.', ',')} đ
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
        </div>
      )}

      {/* Modal chỉnh sửa hình vẽ & đồ thị (Hỗ trợ toạ độ & Convert to Shape trong Word) */}
      {editingDiagram && (
        <Suspense fallback={null}>
          <EditDiagramModal
            isOpen={true}
            onClose={() => setEditingDiagram(null)}
            onSave={handleSaveDiagram}
            questionNumber={editingDiagram.questionNumber}
            initialSvg={editingDiagram.imageSvg}
            initialImageUrl={editingDiagram.imageUrl}
            initialCaption={editingDiagram.imageDescription}
            questionText={editingDiagram.questionText}
            subject={currentExam?.subject || plan.titleInfo.subject}
          />
        </Suspense>
      )}
    </div>
  );
};
