import React, { useState, useEffect, useRef } from 'react';
import { FullExamPlan, ScoreConfig } from '../types';
import { parseExcelCurriculum, parseWordCurriculum, ParsedCurriculumItem } from '../utils/fileParser';
import { generateGDPTObjectives } from '../utils/gdpt2018';
import { distributeQuestionsForUnits } from '../utils/calculations';
import {
  ChevronDown,
  ChevronUp,
  Sliders,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Info,
  RotateCcw,
  Sparkles,
  Check,
  Upload,
  FileSpreadsheet,
  FileText,
  Trash2,
  Eye,
  RefreshCw,
  BookOpen,
  FileCheck,
  AlertCircle,
  Layers,
  Plus,
} from 'lucide-react';
import {
  COMMON_SUBJECTS,
  COMMON_GRADES,
  COMMON_DURATIONS,
  COMMON_ACADEMIC_YEARS,
  COMMON_EXAM_TITLES,
  COMMON_SUB_SUBJECTS,
  createDefaultSubSubjects,
  balanceSubSubjectsToOverall,
} from '../utils/examPresets';


interface ExamMetaFormProps {
  plan: FullExamPlan;
  onUpdatePlan: (updated: FullExamPlan) => void;
}

export const ExamMetaForm: React.FC<ExamMetaFormProps> = ({ plan, onUpdatePlan }) => {
  const [isExpanded, setIsExpanded] = useState(true);

  // Draft local state for format score inputs to allow comfortable typing
  const [draftScores, setDraftScores] = useState({
    multipleChoiceScore: String(plan.scoreSettings.multipleChoiceScore ?? 3.0),
    trueFalseScore: String(plan.scoreSettings.trueFalseScore ?? 2.0),
    shortAnswerScore: String(plan.scoreSettings.shortAnswerScore ?? 2.0),
    essayScore: String(plan.scoreSettings.essayScore ?? 3.0),
  });

  // Keep draft in sync if plan.scoreSettings changes from external source (like reset or preset)
  useEffect(() => {
    setDraftScores({
      multipleChoiceScore: String(plan.scoreSettings.multipleChoiceScore ?? 0),
      trueFalseScore: String(plan.scoreSettings.trueFalseScore ?? 0),
      shortAnswerScore: String(plan.scoreSettings.shortAnswerScore ?? 0),
      essayScore: String(plan.scoreSettings.essayScore ?? 0),
    });
  }, [
    plan.scoreSettings.multipleChoiceScore,
    plan.scoreSettings.trueFalseScore,
    plan.scoreSettings.shortAnswerScore,
    plan.scoreSettings.essayScore,
  ]);

  // Mode for manual cognitive level input: Percentage (%) or Points (đ)
  const [ratioInputMode, setRatioInputMode] = useState<'percent' | 'points'>('percent');

  // Modal state when user inputs score structure with total != 10 (both < 10 and > 10)
  const [scoreMismatchModal, setScoreMismatchModal] = useState<{
    candidateScores: {
      multipleChoiceScore: number;
      trueFalseScore: number;
      shortAnswerScore: number;
      essayScore: number;
    };
    candidateTotal: number;
    difference: number;
  } | null>(null);

  // Status/feedback notification message
  const [scoreAlert, setScoreAlert] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);

  // File upload state for Word/Excel curriculum import
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [parsedPreview, setParsedPreview] = useState<ParsedCurriculumItem[] | null>(null);
  const [previewFileName, setPreviewFileName] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadError(null);

    try {
      const fileNameLower = file.name.toLowerCase();
      let parsed: ParsedCurriculumItem[] = [];

      if (fileNameLower.endsWith('.xlsx') || fileNameLower.endsWith('.xls')) {
        parsed = await parseExcelCurriculum(file);
      } else if (fileNameLower.endsWith('.docx')) {
        parsed = await parseWordCurriculum(file, {
          subject: plan.titleInfo.subject,
          grade: plan.titleInfo.grade,
        });
      } else {
        throw new Error('Chỉ hỗ trợ tải lên file Word (.docx) hoặc Excel (.xlsx, .xls)');
      }

      if (!parsed || parsed.length === 0) {
        throw new Error('Không trích xuất được danh sách nội dung bài học nào từ file.');
      }

      setParsedPreview(parsed);
      setPreviewFileName(file.name);
    } catch (err: any) {
      console.error('Lỗi khi đọc file tài liệu:', err);
      setUploadError(err.message || 'Lỗi khi đọc file tài liệu');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleApplyUploadedCurriculum = (itemsToApply?: ParsedCurriculumItem[]) => {
    const items = itemsToApply || parsedPreview;
    if (!items || items.length === 0) return;

    const totalScore = plan.scoreSettings.totalScore || 10.0;
    const numItems = items.length;
    const unassignedCount = items.filter((it) => !it.allocatedScore).length;
    const sumAssigned = items.reduce((acc, it) => acc + (it.allocatedScore || 0), 0);
    const remaining = Math.max(0, totalScore - sumAssigned);
    const defaultPerItem =
      unassignedCount > 0
        ? Number((remaining / unassignedCount).toFixed(2))
        : Number((totalScore / numItems).toFixed(2));

    const newUnitItems = items.map((it, idx) => {
      const hasFileObjectives = Boolean(
        it.learningObjectives?.recognition?.trim() ||
          it.learningObjectives?.comprehension?.trim() ||
          it.learningObjectives?.application?.trim()
      );
      return {
        id: `up_${Date.now()}_${idx}`,
        topicName: it.topicName || 'Chủ đề kiến thức',
        unitName: it.unitName,
        allocatedScore: it.allocatedScore && it.allocatedScore > 0 ? it.allocatedScore : defaultPerItem,
        userProvidedObjectives: hasFileObjectives || undefined,
        learningObjectives: it.learningObjectives,
        multipleChoice: { recognition: 0, comprehension: 0, application: 0 },
        trueFalse: { recognition: 0, comprehension: 0, application: 0 },
        shortAnswer: { recognition: 0, comprehension: 0, application: 0 },
        essay: { recognition: 0, comprehension: 0, application: 0 },
      };
    });

    // Phân bổ câu hỏi theo thang điểm hiện tại
    const distributed = distributeQuestionsForUnits(newUnitItems, plan.scoreSettings);

    onUpdatePlan({
      ...plan,
      items: distributed,
      uploadedCurriculumSource: {
        fileName: previewFileName,
        uploadedAt:
          new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) +
          ' ' +
          new Date().toLocaleDateString('vi-VN'),
        itemCount: items.length,
      },
    });

    setParsedPreview(null);
    setScoreAlert({
      type: 'success',
      message: `✓ Đã cập nhật thành công ${items.length} bài học và Yêu cầu cần đạt từ file "${previewFileName}" vào Ma trận và Bản đặc tả!`,
    });
  };

  const handleClearUploadedCurriculum = () => {
    const standardizedItems = plan.items.map((it) => ({
      ...it,
      learningObjectives: generateGDPTObjectives(
        it.unitName,
        it.topicName,
        plan.titleInfo.subject,
        plan.titleInfo.grade
      ),
    }));
    const newPlan = { ...plan, items: standardizedItems };
    delete newPlan.uploadedCurriculumSource;
    onUpdatePlan(newPlan);

    setScoreAlert({
      type: 'success',
      message: '✓ Đã chuyển về chế độ chuẩn hóa Yêu cầu cần đạt CT GDPT 2018 theo môn và cấp học.',
    });
  };

  const handleTitleChange = (field: keyof FullExamPlan['titleInfo'], value: any) => {
    onUpdatePlan({
      ...plan,
      titleInfo: {
        ...plan.titleInfo,
        [field]: value,
      },
    });
  };

  // When typing into format score inputs
  const handleDraftScoreChange = (field: keyof typeof draftScores, rawVal: string) => {
    setDraftScores((prev) => ({
      ...prev,
      [field]: rawVal,
    }));
    // Clear alert when user starts re-typing
    if (scoreAlert?.type === 'error') {
      setScoreAlert(null);
    }
  };

  // When user finishes typing or leaves the score input (onBlur / Enter)
  const handleScoreCommit = () => {
    const mc = Math.max(0, parseFloat(draftScores.multipleChoiceScore) || 0);
    const tf = Math.max(0, parseFloat(draftScores.trueFalseScore) || 0);
    const sa = Math.max(0, parseFloat(draftScores.shortAnswerScore) || 0);
    const es = Math.max(0, parseFloat(draftScores.essayScore) || 0);
    const candidateTotal = Number((mc + tf + sa + es).toFixed(2));

    // If total score != 10: TRIGGER WARNING/CONFIRMATION MODAL for BOTH < 10 and > 10
    if (candidateTotal !== 10) {
      setScoreMismatchModal({
        candidateScores: {
          multipleChoiceScore: mc,
          trueFalseScore: tf,
          shortAnswerScore: sa,
          essayScore: es,
        },
        candidateTotal,
        difference: Number((candidateTotal - 10).toFixed(2)),
      });
      return;
    }

    // If total score is exactly 10
    const newSettings: ScoreConfig = {
      ...plan.scoreSettings,
      multipleChoiceScore: mc,
      trueFalseScore: tf,
      shortAnswerScore: sa,
      essayScore: es,
      totalScore: 10.0,
    };

    onUpdatePlan({
      ...plan,
      scoreSettings: newSettings,
    });

    setScoreAlert({
      type: 'success',
      message: '✓ Cấu trúc thang điểm đã chuẩn 10,0 điểm.',
    });
  };

  // User confirms allowing score != 10
  const handleConfirmScoreMismatch = () => {
    if (!scoreMismatchModal) return;
    const { candidateScores, candidateTotal } = scoreMismatchModal;

    const newSettings: ScoreConfig = {
      ...plan.scoreSettings,
      multipleChoiceScore: candidateScores.multipleChoiceScore,
      trueFalseScore: candidateScores.trueFalseScore,
      shortAnswerScore: candidateScores.shortAnswerScore,
      essayScore: candidateScores.essayScore,
      totalScore: candidateTotal,
    };

    onUpdatePlan({
      ...plan,
      scoreSettings: newSettings,
    });

    setScoreMismatchModal(null);
    setScoreAlert({
      type: 'warning',
      message: `✓ Đã xác nhận sử dụng thang điểm ${candidateTotal.toFixed(1).replace('.', ',')} điểm (${candidateTotal > 10 ? 'lớn hơn 10 điểm' : 'nhỏ hơn 10 điểm'}).`,
    });
  };

  // User cancels/rejects score != 10: DO NOT ALLOW and demand re-entry
  const handleRejectScoreMismatch = () => {
    if (!scoreMismatchModal) return;
    const rejectedTotal = scoreMismatchModal.candidateTotal;

    // Revert draftScores back to current plan.scoreSettings
    setDraftScores({
      multipleChoiceScore: String(plan.scoreSettings.multipleChoiceScore ?? 3.0),
      trueFalseScore: String(plan.scoreSettings.trueFalseScore ?? 2.0),
      shortAnswerScore: String(plan.scoreSettings.shortAnswerScore ?? 2.0),
      essayScore: String(plan.scoreSettings.essayScore ?? 3.0),
    });

    setScoreMismatchModal(null);
    setScoreAlert({
      type: 'error',
      message: `❌ Cấu trúc thang điểm không đúng (tổng ${rejectedTotal.toFixed(1).replace('.', ',')} đ ${rejectedTotal > 10 ? 'vượt quá 10 điểm' : 'nhỏ hơn 10 điểm'}). Đã hủy thao tác, không cho phép nhập. Vui lòng nhập lại để tổng bằng 10,0 điểm.`,
    });
  };

  // Auto balance difference to Essay (Tự luận) so total becomes 10
  const handleAutoFillTo10 = () => {
    const mc = scoreMismatchModal ? scoreMismatchModal.candidateScores.multipleChoiceScore : (plan.scoreSettings.multipleChoiceScore || 0);
    const tf = scoreMismatchModal ? scoreMismatchModal.candidateScores.trueFalseScore : (plan.scoreSettings.trueFalseScore || 0);
    const sa = scoreMismatchModal ? scoreMismatchModal.candidateScores.shortAnswerScore : (plan.scoreSettings.shortAnswerScore || 0);
    const newEssay = Number(Math.max(0, 10 - (mc + tf + sa)).toFixed(2));

    const newSettings: ScoreConfig = {
      ...plan.scoreSettings,
      multipleChoiceScore: mc,
      trueFalseScore: tf,
      shortAnswerScore: sa,
      essayScore: newEssay,
      totalScore: 10.0,
    };

    onUpdatePlan({
      ...plan,
      scoreSettings: newSettings,
    });

    setDraftScores({
      multipleChoiceScore: String(mc),
      trueFalseScore: String(tf),
      shortAnswerScore: String(sa),
      essayScore: String(newEssay),
    });

    if (scoreMismatchModal) {
      setScoreMismatchModal(null);
    }

    setScoreAlert({
      type: 'success',
      message: '✓ Đã tự động cân bằng vào phần Tự luận để đạt chuẩn 10,0 điểm.',
    });
  };

  // Presets for score formats (Cấu trúc thang điểm từng dạng câu hỏi nhanh)
  const applyScorePreset = (preset: 'standard7991' | 'mcAndEssay' | 'halfAndHalf' | 'allMc' | 'pureEssay' | 'allMC4Options') => {
    let mc = 3.0;
    let tf = 2.0;
    let sa = 2.0;
    let es = 3.0;
    let pMC = plan.scoreSettings.pointPerMC ?? 0.25;
    let pTF = plan.scoreSettings.pointPerTF ?? 1.0;
    let pSA = plan.scoreSettings.pointPerSA ?? 0.5;
    let pES = plan.scoreSettings.pointPerEssay ?? 1.0;

    if (preset === 'standard7991') {
      mc = 3.0;
      tf = 2.0;
      sa = 2.0;
      es = 3.0;
      pMC = 0.25;
      pTF = 1.0;
      pSA = 0.5;
      pES = 1.0;
    } else if (preset === 'mcAndEssay') {
      mc = 7.0;
      tf = 0;
      sa = 0;
      es = 3.0;
      pMC = 0.25;
      pES = 1.0;
    } else if (preset === 'halfAndHalf') {
      mc = 5.0;
      tf = 0;
      sa = 0;
      es = 5.0;
      pMC = 0.25;
      pES = 1.0;
    } else if (preset === 'allMc') {
      mc = 7.0;
      tf = 3.0;
      sa = 0;
      es = 0;
      pMC = 0.25;
      pTF = 1.0;
    } else if (preset === 'pureEssay') {
      mc = 0;
      tf = 0;
      sa = 0;
      es = 10.0;
      pES = 2.0;
    } else if (preset === 'allMC4Options') {
      mc = 10.0;
      tf = 0;
      sa = 0;
      es = 0;
      pMC = 0.25;
    }

    const newSettings: ScoreConfig = {
      ...plan.scoreSettings,
      multipleChoiceScore: mc,
      trueFalseScore: tf,
      shortAnswerScore: sa,
      essayScore: es,
      totalScore: 10.0,
      pointPerMC: pMC,
      pointPerTF: pTF,
      pointPerSA: pSA,
      pointPerEssay: pES,
    };

    onUpdatePlan({
      ...plan,
      scoreSettings: newSettings,
    });

    setDraftScores({
      multipleChoiceScore: String(mc),
      trueFalseScore: String(tf),
      shortAnswerScore: String(sa),
      essayScore: String(es),
    });

    if (scoreMismatchModal) {
      setScoreMismatchModal(null);
    }

    setScoreAlert({
      type: 'success',
      message: '✓ Đã áp dụng mẫu cấu trúc thang điểm 10,0 điểm chuẩn.',
    });
  };

  // Cài đặt số điểm cho mỗi câu hỏi
  const handlePointPerQuestionChange = (
    field: 'pointPerMC' | 'pointPerTF' | 'pointPerSA' | 'pointPerEssay',
    value: number
  ) => {
    const val = isNaN(value) || value <= 0 ? 0.25 : value;
    onUpdatePlan({
      ...plan,
      scoreSettings: {
        ...plan.scoreSettings,
        [field]: val,
      },
    });
  };

  // Manual change of cognitive level percentage
  const handleRatioPercentChange = (field: 'ratioRecognition' | 'ratioComprehension' | 'ratioApplication', value: number) => {
    const val = isNaN(value) ? 0 : Math.max(0, Math.min(100, value));
    onUpdatePlan({
      ...plan,
      scoreSettings: {
        ...plan.scoreSettings,
        [field]: val,
      },
    });
  };

  // Manual change of cognitive level points (Auto converts to %)
  const handleRatioPointsChange = (field: 'ratioRecognition' | 'ratioComprehension' | 'ratioApplication', pointsVal: number) => {
    const pts = isNaN(pointsVal) ? 0 : Math.max(0, pointsVal);
    const totalScore = plan.scoreSettings.totalScore || 10;
    const computedPercent = Math.round((pts / totalScore) * 100);
    onUpdatePlan({
      ...plan,
      scoreSettings: {
        ...plan.scoreSettings,
        [field]: Math.min(100, computedPercent),
      },
    });
  };

  // Auto balance cognitive levels to 100%
  const handleAutoBalanceRatios = () => {
    const rec = plan.scoreSettings.ratioRecognition || 0;
    const comp = plan.scoreSettings.ratioComprehension || 0;
    const remainder = Math.max(0, 100 - (rec + comp));

    onUpdatePlan({
      ...plan,
      scoreSettings: {
        ...plan.scoreSettings,
        ratioApplication: remainder,
      },
    });
  };

  const totalRatio =
    (plan.scoreSettings.ratioRecognition || 0) +
    (plan.scoreSettings.ratioComprehension || 0) +
    (plan.scoreSettings.ratioApplication || 0);

  const totalScoreCurrent = plan.scoreSettings.totalScore || 10.0;

  // Điểm số và số điểm mỗi câu hỏi
  const mcScoreVal = Math.max(0, parseFloat(draftScores.multipleChoiceScore) || 0);
  const tfScoreVal = Math.max(0, parseFloat(draftScores.trueFalseScore) || 0);
  const saScoreVal = Math.max(0, parseFloat(draftScores.shortAnswerScore) || 0);
  const esScoreVal = Math.max(0, parseFloat(draftScores.essayScore) || 0);

  const pointPerMC = plan.scoreSettings.pointPerMC ?? 0.25;
  const pointPerTF = plan.scoreSettings.pointPerTF ?? 1.0;
  const pointPerSA = plan.scoreSettings.pointPerSA ?? 0.5;
  const pointPerEssay = plan.scoreSettings.pointPerEssay ?? 1.0;

  // DỰA VÀO SỐ ĐIỂM MỖI CÂU VÀ TỔNG ĐIỂM CỦA MỖI PHẦN:
  const countMC = mcScoreVal > 0 && pointPerMC > 0 ? Math.round(mcScoreVal / pointPerMC) : 0;
  // LƯU Ý TUYỆT ĐỐI: Loại câu hỏi Đúng - Sai thì mỗi câu bắt buộc có 4 ý
  const countTFCau = tfScoreVal > 0 && pointPerTF > 0 ? Math.round(tfScoreVal / pointPerTF) : 0;
  const countTFY = countTFCau * 4;
  const countSA = saScoreVal > 0 && pointPerSA > 0 ? Math.round(saScoreVal / pointPerSA) : 0;
  const countES = esScoreVal > 0 && pointPerEssay > 0 ? Math.max(1, Math.round(esScoreVal / pointPerEssay)) : 0;

  const totalCalculatedQuestions = countMC + countTFCau + countSA + countES;
  const totalCalculatedSubQuestions = countMC + countTFY + countSA + countES;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm mb-6 overflow-hidden">
      {/* Top Header Bar of Settings */}
      <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 bg-blue-600 text-white rounded-lg shadow-2xs">
            <Sliders className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-tight">
              Cài đặt thông tin đề kiểm tra & Thang điểm
            </h2>
            <p className="text-[11px] text-slate-500">
              {plan.titleInfo.departmentName} | {plan.titleInfo.schoolName} | MÔN {plan.titleInfo.subject} LỚP {plan.titleInfo.grade} ({plan.titleInfo.academicYear})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <span>{isExpanded ? 'Thu gọn cài đặt' : 'Mở rộng cài đặt'}</span>
            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Main Settings Body */}
      {isExpanded && (
        <div className="p-5 space-y-4">
          {/* Row 1: Administrative metadata - Defaults explicitly configured */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            {/* 1. Cơ quan chủ quản */}
            <div className="lg:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Cơ quan chủ quản</label>
              <input
                type="text"
                value={plan.titleInfo.departmentName}
                onChange={(e) => handleTitleChange('departmentName', e.target.value)}
                className="w-full px-3 py-2 bg-slate-50/60 hover:bg-white focus:bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden transition-colors font-medium text-slate-900"
                placeholder="ỦY BAN NHÂN DÂN PHƯỜNG BÁCH QUANG"
              />
            </div>

            {/* 2. Trường */}
            <div className="lg:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Trường THCS / TH&THCS</label>
              <input
                type="text"
                value={plan.titleInfo.schoolName}
                onChange={(e) => handleTitleChange('schoolName', e.target.value)}
                className="w-full px-3 py-2 bg-slate-50/60 hover:bg-white focus:bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden transition-colors font-medium text-slate-900"
                placeholder="TRƯỜNG TH&THCS BÁCH QUANG"
              />
            </div>

            {/* 3. Môn học */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">Môn học</label>
                <select
                  value={COMMON_SUBJECTS.includes(plan.titleInfo.subject) ? plan.titleInfo.subject : ''}
                  onChange={(e) => e.target.value && handleTitleChange('subject', e.target.value)}
                  className="text-[10px] text-blue-700 bg-blue-50/70 border border-blue-200 rounded px-1 py-0.5 font-bold cursor-pointer hover:bg-blue-100"
                  title="Chọn nhanh môn học chuẩn"
                >
                  <option value="">Chọn nhanh</option>
                  {COMMON_SUBJECTS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                list="exam-meta-subject-list"
                value={plan.titleInfo.subject}
                onChange={(e) => handleTitleChange('subject', e.target.value)}
                className="w-full px-3 py-2 bg-slate-50/60 hover:bg-white focus:bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden transition-colors font-bold text-slate-900 uppercase"
                placeholder="KHTN"
              />
              <datalist id="exam-meta-subject-list">
                {COMMON_SUBJECTS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            {/* 4. Lớp */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">Lớp</label>
                <span className="text-[10px] text-slate-500 font-medium">Khối 6-12</span>
              </div>
              <input
                type="text"
                list="exam-meta-grade-list"
                value={plan.titleInfo.grade}
                onChange={(e) => handleTitleChange('grade', e.target.value)}
                className="w-full px-3 py-2 bg-slate-50/60 hover:bg-white focus:bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden transition-colors font-bold text-slate-900 text-center"
                placeholder="9"
              />
              <datalist id="exam-meta-grade-list">
                {COMMON_GRADES.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
              <div className="flex flex-wrap gap-1 mt-1 justify-center">
                {COMMON_GRADES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => handleTitleChange('grade', g)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                      String(plan.titleInfo.grade).trim() === g
                        ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-blue-50 hover:text-blue-700'
                    }`}
                  >
                    L{g}
                  </button>
                ))}
              </div>
            </div>

            {/* 5. Năm học */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">Năm học</label>
                <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-1 rounded">2026-2027</span>
              </div>
              <input
                type="text"
                list="exam-meta-year-list"
                value={plan.titleInfo.academicYear}
                onChange={(e) => handleTitleChange('academicYear', e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden font-medium text-slate-900 text-center"
                placeholder="2026 - 2027"
              />
              <datalist id="exam-meta-year-list">
                {COMMON_ACADEMIC_YEARS.map((y) => (
                  <option key={y} value={y} />
                ))}
              </datalist>
              <div className="flex flex-wrap gap-1 mt-1 justify-center">
                {COMMON_ACADEMIC_YEARS.slice(0, 2).map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => handleTitleChange('academicYear', y)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                      plan.titleInfo.academicYear === y
                        ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {y}
                  </button>
                ))}
              </div>
            </div>

            {/* 6. Thời gian (phút) */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">Thời gian (phút)</label>
                <span className="text-[10px] text-slate-500 font-medium">Chọn nhanh</span>
              </div>
              <input
                type="number"
                min="15"
                max="180"
                list="exam-meta-duration-list"
                value={plan.titleInfo.durationMinutes}
                onChange={(e) => handleTitleChange('durationMinutes', parseInt(e.target.value) || 45)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden font-medium text-slate-900 text-center"
                placeholder="90"
              />
              <datalist id="exam-meta-duration-list">
                {COMMON_DURATIONS.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
              <div className="flex flex-wrap gap-1 mt-1 justify-center">
                {COMMON_DURATIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleTitleChange('durationMinutes', d)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                      plan.titleInfo.durationMinutes === d
                        ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-blue-50 hover:text-blue-700'
                    }`}
                  >
                    {d}p
                  </button>
                ))}
              </div>
            </div>

            {/* 7. Tên kì kiểm tra */}
            <div className="lg:col-span-4">
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">Tên kì kiểm tra</label>
                <select
                  value={COMMON_EXAM_TITLES.includes(plan.titleInfo.examTitle) ? plan.titleInfo.examTitle : ''}
                  onChange={(e) => e.target.value && handleTitleChange('examTitle', e.target.value)}
                  className="text-[10px] text-blue-700 bg-blue-50/70 border border-blue-200 rounded px-1.5 py-0.5 font-bold cursor-pointer hover:bg-blue-100"
                  title="Chọn nhanh kì kiểm tra chuẩn"
                >
                  <option value="">Chọn nhanh kì kiểm tra</option>
                  {COMMON_EXAM_TITLES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                list="exam-title-presets-list"
                value={plan.titleInfo.examTitle}
                onChange={(e) => handleTitleChange('examTitle', e.target.value)}
                className="w-full px-3 py-2 bg-slate-50/60 hover:bg-white focus:bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden transition-colors font-medium text-slate-900"
                placeholder="KIỂM TRA CUỐI HỌC KÌ I"
              />
              <datalist id="exam-title-presets-list">
                {COMMON_EXAM_TITLES.map((t) => (
                  <option key={t} value={t} />
                ))}
                <option value="KIỂM TRA ĐỊNH KÌ HỌC KÌ I" />
                <option value="MA TRẬN, ĐẶC TẢ ĐỀ KIỂM TRA ĐỊNH KÌ" />
              </datalist>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {COMMON_EXAM_TITLES.map((title) => (
                  <button
                    key={title}
                    type="button"
                    onClick={() => handleTitleChange('examTitle', title)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                      plan.titleInfo.examTitle === title
                        ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50 hover:text-blue-700'
                    }`}
                  >
                    {title}
                  </button>
                ))}
              </div>
            </div>
          </div>


          {/* KHUNG TẢI LÊN FILE WORD / EXCEL CHỨA NỘI DUNG & YÊU CẦU CẦN ĐẠT */}
          <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-3.5 transition-all">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <Upload className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <span>Tải lên file Word (.docx) hoặc Excel (.xlsx, .xls) chứa Nội dung & YCCĐ</span>
                    <span className="text-[10px] font-semibold text-slate-500 bg-slate-200/70 px-1.5 py-0.2 rounded">Tùy chọn</span>
                  </h4>
                  <p className="text-[11px] text-slate-600">
                    Khi tạo Bản đặc tả, hệ thống sẽ ưu tiên sử dụng chính xác Yêu cầu cần đạt bạn tải lên. Nếu không tải file, Bản đặc tả sẽ tự động lấy chuẩn Chương trình GDPT 2018 theo môn và cấp học.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".docx,.xlsx,.xls"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:bg-blue-300 text-white font-semibold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer"
                >
                  {isUploading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang đọc file...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      <span>Chọn file Word / Excel</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Thông báo lỗi khi tải file */}
            {uploadError && (
              <div className="mt-2 p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{uploadError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setUploadError(null)}
                  className="text-xs font-bold text-rose-600 hover:text-rose-800 cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            )}

            {/* Trạng thái nếu đang áp dụng file đã tải lên trước đó */}
            {plan.uploadedCurriculumSource && !parsedPreview && (
              <div className="mt-2.5 p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div>
                    <span className="font-bold">Đang áp dụng Yêu cầu cần đạt từ file: </span>
                    <span className="underline font-semibold">{plan.uploadedCurriculumSource.fileName}</span>
                    <span className="text-[11px] text-emerald-700 ml-1.5">
                      ({plan.uploadedCurriculumSource.itemCount} bài học - nạp lúc {plan.uploadedCurriculumSource.uploadedAt})
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2 py-1 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded font-semibold text-[11px] transition-colors cursor-pointer"
                  >
                    Đổi file khác
                  </button>
                  <button
                    type="button"
                    onClick={handleClearUploadedCurriculum}
                    className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded font-semibold text-[11px] transition-colors cursor-pointer"
                    title="Xóa file tải lên và chuyển về Yêu cầu cần đạt chuẩn GDPT 2018 mặc định"
                  >
                    Bỏ file, dùng chuẩn GDPT 2018
                  </button>
                </div>
              </div>
            )}

            {/* BẢNG XEM TRƯỚC (PREVIEW) KHI VỪA ĐỌC XONG FILE */}
            {parsedPreview && (
              <div className="mt-3 bg-white border border-blue-200 rounded-xl p-3 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2 pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-blue-600" />
                    <div>
                      <span className="font-bold text-xs text-blue-950">
                        Xem trước nội dung trích xuất từ file: <strong>{previewFileName}</strong>
                      </span>
                      <span className="text-[11px] text-slate-500 ml-1.5">
                        (Tìm thấy {parsedPreview.length} bài học / nội dung)
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleApplyUploadedCurriculum()}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-bold transition-colors shadow-2xs cursor-pointer flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Áp dụng vào Đề kiểm tra & Bản đặc tả</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setParsedPreview(null)}
                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Đóng
                    </button>
                  </div>
                </div>

                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-[11px]">
                  {parsedPreview.map((item, idx) => (
                    <div key={idx} className="py-2 flex flex-col md:flex-row md:items-start justify-between gap-2">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-600 inline-flex items-center justify-center font-bold text-[10px]">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-slate-900">{item.unitName}</span>
                          <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                            {item.topicName}
                          </span>
                          {item.allocatedScore && (
                            <span className="text-[10px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded font-bold border border-blue-200">
                              {item.allocatedScore}đ
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mt-1 text-[10px] text-slate-600 pl-7">
                          <div className="bg-amber-50/50 p-1.5 rounded border border-amber-100">
                            <span className="font-bold text-amber-900 block mb-0.5">Nhận biết:</span>
                            <span className="whitespace-pre-line line-clamp-2">{item.learningObjectives.recognition}</span>
                          </div>
                          <div className="bg-sky-50/50 p-1.5 rounded border border-sky-100">
                            <span className="font-bold text-sky-900 block mb-0.5">Thông hiểu:</span>
                            <span className="whitespace-pre-line line-clamp-2">{item.learningObjectives.comprehension}</span>
                          </div>
                          <div className="bg-rose-50/50 p-1.5 rounded border border-rose-100">
                            <span className="font-bold text-rose-900 block mb-0.5">Vận dụng:</span>
                            <span className="whitespace-pre-line line-clamp-2">{item.learningObjectives.application}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Feedback alert banner */}
          {scoreAlert && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 transition-all ${
                scoreAlert.type === 'error'
                  ? 'bg-rose-50 border-rose-300 text-rose-900 font-medium'
                  : scoreAlert.type === 'warning'
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {scoreAlert.type === 'error' ? (
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                ) : scoreAlert.type === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                ) : (
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                <span>{scoreAlert.message}</span>
              </div>

              {scoreAlert.type === 'warning' && (
                <button
                  type="button"
                  onClick={handleAutoFillTo10}
                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded font-semibold text-[11px] shrink-0 transition-colors"
                >
                  Tự động bù vào Tự luận để tròn 10đ
                </button>
              )}
            </div>
          )}

          {/* Row 2: CẤU TRÚC THANG ĐIỂM VÀ TỈ LỆ ĐIỂM (Hỗ trợ mẫu + nhập thủ công) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs items-start">
            {/* BOX 1: CẤU TRÚC THANG ĐIỂM (Cho phép chọn mẫu và nhập thủ công, cảnh báo nếu > 10) */}
            <div className="lg:col-span-6 bg-blue-50/70 p-4 rounded-xl border border-blue-200/90">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <span className="font-bold text-blue-950 text-xs uppercase tracking-tight block">
                    1. Cấu trúc thang điểm từng dạng câu hỏi:
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Nhập điểm cho từng phần (bấm phím Enter hoặc rời ô để lưu)
                  </span>
                </div>
                <span
                  className={`text-[11px] px-2.5 py-1 rounded-lg font-bold ${
                    plan.scoreSettings.totalScore === 10
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : plan.scoreSettings.totalScore > 10
                      ? 'bg-purple-100 text-purple-900 border border-purple-300'
                      : 'bg-amber-100 text-amber-900 border border-amber-300'
                  }`}
                >
                  Tổng: {plan.scoreSettings.totalScore.toFixed(1).replace('.', ',')} đ
                </span>
              </div>

              {/* Tùy chọn lựa chọn nhanh có sẵn cho cấu trúc thang điểm */}
              <div className="mb-3 pt-1">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-semibold text-slate-700">
                    ⚡ Tùy chọn lựa chọn nhanh có sẵn:
                  </span>
                  <span className="text-[10px] text-slate-500">Bấm để áp dụng nhanh chuẩn 10đ</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyScorePreset('standard7991')}
                    className={`px-2 py-1.5 text-[11px] font-medium border rounded-lg transition-colors text-center truncate cursor-pointer shadow-2xs ${
                      plan.scoreSettings.multipleChoiceScore === 3 &&
                      plan.scoreSettings.trueFalseScore === 2 &&
                      plan.scoreSettings.shortAnswerScore === 2 &&
                      plan.scoreSettings.essayScore === 3
                        ? 'bg-blue-600 text-white border-blue-600 font-bold'
                        : 'bg-white text-blue-900 hover:bg-blue-100/80 border-blue-200'
                    }`}
                    title="Chuẩn CV 7991: 3đ Nhiều LC, 2đ Đúng-Sai, 2đ Trả lời ngắn, 3đ Tự luận"
                  >
                    CV 7991 (3-2-2-3)
                  </button>

                  <button
                    type="button"
                    onClick={() => applyScorePreset('mcAndEssay')}
                    className={`px-2 py-1.5 text-[11px] font-medium border rounded-lg transition-colors text-center truncate cursor-pointer shadow-2xs ${
                      plan.scoreSettings.multipleChoiceScore === 7 &&
                      plan.scoreSettings.trueFalseScore === 0 &&
                      plan.scoreSettings.shortAnswerScore === 0 &&
                      plan.scoreSettings.essayScore === 3
                        ? 'bg-blue-600 text-white border-blue-600 font-bold'
                        : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-200'
                    }`}
                    title="7đ Trắc nghiệm Nhiều lựa chọn + 3đ Tự luận"
                  >
                    TN 7đ + TL 3đ
                  </button>

                  <button
                    type="button"
                    onClick={() => applyScorePreset('halfAndHalf')}
                    className={`px-2 py-1.5 text-[11px] font-medium border rounded-lg transition-colors text-center truncate cursor-pointer shadow-2xs ${
                      plan.scoreSettings.multipleChoiceScore === 5 &&
                      plan.scoreSettings.trueFalseScore === 0 &&
                      plan.scoreSettings.shortAnswerScore === 0 &&
                      plan.scoreSettings.essayScore === 5
                        ? 'bg-blue-600 text-white border-blue-600 font-bold'
                        : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-200'
                    }`}
                    title="5đ Trắc nghiệm Nhiều lựa chọn + 5đ Tự luận"
                  >
                    TN 5đ + TL 5đ
                  </button>

                  <button
                    type="button"
                    onClick={() => applyScorePreset('allMc')}
                    className={`px-2 py-1.5 text-[11px] font-medium border rounded-lg transition-colors text-center truncate cursor-pointer shadow-2xs ${
                      plan.scoreSettings.multipleChoiceScore === 7 &&
                      plan.scoreSettings.trueFalseScore === 3 &&
                      plan.scoreSettings.shortAnswerScore === 0 &&
                      plan.scoreSettings.essayScore === 0
                        ? 'bg-blue-600 text-white border-blue-600 font-bold'
                        : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-200'
                    }`}
                    title="100% Trắc nghiệm: 7đ Nhiều lựa chọn + 3đ Đúng - Sai"
                  >
                    100% TN (7-3)
                  </button>

                  <button
                    type="button"
                    onClick={() => applyScorePreset('allMC4Options')}
                    className={`px-2 py-1.5 text-[11px] font-medium border rounded-lg transition-colors text-center truncate cursor-pointer shadow-2xs ${
                      plan.scoreSettings.multipleChoiceScore === 10 &&
                      plan.scoreSettings.trueFalseScore === 0 &&
                      plan.scoreSettings.shortAnswerScore === 0 &&
                      plan.scoreSettings.essayScore === 0
                        ? 'bg-blue-600 text-white border-blue-600 font-bold'
                        : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-200'
                    }`}
                    title="100% Trắc nghiệm 4 lựa chọn (10,0 điểm)"
                  >
                    100% TN (10đ 4LC)
                  </button>

                  <button
                    type="button"
                    onClick={() => applyScorePreset('pureEssay')}
                    className={`px-2 py-1.5 text-[11px] font-medium border rounded-lg transition-colors text-center truncate cursor-pointer shadow-2xs ${
                      plan.scoreSettings.multipleChoiceScore === 0 &&
                      plan.scoreSettings.trueFalseScore === 0 &&
                      plan.scoreSettings.shortAnswerScore === 0 &&
                      plan.scoreSettings.essayScore === 10
                        ? 'bg-blue-600 text-white border-blue-600 font-bold'
                        : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-200'
                    }`}
                    title="100% Tự luận (Ngữ văn, Toán): 10đ Tự luận"
                  >
                    100% TL (10đ)
                  </button>
                </div>
              </div>

              {/* 4 dạng câu hỏi: Cấu trúc điểm phần & Cài đặt điểm mỗi câu & Số câu/ý tự động */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {/* 1. TRẮC NGHIỆM NHIỀU LỰA CHỌN */}
                <div
                  className={`p-2.5 rounded-xl border transition-all ${
                    mcScoreVal > 0
                      ? 'bg-white border-blue-300 shadow-2xs ring-1 ring-blue-100'
                      : 'bg-slate-100/80 border-slate-200 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] text-blue-950 font-bold uppercase tracking-tight flex items-center gap-1">
                      <span className="w-4 h-4 rounded-full bg-blue-600 text-white inline-flex items-center justify-center text-[9px] font-black">I</span>
                      Nhiều lựa chọn
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">
                      {countMC} câu
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">
                        Tổng điểm phần
                      </label>
                      <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg px-1.5 focus-within:bg-white focus-within:border-blue-500">
                        <input
                          type="number"
                          step="0.25"
                          min="0"
                          value={draftScores.multipleChoiceScore}
                          onChange={(e) => handleDraftScoreChange('multipleChoiceScore', e.target.value)}
                          onBlur={handleScoreCommit}
                          onKeyDown={(e) => e.key === 'Enter' && handleScoreCommit()}
                          className="w-full py-1 text-center font-black text-xs text-blue-900 bg-transparent focus:outline-hidden"
                        />
                        <span className="text-[10px] text-slate-500 font-bold ml-0.5">đ</span>
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">
                        Điểm / câu đúng
                      </label>
                      <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg px-1.5 focus-within:bg-white focus-within:border-blue-500">
                        <input
                          type="number"
                          step="0.05"
                          min="0.05"
                          value={pointPerMC}
                          onChange={(e) => handlePointPerQuestionChange('pointPerMC', parseFloat(e.target.value) || 0.25)}
                          className="w-full py-1 text-center font-black text-xs text-blue-900 bg-transparent focus:outline-hidden"
                        />
                        <span className="text-[10px] text-slate-500 font-bold ml-0.5">đ</span>
                      </div>
                    </div>
                  </div>

                  {/* Nút chọn nhanh điểm/câu */}
                  <div className="flex items-center justify-between mt-1.5 pt-1 border-t border-slate-100">
                    <div className="flex items-center gap-1">
                      <span className="text-[9px] text-slate-400">Chọn:</span>
                      {[0.2, 0.25, 0.5].map((pts) => (
                        <button
                          key={pts}
                          type="button"
                          onClick={() => handlePointPerQuestionChange('pointPerMC', pts)}
                          className={`px-1 py-0.5 rounded text-[9px] font-bold border transition-colors cursor-pointer ${
                            pointPerMC === pts
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {pts}đ
                        </button>
                      ))}
                    </div>
                    <span className="text-[9px] font-medium text-blue-700">
                      {mcScoreVal > 0 ? `→ ${countMC} câu` : 'Ẩn cột'}
                    </span>
                  </div>
                </div>

                {/* 2. ĐÚNG - SAI (BẮT BUỘC 4 Ý MỖI CÂU) */}
                <div
                  className={`p-2.5 rounded-xl border transition-all ${
                    tfScoreVal > 0
                      ? 'bg-white border-indigo-300 shadow-2xs ring-1 ring-indigo-100'
                      : 'bg-slate-100/80 border-slate-200 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] text-indigo-950 font-bold uppercase tracking-tight flex items-center gap-1">
                      <span className="w-4 h-4 rounded-full bg-indigo-600 text-white inline-flex items-center justify-center text-[9px] font-black">II</span>
                      Đúng – Sai
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800" title="Mỗi câu bắt buộc có đúng 4 ý">
                      {countTFCau} câu ({countTFY} ý)
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">
                        Tổng điểm phần
                      </label>
                      <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg px-1.5 focus-within:bg-white focus-within:border-indigo-500">
                        <input
                          type="number"
                          step="0.25"
                          min="0"
                          value={draftScores.trueFalseScore}
                          onChange={(e) => handleDraftScoreChange('trueFalseScore', e.target.value)}
                          onBlur={handleScoreCommit}
                          onKeyDown={(e) => e.key === 'Enter' && handleScoreCommit()}
                          className="w-full py-1 text-center font-black text-xs text-indigo-900 bg-transparent focus:outline-hidden"
                        />
                        <span className="text-[10px] text-slate-500 font-bold ml-0.5">đ</span>
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">
                        Điểm / 1 câu (4 ý)
                      </label>
                      <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg px-1.5 focus-within:bg-white focus-within:border-indigo-500">
                        <input
                          type="number"
                          step="0.25"
                          min="0.25"
                          value={pointPerTF}
                          onChange={(e) => handlePointPerQuestionChange('pointPerTF', parseFloat(e.target.value) || 1.0)}
                          className="w-full py-1 text-center font-black text-xs text-indigo-900 bg-transparent focus:outline-hidden"
                        />
                        <span className="text-[10px] text-slate-500 font-bold ml-0.5">đ</span>
                      </div>
                    </div>
                  </div>

                  {/* Nút chọn nhanh điểm/câu + Ghi chú bắt buộc 4 ý */}
                  <div className="flex items-center justify-between mt-1.5 pt-1 border-t border-slate-100">
                    <div className="flex items-center gap-1">
                      <span className="text-[9px] text-slate-400">Chọn:</span>
                      {[0.5, 1.0, 2.0].map((pts) => (
                        <button
                          key={pts}
                          type="button"
                          onClick={() => handlePointPerQuestionChange('pointPerTF', pts)}
                          className={`px-1 py-0.5 rounded text-[9px] font-bold border transition-colors cursor-pointer ${
                            pointPerTF === pts
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {pts}đ
                        </button>
                      ))}
                    </div>
                    <span className="text-[9px] font-semibold text-indigo-700" title="Loại câu hỏi Đúng - Sai mỗi câu bắt buộc có 4 ý (a, b, c, d)">
                      {tfScoreVal > 0 ? `Bắt buộc 4 ý/câu (${(pointPerTF / 4).toFixed(2).replace('.', ',')}đ/ý)` : 'Ẩn cột'}
                    </span>
                  </div>
                </div>

                {/* 3. TRẢ LỜI NGẮN */}
                <div
                  className={`p-2.5 rounded-xl border transition-all ${
                    saScoreVal > 0
                      ? 'bg-white border-purple-300 shadow-2xs ring-1 ring-purple-100'
                      : 'bg-slate-100/80 border-slate-200 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] text-purple-950 font-bold uppercase tracking-tight flex items-center gap-1">
                      <span className="w-4 h-4 rounded-full bg-purple-600 text-white inline-flex items-center justify-center text-[9px] font-black">III</span>
                      Trả lời ngắn
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-800">
                      {countSA} câu
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">
                        Tổng điểm phần
                      </label>
                      <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg px-1.5 focus-within:bg-white focus-within:border-purple-500">
                        <input
                          type="number"
                          step="0.25"
                          min="0"
                          value={draftScores.shortAnswerScore}
                          onChange={(e) => handleDraftScoreChange('shortAnswerScore', e.target.value)}
                          onBlur={handleScoreCommit}
                          onKeyDown={(e) => e.key === 'Enter' && handleScoreCommit()}
                          className="w-full py-1 text-center font-black text-xs text-purple-900 bg-transparent focus:outline-hidden"
                        />
                        <span className="text-[10px] text-slate-500 font-bold ml-0.5">đ</span>
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">
                        Điểm / câu đúng
                      </label>
                      <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg px-1.5 focus-within:bg-white focus-within:border-purple-500">
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          value={pointPerSA}
                          onChange={(e) => handlePointPerQuestionChange('pointPerSA', parseFloat(e.target.value) || 0.5)}
                          className="w-full py-1 text-center font-black text-xs text-purple-900 bg-transparent focus:outline-hidden"
                        />
                        <span className="text-[10px] text-slate-500 font-bold ml-0.5">đ</span>
                      </div>
                    </div>
                  </div>

                  {/* Nút chọn nhanh điểm/câu */}
                  <div className="flex items-center justify-between mt-1.5 pt-1 border-t border-slate-100">
                    <div className="flex items-center gap-1">
                      <span className="text-[9px] text-slate-400">Chọn:</span>
                      {[0.25, 0.5, 1.0].map((pts) => (
                        <button
                          key={pts}
                          type="button"
                          onClick={() => handlePointPerQuestionChange('pointPerSA', pts)}
                          className={`px-1 py-0.5 rounded text-[9px] font-bold border transition-colors cursor-pointer ${
                            pointPerSA === pts
                              ? 'bg-purple-600 text-white border-purple-600'
                              : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {pts}đ
                        </button>
                      ))}
                    </div>
                    <span className="text-[9px] font-medium text-purple-700">
                      {saScoreVal > 0 ? `→ ${countSA} câu` : 'Ẩn cột'}
                    </span>
                  </div>
                </div>

                {/* 4. TỰ LUẬN */}
                <div
                  className={`p-2.5 rounded-xl border transition-all ${
                    esScoreVal > 0
                      ? 'bg-white border-emerald-300 shadow-2xs ring-1 ring-emerald-100'
                      : 'bg-slate-100/80 border-slate-200 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] text-emerald-950 font-bold uppercase tracking-tight flex items-center gap-1">
                      <span className="w-4 h-4 rounded-full bg-emerald-600 text-white inline-flex items-center justify-center text-[9px] font-black">IV</span>
                      Tự luận
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      {esScoreVal.toFixed(1).replace('.', ',')} đ
                    </span>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">
                      Tổng điểm phần Tự luận
                    </label>
                    <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg px-2 focus-within:bg-white focus-within:border-emerald-500">
                      <input
                        type="number"
                        step="0.25"
                        min="0"
                        value={draftScores.essayScore}
                        onChange={(e) => handleDraftScoreChange('essayScore', e.target.value)}
                        onBlur={handleScoreCommit}
                        onKeyDown={(e) => e.key === 'Enter' && handleScoreCommit()}
                        className="w-full py-1.5 text-center font-black text-xs text-emerald-900 bg-transparent focus:outline-hidden"
                      />
                      <span className="text-[10px] text-slate-500 font-bold ml-1">đ</span>
                    </div>
                  </div>

                  <div className="mt-2 pt-1 border-t border-slate-100">
                    <p className="text-[10px] text-emerald-800 leading-relaxed">
                      Điểm Tự luận là tổng điểm. Số điểm cụ thể từng câu được điền và hiển thị trực tiếp theo từng nội dung trong ma trận (ví dụ: 1 câu 2 điểm ghi <strong>1 (2đ)</strong>).
                    </p>
                  </div>
                </div>
              </div>

              {/* Tóm tắt số câu & số ý chính xác được chia khi tạo ma trận */}
              <div className="mt-3 p-2.5 bg-blue-100/60 rounded-xl border border-blue-200 text-[11px] text-blue-950 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-blue-900">📊 Tự động chia số câu, số ý:</span>
                  <span>
                    Tổng cộng <strong>{totalCalculatedQuestions} câu</strong> ({totalCalculatedSubQuestions} lệnh hỏi/ý)
                  </span>
                </div>
                <div className="text-[10px] text-blue-800 font-medium bg-white/80 px-2 py-0.5 rounded-md border border-blue-200">
                  {countMC > 0 && <span className="mr-2">TN 4LC: <strong>{countMC} câu</strong></span>}
                  {countTFCau > 0 && (
                    <span className="mr-2 text-indigo-900 font-bold">
                      Đúng-Sai: {countTFCau} câu ({countTFY} ý - 4 ý/câu)
                    </span>
                  )}
                  {countSA > 0 && <span className="mr-2">TL ngắn: <strong>{countSA} câu</strong></span>}
                  {countES > 0 && <span>TL: <strong>{countES} câu</strong></span>}
                </div>
              </div>
            </div>

            {/* BOX 2: TỈ LỆ MỨC ĐỘ NHẬN THỨC (Nhập thủ công theo % hoặc Điểm) */}
            <div className="lg:col-span-6 bg-amber-50/60 p-4 rounded-xl border border-amber-200/90">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <span className="font-bold text-amber-950 text-xs uppercase tracking-tight block">
                    2. Tỉ lệ điểm nhận thức (Nhập thủ công theo % hoặc Điểm):
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Tỉ lệ chuẩn CV 7991 là 40% Biết - 30% Hiểu - 30% Vận dụng
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  {/* Mode switcher: % or Points */}
                  <div className="inline-flex rounded-lg p-0.5 bg-amber-100/80 border border-amber-200 text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setRatioInputMode('percent')}
                      className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
                        ratioInputMode === 'percent' ? 'bg-amber-600 text-white shadow-2xs' : 'text-amber-900 hover:text-amber-950'
                      }`}
                    >
                      Nhập theo %
                    </button>
                    <button
                      type="button"
                      onClick={() => setRatioInputMode('points')}
                      className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
                        ratioInputMode === 'points' ? 'bg-amber-600 text-white shadow-2xs' : 'text-amber-900 hover:text-amber-950'
                      }`}
                    >
                      Nhập theo Điểm
                    </button>
                  </div>

                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-lg font-bold ml-1 ${
                      totalRatio === 100
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-rose-100 text-rose-800 border border-rose-300'
                    }`}
                  >
                    {totalRatio === 100 ? '✓ 100%' : `${totalRatio}% (!)`}
                  </span>
                </div>
              </div>

              {/* 3 ô nhập thủ công mức độ nhận thức */}
              <div className="grid grid-cols-3 gap-2">
                {/* 1. Nhận biết */}
                <div className="p-2.5 bg-white border border-amber-200 rounded-lg shadow-2xs">
                  <span className="text-[11px] text-amber-900 font-bold block text-center">Nhận biết</span>
                  <div className="mt-1 flex items-center justify-center bg-slate-50 border border-slate-200 rounded px-2 focus-within:bg-white focus-within:border-amber-500">
                    {ratioInputMode === 'percent' ? (
                      <>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={plan.scoreSettings.ratioRecognition}
                          onChange={(e) => handleRatioPercentChange('ratioRecognition', parseFloat(e.target.value) || 0)}
                          className="w-14 py-1 text-center font-black text-sm text-amber-950 bg-transparent focus:outline-hidden"
                        />
                        <span className="text-[10px] text-amber-800 font-bold ml-0.5">%</span>
                      </>
                    ) : (
                      <>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max={totalScoreCurrent}
                          value={Number(((plan.scoreSettings.ratioRecognition * totalScoreCurrent) / 100).toFixed(1))}
                          onChange={(e) => handleRatioPointsChange('ratioRecognition', parseFloat(e.target.value) || 0)}
                          className="w-14 py-1 text-center font-black text-sm text-amber-950 bg-transparent focus:outline-hidden"
                        />
                        <span className="text-[10px] text-amber-800 font-bold ml-0.5">đ</span>
                      </>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 block text-center mt-1">
                    {((plan.scoreSettings.ratioRecognition * totalScoreCurrent) / 100).toFixed(1).replace('.', ',')} đ ({plan.scoreSettings.ratioRecognition}%)
                  </span>
                </div>

                {/* 2. Thông hiểu */}
                <div className="p-2.5 bg-white border border-sky-200 rounded-lg shadow-2xs">
                  <span className="text-[11px] text-sky-900 font-bold block text-center">Thông hiểu</span>
                  <div className="mt-1 flex items-center justify-center bg-slate-50 border border-slate-200 rounded px-2 focus-within:bg-white focus-within:border-sky-500">
                    {ratioInputMode === 'percent' ? (
                      <>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={plan.scoreSettings.ratioComprehension}
                          onChange={(e) => handleRatioPercentChange('ratioComprehension', parseFloat(e.target.value) || 0)}
                          className="w-14 py-1 text-center font-black text-sm text-sky-950 bg-transparent focus:outline-hidden"
                        />
                        <span className="text-[10px] text-sky-800 font-bold ml-0.5">%</span>
                      </>
                    ) : (
                      <>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max={totalScoreCurrent}
                          value={Number(((plan.scoreSettings.ratioComprehension * totalScoreCurrent) / 100).toFixed(1))}
                          onChange={(e) => handleRatioPointsChange('ratioComprehension', parseFloat(e.target.value) || 0)}
                          className="w-14 py-1 text-center font-black text-sm text-sky-950 bg-transparent focus:outline-hidden"
                        />
                        <span className="text-[10px] text-sky-800 font-bold ml-0.5">đ</span>
                      </>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 block text-center mt-1">
                    {((plan.scoreSettings.ratioComprehension * totalScoreCurrent) / 100).toFixed(1).replace('.', ',')} đ ({plan.scoreSettings.ratioComprehension}%)
                  </span>
                </div>

                {/* 3. Vận dụng */}
                <div className="p-2.5 bg-white border border-rose-200 rounded-lg shadow-2xs">
                  <span className="text-[11px] text-rose-900 font-bold block text-center">Vận dụng</span>
                  <div className="mt-1 flex items-center justify-center bg-slate-50 border border-slate-200 rounded px-2 focus-within:bg-white focus-within:border-rose-500">
                    {ratioInputMode === 'percent' ? (
                      <>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={plan.scoreSettings.ratioApplication}
                          onChange={(e) => handleRatioPercentChange('ratioApplication', parseFloat(e.target.value) || 0)}
                          className="w-14 py-1 text-center font-black text-sm text-rose-950 bg-transparent focus:outline-hidden"
                        />
                        <span className="text-[10px] text-rose-800 font-bold ml-0.5">%</span>
                      </>
                    ) : (
                      <>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max={totalScoreCurrent}
                          value={Number(((plan.scoreSettings.ratioApplication * totalScoreCurrent) / 100).toFixed(1))}
                          onChange={(e) => handleRatioPointsChange('ratioApplication', parseFloat(e.target.value) || 0)}
                          className="w-14 py-1 text-center font-black text-sm text-rose-950 bg-transparent focus:outline-hidden"
                        />
                        <span className="text-[10px] text-rose-800 font-bold ml-0.5">đ</span>
                      </>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 block text-center mt-1">
                    {((plan.scoreSettings.ratioApplication * totalScoreCurrent) / 100).toFixed(1).replace('.', ',')} đ ({plan.scoreSettings.ratioApplication}%)
                  </span>
                </div>
              </div>

              {totalRatio !== 100 && (
                <div className="mt-2.5 flex items-center justify-between gap-2 p-2 bg-rose-50 border border-rose-200 rounded-lg text-[11px] text-rose-900">
                  <span>Tổng tỉ lệ hiện là <strong>{totalRatio}%</strong> (khác 100%).</span>
                  <button
                    type="button"
                    onClick={handleAutoBalanceRatios}
                    className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded font-medium cursor-pointer"
                  >
                    Tự động cân bằng về 100%
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 3. NÚT BẬT/TẮT PHÂN MÔN & CẤU HÌNH ĐIỂM TỪNG PHÂN MÔN */}
          <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-indigo-600 text-white">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-bold text-indigo-950 text-xs uppercase tracking-tight block">
                    3. Chế độ Phân môn (Vật lí, Hóa học, Sinh học, Lịch sử, Địa lí...)
                  </span>
                  <span className="text-[11px] text-slate-600">
                    Bật để chia điểm, số câu Trắc nghiệm & Tự luận riêng cho từng phân môn (Bắt buộc giữ nguyên cấu trúc nhận thức & tổng điểm môn học)
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const nextEnabled = !plan.scoreSettings.enableSubSubjects;
                  const overallTotal = plan.scoreSettings.totalScore || 10;
                  const overallES = plan.scoreSettings.essayScore || 0;
                  const overallMC = Math.max(0, Number((overallTotal - overallES).toFixed(2)));
                  const ptMC = plan.scoreSettings.pointPerMC || 0.25;
                  const overallMCCount = Math.round(overallMC / ptMC);
                  const overallESCount = overallES > 0 ? Math.max(1, Math.round(overallES / 1.0)) : 0;

                  let nextSubs = plan.scoreSettings.subSubjects || [];
                  if (nextEnabled && nextSubs.length === 0) {
                    nextSubs = createDefaultSubSubjects(
                      plan.titleInfo.subject,
                      overallTotal,
                      overallMCCount,
                      overallMC,
                      overallESCount,
                      overallES
                    );
                  }
                  const updatedSettings: ScoreConfig = {
                    ...plan.scoreSettings,
                    enableSubSubjects: nextEnabled,
                    subSubjects: nextSubs,
                  };
                  const updatedItems =
                    plan.items.length > 0
                      ? distributeQuestionsForUnits(plan.items, updatedSettings)
                      : plan.items;
                  onUpdatePlan({
                    ...plan,
                    scoreSettings: updatedSettings,
                    items: updatedItems,
                  });
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs ${
                  plan.scoreSettings.enableSubSubjects
                    ? 'bg-indigo-600 text-white ring-2 ring-indigo-300'
                    : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    plan.scoreSettings.enableSubSubjects ? 'bg-emerald-300 animate-pulse' : 'bg-slate-400'
                  }`}
                />
                <span>{plan.scoreSettings.enableSubSubjects ? 'ĐANG BẬT PHÂN MÔN' : 'BẬT CHẾ ĐỘ PHÂN MÔN'}</span>
              </button>
            </div>

            {plan.scoreSettings.enableSubSubjects && (
              <div className="space-y-3 pt-2 border-t border-indigo-200/80">
                {(() => {
                  const subs = plan.scoreSettings.subSubjects || [];
                  const overallTotal = plan.scoreSettings.totalScore || 10;
                  const overallES = plan.scoreSettings.essayScore || 0;
                  const overallMC = Math.max(0, Number((overallTotal - overallES).toFixed(2)));
                  const ptMC = plan.scoreSettings.pointPerMC || 0.25;
                  const overallMCCount = Math.round(overallMC / ptMC);
                  const overallESCount = overallES > 0 ? Math.max(1, Math.round(overallES / 1.0)) : 0;

                  const sumSubTotal = Number(subs.reduce((s, x) => s + (Number(x.totalScore) || 0), 0).toFixed(2));
                  const sumSubMC = Number(subs.reduce((s, x) => s + (Number(x.multipleChoiceScore) || 0), 0).toFixed(2));
                  const sumSubES = Number(subs.reduce((s, x) => s + (Number(x.essayScore) || 0), 0).toFixed(2));

                  const isTotalMatch = Math.abs(sumSubTotal - overallTotal) <= 0.05;
                  const isMCMatch = Math.abs(sumSubMC - overallMC) <= 0.05;
                  const isESMatch = Math.abs(sumSubES - overallES) <= 0.05;

                  const updateSubs = (nextSubs: typeof subs) => {
                    const updatedSettings: ScoreConfig = {
                      ...plan.scoreSettings,
                      subSubjects: nextSubs,
                    };
                    const updatedItems =
                      plan.items.length > 0
                        ? distributeQuestionsForUnits(plan.items, updatedSettings)
                        : plan.items;
                    onUpdatePlan({
                      ...plan,
                      scoreSettings: updatedSettings,
                      items: updatedItems,
                    });
                  };

                  return (
                    <>
                      {/* Thanh chọn nhanh phân môn mẫu */}
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-lg border border-indigo-200">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-bold text-indigo-900">Thêm nhanh phân môn:</span>
                          {COMMON_SUB_SUBJECTS.map((presetName) => {
                            const exists = subs.some((s) => s.name.trim().toLowerCase() === presetName.toLowerCase());
                            return (
                              <button
                                key={presetName}
                                type="button"
                                onClick={() => {
                                  if (exists) return;
                                  const next = [
                                    ...subs,
                                    {
                                      id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                                      name: presetName,
                                      totalScore: 2.0,
                                      multipleChoiceCount: Math.round(1.5 / ptMC),
                                      multipleChoiceScore: 1.5,
                                      essayCount: 1,
                                      essayScore: 0.5,
                                    },
                                  ];
                                  updateSubs(next);
                                }}
                                className={`px-2 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                                  exists
                                    ? 'bg-indigo-100 text-indigo-400 border-indigo-200 cursor-default'
                                    : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200'
                                }`}
                              >
                                + {presetName}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => {
                              const next = [
                                ...subs,
                                {
                                  id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                                  name: `Phân môn ${subs.length + 1}`,
                                  totalScore: 2.0,
                                  multipleChoiceCount: Math.round(1.5 / ptMC),
                                  multipleChoiceScore: 1.5,
                                  essayCount: 1,
                                  essayScore: 0.5,
                                },
                              ];
                              updateSubs(next);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Thêm phân môn</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const balanced = balanceSubSubjectsToOverall(
                              subs,
                              overallTotal,
                              overallMCCount,
                              overallMC,
                              overallESCount,
                              overallES
                            );
                            updateSubs(balanced);
                          }}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-2xs"
                          title="Tự động chia đều và cân bằng điểm các phân môn khớp 100% với tổng điểm môn học"
                        >
                          ⚡ Tự cân bằng khớp tổng môn ({overallTotal}đ)
                        </button>
                      </div>

                      {/* Bảng cấu hình từng phân môn */}
                      <div className="overflow-x-auto bg-white rounded-xl border border-indigo-200 shadow-2xs">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="bg-indigo-100/80 text-indigo-950 font-bold border-b border-indigo-200 text-center">
                              <th className="p-2 border-r border-indigo-200 w-10">TT</th>
                              <th className="p-2 border-r border-indigo-200 text-left min-w-[150px]">Tên Phân môn</th>
                              <th className="p-2 border-r border-indigo-200 w-28">Tổng điểm PM</th>
                              <th className="p-2 border-r border-indigo-200 w-28">Điểm TN khách quan</th>
                              <th className="p-2 border-r border-indigo-200 w-24">Số câu TN</th>
                              <th className="p-2 border-r border-indigo-200 w-28">Điểm Tự luận</th>
                              <th className="p-2 border-r border-indigo-200 w-24">Số câu TL</th>
                              <th className="p-2 w-14">Xóa</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-indigo-100">
                            {subs.map((sub, sIdx) => (
                              <tr key={sub.id} className="hover:bg-indigo-50/30">
                                <td className="p-2 border-r border-indigo-100 text-center font-bold text-slate-500">
                                  {sIdx + 1}
                                </td>
                                <td className="p-2 border-r border-indigo-100">
                                  <input
                                    type="text"
                                    list="cv7991-sub-subject-presets"
                                    value={sub.name}
                                    onChange={(e) => {
                                      const next = subs.map((item, idx) =>
                                        idx === sIdx ? { ...item, name: e.target.value } : item
                                      );
                                      updateSubs(next);
                                    }}
                                    placeholder="Nhập tên phân môn..."
                                    className="w-full px-2 py-1 bg-slate-50 focus:bg-white border border-slate-300 rounded font-bold text-indigo-950 focus:outline-hidden focus:border-indigo-500"
                                  />
                                </td>
                                <td className="p-2 border-r border-indigo-100 text-center">
                                  <input
                                    type="number"
                                    step="0.25"
                                    min="0"
                                    value={sub.totalScore}
                                    onChange={(e) => {
                                      const newTotal = Math.max(0, parseFloat(e.target.value) || 0);
                                      const newMC = Math.min(newTotal, sub.multipleChoiceScore);
                                      const newES = Number(Math.max(0, newTotal - newMC).toFixed(2));
                                      const next = subs.map((item, idx) =>
                                        idx === sIdx
                                          ? {
                                              ...item,
                                              totalScore: newTotal,
                                              multipleChoiceScore: newMC,
                                              multipleChoiceCount: Math.round(newMC / ptMC),
                                              essayScore: newES,
                                            }
                                          : item
                                      );
                                      updateSubs(next);
                                    }}
                                    className="w-20 px-1.5 py-1 text-center font-black text-indigo-900 bg-indigo-50/70 border border-indigo-300 rounded"
                                  />
                                </td>
                                <td className="p-2 border-r border-indigo-100 text-center">
                                  <input
                                    type="number"
                                    step="0.25"
                                    min="0"
                                    max={sub.totalScore}
                                    value={sub.multipleChoiceScore}
                                    onChange={(e) => {
                                      const newMC = Math.min(sub.totalScore, Math.max(0, parseFloat(e.target.value) || 0));
                                      const newES = Number(Math.max(0, sub.totalScore - newMC).toFixed(2));
                                      const next = subs.map((item, idx) =>
                                        idx === sIdx
                                          ? {
                                              ...item,
                                              multipleChoiceScore: newMC,
                                              multipleChoiceCount: Math.round(newMC / ptMC),
                                              essayScore: newES,
                                            }
                                          : item
                                      );
                                      updateSubs(next);
                                    }}
                                    className="w-20 px-1.5 py-1 text-center font-bold text-blue-900 bg-blue-50/60 border border-blue-200 rounded"
                                  />
                                </td>
                                <td className="p-2 border-r border-indigo-100 text-center">
                                  <input
                                    type="number"
                                    min="0"
                                    value={sub.multipleChoiceCount}
                                    onChange={(e) => {
                                      const newCount = Math.max(0, parseInt(e.target.value) || 0);
                                      const next = subs.map((item, idx) =>
                                        idx === sIdx ? { ...item, multipleChoiceCount: newCount } : item
                                      );
                                      updateSubs(next);
                                    }}
                                    className="w-16 px-1.5 py-1 text-center font-bold text-blue-800 bg-white border border-slate-200 rounded"
                                  />
                                </td>
                                <td className="p-2 border-r border-indigo-100 text-center">
                                  <input
                                    type="number"
                                    step="0.25"
                                    min="0"
                                    max={sub.totalScore}
                                    value={sub.essayScore}
                                    onChange={(e) => {
                                      const newES = Math.min(sub.totalScore, Math.max(0, parseFloat(e.target.value) || 0));
                                      const newMC = Number(Math.max(0, sub.totalScore - newES).toFixed(2));
                                      const next = subs.map((item, idx) =>
                                        idx === sIdx
                                          ? {
                                              ...item,
                                              essayScore: newES,
                                              multipleChoiceScore: newMC,
                                              multipleChoiceCount: Math.round(newMC / ptMC),
                                              essayCount: newES > 0 ? Math.max(1, item.essayCount) : 0,
                                            }
                                          : item
                                      );
                                      updateSubs(next);
                                    }}
                                    className="w-20 px-1.5 py-1 text-center font-bold text-emerald-900 bg-emerald-50/60 border border-emerald-200 rounded"
                                  />
                                </td>
                                <td className="p-2 border-r border-indigo-100 text-center">
                                  <input
                                    type="number"
                                    min="0"
                                    value={sub.essayCount}
                                    onChange={(e) => {
                                      const newCount = Math.max(0, parseInt(e.target.value) || 0);
                                      const next = subs.map((item, idx) =>
                                        idx === sIdx ? { ...item, essayCount: newCount } : item
                                      );
                                      updateSubs(next);
                                    }}
                                    className="w-16 px-1.5 py-1 text-center font-bold text-emerald-800 bg-white border border-slate-200 rounded"
                                  />
                                </td>
                                <td className="p-2 text-center">
                                  {subs.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => updateSubs(subs.filter((_, idx) => idx !== sIdx))}
                                      className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                                      title="Xóa phân môn"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="bg-indigo-50/90 font-bold text-indigo-950 border-t border-indigo-200 text-center">
                              <td colSpan={2} className="p-2 text-left pl-3">
                                Tổng cộng các phân môn / Chuẩn môn học:
                              </td>
                              <td className={`p-2 ${isTotalMatch ? 'text-emerald-700' : 'text-red-600'}`}>
                                {sumSubTotal}đ / {overallTotal}đ
                              </td>
                              <td className={`p-2 ${isMCMatch ? 'text-emerald-700' : 'text-red-600'}`}>
                                {sumSubMC}đ / {overallMC}đ
                              </td>
                              <td className="p-2 text-blue-900">
                                {subs.reduce((s, x) => s + (x.multipleChoiceCount || 0), 0)} câu
                              </td>
                              <td className={`p-2 ${isESMatch ? 'text-emerald-700' : 'text-red-600'}`}>
                                {sumSubES}đ / {overallES}đ
                              </td>
                              <td className="p-2 text-emerald-900">
                                {subs.reduce((s, x) => s + (x.essayCount || 0), 0)} câu
                              </td>
                              <td />
                            </tr>
                          </tfoot>
                        </table>
                        <datalist id="cv7991-sub-subject-presets">
                          {COMMON_SUB_SUBJECTS.map((name) => (
                            <option key={name} value={name} />
                          ))}
                        </datalist>
                      </div>

                      {(!isTotalMatch || !isMCMatch || !isESMatch) && (
                        <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs flex flex-wrap items-center justify-between gap-2">
                          <span>
                            ⚠️ Tổng điểm các phân môn ({sumSubTotal}đ, TN {sumSubMC}đ, TL {sumSubES}đ) đang lệch so với cấu hình tổng thể môn học ({overallTotal}đ, TN {overallMC}đ, TL {overallES}đ).
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const balanced = balanceSubSubjectsToOverall(
                                subs,
                                overallTotal,
                                overallMCCount,
                                overallMC,
                                overallESCount,
                                overallES
                              );
                              updateSubs(balanced);
                            }}
                            className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded font-bold cursor-pointer"
                          >
                            Cân bằng ngay
                          </button>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </div>

          {/* Dynamic rule reminder */}
          <div className="p-2.5 bg-blue-50/50 border border-blue-100 rounded-lg flex items-center gap-2 text-xs text-blue-900">
            <Info className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              <strong>Quy tắc động:</strong> Khi thang điểm của dạng câu nào (Nhiều lựa chọn, Đúng-Sai, Trả lời ngắn, Tự luận) hoặc tỉ lệ mức độ nào bằng <strong>0</strong>, trong <strong>Ma trận</strong> và <strong>Bản đặc tả</strong> sẽ tự động <strong>không hiển thị phần đó</strong>, giúp đề thi luôn tinh gọn và đúng chuẩn.
            </span>
          </div>
        </div>
      )}

      {/* CONFIRMATION / WARNING MODAL WHEN SCORE STRUCTURE TOTAL != 10 */}
      {scoreMismatchModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in duration-200">
            <div className="flex items-start gap-3.5">
              <div
                className={`p-3 rounded-full shrink-0 ${
                  scoreMismatchModal.candidateTotal > 10
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-amber-100 text-amber-700'
                }`}
              >
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {scoreMismatchModal.candidateTotal > 10
                    ? 'Cảnh báo: Cấu trúc thang điểm vượt quá 10 điểm'
                    : 'Cảnh báo: Cấu trúc thang điểm chưa đủ 10 điểm'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kiểm tra tính hợp lệ của cấu trúc thang điểm đề thi định kì
                </p>
              </div>
            </div>

            <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <p className="text-slate-700 leading-relaxed">
                Tổng điểm các phần thi bạn vừa nhập là{' '}
                <strong
                  className={`text-sm font-bold ${
                    scoreMismatchModal.candidateTotal > 10 ? 'text-rose-700' : 'text-amber-700'
                  }`}
                >
                  {scoreMismatchModal.candidateTotal.toFixed(1).replace('.', ',')} điểm
                </strong>{' '}
                {scoreMismatchModal.candidateTotal > 10 ? (
                  <span>
                    (lớn hơn 10,0 điểm, vượt quá{' '}
                    <strong>{Math.abs(scoreMismatchModal.difference).toFixed(1).replace('.', ',')} điểm</strong>).
                  </span>
                ) : (
                  <span>
                    (nhỏ hơn 10,0 điểm, còn thiếu{' '}
                    <strong>{Math.abs(scoreMismatchModal.difference).toFixed(1).replace('.', ',')} điểm</strong> để đạt chuẩn 10đ).
                  </span>
                )}
              </p>

              <div className="pt-2 border-t border-slate-200 space-y-1 font-medium text-slate-600">
                <div className="flex justify-between">
                  <span>• Nhiều lựa chọn:</span>
                  <span className="font-bold text-blue-900">{scoreMismatchModal.candidateScores.multipleChoiceScore} đ</span>
                </div>
                <div className="flex justify-between">
                  <span>• Đúng – Sai:</span>
                  <span className="font-bold text-indigo-900">{scoreMismatchModal.candidateScores.trueFalseScore} đ</span>
                </div>
                <div className="flex justify-between">
                  <span>• Trả lời ngắn:</span>
                  <span className="font-bold text-purple-900">{scoreMismatchModal.candidateScores.shortAnswerScore} đ</span>
                </div>
                <div className="flex justify-between">
                  <span>• Tự luận:</span>
                  <span className="font-bold text-emerald-900">{scoreMismatchModal.candidateScores.essayScore} đ</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-300 font-bold text-slate-900 text-sm">
                  <span>TỔNG CỘNG:</span>
                  <span
                    className={
                      scoreMismatchModal.candidateTotal > 10 ? 'text-rose-700 font-black' : 'text-amber-700 font-black'
                    }
                  >
                    {scoreMismatchModal.candidateTotal.toFixed(1).replace('.', ',')} điểm
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 pt-2 italic">
                * Theo chuẩn đánh giá định kì THCS/THPT, tổng thang điểm đề kiểm tra chuẩn là 10,0 điểm.
                Nếu bạn xác nhận, hệ thống sẽ tiếp tục cho phép sử dụng thang điểm này. Nếu không, hệ thống sẽ hủy và yêu cầu bạn nhập lại.
              </p>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-end gap-2.5">
              {/* Button Không / Hủy & Nhập lại */}
              <button
                type="button"
                onClick={handleRejectScoreMismatch}
                className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl transition-colors cursor-pointer"
              >
                Không cho phép & Nhập lại
              </button>

              {/* Button tự động bù vào Tự luận (nếu < 10) */}
              {scoreMismatchModal.candidateTotal < 10 && (
                <button
                  type="button"
                  onClick={handleAutoFillTo10}
                  className="w-full sm:w-auto px-4 py-2.5 text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-xl transition-colors cursor-pointer"
                >
                  Tự bù vào Tự luận để tròn 10đ
                </button>
              )}

              {/* Button Xác nhận tiếp tục */}
              <button
                type="button"
                onClick={handleConfirmScoreMismatch}
                className="w-full sm:w-auto px-5 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md transition-colors cursor-pointer"
              >
                Xác nhận tiếp tục ({scoreMismatchModal.candidateTotal.toFixed(1).replace('.', ',')} đ)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
