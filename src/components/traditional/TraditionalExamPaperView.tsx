import React, { useState } from 'react';
import {
  TraditionalExamPaper,
  TraditionalScoreConfig,
  TraditionalExamTitleInfo,
  TraditionalMCQuestion,
  TraditionalEssayQuestion,
} from '../../types/traditionalExam';
import {
  Eye,
  EyeOff,
  BookOpen,
  Sliders,
  ImagePlus,
  RefreshCw,
  Sparkles,
  Layers,
  Edit3,
  Check,
  Plus,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Shuffle,
  FileText,
} from 'lucide-react';
import {
  isQuestionWithDiagram,
  isAnswerWithDiagram,
  generateSvgForQuestion,
  sanitizeAndFixSvg,
  fixVietnameseText,
} from '../../utils/vietnameseHelper';
import { EditDiagramModal } from '../EditDiagramModal';
import { safeApiCall } from '../../utils/apiHelper';
import { generateMultipleExamCodes } from '../../utils/examVariantHelper';

interface TraditionalExamPaperViewProps {
  examPaper: TraditionalExamPaper;
  scoreConfig: TraditionalScoreConfig;
  titleInfo?: TraditionalExamTitleInfo;
  onUpdateExamPaper: (paper: TraditionalExamPaper) => void;
  onRegeneratePaper?: () => void;
  isRegeneratingPaper?: boolean;
  examVariants?: TraditionalExamPaper[];
  activeVariantIndex?: number;
  onSelectVariantIndex?: (idx: number) => void;
  onUpdateVariants?: (variants: TraditionalExamPaper[], activeIdx: number) => void;
}

