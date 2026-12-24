import React, { useState, useEffect } from 'react';
import { MatrixUnitItem, FullExamPlan } from '../types';
import { X, Save, Sparkles, BookOpen, AlertTriangle, Layers, FileText, CheckCircle2 } from 'lucide-react';
import { generateGDPTObjectives, BLOOM_GDPT_VERBS } from '../utils/gdpt2018';
import { calculateTotals } from '../utils/calculations';
import { safeApiCall } from '../utils/apiHelper';

interface EditUnitModalProps {
  item: MatrixUnitItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updatedItem: MatrixUnitItem, autoSyncSettings?: boolean) => void;
  subject?: string;
  grade?: string;
  plan?: FullExamPlan;
  initialTab?: 'matrix' | 'spec';
}

interface DiscrepancyInfo {
  hasDiscrepancy: boolean;
  mcDiff: number;
  tfDiff: number;
  saDiff: number;
  esDiff: number;
  totalDiff: number;
  simulatedTotals: any;
  currentSettings: any;
}

export const EditUnitModal: React.FC<EditUnitModalProps> = ({
  item,
  isOpen,
  onClose,
  onSave,
  subject = '',
  grade = '',
  plan,
  initialTab = 'matrix',
}) => {
  if (!isOpen || !item) return null;

  const [formData, setFormData] = useState<MatrixUnitItem>({ ...JSON.parse(JSON.stringify(item)) });
  const [activeTab, setActiveTab] = useState<'matrix' | 'spec'>(initialTab);
  const [copiedPrompt, setCopiedPrompt] = useState<string | null>(null);
  const [appliedTemplateMsg, setAppliedTemplateMsg] = useState(false);
  const [isAIGenerating, setIsAIGenerating] = useState(false);
  const [discrepancyModalData, setDiscrepancyModalData] = useState<DiscrepancyInfo | null>(null);
  const [showRedHighlights, setShowRedHighlights] = useState(false);

  useEffect(() => {
    if (item) {
      const cloned = JSON.parse(JSON.stringify(item));
      if (!cloned.multipleChoice) cloned.multipleChoice = { recognition: 0, comprehension: 0, application: 0 };
      if (!cloned.trueFalse) cloned.trueFalse = { recognition: 0, comprehension: 0, application: 0 };
      if (!cloned.shortAnswer) cloned.shortAnswer = { recognition: 0, comprehension: 0, application: 0 };
      if (!cloned.essay) cloned.essay = { recognition: 0, comprehension: 0, application: 0 };
      if (!cloned.essayScores) cloned.essayScores = {};
      setFormData(cloned);
      setAppliedTemplateMsg(false);
      setDiscrepancyModalData(null);
      setShowRedHighlights(false);
      if (initialTab) {
        setActiveTab(initialTab);
      }
    }
  }, [item, initialTab]);

  const handleChange = (field: 'topicName' | 'unitName', val: string) => {
    setFormData((prev) => ({ ...prev, [field]: val }));
  };

  const handleScoreChange = (val: number) => {
    setFormData((prev) => ({
      ...prev,
      allocatedScore: Math.max(0, val),
    }));
  };

  const handleObjectiveChange = (level: 'recognition' | 'comprehension' | 'application', val: string) => {
    setFormData((prev) => ({
      ...prev,
      userProvidedObjectives: true,
      customObjectivesRaw: undefined,
      learningObjectives: {
        ...prev.learningObjectives,
        [level]: val,
      },
    }));
  };

  const handleCountChange = (
    format: 'multipleChoice' | 'trueFalse' | 'shortAnswer' | 'essay',
    level: 'recognition' | 'comprehension' | 'application',
    val: number
  ) => {
    const clamped = Math.max(0, val);
    setFormData((prev) => ({
      ...prev,
      [format]: {
        ...prev[format],
        [level]: clamped,
      },
    }));
  };

  const handleEssayScoreChange = (
    level: 'recognition' | 'comprehension' | 'application',
    val: number
  ) => {
    const clamped = Math.max(0, val);
    setFormData((prev) => ({
      ...prev,
      essayScores: {
        ...prev.essayScores,
        [level]: clamped,
      },
    }));
  };

  const handleApplyGDPTTemplate = async (useAI = false) => {
    const coreInput = formData.userProvidedObjectives && formData.customObjectivesRaw
      ? formData.customObjectivesRaw.trim()
      : '';

    if (useAI) {
      setIsAIGenerating(true);
      try {
        const apiRes = await safeApiCall('/api/generate-gdpt-objectives', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subject,
            grade,
            topicName: formData.topicName,
            unitName: formData.unitName,
            coreObjectives: coreInput || undefined,
            textbookData: plan?.scoreSettings?.textbookData,
          }),
        });
        const data = apiRes.data;
        if (apiRes.ok && data?.success && data?.data) {
          setFormData((prev) => ({
            ...prev,
            userProvidedObjectives: Boolean(coreInput) || undefined,
            learningObjectives: {
              recognition: data.data.recognition ?? '',
              comprehension: data.data.comprehension ?? '',
              application: data.data.application ?? '',
            },
          }));
          setAppliedTemplateMsg(true);
          setTimeout(() => setAppliedTemplateMsg(false), 3000);
          return;
        }
      } catch (err) {
        console.warn('AI generate failed, falling back to local database', err);
      } finally {
        setIsAIGenerating(false);
      }
    }

    const gdptObjs = generateGDPTObjectives(formData.unitName, formData.topicName, subject, grade);
    setFormData((prev) => ({
      ...prev,
      userProvidedObjectives: false,
      customObjectivesRaw: undefined,
      learningObjectives: gdptObjs,
    }));
    setAppliedTemplateMsg(true);
    setTimeout(() => setAppliedTemplateMsg(false), 3000);
  };

  const handleInsertVerb = (level: 'recognition' | 'comprehension' | 'application', verb: string) => {
    const current = formData.learningObjectives[level] || '';
    const addition = current ? `\n- ${verb}` : `- ${verb}`;
    handleObjectiveChange(level, current + addition);
    setCopiedPrompt(verb);
    setTimeout(() => setCopiedPrompt(null), 1500);
  };

  // Kiểm tra độ lệch so với Cấu trúc thang điểm ban đầu (Phần 1)
  const checkDiscrepancy = (): DiscrepancyInfo | null => {
    if (!plan) return null;

    const simulatedItems = plan.items.some((it) => it.id === formData.id)
      ? plan.items.map((it) => (it.id === formData.id ? formData : it))
      : [...plan.items, formData];

    const simulatedPlan: FullExamPlan = {
      ...plan,
      items: simulatedItems,
    };

    const simulatedTotals = calculateTotals(simulatedPlan);
    const settings = plan.scoreSettings;

    // Tính điểm TN 4LC thực tế từ số câu
    const ptMC = settings.pointPerMC || 0.25;
    const actualMCPts = Number((simulatedTotals.mcTotal * ptMC).toFixed(2));

    // Điểm Đúng-Sai thực tế từ số ý
    const ptTFSub = settings.pointPerTF ? settings.pointPerTF / 4 : 0.25;
    const actualTFPts = Number((simulatedTotals.tfSubQuestions * ptTFSub).toFixed(2));

    // Điểm Trả lời ngắn thực tế
    const ptSA = settings.pointPerSA || 0.5;
    const actualSAPts = Number((simulatedTotals.saTotal * ptSA).toFixed(2));

    // Điểm Tự luận thực tế (tổng các câu tự luận)
    let actualESPts = 0;
    simulatedItems.forEach((it) => {
      const rec = it.essay?.recognition || 0;
      const comp = it.essay?.comprehension || 0;
      const app = it.essay?.application || 0;
      if (it.essayScores) {
        if (rec > 0) actualESPts += it.essayScores.recognition ?? 1.0;
        if (comp > 0) actualESPts += it.essayScores.comprehension ?? 1.0;
        if (app > 0) actualESPts += it.essayScores.application ?? 1.0;
      } else {
        actualESPts += (rec + comp + app) * 1.0;
      }
    });
    actualESPts = Number(actualESPts.toFixed(2));

    const actualTotalPts = Number((actualMCPts + actualTFPts + actualSAPts + actualESPts).toFixed(2));

    const mcDiff = Number((actualMCPts - (settings.multipleChoiceScore || 0)).toFixed(2));
    const tfDiff = Number((actualTFPts - (settings.trueFalseScore || 0)).toFixed(2));
    const saDiff = Number((actualSAPts - (settings.shortAnswerScore || 0)).toFixed(2));
    const esDiff = Number((actualESPts - (settings.essayScore || 0)).toFixed(2));
    const totalDiff = Number((actualTotalPts - (settings.totalScore || 10.0)).toFixed(2));

    const hasDiscrepancy =
      Math.abs(mcDiff) > 0.05 ||
      Math.abs(tfDiff) > 0.05 ||
      Math.abs(saDiff) > 0.05 ||
      Math.abs(esDiff) > 0.05 ||
      Math.abs(totalDiff) > 0.05;

    return {
      hasDiscrepancy,
      mcDiff,
      tfDiff,
      saDiff,
      esDiff,
      totalDiff,
      simulatedTotals: {
        actualMCPts,
        actualTFPts,
        actualSAPts,
        actualESPts,
        actualTotalPts,
      },
      currentSettings: settings,
    };
  };

  const handlePreSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const discrepancy = checkDiscrepancy();
    if (discrepancy && discrepancy.hasDiscrepancy) {
      setDiscrepancyModalData(discrepancy);
      return;
    }
    // Không có lệch -> Lưu bình thường
    onSave(formData, false);
    onClose();
  };

  // Xác nhận lưu khi bị lệch
  const handleConfirmSaveDespiteDiscrepancy = (autoSync = false) => {
    onSave(formData, autoSync);
    onClose();
  };

  // Tính điểm riêng của nội dung này trong form
  const ptMC = plan?.scoreSettings.pointPerMC || 0.25;
  const ptTFSub = plan?.scoreSettings.pointPerTF ? plan?.scoreSettings.pointPerTF / 4 : 0.25;
  const ptSA = plan?.scoreSettings.pointPerSA || 0.5;

  const thisMCTotal =
    (formData.multipleChoice.recognition || 0) +
    (formData.multipleChoice.comprehension || 0) +
    (formData.multipleChoice.application || 0);
  const thisMCPts = Number((thisMCTotal * ptMC).toFixed(2));

  const thisTFSubTotal =
    (formData.trueFalse.recognition || 0) +
    (formData.trueFalse.comprehension || 0) +
    (formData.trueFalse.application || 0);
  const thisTFPts = Number((thisTFSubTotal * ptTFSub).toFixed(2));

  const thisSATotal =
    (formData.shortAnswer.recognition || 0) +
    (formData.shortAnswer.comprehension || 0) +
    (formData.shortAnswer.application || 0);
  const thisSAPts = Number((thisSATotal * ptSA).toFixed(2));

  const thisESRec = formData.essay.recognition || 0;
  const thisESComp = formData.essay.comprehension || 0;
  const thisESApp = formData.essay.application || 0;
  const thisESTotal = thisESRec + thisESComp + thisESApp;

  const esRecPt = formData.essayScores?.recognition ?? (thisESRec > 0 ? 1.0 : 0);
  const esCompPt = formData.essayScores?.comprehension ?? (thisESComp > 0 ? 1.0 : 0);
  const esAppPt = formData.essayScores?.application ?? (thisESApp > 0 ? 1.0 : 0);
  const thisESPts = Number((esRecPt + esCompPt + esAppPt).toFixed(2));

  const thisRowTotalPts = Number((thisMCPts + thisTFPts + thisSAPts + thisESPts).toFixed(2));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl my-6 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div
              className={`p-2 rounded-xl ${
                activeTab === 'matrix'
                  ? 'bg-blue-600/30 text-blue-300 border border-blue-500/40'
                  : 'bg-purple-600/30 text-purple-300 border border-purple-500/40'
              }`}
            >
              {activeTab === 'matrix' ? <Layers className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold">
                  {activeTab === 'matrix'
                    ? 'Chỉnh sửa Bảng Ma trận (Số câu hỏi & Thang điểm)'
                    : 'Chỉnh sửa Bản Đặc tả (Yêu cầu cần đạt CT GDPT 2018)'}
                </h3>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    activeTab === 'matrix'
                      ? 'bg-blue-500/20 text-blue-200 border border-blue-400/30'
                      : 'bg-purple-500/20 text-purple-200 border border-purple-400/30'
                  }`}
                >
                  {activeTab === 'matrix' ? '📊 Thao tác từ Bảng Ma trận' : '📋 Thao tác từ Bản Đặc tả'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Bài học: <strong className="text-amber-300">{formData.unitName}</strong> — Chủ đề:{' '}
                <span className="text-slate-200">{formData.topicName}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="px-5 pt-2 border-b border-slate-200 bg-slate-50 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('matrix')}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'matrix'
                ? 'border-blue-600 text-blue-900 bg-white rounded-t-lg'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-4 h-4 text-blue-600" />
            <span>1. Bảng Ma trận (Số câu & Điểm số)</span>
            <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-blue-100 text-blue-800">
              {thisRowTotalPts} đ
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('spec')}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'spec'
                ? 'border-purple-600 text-purple-900 bg-white rounded-t-lg'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-4 h-4 text-purple-600" />
            <span>2. Bản Đặc tả (Yêu cầu cần đạt GDPT 2018)</span>
          </button>
        </div>

        <form onSubmit={handlePreSubmit} className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
          {/* Topic & Unit Names & Score Header */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div className="sm:col-span-5">
              <label className="block font-bold text-slate-700 mb-1">Chủ đề / Chương:</label>
              <input
                type="text"
                required
                value={formData.topicName}
                onChange={(e) => handleChange('topicName', e.target.value)}
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden font-semibold text-slate-900 text-xs"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block font-bold text-slate-700 mb-1">Nội dung / Đơn vị kiến thức:</label>
              <input
                type="text"
                required
                value={formData.unitName}
                onChange={(e) => handleChange('unitName', e.target.value)}
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden font-semibold text-slate-900 text-xs"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block font-bold text-blue-900 mb-1">Điểm dự kiến phân bổ:</label>
              <div className="flex items-center gap-1 bg-white border border-blue-300 rounded-lg px-2 py-1">
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  max="10"
                  value={formData.allocatedScore ?? ''}
                  onChange={(e) => handleScoreChange(parseFloat(e.target.value) || 0)}
                  placeholder="VD: 2.0"
                  className="w-full font-black text-blue-900 text-center text-xs focus:outline-hidden"
                />
                <span className="text-[11px] font-bold text-slate-500">đ</span>
              </div>
            </div>
          </div>

          {/* CẢNH BÁO TÔ ĐỎ KHI QUAY LẠI CHỈNH SỬA */}
          {showRedHighlights && checkDiscrepancy()?.hasDiscrepancy && (() => {
            const disc = checkDiscrepancy()!;
            return (
              <div className="p-3.5 bg-red-50 border-2 border-red-400 rounded-xl text-red-950 flex items-start gap-2.5 animate-in fade-in duration-200">
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="flex-1 text-xs">
                  <div className="font-bold text-red-900 flex items-center justify-between">
                    <span>⚠️ Gợi ý điều chỉnh (Đang tô đỏ các phần làm lệch thang điểm):</span>
                    <button
                      type="button"
                      onClick={() => setShowRedHighlights(false)}
                      className="text-[10px] text-slate-500 hover:text-slate-800 bg-white border border-slate-300 rounded px-1.5 py-0.5 cursor-pointer"
                    >
                      Ẩn tô đỏ
                    </button>
                  </div>
                  <div className="text-[11px] text-red-800 mt-1 space-y-0.5">
                    {Math.abs(disc.totalDiff) > 0.05 && (
                      <p>• Tổng điểm đề kiểm tra đang bị lệch: <strong>{disc.totalDiff > 0 ? `+${disc.totalDiff}đ (Thừa)` : `${disc.totalDiff}đ (Thiếu)`}</strong> so với chuẩn {disc.currentSettings.totalScore}đ.</p>
                    )}
                    {Math.abs(disc.mcDiff) > 0.05 && (
                      <p>• TN Nhiều lựa chọn: {disc.mcDiff > 0 ? `Thừa +${disc.mcDiff}đ` : `Thiếu ${disc.mcDiff}đ`}.</p>
                    )}
                    {Math.abs(disc.tfDiff) > 0.05 && (
                      <p>• TN Đúng - Sai: {disc.tfDiff > 0 ? `Thừa +${disc.tfDiff}đ` : `Thiếu ${disc.tfDiff}đ`}.</p>
                    )}
                    {Math.abs(disc.saDiff) > 0.05 && (
                      <p>• TN Trả lời ngắn: {disc.saDiff > 0 ? `Thừa +${disc.saDiff}đ` : `Thiếu ${disc.saDiff}đ`}.</p>
                    )}
                    {Math.abs(disc.esDiff) > 0.05 && (
                      <p>• Tự luận: {disc.esDiff > 0 ? `Thừa +${disc.esDiff}đ` : `Thiếu ${disc.esDiff}đ`}.</p>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 1: SỐ CÂU & ĐIỂM SỐ TRÊN MA TRẬN */}
          {activeTab === 'matrix' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-1 border-b">
                <span className="font-bold text-slate-900 text-xs uppercase tracking-tight flex items-center gap-1.5">
                  <span>Phân bổ số lượng câu hỏi theo từng mức độ nhận thức:</span>
                </span>
                <span className="text-[11px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded font-semibold">
                  Tổng điểm câu hỏi của nội dung này: <strong className="text-blue-900">{thisRowTotalPts} đ</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* 1. TRẮC NGHIỆM NHIỀU LỰA CHỌN */}
                <div className={`p-3 rounded-xl border transition-all ${
                  showRedHighlights && checkDiscrepancy() && Math.abs(checkDiscrepancy()!.mcDiff) > 0.05
                    ? 'bg-red-50/90 border-2 border-red-500 ring-2 ring-red-300'
                    : 'bg-blue-50/50 border-blue-200'
                }`}>
                  <div className="flex items-center justify-between mb-2 pb-1 border-b border-blue-100">
                    <span className="font-bold text-blue-950 text-xs flex items-center gap-1">
                      <span className="w-4 h-4 rounded-full bg-blue-600 text-white inline-flex items-center justify-center text-[9px] font-black">I</span>
                      Nhiều lựa chọn (4LC)
                      {showRedHighlights && checkDiscrepancy() && Math.abs(checkDiscrepancy()!.mcDiff) > 0.05 && (
                        <span className="text-[9px] text-red-700 bg-red-100 px-1 py-0.2 rounded font-bold">⚠️ Lệch điểm</span>
                      )}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">
                      {thisMCTotal} câu = {thisMCPts}đ ({ptMC}đ/câu)
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <label className="text-[10px] font-bold text-amber-800 block mb-1">Biết</label>
                      <input
                        type="number"
                        min="0"
                        value={formData.multipleChoice.recognition || ''}
                        onChange={(e) => handleCountChange('multipleChoice', 'recognition', parseInt(e.target.value) || 0)}
                        placeholder="0"
                        className="w-full py-1 text-center font-bold text-xs bg-white border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-sky-800 block mb-1">Hiểu</label>
                      <input
                        type="number"
                        min="0"
                        value={formData.multipleChoice.comprehension || ''}
                        onChange={(e) => handleCountChange('multipleChoice', 'comprehension', parseInt(e.target.value) || 0)}
                        placeholder="0"
                        className="w-full py-1 text-center font-bold text-xs bg-white border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-rose-800 block mb-1">Vận dụng</label>
                      <input
                        type="number"
                        min="0"
                        value={formData.multipleChoice.application || ''}
                        onChange={(e) => handleCountChange('multipleChoice', 'application', parseInt(e.target.value) || 0)}
                        placeholder="0"
                        className="w-full py-1 text-center font-bold text-xs bg-white border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. ĐÚNG - SAI */}
                <div className={`p-3 rounded-xl border transition-all ${
                  showRedHighlights && checkDiscrepancy() && Math.abs(checkDiscrepancy()!.tfDiff) > 0.05
                    ? 'bg-red-50/90 border-2 border-red-500 ring-2 ring-red-300'
                    : 'bg-indigo-50/50 border-indigo-200'
                }`}>
                  <div className="flex items-center justify-between mb-2 pb-1 border-b border-indigo-100">
                    <span className="font-bold text-indigo-950 text-xs flex items-center gap-1">
                      <span className="w-4 h-4 rounded-full bg-indigo-600 text-white inline-flex items-center justify-center text-[9px] font-black">II</span>
                      Đúng – Sai (Số lệnh hỏi / ý)
                      {showRedHighlights && checkDiscrepancy() && Math.abs(checkDiscrepancy()!.tfDiff) > 0.05 && (
                        <span className="text-[9px] text-red-700 bg-red-100 px-1 py-0.2 rounded font-bold">⚠️ Lệch điểm</span>
                      )}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800" title="4 ý = 1 câu">
                      {thisTFSubTotal} ý = {thisTFPts}đ
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <label className="text-[10px] font-bold text-amber-800 block mb-1">Biết (ý)</label>
                      <input
                        type="number"
                        min="0"
                        value={formData.trueFalse.recognition || ''}
                        onChange={(e) => handleCountChange('trueFalse', 'recognition', parseInt(e.target.value) || 0)}
                        placeholder="0"
                        className="w-full py-1 text-center font-bold text-xs bg-white border border-slate-300 rounded focus:ring-1 focus:ring-indigo-500 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-sky-800 block mb-1">Hiểu (ý)</label>
                      <input
                        type="number"
                        min="0"
                        value={formData.trueFalse.comprehension || ''}
                        onChange={(e) => handleCountChange('trueFalse', 'comprehension', parseInt(e.target.value) || 0)}
                        placeholder="0"
                        className="w-full py-1 text-center font-bold text-xs bg-white border border-slate-300 rounded focus:ring-1 focus:ring-indigo-500 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-rose-800 block mb-1">Vận dụng (ý)</label>
                      <input
                        type="number"
                        min="0"
                        value={formData.trueFalse.application || ''}
                        onChange={(e) => handleCountChange('trueFalse', 'application', parseInt(e.target.value) || 0)}
                        placeholder="0"
                        className="w-full py-1 text-center font-bold text-xs bg-white border border-slate-300 rounded focus:ring-1 focus:ring-indigo-500 focus:outline-hidden"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. TRẢ LỜI NGẮN */}
                <div className={`p-3 rounded-xl border transition-all ${
                  showRedHighlights && checkDiscrepancy() && Math.abs(checkDiscrepancy()!.saDiff) > 0.05
                    ? 'bg-red-50/90 border-2 border-red-500 ring-2 ring-red-300'
                    : 'bg-purple-50/50 border-purple-200'
                }`}>
                  <div className="flex items-center justify-between mb-2 pb-1 border-b border-purple-100">
                    <span className="font-bold text-purple-950 text-xs flex items-center gap-1">
                      <span className="w-4 h-4 rounded-full bg-purple-600 text-white inline-flex items-center justify-center text-[9px] font-black">III</span>
                      Trả lời ngắn
                      {showRedHighlights && checkDiscrepancy() && Math.abs(checkDiscrepancy()!.saDiff) > 0.05 && (
                        <span className="text-[9px] text-red-700 bg-red-100 px-1 py-0.2 rounded font-bold">⚠️ Lệch điểm</span>
                      )}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-800">
                      {thisSATotal} câu = {thisSAPts}đ ({ptSA}đ/câu)
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <label className="text-[10px] font-bold text-amber-800 block mb-1">Biết</label>
                      <input
                        type="number"
                        min="0"
                        value={formData.shortAnswer.recognition || ''}
                        onChange={(e) => handleCountChange('shortAnswer', 'recognition', parseInt(e.target.value) || 0)}
                        placeholder="0"
                        className="w-full py-1 text-center font-bold text-xs bg-white border border-slate-300 rounded focus:ring-1 focus:ring-purple-500 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-sky-800 block mb-1">Hiểu</label>
                      <input
                        type="number"
                        min="0"
                        value={formData.shortAnswer.comprehension || ''}
                        onChange={(e) => handleCountChange('shortAnswer', 'comprehension', parseInt(e.target.value) || 0)}
                        placeholder="0"
                        className="w-full py-1 text-center font-bold text-xs bg-white border border-slate-300 rounded focus:ring-1 focus:ring-purple-500 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-rose-800 block mb-1">Vận dụng</label>
                      <input
                        type="number"
                        min="0"
                        value={formData.shortAnswer.application || ''}
                        onChange={(e) => handleCountChange('shortAnswer', 'application', parseInt(e.target.value) || 0)}
                        placeholder="0"
                        className="w-full py-1 text-center font-bold text-xs bg-white border border-slate-300 rounded focus:ring-1 focus:ring-purple-500 focus:outline-hidden"
                      />
                    </div>
                  </div>
                </div>

                {/* 4. TỰ LUẬN (KÈM SỐ ĐIỂM CỦA TỪNG CÂU) */}
                <div className={`p-3 rounded-xl border shadow-2xs transition-all ${
                  showRedHighlights && checkDiscrepancy() && Math.abs(checkDiscrepancy()!.esDiff) > 0.05
                    ? 'bg-red-50/90 border-2 border-red-500 ring-2 ring-red-300'
                    : 'bg-emerald-50/50 border-emerald-300'
                }`}>
                  <div className="flex items-center justify-between mb-2 pb-1 border-b border-emerald-100">
                    <span className="font-bold text-emerald-950 text-xs flex items-center gap-1">
                      <span className="w-4 h-4 rounded-full bg-emerald-600 text-white inline-flex items-center justify-center text-[9px] font-black">IV</span>
                      Tự luận (Kèm số điểm của câu)
                      {showRedHighlights && checkDiscrepancy() && Math.abs(checkDiscrepancy()!.esDiff) > 0.05 && (
                        <span className="text-[9px] text-red-700 bg-red-100 px-1 py-0.2 rounded font-bold">⚠️ Lệch điểm</span>
                      )}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      {thisESTotal} câu = {thisESPts}đ
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {/* Biết */}
                    <div className="bg-white p-2 rounded-lg border border-emerald-200">
                      <label className="text-[10px] font-bold text-amber-800 block text-center mb-1">Biết</label>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          value={formData.essay.recognition || ''}
                          onChange={(e) => handleCountChange('essay', 'recognition', parseInt(e.target.value) || 0)}
                          placeholder="Số câu"
                          title="Số câu tự luận nhận biết"
                          className="w-1/2 py-1 text-center font-bold text-xs bg-slate-50 border border-slate-300 rounded focus:outline-hidden"
                        />
                        <input
                          type="number"
                          step="0.25"
                          min="0"
                          value={formData.essayScores?.recognition ?? ''}
                          onChange={(e) => handleEssayScoreChange('recognition', parseFloat(e.target.value) || 0)}
                          placeholder="Điểm"
                          title="Điểm câu tự luận này"
                          className="w-1/2 py-1 text-center font-bold text-xs bg-emerald-50 border border-emerald-300 rounded text-emerald-900 focus:outline-hidden"
                        />
                      </div>
                      <span className="text-[9px] text-slate-400 block text-center mt-0.5">câu / điểm</span>
                    </div>

                    {/* Hiểu */}
                    <div className="bg-white p-2 rounded-lg border border-emerald-200">
                      <label className="text-[10px] font-bold text-sky-800 block text-center mb-1">Hiểu</label>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          value={formData.essay.comprehension || ''}
                          onChange={(e) => handleCountChange('essay', 'comprehension', parseInt(e.target.value) || 0)}
                          placeholder="Số câu"
                          title="Số câu tự luận thông hiểu"
                          className="w-1/2 py-1 text-center font-bold text-xs bg-slate-50 border border-slate-300 rounded focus:outline-hidden"
                        />
                        <input
                          type="number"
                          step="0.25"
                          min="0"
                          value={formData.essayScores?.comprehension ?? ''}
                          onChange={(e) => handleEssayScoreChange('comprehension', parseFloat(e.target.value) || 0)}
                          placeholder="Điểm"
                          title="Điểm câu tự luận này"
                          className="w-1/2 py-1 text-center font-bold text-xs bg-emerald-50 border border-emerald-300 rounded text-emerald-900 focus:outline-hidden"
                        />
                      </div>
                      <span className="text-[9px] text-slate-400 block text-center mt-0.5">câu / điểm</span>
                    </div>

                    {/* Vận dụng */}
                    <div className="bg-white p-2 rounded-lg border border-emerald-200">
                      <label className="text-[10px] font-bold text-rose-800 block text-center mb-1">Vận dụng</label>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          value={formData.essay.application || ''}
                          onChange={(e) => handleCountChange('essay', 'application', parseInt(e.target.value) || 0)}
                          placeholder="Số câu"
                          title="Số câu tự luận vận dụng"
                          className="w-1/2 py-1 text-center font-bold text-xs bg-slate-50 border border-slate-300 rounded focus:outline-hidden"
                        />
                        <input
                          type="number"
                          step="0.25"
                          min="0"
                          value={formData.essayScores?.application ?? ''}
                          onChange={(e) => handleEssayScoreChange('application', parseFloat(e.target.value) || 0)}
                          placeholder="Điểm"
                          title="Điểm câu tự luận này"
                          className="w-1/2 py-1 text-center font-bold text-xs bg-emerald-50 border border-emerald-300 rounded text-emerald-900 focus:outline-hidden"
                        />
                      </div>
                      <span className="text-[9px] text-slate-400 block text-center mt-0.5">câu / điểm</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: YÊU CẦU CẦN ĐẠT (BẢN ĐẶC TẢ) */}
          {activeTab === 'spec' && (
            <div className="space-y-3.5">
              {/* Smart GDPT 2018 action banner */}
              <div className="p-3 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs">
                <div>
                  <div className="font-bold text-blue-950 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-blue-600" />
                    <span>Gợi ý chuẩn Chương trình Giáo dục phổ thông 2018</span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Môn: <strong>{subject || 'Chung'}</strong>, Khối: <strong>{grade || 'Tất cả'}</strong> | Điền chuẩn theo đúng bài <strong>{formData.unitName || 'này'}</strong>.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleApplyGDPTTemplate(false)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{appliedTemplateMsg ? '✓ Đã cập nhật chuẩn' : 'Áp dụng chuẩn GDPT 2018'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isAIGenerating}
                    onClick={() => handleApplyGDPTTemplate(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 active:bg-purple-800 disabled:bg-purple-300 text-white font-semibold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isAIGenerating ? 'Đang phân tích...' : 'AI chuyên sâu'}</span>
                  </button>
                </div>
              </div>

              {/* Recognition */}
              <div className="bg-amber-50/30 p-3 rounded-xl border border-amber-200/80">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-amber-900 flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                    Mức 1: Nhận biết
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-amber-800">Động từ gợi ý:</span>
                    {BLOOM_GDPT_VERBS.recognition.slice(0, 3).map((v, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleInsertVerb('recognition', v)}
                        className="px-1.5 py-0.5 bg-white border border-amber-200 hover:bg-amber-100 text-amber-800 rounded text-[10px] cursor-pointer"
                      >
                        + {v.replace('...', '')}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={formData.learningObjectives.recognition}
                  onChange={(e) => handleObjectiveChange('recognition', e.target.value)}
                  placeholder="- Nêu được...&#10;- Nhận biết được..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-hidden leading-relaxed font-normal text-slate-900"
                />
              </div>

              {/* Comprehension */}
              <div className="bg-sky-50/30 p-3 rounded-xl border border-sky-200/80">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-sky-900 flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-sky-500 inline-block" />
                    Mức 2: Thông hiểu
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-sky-800">Động từ gợi ý:</span>
                    {BLOOM_GDPT_VERBS.comprehension.slice(0, 3).map((v, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleInsertVerb('comprehension', v)}
                        className="px-1.5 py-0.5 bg-white border border-sky-200 hover:bg-sky-100 text-sky-800 rounded text-[10px] cursor-pointer"
                      >
                        + {v.replace('...', '')}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={formData.learningObjectives.comprehension}
                  onChange={(e) => handleObjectiveChange('comprehension', e.target.value)}
                  placeholder="- Giải thích được...&#10;- Phân biệt được..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-hidden leading-relaxed font-normal text-slate-900"
                />
              </div>

              {/* Application */}
              <div className="bg-rose-50/30 p-3 rounded-xl border border-rose-200/80">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-rose-900 flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />
                    Mức 3: Vận dụng (kèm vận dụng cao)
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-rose-800">Động từ gợi ý:</span>
                    {BLOOM_GDPT_VERBS.application.slice(0, 3).map((v, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleInsertVerb('application', v)}
                        className="px-1.5 py-0.5 bg-white border border-rose-200 hover:bg-rose-100 text-rose-800 rounded text-[10px] cursor-pointer"
                      >
                        + {v.replace('...', '')}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={formData.learningObjectives.application}
                  onChange={(e) => handleObjectiveChange('application', e.target.value)}
                  placeholder="- Vận dụng được...&#10;- Giải quyết vấn đề thực tiễn..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-hidden leading-relaxed font-normal text-slate-900"
                />
              </div>
            </div>
          )}

          {/* Modal Footer */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
            <div className="text-[11px] text-slate-500">
              {activeTab === 'matrix' ? (
                <span>Bấm <strong>Lưu thay đổi</strong> để cập nhật trực tiếp vào bảng ma trận.</span>
              ) : (
                <span>Các YCCĐ được liên kết trực tiếp với Bản đặc tả CV 7991.</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-slate-600 hover:bg-slate-100 font-semibold rounded-lg transition-colors cursor-pointer text-xs"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-white font-bold bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-xl shadow-xs transition-colors cursor-pointer text-xs"
              >
                <Save className="w-4 h-4" />
                <span>Lưu thay đổi</span>
              </button>
            </div>
          </div>
        </form>

        {/* CẢNH BÁO LỆCH THANG ĐIỂM (DISCREPANCY ALERT MODAL OVERLAY) */}
        {discrepancyModalData && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
            <div className="bg-white rounded-2xl shadow-2xl border-2 border-amber-400 w-full max-w-lg p-5 text-slate-800 animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-start gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6 text-amber-600" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-amber-950">
                    Phát hiện lệch so với Cấu trúc thang điểm ban đầu!
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Nội dung vừa chỉnh sửa làm thay đổi tổng số câu/điểm của ma trận so với cấu hình tại <strong>Phần 1. Cấu trúc thang điểm từng dạng câu hỏi</strong>.
                  </p>
                </div>
              </div>

              {/* Bảng chi tiết độ lệch */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 my-3 text-xs space-y-2">
                <div className="font-bold text-slate-800 text-[11px] uppercase tracking-tight border-b pb-1">
                  Chi tiết so sánh (Sau khi sửa vs Cấu hình ban đầu):
                </div>

                {Math.abs(discrepancyModalData.mcDiff) > 0.05 && (
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700">I. TN Nhiều lựa chọn:</span>
                    <span className="font-bold text-blue-900">
                      {discrepancyModalData.simulatedTotals.actualMCPts} đ /{' '}
                      {discrepancyModalData.currentSettings.multipleChoiceScore} đ{' '}
                      <span className={`text-[10px] ml-1 px-1.5 py-0.5 rounded font-bold ${
                        discrepancyModalData.mcDiff > 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                      }`}>
                        {discrepancyModalData.mcDiff > 0 ? `+${discrepancyModalData.mcDiff}đ (Thừa)` : `${discrepancyModalData.mcDiff}đ (Thiếu)`}
                      </span>
                    </span>
                  </div>
                )}

                {Math.abs(discrepancyModalData.tfDiff) > 0.05 && (
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700">II. Đúng – Sai:</span>
                    <span className="font-bold text-indigo-900">
                      {discrepancyModalData.simulatedTotals.actualTFPts} đ /{' '}
                      {discrepancyModalData.currentSettings.trueFalseScore} đ{' '}
                      <span className={`text-[10px] ml-1 px-1.5 py-0.5 rounded font-bold ${
                        discrepancyModalData.tfDiff > 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                      }`}>
                        {discrepancyModalData.tfDiff > 0 ? `+${discrepancyModalData.tfDiff}đ (Thừa)` : `${discrepancyModalData.tfDiff}đ (Thiếu)`}
                      </span>
                    </span>
                  </div>
                )}

                {Math.abs(discrepancyModalData.saDiff) > 0.05 && (
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700">III. Trả lời ngắn:</span>
                    <span className="font-bold text-purple-900">
                      {discrepancyModalData.simulatedTotals.actualSAPts} đ /{' '}
                      {discrepancyModalData.currentSettings.shortAnswerScore} đ{' '}
                      <span className={`text-[10px] ml-1 px-1.5 py-0.5 rounded font-bold ${
                        discrepancyModalData.saDiff > 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                      }`}>
                        {discrepancyModalData.saDiff > 0 ? `+${discrepancyModalData.saDiff}đ (Thừa)` : `${discrepancyModalData.saDiff}đ (Thiếu)`}
                      </span>
                    </span>
                  </div>
                )}

                {Math.abs(discrepancyModalData.esDiff) > 0.05 && (
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700">IV. Tự luận:</span>
                    <span className="font-bold text-emerald-900">
                      {discrepancyModalData.simulatedTotals.actualESPts} đ /{' '}
                      {discrepancyModalData.currentSettings.essayScore} đ{' '}
                      <span className={`text-[10px] ml-1 px-1.5 py-0.5 rounded font-bold ${
                        discrepancyModalData.esDiff > 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                      }`}>
                        {discrepancyModalData.esDiff > 0 ? `+${discrepancyModalData.esDiff}đ (Thừa)` : `${discrepancyModalData.esDiff}đ (Thiếu)`}
                      </span>
                    </span>
                  </div>
                )}

                <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between font-bold text-xs">
                  <span>Tổng điểm đề kiểm tra:</span>
                  <span className={`text-xs ${
                    Math.abs(discrepancyModalData.totalDiff) > 0.05 ? 'text-amber-700' : 'text-emerald-700'
                  }`}>
                    {discrepancyModalData.simulatedTotals.actualTotalPts} đ /{' '}
                    {discrepancyModalData.currentSettings.totalScore} đ{' '}
                    {Math.abs(discrepancyModalData.totalDiff) > 0.05 && (
                      <span>({discrepancyModalData.totalDiff > 0 ? `+${discrepancyModalData.totalDiff}đ` : `${discrepancyModalData.totalDiff}đ`})</span>
                    )}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-slate-600 mb-4 leading-relaxed">
                Thầy/cô có muốn tiếp tục lưu thay đổi này hay quay lại chỉnh sửa để điều chỉnh các ô đang làm lệch tổng điểm/tỉ lệ?
              </p>

              {/* Lựa chọn xử lý */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDiscrepancyModalData(null);
                    setShowRedHighlights(true);
                  }}
                  className="px-3.5 py-2 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-300 rounded-lg transition-colors cursor-pointer text-center inline-flex items-center justify-center gap-1"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Quay lại chỉnh sửa (Tô đỏ gợi ý)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmSaveDespiteDiscrepancy(false)}
                  className="px-3.5 py-2 text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg transition-colors cursor-pointer text-center"
                  title="Chấp nhận lưu thay đổi này với thông số hiện tại"
                >
                  Tiếp tục lưu
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmSaveDespiteDiscrepancy(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-xs transition-colors cursor-pointer text-center"
                  title="Tự động đồng bộ lại Cấu trúc thang điểm phần 1 theo ma trận mới"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Lưu & Đồng bộ thang điểm</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