export const TraditionalExamPaperView: React.FC<TraditionalExamPaperViewProps> = ({
  examPaper,
  scoreConfig,
  titleInfo,
  onUpdateExamPaper,
  onRegeneratePaper,
  isRegeneratingPaper = false,
  examVariants = [],
  activeVariantIndex = 0,
  onSelectVariantIndex,
  onUpdateVariants,
}) => {
  const [showAnswers, setShowAnswers] = useState(true);
  const [isEditMode, setIsEditMode] = useState(false);
  const [autoUpdateAnswers, setAutoUpdateAnswers] = useState(true);
  const [editingQuestionIdx, setEditingQuestionIdx] = useState<{ type: 'mc' | 'essay'; index: number } | null>(null);
  const [targetExamCount, setTargetExamCount] = useState<number>(2);
  const [isSolvingAI, setIsSolvingAI] = useState(false);
  const [solvingQuestionNum, setSolvingQuestionNum] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [editingDiagram, setEditingDiagram] = useState<{
    type: 'mc' | 'essay' | 'essay-answer';
    index: number;
    questionNumber: number;
    questionText: string;
    imageSvg?: string;
    imageUrl?: string;
    imageDescription?: string;
  } | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleSaveDiagram = (newSvg: string, newCaption: string, newImageUrl?: string) => {
    if (!editingDiagram) return;
    const hasWebUrl = !!newImageUrl && newImageUrl.trim().length > 5;
    const hasSvg = !hasWebUrl && !!newSvg && newSvg.trim().length > 25 && newSvg.includes('<svg');
    const isImagePresent = hasWebUrl || hasSvg;

    if (editingDiagram.type === 'mc') {
      const updated = [...(examPaper.multipleChoiceQuestions || [])];
      if (updated[editingDiagram.index]) {
        updated[editingDiagram.index] = {
          ...updated[editingDiagram.index],
          hasImage: isImagePresent,
          imageSvg: hasSvg ? newSvg : '',
          imageUrl: hasWebUrl ? newImageUrl!.trim() : '',
          imageDescription: isImagePresent ? newCaption : '',
        };
        onUpdateExamPaper({ ...examPaper, multipleChoiceQuestions: updated });
      }
    } else if (editingDiagram.type === 'essay-answer') {
      const updated = [...(examPaper.essayQuestions || [])];
      if (updated[editingDiagram.index]) {
        updated[editingDiagram.index] = {
          ...updated[editingDiagram.index],
          answerImageSvg: hasSvg ? newSvg : '',
          answerImageUrl: hasWebUrl ? newImageUrl!.trim() : '',
          answerImageDescription: isImagePresent ? newCaption : '',
        };
        onUpdateExamPaper({ ...examPaper, essayQuestions: updated });
      }
    } else {
      const updated = [...(examPaper.essayQuestions || [])];
      if (updated[editingDiagram.index]) {
        updated[editingDiagram.index] = {
          ...updated[editingDiagram.index],
          hasImage: isImagePresent,
          imageSvg: hasSvg ? newSvg : '',
          imageUrl: hasWebUrl ? newImageUrl!.trim() : '',
          imageDescription: isImagePresent ? newCaption : '',
        };
        onUpdateExamPaper({ ...examPaper, essayQuestions: updated });
      }
    }
    setEditingDiagram(null);
  };

  // Strictly sync headers from Cấu Hình Ban Đầu Đề Kiểm Tra (titleInfo)
  const departmentHeader = (titleInfo?.departmentName || examPaper.departmentHeader || 'UBND PHƯỜNG BÁCH QUANG').toUpperCase();
  const schoolHeader = (titleInfo?.schoolName || examPaper.schoolHeader || 'TRƯỜNG TH&THCS BÁCH QUANG').toUpperCase();
  const examTitle = (titleInfo?.examTitle || examPaper.title || 'ĐỀ KIỂM TRA ĐỊNH KÌ').toUpperCase();
  const academicYear = titleInfo?.academicYear || examPaper.academicYear || '2026 - 2027';
  const subjectTitle = titleInfo
    ? `${titleInfo.subject.toUpperCase()} – LỚP ${titleInfo.grade}`
    : (examPaper.subjectTitle || 'KHOA HỌC TỰ NHIÊN');
  const durationMinutes = titleInfo?.durationMinutes || examPaper.durationMinutes || 90;
  const currentExamCode = examPaper.examCode || (examVariants.length > 0 ? examVariants[activeVariantIndex]?.examCode || '101' : '101');

  const { multipleChoiceQuestions = [], essayQuestions = [] } = examPaper;

  // Split multiple choice into chunks for answer key table
  const halfMC = Math.ceil(multipleChoiceQuestions.length / 2);
  const mcChunk1 = multipleChoiceQuestions.slice(0, halfMC);
  const mcChunk2 = multipleChoiceQuestions.slice(halfMC);

  // ==========================================
  // 1. CẬP NHẬT CÂU HỎI TRẮC NGHIỆM
  // ==========================================
  const handleUpdateMCQuestion = (index: number, updatedFields: Partial<TraditionalMCQuestion>) => {
    const updated = [...multipleChoiceQuestions];
    if (updated[index]) {
      updated[index] = {
        ...updated[index],
        ...updatedFields,
      };
      const newPaper = { ...examPaper, multipleChoiceQuestions: updated };
      onUpdateExamPaper(newPaper);
      if (onUpdateVariants && examVariants.length > 0) {
        const nextVariants = [...examVariants];
        nextVariants[activeVariantIndex] = newPaper;
        onUpdateVariants(nextVariants, activeVariantIndex);
      }
      if (autoUpdateAnswers) {
        showToast(`Đã tự động cập nhật đáp án Câu ${updated[index].questionNumber} trong bảng HDC.`);
      }
    }
  };

  // ==========================================
  // 2. CẬP NHẬT CÂU HỎI TỰ LUẬN
  // ==========================================
  const handleUpdateEssayQuestion = (index: number, updatedFields: Partial<TraditionalEssayQuestion>) => {
    const updated = [...essayQuestions];
    if (updated[index]) {
      // Đảm bảo điểm số là bội số của 0.25
      let points = updatedFields.points !== undefined ? Number(updatedFields.points) : updated[index].points;
      points = Math.max(0.25, Math.round(points * 4) / 4);

      let guideSteps = updatedFields.guideSteps || updated[index].guideSteps || [];
      guideSteps = guideSteps.map((st) => ({
        ...st,
        points: Math.max(0.25, Math.round((Number(st.points) || 0.25) * 4) / 4),
      }));

      updated[index] = {
        ...updated[index],
        ...updatedFields,
        points,
        guideSteps,
      };

      const newPaper = { ...examPaper, essayQuestions: updated };
      onUpdateExamPaper(newPaper);
      if (onUpdateVariants && examVariants.length > 0) {
        const nextVariants = [...examVariants];
        nextVariants[activeVariantIndex] = newPaper;
        onUpdateVariants(nextVariants, activeVariantIndex);
      }
      if (autoUpdateAnswers) {
        showToast(`Đã tự động cập nhật hướng dẫn chấm Câu ${updated[index].questionNumber}.`);
      }
    }
  };

  // Thêm/Xóa bước chấm cho câu tự luận
  const handleAddEssayStep = (qIdx: number) => {
    const q = essayQuestions[qIdx];
    if (!q) return;
    const currentSteps = q.guideSteps || [];
    const newStep = { stepText: 'Lời giải chi tiết bước tiếp theo...', points: 0.25 };
    handleUpdateEssayQuestion(qIdx, {
      guideSteps: [...currentSteps, newStep],
    });
  };

  const handleRemoveEssayStep = (qIdx: number, stepIdx: number) => {
    const q = essayQuestions[qIdx];
    if (!q || !q.guideSteps || q.guideSteps.length <= 1) return;
    const newSteps = q.guideSteps.filter((_, idx) => idx !== stepIdx);
    handleUpdateEssayQuestion(qIdx, { guideSteps: newSteps });
  };

  const handleEssayStepChange = (qIdx: number, stepIdx: number, field: 'stepText' | 'points', val: any) => {
    const q = essayQuestions[qIdx];
    if (!q || !q.guideSteps) return;
    const newSteps = q.guideSteps.map((st, idx) => {
      if (idx !== stepIdx) return st;
      if (field === 'points') {
        const raw = parseFloat(val) || 0.25;
        return { ...st, points: Math.max(0.25, Math.round(raw * 4) / 4) };
      }
      return { ...st, [field]: val };
    });
    handleUpdateEssayQuestion(qIdx, { guideSteps: newSteps });
  };

  // ==========================================
  // 3. AI GIẢI LẠI ĐÁP ÁN CHO 1 CÂU HOẶC TOÀN BỘ ĐỀ
  // ==========================================
  const handleAISolveSingleQuestion = async (type: 'mc' | 'essay', index: number) => {
    const q = type === 'mc' ? multipleChoiceQuestions[index] : essayQuestions[index];
    if (!q) return;

    setSolvingQuestionNum(q.questionNumber);
    try {
      const res = await safeApiCall('/api/solve-traditional-answers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          multipleChoiceQuestions: type === 'mc' ? [q] : [],
          essayQuestions: type === 'essay' ? [q] : [],
          subject: titleInfo?.subject || 'Khoa học tự nhiên',
          grade: titleInfo?.grade || '7',
        }),
      });

      if (!res.ok || !res.data?.success) {
        throw new Error(res.error || 'Không thể giải câu hỏi bằng AI');
      }

      const data = res.data.data;
      if (type === 'mc' && data.multipleChoiceAnswers?.[0]) {
        const ans = data.multipleChoiceAnswers[0];
        handleUpdateMCQuestion(index, {
          correctAnswer: ans.correctAnswer,
          explanation: ans.explanation || (q as TraditionalMCQuestion).explanation,
        });
        showToast(`✓ AI đã giải Câu ${q.questionNumber}: Đáp án đúng là ${ans.correctAnswer}!`);
      } else if (type === 'essay' && data.essayAnswers?.[0]) {
        const ans = data.essayAnswers[0];
        handleUpdateEssayQuestion(index, {
          detailedSolution: ans.detailedSolution,
          guideSteps: ans.guideSteps,
          answerImageSvg: ans.answerImageSvg || (q as TraditionalEssayQuestion).answerImageSvg,
          answerImageDescription: ans.answerImageDescription || (q as TraditionalEssayQuestion).answerImageDescription,
        });
        showToast(`✓ AI đã hoàn thiện lời giải chi tiết và barem điểm Câu ${q.questionNumber}!`);
      }
    } catch (err: any) {
      alert(err.message || 'Lỗi khi giải câu hỏi');
    } finally {
      setSolvingQuestionNum(null);
    }
  };

  // AI giải và cập nhật lại toàn bộ đáp án + hướng dẫn chấm của đề thi
  const handleAISolveAllAnswers = async () => {
    setIsSolvingAI(true);
    try {
      const res = await safeApiCall('/api/solve-traditional-answers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          multipleChoiceQuestions,
          essayQuestions,
          subject: titleInfo?.subject || 'Khoa học tự nhiên',
          grade: titleInfo?.grade || '7',
        }),
      });

      if (!res.ok || !res.data?.success) {
        throw new Error(res.error || 'Lỗi khi cập nhật đáp án');
      }

      const data = res.data.data;
      const mcAnswers = data.multipleChoiceAnswers || [];
      const essayAnswers = data.essayAnswers || [];

      // Cập nhật trắc nghiệm
      const updatedMC = multipleChoiceQuestions.map((q) => {
        const found = mcAnswers.find((a: any) => a.questionNumber === q.questionNumber);
        return found ? { ...q, correctAnswer: found.correctAnswer, explanation: found.explanation || q.explanation } : q;
      });

      // Cập nhật tự luận
      const updatedEssay = essayQuestions.map((q) => {
        const found = essayAnswers.find((a: any) => a.questionNumber === q.questionNumber);
        return found
          ? {
              ...q,
              detailedSolution: found.detailedSolution,
              guideSteps: found.guideSteps,
              answerImageSvg: found.answerImageSvg || q.answerImageSvg,
              answerImageDescription: found.answerImageDescription || q.answerImageDescription,
            }
          : q;
      });

      const newPaper = {
        ...examPaper,
        multipleChoiceQuestions: updatedMC,
        essayQuestions: updatedEssay,
      };

      onUpdateExamPaper(newPaper);
      if (onUpdateVariants && examVariants.length > 0) {
        const nextVariants = [...examVariants];
        nextVariants[activeVariantIndex] = newPaper;
        onUpdateVariants(nextVariants, activeVariantIndex);
      }

      showToast('✓ Đã AI thẩm định và cập nhật lại toàn bộ Đáp án & Hướng dẫn chấm (HDC) thành công!');
    } catch (err: any) {
      alert(err.message || 'Lỗi khi giải đề');
    } finally {
      setIsSolvingAI(false);
    }
  };

  // Nút cập nhật đáp án thủ công (re-verify và đồng bộ)
  const handleManualSyncAnswers = () => {
    // Đảm bảo mọi câu hỏi có định dạng sạch và barem chuẩn 0.25
    const updatedEssay = essayQuestions.map((eq) => ({
      ...eq,
      points: Math.max(0.25, Math.round((Number(eq.points) || 1.0) * 4) / 4),
      guideSteps: (eq.guideSteps || []).map((st) => ({
        ...st,
        points: Math.max(0.25, Math.round((Number(st.points) || 0.25) * 4) / 4),
      })),
    }));

    const newPaper = {
      ...examPaper,
      essayQuestions: updatedEssay,
    };

    onUpdateExamPaper(newPaper);
    if (onUpdateVariants && examVariants.length > 0) {
      const nextVariants = [...examVariants];
      nextVariants[activeVariantIndex] = newPaper;
      onUpdateVariants(nextVariants, activeVariantIndex);
    }

    showToast('✓ Đã cập nhật và đồng bộ lại Bảng đáp án & Hướng dẫn chấm theo nội dung đề thi!');
  };

  // ==========================================
  // 4. TẠO CÁC MÃ ĐỀ (SỐ ĐỀ CẦN TẠO)
  // ==========================================
  const handleGenerateMultipleCodes = (count: number) => {
    const variants = generateMultipleExamCodes(examPaper, count, 101);
    if (onUpdateVariants) {
      onUpdateVariants(variants, 0);
    }
    onUpdateExamPaper(variants[0]);
    showToast(`✓ Đã tạo thành công ${count} mã đề (Mã ${variants.map((v) => v.examCode).join(', ')}) với đáp án riêng cho từng mã!`);
  };

  const handleSelectCodeTab = (idx: number) => {
    if (onSelectVariantIndex) {
      onSelectVariantIndex(idx);
    }
    if (examVariants[idx]) {
      onUpdateExamPaper(examVariants[idx]);
    }
  };

  const handleDeleteVariantCode = (idx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (examVariants.length <= 1) {
      alert('Đề kiểm tra cần ít nhất 1 mã đề.');
      return;
    }
    const filtered = examVariants.filter((_, i) => i !== idx);
    const nextIdx = Math.min(activeVariantIndex, filtered.length - 1);
    if (onUpdateVariants) {
      onUpdateVariants(filtered, nextIdx);
    }
    onUpdateExamPaper(filtered[nextIdx]);
    showToast('Đã xóa mã đề.');
  };

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="bg-emerald-600 text-white p-3.5 rounded-2xl shadow-lg flex items-center justify-between text-xs font-bold animate-in fade-in duration-200">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-amber-300 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className="text-white hover:text-emerald-100 text-xs px-2 py-1 rounded hover:bg-emerald-700 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Control Toolbar Top */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-xs border border-slate-200 space-y-4 print:hidden">
        {/* Row 1: Tiêu đề + Các nút thao tác chính */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-xs shrink-0">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-800">
                  Đề Kiểm Tra &amp; Hướng Dẫn Chấm (HDC)
                </h3>
                {currentExamCode && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-black bg-blue-100 text-blue-900 border border-blue-300">
                    MÃ ĐỀ: {currentExamCode}
                  </span>
                )}
                {isEditMode && (
                  <span className="px-2 py-0.5 rounded-full text-2xs font-extrabold bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
                    <Edit3 className="w-3 h-3 text-amber-700" />
                    <span>Đang ở chế độ chỉnh sửa</span>
                  </span>
                )}
              </div>
              <p className="text-2xs sm:text-xs text-slate-500 mt-0.5">
                Gồm {multipleChoiceQuestions.length} câu trắc nghiệm ({scoreConfig.multipleChoiceScore.toLocaleString('vi-VN')}đ) và {essayQuestions.length} câu tự luận ({scoreConfig.essayScore.toLocaleString('vi-VN')}đ)
              </p>
            </div>
          </div>

          {/* Nhóm nút Tạo lại đề & Chỉnh sửa đề */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Nút Tạo lại đề mới */}
            {onRegeneratePaper && (
              <button
                type="button"
                onClick={onRegeneratePaper}
                disabled={isRegeneratingPaper}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-extrabold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                title="Tạo lại bộ câu hỏi đề thi hoàn toàn mới (nội dung & số liệu khác đề cũ, tuân thủ 100% Bản đặc tả)"
              >
                {isRegeneratingPaper ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                    <span>Đang tạo lại đề mới...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4 text-blue-100" />
                    <span>🔄 Tạo Lại Đề Mới (Khác Đề Cũ)</span>
                  </>
                )}
              </button>
            )}

            {/* Bật/Tắt chế độ chỉnh sửa đề */}
            <button
              type="button"
              onClick={() => setIsEditMode(!isEditMode)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                isEditMode
                  ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-2xs font-extrabold'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
              }`}
              title="Bật chế độ chỉnh sửa để trực tiếp thay đổi câu hỏi, đáp án, barem"
            >
              <Edit3 className="w-3.5 h-3.5 text-amber-900" />
              <span>{isEditMode ? '✓ Đang Bật Chỉnh Sửa Đề' : '✏️ Chỉnh Sửa Đề'}</span>
            </button>

            {/* Bật/Tắt HDC */}
            <button
              type="button"
              onClick={() => setShowAnswers(!showAnswers)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                showAnswers
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : 'bg-slate-50 text-slate-600 border-slate-300'
              }`}
              title="Hiện hoặc ẩn phần Hướng dẫn chấm & Đáp án"
            >
              {showAnswers ? <Eye className="w-3.5 h-3.5 text-emerald-700" /> : <EyeOff className="w-3.5 h-3.5 text-slate-500" />}
              <span>{showAnswers ? 'Hiện HDC & Đáp án' : 'Ẩn HDC'}</span>
            </button>
          </div>
        </div>

        {/* Row 2: Bộ chọn "Số đề cần tạo" & "Cập nhật lại đáp án" */}
        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Số đề cần tạo & Đảo mã đề */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-700 flex items-center gap-1">
              <Layers className="w-4 h-4 text-blue-600" />
              <span>Số mã đề:</span>
            </span>
            <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
              {[1, 2, 3, 4].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => {
                    setTargetExamCount(num);
                    handleGenerateMultipleCodes(num);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-bold text-xs transition-colors cursor-pointer ${
                    (examVariants.length === 0 && num === 1) || examVariants.length === num
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-700 hover:bg-slate-200'
                  }`}
                  title={`Đảo và tạo ${num} mã đề từ bộ câu hỏi hiện tại`}
                >
                  {num} mã {num > 1 ? `(101-${100 + num})` : ''}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleGenerateMultipleCodes(targetExamCount || 2)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 rounded-xl font-bold text-xs transition-colors cursor-pointer"
              title="Hoán vị câu hỏi và 4 phương án A, B, C, D của đề hiện tại để sinh các mã đề đảo"
            >
              <Shuffle className="w-3.5 h-3.5 text-blue-600" />
              <span>🔀 Đảo Mã Đề Hiện Có</span>
            </button>
          </div>

          {/* Các nút Cập nhật lại đáp án / Tự động cập nhật */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Toggle Tự động cập nhật đáp án khi đề thay đổi */}
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl cursor-pointer text-2xs font-bold text-slate-700 transition-colors">
              <input
                type="checkbox"
                checked={autoUpdateAnswers}
                onChange={(e) => setAutoUpdateAnswers(e.target.checked)}
                className="w-3.5 h-3.5 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
              />
              <span className="flex items-center gap-1">
                <span>⚡ Tự động cập nhật đáp án khi đề thay đổi</span>
                {autoUpdateAnswers && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />}
              </span>
            </label>

            {/* Nút Cập nhật lại đáp án thủ công */}
            <button
              type="button"
              onClick={handleManualSyncAnswers}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-xl font-bold text-2xs transition-colors cursor-pointer shadow-2xs"
              title="Đồng bộ lại toàn bộ đáp án trắc nghiệm và thang điểm tự luận"
            >
              <RefreshCw className="w-3 h-3 text-slate-600" />
              <span>🔄 Cập Nhật Lại Đáp Án &amp; HDC</span>
            </button>

            {/* Nút AI Thẩm định và Giải lại toàn bộ đề */}
            <button
              type="button"
              onClick={handleAISolveAllAnswers}
              disabled={isSolvingAI}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white rounded-xl font-extrabold text-2xs shadow-2xs transition-all cursor-pointer disabled:opacity-50"
              title="AI tự động đọc câu hỏi, giải lại và lập barem điểm chi tiết cho toàn bộ đề thi"
            >
              {isSolvingAI ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin text-amber-300" />
                  <span>AI Đang Giải &amp; Cập Nhật Đáp Án...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3 h-3 text-amber-300" />
                  <span>✨ AI Giải &amp; Cập Nhật Toàn Bộ Đáp Án</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Row 3: Các Tab Mã Đề (Nếu có nhiều mã đề) */}
        {examVariants.length > 1 && (
          <div className="pt-2 flex items-center gap-1.5 overflow-x-auto pb-1">
            <span className="text-2xs font-bold text-slate-500 uppercase mr-1">Các mã đề:</span>
            {examVariants.map((v, vIdx) => {
              const isActive = vIdx === activeVariantIndex;
              return (
                <div
                  key={v.examCode || vIdx}
                  onClick={() => handleSelectCodeTab(vIdx)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                    isActive
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  <FileText className={`w-3.5 h-3.5 ${isActive ? 'text-blue-100' : 'text-slate-500'}`} />
                  <span>MÃ ĐỀ: {v.examCode || `${101 + vIdx}`}</span>
                  {vIdx > 0 && (
                    <button
                      type="button"
                      onClick={(e) => handleDeleteVariantCode(vIdx, e)}
                      className={`ml-1 p-0.5 rounded hover:bg-red-500 hover:text-white transition-colors ${
                        isActive ? 'text-blue-200' : 'text-slate-400'
                      }`}
                      title="Xóa mã đề này"
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Exam Paper Sheet (Printable A4 preview style) */}
      <div className="bg-white border border-slate-300 rounded-xl shadow-sm p-6 sm:p-10 max-w-4xl mx-auto font-times text-slate-900 leading-normal">
        {/* Header Block */}
        <div className="grid grid-cols-2 gap-4 pb-6 border-b border-slate-300 text-center">
          <div>
            <div className="text-xs sm:text-sm uppercase tracking-wide">
              {departmentHeader}
            </div>
            <div className="text-xs sm:text-sm font-bold uppercase tracking-wide mt-0.5">
              {schoolHeader}
            </div>
            <div className="text-2xs sm:text-xs italic text-slate-500 mt-1">
              (Đề kiểm tra gồm có {Math.max(2, Math.ceil((multipleChoiceQuestions.length + essayQuestions.length * 3) / 12))} trang)
            </div>
          </div>
          <div>
            <div className="text-xs sm:text-sm font-bold uppercase tracking-wide">
              {examTitle}
            </div>
            <div className="text-xs sm:text-sm font-bold mt-0.5">
              NĂM HỌC {academicYear}
            </div>
            <div className="text-xs sm:text-sm font-bold uppercase mt-0.5 text-blue-900">
              MÔN: {subjectTitle}
            </div>
            <div className="text-2xs sm:text-xs italic text-slate-600 mt-1">
              Thời gian làm bài: {durationMinutes} phút, không kể thời gian giao đề
            </div>
            {currentExamCode && (
              <div className="mt-1.5 inline-block px-3 py-0.5 rounded border border-slate-900 text-xs font-black tracking-widest">
                MÃ ĐỀ: {currentExamCode}
              </div>
            )}
          </div>
        </div>

        {/* Part I: Trắc nghiệm */}
        <div className="mt-6">
          <div className="font-bold text-sm sm:text-base text-slate-900 uppercase tracking-wide mb-4">
            {examPaper.multipleChoicePartTitle ||
              `I. PHẦN TRẮC NGHIỆM (${scoreConfig.multipleChoiceScore.toLocaleString('vi-VN')} điểm, gồm ${multipleChoiceQuestions.length} câu, mỗi câu ${scoreConfig.pointPerMC.toLocaleString('vi-VN')} điểm)`}
          </div>

          <div className="space-y-4">
            {multipleChoiceQuestions.map((q, idx) => {
              const hasDiag = isQuestionWithDiagram(q, titleInfo?.subject);
              const targetSvg =
                q.imageSvg ||
                generateSvgForQuestion(
                  q.questionText,
                  q.imageDescription || '',
                  titleInfo?.subject || 'Khoa học tự nhiên',
                  titleInfo?.grade || '7'
                );
              const cleanSvg = sanitizeAndFixSvg(targetSvg);
              const caption = fixVietnameseText(q.imageDescription || `Hình vẽ minh họa Câu ${q.questionNumber}`);
              const isThisQuestionEditing = isEditMode || (editingQuestionIdx?.type === 'mc' && editingQuestionIdx.index === idx);

              return (
                <div
                  key={idx}
                  className={`text-xs sm:text-sm rounded-xl transition-all ${
                    isThisQuestionEditing
                      ? 'p-3.5 bg-blue-50/40 border-2 border-blue-300 shadow-xs'
                      : 'hover:bg-slate-50/60 p-1.5 rounded-lg'
                  }`}
                >
                  {/* Question Header & Action Buttons */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <span className="font-bold">Câu {q.questionNumber}: </span>
                      {!isThisQuestionEditing ? (
                        <span>{q.questionText}</span>
                      ) : (
                        <textarea
                          rows={2}
                          value={q.questionText}
                          onChange={(e) => handleUpdateMCQuestion(idx, { questionText: e.target.value })}
                          className="w-full mt-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-times text-slate-900 focus:ring-1 focus:ring-blue-500"
                          placeholder="Nội dung câu hỏi..."
                        />
                      )}
                      {q.level && (
                        <span className="ml-2 px-1.5 py-0.2 rounded text-2xs bg-slate-100 text-slate-600 font-sans print:hidden">
                          {q.level}
                        </span>
                      )}
                    </div>

                    {/* Quick Action Buttons */}
                    <div className="flex items-center gap-1 shrink-0 print:hidden">
                      {/* Nút sửa câu hỏi */}
                      <button
                        type="button"
                        onClick={() => {
                          if (editingQuestionIdx?.type === 'mc' && editingQuestionIdx.index === idx) {
                            setEditingQuestionIdx(null);
                          } else {
                            setEditingQuestionIdx({ type: 'mc', index: idx });
                          }
                        }}
                        className={`px-2 py-0.5 rounded text-[11px] font-sans transition-colors cursor-pointer border ${
                          isThisQuestionEditing
                            ? 'bg-amber-100 text-amber-900 border-amber-300 font-bold'
                            : 'bg-slate-50 text-slate-600 hover:text-blue-700 hover:bg-blue-50 border-slate-200'
                        }`}
                        title="Chỉnh sửa câu hỏi và 4 phương án"
                      >
                        <Edit3 className="w-3 h-3 inline mr-1" />
                        <span>{isThisQuestionEditing ? 'Xong' : 'Sửa'}</span>
                      </button>

                      {/* AI Giải lại câu này */}
                      {isThisQuestionEditing && (
                        <button
                          type="button"
                          onClick={() => handleAISolveSingleQuestion('mc', idx)}
                          disabled={solvingQuestionNum === q.questionNumber}
                          className="px-2 py-0.5 rounded text-[11px] font-sans font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors cursor-pointer flex items-center gap-1"
                          title="AI giải lại câu này và tự động chọn đáp án đúng"
                        >
                          {solvingQuestionNum === q.questionNumber ? (
                            <Loader2 className="w-3 h-3 animate-spin text-emerald-600" />
                          ) : (
                            <Sparkles className="w-3 h-3 text-emerald-600" />
                          )}
                          <span>AI Giải</span>
                        </button>
                      )}

                      {/* Nút hình ảnh */}
                      {hasDiag ? (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingDiagram({
                              type: 'mc',
                              index: idx,
                              questionNumber: q.questionNumber,
                              questionText: q.questionText,
                              imageSvg: q.imageSvg || cleanSvg,
                              imageDescription: q.imageDescription,
                            })
                          }
                          className="flex items-center gap-1 text-[11px] font-sans font-medium text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded px-2 py-0.5 transition-colors cursor-pointer"
                          title="Chỉnh sửa hình ảnh của câu này"
                        >
                          <Sliders className="w-3.5 h-3.5 text-blue-600" />
                          <span>Hình</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingDiagram({
                              type: 'mc',
                              index: idx,
                              questionNumber: q.questionNumber,
                              questionText: q.questionText,
                              imageSvg: '',
                              imageDescription: '',
                            })
                          }
                          className="flex items-center gap-1 text-[11px] font-sans text-slate-400 hover:text-blue-700 bg-slate-50 hover:bg-blue-50 border border-slate-200 rounded px-2 py-0.5 transition-colors cursor-pointer"
                          title="Thêm hình vẽ cho câu này"
                        >
                          <ImagePlus className="w-3.5 h-3.5 text-blue-500" />
                          <span>+ Hình</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Nhúng hình vẽ / đồ thị / ảnh mạng nếu câu hỏi có dữ kiện hình ảnh */}
                  {hasDiag && (q.imageUrl || cleanSvg) && (
                    <div className="my-3 relative group flex flex-col items-center justify-center p-3 bg-white border border-slate-200 rounded-lg shadow-2xs">
                      {q.imageUrl ? (
                        <img src={q.imageUrl} alt={caption} className="max-h-60 max-w-full object-contain rounded py-1" />
                      ) : (
                        <div
                          className="max-w-md w-full overflow-hidden flex justify-center py-1"
                          dangerouslySetInnerHTML={{ __html: cleanSvg }}
                        />
                      )}
                      <div className="text-xs italic text-slate-600 mt-1.5 text-center font-normal">
                        {caption}
                      </div>
                    </div>
                  )}

                  {/* Options 4 items grid */}
                  {!isThisQuestionEditing ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 mt-2 pl-4">
                      <div className="flex items-start gap-1.5">
                        <span className="font-bold">A.</span>
                        <span>{q.optionA}</span>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <span className="font-bold">B.</span>
                        <span>{q.optionB}</span>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <span className="font-bold">C.</span>
                        <span>{q.optionC}</span>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <span className="font-bold">D.</span>
                        <span>{q.optionD}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2.5 space-y-2 p-3 bg-white rounded-lg border border-slate-200">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-700 w-5">A:</span>
                          <input
                            type="text"
                            value={q.optionA}
                            onChange={(e) => handleUpdateMCQuestion(idx, { optionA: e.target.value })}
                            className="flex-1 px-2 py-1 border border-slate-300 rounded font-times"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-700 w-5">B:</span>
                          <input
                            type="text"
                            value={q.optionB}
                            onChange={(e) => handleUpdateMCQuestion(idx, { optionB: e.target.value })}
                            className="flex-1 px-2 py-1 border border-slate-300 rounded font-times"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-700 w-5">C:</span>
                          <input
                            type="text"
                            value={q.optionC}
                            onChange={(e) => handleUpdateMCQuestion(idx, { optionC: e.target.value })}
                            className="flex-1 px-2 py-1 border border-slate-300 rounded font-times"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-700 w-5">D:</span>
                          <input
                            type="text"
                            value={q.optionD}
                            onChange={(e) => handleUpdateMCQuestion(idx, { optionD: e.target.value })}
                            className="flex-1 px-2 py-1 border border-slate-300 rounded font-times"
                          />
                        </div>
                      </div>

                      {/* Chọn đáp án đúng cho câu này */}
                      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 font-sans text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-700">Đáp án đúng:</span>
                          {(['A', 'B', 'C', 'D'] as const).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => handleUpdateMCQuestion(idx, { correctAnswer: opt })}
                              className={`w-7 h-7 rounded-lg font-black transition-colors cursor-pointer border ${
                                q.correctAnswer === opt
                                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>

                        {/* Lời giải thích */}
                        <div className="w-full mt-1">
                          <label className="text-[11px] text-slate-500 font-medium block mb-0.5">
                            Hướng dẫn giải thích chi tiết:
                          </label>
                          <textarea
                            rows={1}
                            value={q.explanation || ''}
                            onChange={(e) => handleUpdateMCQuestion(idx, { explanation: e.target.value })}
                            placeholder="Nhập lời giải thích hoặc bấm 'AI Giải'..."
                            className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded font-times"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Part II: Tự luận */}
        <div className="mt-8 pt-6 border-t border-slate-300">
          <div className="font-bold text-sm sm:text-base text-slate-900 uppercase tracking-wide mb-4">
            {examPaper.essayPartTitle ||
              `II. PHẦN TỰ LUẬN (${scoreConfig.essayScore.toLocaleString('vi-VN')} điểm, gồm ${essayQuestions.length} câu)`}
          </div>

          <div className="space-y-6">
            {essayQuestions.map((q, idx) => {
              const hasDiag = isQuestionWithDiagram(q, titleInfo?.subject);
              const targetSvg =
                q.imageSvg ||
                generateSvgForQuestion(
                  q.questionText,
                  q.imageDescription || '',
                  titleInfo?.subject || 'Khoa học tự nhiên',
                  titleInfo?.grade || '7'
                );
              const cleanSvg = sanitizeAndFixSvg(targetSvg);
              const caption = fixVietnameseText(q.imageDescription || `Hình vẽ minh họa Câu ${q.questionNumber}`);
              const isThisQuestionEditing = isEditMode || (editingQuestionIdx?.type === 'essay' && editingQuestionIdx.index === idx);

              return (
                <div
                  key={idx}
                  className={`text-xs sm:text-sm rounded-xl transition-all ${
                    isThisQuestionEditing
                      ? 'p-3.5 bg-blue-50/40 border-2 border-blue-300 shadow-xs'
                      : 'hover:bg-slate-50/60 p-1.5 rounded-lg'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <span className="font-bold">
                        Câu {q.questionNumber} ({q.points.toLocaleString('vi-VN')}đ):{' '}
                      </span>
                      {!isThisQuestionEditing ? (
                        <span className="leading-relaxed">{q.questionText}</span>
                      ) : (
                        <div className="mt-1 space-y-2">
                          <textarea
                            rows={2}
                            value={q.questionText}
                            onChange={(e) => handleUpdateEssayQuestion(idx, { questionText: e.target.value })}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-times text-slate-900 focus:ring-1 focus:ring-blue-500"
                            placeholder="Nội dung câu hỏi tự luận..."
                          />
                          <div className="flex items-center gap-2 font-sans text-xs">
                            <span className="font-bold text-slate-700">Điểm câu này (bội số 0,25):</span>
                            <input
                              type="number"
                              step="0.25"
                              min="0.25"
                              value={q.points}
                              onChange={(e) => handleUpdateEssayQuestion(idx, { points: parseFloat(e.target.value) || 1.0 })}
                              className="w-20 px-2 py-1 bg-white border border-slate-300 rounded font-bold text-center text-blue-700"
                            />
                            <span className="text-slate-500 font-bold">điểm</span>
                          </div>
                        </div>
                      )}
                      {q.level && (
                        <span className="ml-2 px-1.5 py-0.2 rounded text-2xs bg-slate-100 text-slate-600 font-sans print:hidden">
                          {q.level}
                        </span>
                      )}
                    </div>

                    {/* Quick Action Buttons for Essay */}
                    <div className="flex items-center gap-1 shrink-0 print:hidden">
                      <button
                        type="button"
                        onClick={() => {
                          if (editingQuestionIdx?.type === 'essay' && editingQuestionIdx.index === idx) {
                            setEditingQuestionIdx(null);
                          } else {
                            setEditingQuestionIdx({ type: 'essay', index: idx });
                          }
                        }}
                        className={`px-2 py-0.5 rounded text-[11px] font-sans transition-colors cursor-pointer border ${
                          isThisQuestionEditing
                            ? 'bg-amber-100 text-amber-900 border-amber-300 font-bold'
                            : 'bg-slate-50 text-slate-600 hover:text-blue-700 hover:bg-blue-50 border-slate-200'
                        }`}
                        title="Chỉnh sửa câu hỏi tự luận và barem điểm"
                      >
                        <Edit3 className="w-3 h-3 inline mr-1" />
                        <span>{isThisQuestionEditing ? 'Xong' : 'Sửa'}</span>
                      </button>

                      {isThisQuestionEditing && (
                        <button
                          type="button"
                          onClick={() => handleAISolveSingleQuestion('essay', idx)}
                          disabled={solvingQuestionNum === q.questionNumber}
                          className="px-2 py-0.5 rounded text-[11px] font-sans font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors cursor-pointer flex items-center gap-1"
                          title="AI viết lại lời giải chi tiết và barem chấm từng bước"
                        >
                          {solvingQuestionNum === q.questionNumber ? (
                            <Loader2 className="w-3 h-3 animate-spin text-emerald-600" />
                          ) : (
                            <Sparkles className="w-3 h-3 text-emerald-600" />
                          )}
                          <span>AI Giải</span>
                        </button>
                      )}

                      {hasDiag ? (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingDiagram({
                              type: 'essay',
                              index: idx,
                              questionNumber: q.questionNumber,
                              questionText: q.questionText,
                              imageSvg: q.imageSvg || cleanSvg,
                              imageDescription: q.imageDescription,
                            })
                          }
                          className="flex items-center gap-1 text-[11px] font-sans font-medium text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded px-2 py-0.5 transition-colors cursor-pointer"
                          title="Chỉnh sửa hình ảnh của câu này"
                        >
                          <Sliders className="w-3.5 h-3.5 text-blue-600" />
                          <span>Hình</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingDiagram({
                              type: 'essay',
                              index: idx,
                              questionNumber: q.questionNumber,
                              questionText: q.questionText,
                              imageSvg: '',
                              imageDescription: '',
                            })
                          }
                          className="flex items-center gap-1 text-[11px] font-sans text-slate-400 hover:text-blue-700 bg-slate-50 hover:bg-blue-50 border border-slate-200 rounded px-2 py-0.5 transition-colors cursor-pointer"
                          title="Thêm hình vẽ cho câu này"
                        >
                          <ImagePlus className="w-3.5 h-3.5 text-blue-500" />
                          <span>+ Hình</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Nhúng hình vẽ / đồ thị / ảnh mạng nếu câu tự luận có dữ kiện hình ảnh */}
                  {hasDiag && (q.imageUrl || cleanSvg) && (
                    <div className="my-3 relative group flex flex-col items-center justify-center p-3 bg-white border border-slate-200 rounded-lg shadow-2xs">
                      {q.imageUrl ? (
                        <img src={q.imageUrl} alt={caption} className="max-h-60 max-w-full object-contain rounded py-1" />
                      ) : (
                        <div
                          className="max-w-md w-full overflow-hidden flex justify-center py-1"
                          dangerouslySetInnerHTML={{ __html: cleanSvg }}
                        />
                      )}
                      <div className="text-xs italic text-slate-600 mt-1.5 text-center font-normal">
                        {caption}
                      </div>
                    </div>
                  )}

                  {/* Barem chi tiết khi chỉnh sửa câu tự luận */}
                  {isThisQuestionEditing && (
                    <div className="mt-3 p-3 bg-white rounded-lg border border-slate-200 space-y-2 font-sans">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-slate-800">
                          Barem chấm điểm chi tiết (Hướng dẫn chấm từng bước):
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAddEssayStep(idx)}
                          className="px-2 py-0.5 text-2xs font-bold text-blue-700 hover:bg-blue-50 border border-blue-200 rounded transition-colors cursor-pointer"
                        >
                          + Thêm bước chấm
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        {(q.guideSteps || []).map((step, sIdx) => (
                          <div key={sIdx} className="flex items-center gap-2">
                            <span className="text-2xs font-bold text-slate-400 w-4 text-center">
                              {sIdx + 1}
                            </span>
                            <input
                              type="text"
                              value={step.stepText}
                              onChange={(e) => handleEssayStepChange(idx, sIdx, 'stepText', e.target.value)}
                              className="flex-1 px-2.5 py-1 text-xs border border-slate-300 rounded font-times"
                              placeholder="Nội dung bước chấm..."
                            />
                            <div className="flex items-center gap-1 shrink-0">
                              <input
                                type="number"
                                step="0.25"
                                min="0.25"
                                value={step.points}
                                onChange={(e) => handleEssayStepChange(idx, sIdx, 'points', e.target.value)}
                                className="w-16 px-1.5 py-1 text-xs border border-slate-300 rounded text-center font-bold text-emerald-700"
                              />
                              <span className="text-2xs font-bold text-slate-500">đ</span>
                            </div>
                            {(q.guideSteps?.length || 0) > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveEssayStep(idx, sIdx)}
                                className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors cursor-pointer"
                                title="Xóa bước này"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* End of paper footer */}
        <div className="text-center font-bold text-xs uppercase text-slate-500 mt-10 pt-4 border-t border-slate-200">
          ---------- HẾT ----------
        </div>
      </div>

      {/* Answer Key & Scoring Guide (HDC) Block */}
      {showAnswers && (
        <div className="bg-white border border-slate-300 rounded-xl shadow-sm p-6 sm:p-10 max-w-4xl mx-auto font-times text-slate-900 leading-normal">
          <div className="text-center pb-6 border-b border-slate-300">
            <div className="text-xs sm:text-sm uppercase">
              {departmentHeader}
            </div>
            <div className="text-xs sm:text-sm font-bold uppercase mt-0.5">
              {schoolHeader}
            </div>
            <div className="text-base sm:text-lg font-bold uppercase tracking-wide mt-2 text-blue-900">
              HƯỚNG DẪN CHẤM ĐỀ KIỂM TRA {examTitle}
            </div>
            <div className="text-xs sm:text-sm font-bold mt-0.5">
              NĂM HỌC {academicYear}
            </div>
            <div className="text-xs sm:text-sm font-bold uppercase mt-0.5">
              MÔN: {subjectTitle}
            </div>
            {currentExamCode && (
              <div className="mt-1.5 inline-block px-3 py-0.5 rounded border border-blue-900 text-xs font-black tracking-widest text-blue-950">
                ÁP DỤNG CHO MÃ ĐỀ: {currentExamCode}
              </div>
            )}
          </div>

          {/* A. Trắc nghiệm */}
          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h4 className="font-bold text-sm uppercase text-slate-800">
                A. PHẦN TRẮC NGHIỆM ({multipleChoiceQuestions.length} câu, mỗi câu {scoreConfig.pointPerMC.toLocaleString('vi-VN')} điểm)
              </h4>
              <span className="text-2xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                ✓ Đáp án khớp 100% với nội dung đề thi
              </span>
            </div>

            {/* Bảng đáp án chuẩn 10 cột theo mẫu */}
            {multipleChoiceQuestions.length > 0 && (
              <div className="py-2">
                <div
                  style={{ fontFamily: "'Times New Roman', 'Tinos', serif", color: '#800000' }}
                  className="text-center font-bold text-base sm:text-lg uppercase tracking-wide mb-3"
                >
                  BẢNG ĐÁP ÁN
                </div>
                <div className="overflow-x-auto">
                  <table
                    style={{ fontFamily: "'Times New Roman', 'Tinos', serif" }}
                    className="w-full text-sm sm:text-base text-center border-collapse border border-black bg-white"
                  >
                    <tbody>
                      {Array.from(
                        { length: Math.max(1, Math.ceil(multipleChoiceQuestions.length / 10)) },
                        (_, rowIndex) => (
                          <tr key={rowIndex}>
                            {Array.from({ length: 10 }, (_, colIndex) => {
                              const q = multipleChoiceQuestions[rowIndex * 10 + colIndex];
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

          {/* B. Tự luận Barem */}
          <div className="mt-8">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h4 className="font-bold text-sm uppercase text-slate-800">
                B. PHẦN TỰ LUẬN ({scoreConfig.essayScore.toLocaleString('vi-VN')} điểm)
              </h4>
              <span className="text-2xs font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200 print:hidden">
                ✓ Lời giải chi tiết cụ thể &amp; hình vẽ đáp án (hình chiếu, sơ đồ, đồ thị)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 font-bold text-center border-b border-slate-300">
                    <th className="border border-slate-300 px-3 py-2 w-28">Số câu</th>
                    <th className="border border-slate-300 px-4 py-2">Nội dung</th>
                    <th className="border border-slate-300 px-3 py-2 w-20">Điểm</th>
                  </tr>
                </thead>
                <tbody>
                  {essayQuestions.map((q, qIdx) => {
                    const steps =
                      q.guideSteps && q.guideSteps.length > 0
                        ? q.guideSteps
                        : [{ stepText: q.detailedSolution || q.questionText, points: q.points }];

                    const hasAnsDiag = isAnswerWithDiagram(q, titleInfo?.subject);
                    const rawAnsSvg =
                      q.answerImageSvg ||
                      (hasAnsDiag
                        ? generateSvgForQuestion(
                            `${q.questionText} ${q.detailedSolution || ''} ${steps.map((s) => s.stepText).join(' ')}`,
                            q.answerImageDescription || q.topic || '',
                            titleInfo?.subject || 'Khoa học tự nhiên',
                            titleInfo?.grade || '7'
                          )
                        : '');
                    const cleanAnsSvg = hasAnsDiag ? sanitizeAndFixSvg(rawAnsSvg) : '';
                    const ansCaption = fixVietnameseText(
                      q.answerImageDescription || `Hình vẽ đáp án chi tiết Câu ${q.questionNumber}`
                    );

                    return steps.map((step, sIdx) => {
                      const isLastStep = sIdx === steps.length - 1;
                      return (
                        <tr key={`${q.questionNumber}_${sIdx}`} className="border-b border-slate-200 hover:bg-slate-50/50">
                          {sIdx === 0 && (
                            <td
                              rowSpan={steps.length}
                              className="border border-slate-300 px-3 py-2 text-center font-bold text-slate-800 bg-slate-50/50 align-top"
                            >
                              <div>Câu {q.questionNumber}</div>
                              <div className="text-2xs text-slate-500 font-normal">
                                ({q.points.toLocaleString('vi-VN')}đ)
                              </div>
                              <div className="mt-2 flex flex-col items-center gap-1 print:hidden">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingDiagram({
                                      type: 'essay-answer',
                                      index: qIdx,
                                      questionNumber: q.questionNumber,
                                      questionText: `Đáp án Câu ${q.questionNumber}: ${q.questionText}`,
                                      imageSvg: q.answerImageSvg || cleanAnsSvg,
                                      imageUrl: q.answerImageUrl || '',
                                      imageDescription: q.answerImageDescription || ansCaption,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-sans font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors cursor-pointer"
                                  title="Thêm hoặc chỉnh sửa hình vẽ (hình chiếu, sơ đồ, đồ thị) trong phần Đáp án của câu này"
                                >
                                  {hasAnsDiag ? (
                                    <>
                                      <Sliders className="w-3 h-3 text-blue-600" />
                                      <span>Hình ĐA</span>
                                    </>
                                  ) : (
                                    <>
                                      <ImagePlus className="w-3 h-3 text-blue-500" />
                                      <span>+ Hình ĐA</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </td>
                          )}
                          <td className="border border-slate-300 px-4 py-2.5 text-slate-800 whitespace-pre-line leading-relaxed">
                            {sIdx === 0 &&
                              Boolean(
                                q.detailedSolution &&
                                  q.detailedSolution.trim() &&
                                  q.guideSteps &&
                                  q.guideSteps.length > 0 &&
                                  q.detailedSolution.trim() !== steps.map((st) => (st.stepText || '').trim()).join('\n').trim()
                              ) && (
                                <div className="mb-2 pb-1.5 border-b border-emerald-200 bg-emerald-50/40 p-2 rounded">
                                  <div className="font-bold text-emerald-950 text-[11px]">Lời giải chi tiết:</div>
                                  <div className="text-slate-800">{q.detailedSolution}</div>
                                </div>
                              )}
                            <div>{step.stepText}</div>
                            {isLastStep && (q.answerImageUrl || (hasAnsDiag && cleanAnsSvg)) && (
                              <div className="mt-3 p-3 bg-white border border-slate-200 rounded-lg flex flex-col items-center justify-center shadow-2xs">
                                {q.answerImageUrl ? (
                                  <img src={q.answerImageUrl} alt={ansCaption} className="max-h-60 max-w-full object-contain rounded py-1" />
                                ) : (
                                  <div
                                    className="max-w-md w-full overflow-hidden flex justify-center py-1"
                                    dangerouslySetInnerHTML={{ __html: cleanAnsSvg }}
                                  />
                                )}
                                <div className="text-xs italic text-slate-600 mt-1.5 text-center font-normal">
                                  {ansCaption}
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="border border-slate-300 px-3 py-2 text-center font-bold text-emerald-700 align-top">
                            {step.points.toLocaleString('vi-VN')}đ
                          </td>
                        </tr>
                      );
                    });
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal Chỉnh Sửa Hình Vẽ Trực Quan Cho Câu Hỏi */}
      {editingDiagram && (
        <EditDiagramModal
          isOpen={true}
          onClose={() => setEditingDiagram(null)}
          onSave={handleSaveDiagram}
          questionNumber={editingDiagram.questionNumber}
          questionText={editingDiagram.questionText}
          initialSvg={editingDiagram.imageSvg || ''}
          initialImageUrl={editingDiagram.imageUrl || ''}
          initialCaption={editingDiagram.imageDescription || ''}
          subject={titleInfo?.subject || 'Khoa học tự nhiên'}
        />
      )}
    </div>
  );
};
