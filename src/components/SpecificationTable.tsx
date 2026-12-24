import React, { useState } from 'react';
import { FullExamPlan, MatrixUnitItem } from '../types';
import { calculateTotals, checkMatrixDiscrepancy, MatrixDiscrepancyResult } from '../utils/calculations';
import { Edit2, Sparkles, BookOpen, Check, RefreshCw, Save, AlertTriangle, AlertCircle } from 'lucide-react';
import { generateGDPTObjectives, ensureCV7991LearningObjectives } from '../utils/gdpt2018';

interface SpecificationTableProps {
  plan: FullExamPlan;
  onUpdatePlan: (updated: FullExamPlan) => void;
  onEditUnit: (item: MatrixUnitItem, initialTab?: 'matrix' | 'spec') => void;
  hasManualEdits?: boolean;
  onClearManualEdits?: () => void;
}

export const SpecificationTable: React.FC<SpecificationTableProps> = ({
  plan,
  onUpdatePlan,
  onEditUnit,
  hasManualEdits = false,
  onClearManualEdits,
}) => {
  const totals = calculateTotals(plan);
  const [standardizedNotice, setStandardizedNotice] = useState<string | null>(null);
  const [showRedHighlights, setShowRedHighlights] = useState<boolean>(false);
  const [discrepancyModalData, setDiscrepancyModalData] = useState<MatrixDiscrepancyResult | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ text: string; type: 'success' | 'warning' | 'info' } | null>(null);

  const showNotification = (text: string, type: 'success' | 'warning' | 'info' = 'success') => {
    setStatusMsg({ text, type });
    setTimeout(() => setStatusMsg(null), 4000);
  };

  // Nút Lưu thay đổi bản đặc tả do người dùng chỉnh sửa thủ công
  const handleSaveSpecChanges = () => {
    const discrepancy = checkMatrixDiscrepancy(plan);

    if (!discrepancy.hasDiscrepancy) {
      setShowRedHighlights(false);
      if (onClearManualEdits) onClearManualEdits();
      showNotification('✓ Đã lưu thành công các thay đổi bản đặc tả! Tổng điểm và tỉ lệ khớp 100% với cài đặt ban đầu.', 'success');
      return;
    }

    // Có sai lệch tổng điểm, phần trăm hoặc tỉ lệ -> Yêu cầu người dùng xác nhận
    setDiscrepancyModalData(discrepancy);
  };

  // Người dùng xác nhận "Tiếp tục lưu" dù có sai lệch
  const handleConfirmSaveDespiteDiscrepancy = () => {
    setShowRedHighlights(false);
    setDiscrepancyModalData(null);
    if (onClearManualEdits) onClearManualEdits();
    showNotification('✓ Đã lưu thay đổi bản đặc tả theo cấu hình tùy chỉnh của thầy/cô.', 'success');
  };

  // Người dùng chọn "Quay lại chỉnh sửa" -> Tô đỏ các phần cần xem và chỉnh sửa lại
  const handleReturnToEdit = () => {
    setDiscrepancyModalData(null);
    setShowRedHighlights(true);
    showNotification('🔍 Đang tô đỏ gợi ý các phần chưa khớp cài đặt ban đầu để thầy/cô xem và chỉnh sửa lại.', 'warning');
    setTimeout(() => {
      const el = document.getElementById('spec-table-results');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
  };

  // Chuẩn hóa toàn bộ YCCĐ theo đúng môn và lớp hiện tại (bảo toàn 100% YCCĐ do người dùng tự nhập)
  const handleStandardizeAllObjectives = () => {
    let preservedCount = 0;
    const updatedItems = plan.items.map((it) => {
      if (it.userProvidedObjectives || (it.customObjectivesRaw && it.customObjectivesRaw.trim().length > 0)) {
        preservedCount += 1;
        return it;
      }
      return {
        ...it,
        learningObjectives: generateGDPTObjectives(
          it.unitName,
          it.topicName,
          plan.titleInfo.subject,
          plan.titleInfo.grade
        ),
      };
    });
    onUpdatePlan({ ...plan, items: updatedItems });
    setStandardizedNotice(
      preservedCount > 0
        ? `Đã chuẩn hóa các mục còn lại theo CT GDPT 2018 (giữ nguyên văn ${preservedCount} mục thầy/cô đã nhập)!`
        : 'Đã cập nhật chuẩn hóa YCCĐ cho toàn bộ bài học theo CT GDPT 2018!'
    );
    setTimeout(() => setStandardizedNotice(null), 3500);
  };

  // Chuẩn hóa một bài học cụ thể
  const handleStandardizeSingleItem = (targetItem: MatrixUnitItem) => {
    if (
      targetItem.userProvidedObjectives ||
      (targetItem.customObjectivesRaw && targetItem.customObjectivesRaw.trim().length > 0)
    ) {
      setStandardizedNotice(
        `Mục "${targetItem.unitName}" đang giữ nguyên văn YCCĐ thầy/cô đã nhập. Vào nút Sửa để điều chỉnh nếu cần.`
      );
      setTimeout(() => setStandardizedNotice(null), 3500);
      return;
    }
    const updatedObjectives = generateGDPTObjectives(
      targetItem.unitName,
      targetItem.topicName,
      plan.titleInfo.subject,
      plan.titleInfo.grade
    );
    const updatedItems = plan.items.map((it) =>
      it.id === targetItem.id ? { ...it, learningObjectives: updatedObjectives } : it
    );
    onUpdatePlan({ ...plan, items: updatedItems });
    setStandardizedNotice(`Đã chuẩn hóa YCCĐ bài "${targetItem.unitName}"!`);
    setTimeout(() => setStandardizedNotice(null), 3000);
  };

  // Determine active formats (score > 0 or questions exist in items)
  const hasMCQuestions = plan.items.some(
    (it) => (it.multipleChoice?.recognition || 0) + (it.multipleChoice?.comprehension || 0) + (it.multipleChoice?.application || 0) > 0
  );
  const hasTFQuestions = plan.items.some(
    (it) => (it.trueFalse?.recognition || 0) + (it.trueFalse?.comprehension || 0) + (it.trueFalse?.application || 0) > 0
  );
  const hasSAQuestions = plan.items.some(
    (it) => (it.shortAnswer?.recognition || 0) + (it.shortAnswer?.comprehension || 0) + (it.shortAnswer?.application || 0) > 0
  );
  const hasESQuestions = plan.items.some(
    (it) => (it.essay?.recognition || 0) + (it.essay?.comprehension || 0) + (it.essay?.application || 0) > 0
  );

  const showMC = plan.scoreSettings.multipleChoiceScore > 0 || hasMCQuestions;
  const showTF = plan.scoreSettings.trueFalseScore > 0 || hasTFQuestions;
  const showSA = plan.scoreSettings.shortAnswerScore > 0 || hasSAQuestions;
  const showES = plan.scoreSettings.essayScore > 0 || hasESQuestions;

  // Determine active cognitive levels (ratio > 0)
  const showRec = (plan.scoreSettings.ratioRecognition ?? 40) > 0;
  const showComp = (plan.scoreSettings.ratioComprehension ?? 30) > 0;
  const showApp = (plan.scoreSettings.ratioApplication ?? 30) > 0;

  const activeLevels: Array<'recognition' | 'comprehension' | 'application'> = [];
  if (showRec) activeLevels.push('recognition');
  if (showComp) activeLevels.push('comprehension');
  if (showApp) activeLevels.push('application');
  if (activeLevels.length === 0) {
    activeLevels.push('recognition', 'comprehension', 'application');
  }

  interface ActiveSpecFormat {
    key: 'multipleChoice' | 'trueFalse' | 'shortAnswer' | 'essay';
    label: string;
    isTNKQ: boolean;
    score: number;
    bgHeader: string;
    bgSubHeader: string;
    bgCell: string;
    textColor: string;
  }

  const activeFormats: ActiveSpecFormat[] = [];
  if (showMC) {
    activeFormats.push({
      key: 'multipleChoice',
      label: 'Nhiều lựa chọn',
      isTNKQ: true,
      score: totals.pointsByFormat.multipleChoice,
      bgHeader: 'bg-blue-50/60',
      bgSubHeader: 'bg-blue-50/40',
      bgCell: 'bg-blue-50/20',
      textColor: 'text-blue-900',
    });
  }
  if (showTF) {
    activeFormats.push({
      key: 'trueFalse',
      label: '“Đúng – Sai”',
      isTNKQ: true,
      score: totals.pointsByFormat.trueFalse,
      bgHeader: 'bg-indigo-50/60',
      bgSubHeader: 'bg-indigo-50/40',
      bgCell: 'bg-indigo-50/20',
      textColor: 'text-indigo-900',
    });
  }
  if (showSA) {
    activeFormats.push({
      key: 'shortAnswer',
      label: 'Trả lời ngắn',
      isTNKQ: true,
      score: totals.pointsByFormat.shortAnswer,
      bgHeader: 'bg-purple-50/60',
      bgSubHeader: 'bg-purple-50/40',
      bgCell: 'bg-purple-50/20',
      textColor: 'text-purple-900',
    });
  }
  if (showES) {
    activeFormats.push({
      key: 'essay',
      label: 'Tự luận',
      isTNKQ: false,
      score: totals.pointsByFormat.essay,
      bgHeader: 'bg-emerald-50/60',
      bgSubHeader: 'bg-emerald-50/40',
      bgCell: 'bg-emerald-50/20',
      textColor: 'text-emerald-900',
    });
  }

  const activeTNKQ = activeFormats.filter((f) => f.isTNKQ);
  const activeEssay = activeFormats.filter((f) => !f.isTNKQ);

  const tnkqColSpan = activeTNKQ.length * activeLevels.length;
  const essayColSpan = activeEssay.length * activeLevels.length;
  const totalSpecColSpan = Math.max(1, tnkqColSpan + essayColSpan);

  type CVLevelKey = 'recognition' | 'comprehension' | 'application';
  const getUnitVisibleLevels = (item: MatrixUnitItem): CVLevelKey[] => {
    const hasRecQ =
      (item.multipleChoice?.recognition || 0) +
        (item.trueFalse?.recognition || 0) +
        (item.shortAnswer?.recognition || 0) +
        (item.essay?.recognition || 0) >
      0;
    const hasCompQ =
      (item.multipleChoice?.comprehension || 0) +
        (item.trueFalse?.comprehension || 0) +
        (item.shortAnswer?.comprehension || 0) +
        (item.essay?.comprehension || 0) >
      0;
    const hasAppQ =
      (item.multipleChoice?.application || 0) +
        (item.trueFalse?.application || 0) +
        (item.shortAnswer?.application || 0) +
        (item.essay?.application || 0) >
      0;

    const isUserCustom = Boolean(
      item.userProvidedObjectives || (item.customObjectivesRaw && item.customObjectivesRaw.trim().length > 0)
    );
    const fullObj = ensureCV7991LearningObjectives(item, plan.titleInfo.subject, plan.titleInfo.grade);
    const lvls: CVLevelKey[] = [];
    if (isUserCustom) {
      if (hasRecQ || fullObj.recognition.trim().length > 0) lvls.push('recognition');
      if (hasCompQ || fullObj.comprehension.trim().length > 0) lvls.push('comprehension');
      if (hasAppQ || fullObj.application.trim().length > 0) lvls.push('application');
    } else {
      if (showRec || hasRecQ) lvls.push('recognition');
      if (showComp || hasCompQ) lvls.push('comprehension');
      if (showApp || hasAppQ) lvls.push('application');
    }
    return lvls.length > 0 ? lvls : ['recognition'];
  };

  // Pre-calculate topic row spans across all cognitive level sub-rows so multiple units within 1 topic are neatly grouped
  const topicSpans: number[] = new Array(plan.items.length).fill(0);
  const topicUnitCounts: number[] = new Array(plan.items.length).fill(0);
  const topicOrderMap: number[] = new Array(plan.items.length).fill(0);
  let currentTopicOrder = 0;

  for (let i = 0; i < plan.items.length; ) {
    let count = 1;
    while (
      i + count < plan.items.length &&
      plan.items[i + count].topicName.trim().toLowerCase() === plan.items[i].topicName.trim().toLowerCase() &&
      (plan.items[i + count].subSubject || '').trim().toLowerCase() ===
        (plan.items[i].subSubject || '').trim().toLowerCase()
    ) {
      count++;
    }
    currentTopicOrder++;
    let subRowTotal = 0;
    for (let k = 0; k < count; k++) {
      subRowTotal += getUnitVisibleLevels(plan.items[i + k]).length;
      topicOrderMap[i + k] = currentTopicOrder;
    }
    topicSpans[i] = subRowTotal;
    topicUnitCounts[i] = count;
    i += count;
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-8">
      {/* Table Header Banner */}
      <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900 uppercase tracking-tight flex items-center gap-2">
            <span>2. BẢN ĐẶC TẢ ĐỀ KIỂM TRA ĐỊNH KÌ</span>
            <span className="text-xs normal-case font-normal text-slate-500">
              (Phụ lục 2 - CV 7991/BGDĐT-GDTrH)
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Môn: <strong className="text-slate-800">{plan.titleInfo.subject}</strong> - Lớp:{' '}
            <strong className="text-slate-800">{plan.titleInfo.grade}</strong> |{' '}
            {plan.uploadedCurriculumSource ? (
              <span className="text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                ✓ Dựa trên Yêu cầu cần đạt từ file: {plan.uploadedCurriculumSource.fileName} ({plan.uploadedCurriculumSource.itemCount} bài học)
              </span>
            ) : (
              <span className="text-blue-700 font-medium">
                Đầy đủ Yêu cầu cần đạt chuẩn CT GDPT 2018 theo môn và cấp học
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 print:hidden">
          {standardizedNotice && (
            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              {standardizedNotice}
            </span>
          )}

          {plan.items.length > 0 && (
            <button
              type="button"
              id="btn-spec-save-changes"
              onClick={handleSaveSpecChanges}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg shadow-2xs transition-colors cursor-pointer ${
                hasManualEdits
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white ring-2 ring-emerald-300 animate-pulse-subtle'
                  : 'bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300'
              }`}
              title="Lưu các nội dung thầy/cô đã chỉnh sửa trên Bản đặc tả"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Lưu thay đổi bản đặc tả</span>
            </button>
          )}

          {plan.items.length > 0 && (
            <button
              type="button"
              onClick={handleStandardizeAllObjectives}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-lg shadow-2xs transition-colors cursor-pointer"
              title="Cập nhật lại toàn bộ Yêu cầu cần đạt chuẩn xác theo đúng môn học, lớp học và từng bài học"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Chuẩn hóa lại YCCĐ toàn bài</span>
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div
          className={`px-4 py-2.5 text-xs font-bold border-b flex items-center justify-between ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : statusMsg.type === 'warning'
              ? 'bg-amber-50 text-amber-900 border-amber-200'
              : 'bg-blue-50 text-blue-900 border-blue-200'
          }`}
        >
          <span>{statusMsg.text}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-slate-400 hover:text-slate-700 font-bold ml-2 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* BANNER TÔ ĐỎ GỢI Ý KHI NGƯỜI DÙNG QUAY LẠI CHỈNH SỬA */}
      {showRedHighlights && checkMatrixDiscrepancy(plan).hasDiscrepancy && (() => {
        const liveDisc = checkMatrixDiscrepancy(plan);
        return (
          <div className="m-4 p-4 rounded-xl bg-red-50 border-2 border-red-500 shadow-md text-red-950 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="p-2 bg-red-100 rounded-lg text-red-700 shrink-0 mt-0.5">
                  <AlertTriangle className="w-5 h-5 text-red-600" />
                </div>
                <div>
                  <h4 className="font-black text-sm text-red-900 flex items-center gap-2">
                    <span>⚠️ CẦN XEM VÀ CHỈNH SỬA LẠI CÁC PHẦN ĐANG TÔ ĐỎ:</span>
                  </h4>
                  <p className="text-xs text-red-800 mt-0.5 font-medium">
                    Các chỉ số điểm số hoặc tỉ lệ của Bản đặc tả đang chưa khớp với Cài đặt ban đầu ({plan.scoreSettings.totalScore || 10}đ, {plan.scoreSettings.ratioRecognition}%-{plan.scoreSettings.ratioComprehension}%-{plan.scoreSettings.ratioApplication}%).
                  </p>
                  <ul className="text-xs text-red-900 mt-2 space-y-1 list-disc pl-5">
                    {liveDisc.suggestions.map((sug, sIdx) => (
                      <li key={sIdx} className="leading-relaxed font-semibold">
                        {sug}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowRedHighlights(false)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
              >
                Ẩn tô đỏ
              </button>
            </div>
          </div>
        );
      })()}

      {/* MODAL CẢNH BÁO LỆCH THÔNG SỐ KHI BẤM LƯU */}
      {discrepancyModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl p-6 text-slate-800 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                <AlertTriangle className="w-6 h-6 text-amber-600" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-extrabold text-slate-900">
                  Xác nhận lưu: Tổng điểm, tỉ lệ hoặc phần trăm chưa khớp cài đặt ban đầu
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bản đặc tả hiện tại sau khi chỉnh sửa có một số thông số không khớp với Cài đặt ban đầu:
                </p>
              </div>
            </div>

            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 mb-4 text-xs space-y-2.5">
              {/* So sánh tổng điểm */}
              <div className="flex items-center justify-between pb-2 border-b border-amber-200/60">
                <span className="font-bold text-slate-700">Tổng điểm đề kiểm tra:</span>
                <span className="font-bold">
                  Thực tế: <span className={discrepancyModalData.totalScore.isMismatch ? 'text-red-700 font-black' : 'text-emerald-700'}>
                    {discrepancyModalData.totalScore.actual.toFixed(2)}đ
                  </span>{' '}
                  / Chuẩn: <span className="text-slate-900">{discrepancyModalData.totalScore.target.toFixed(2)}đ</span>
                  {discrepancyModalData.totalScore.isMismatch && (
                    <span className="ml-1.5 px-1.5 py-0.5 bg-red-100 text-red-800 rounded font-black text-[10px]">
                      {discrepancyModalData.totalScore.diff > 0 ? `+${discrepancyModalData.totalScore.diff}đ` : `${discrepancyModalData.totalScore.diff}đ`}
                    </span>
                  )}
                </span>
              </div>

              {/* Tỉ lệ nhận thức */}
              <div className="space-y-1 pb-2 border-b border-amber-200/60">
                <span className="font-bold text-slate-700 block">Tỉ lệ mức độ nhận thức (Biết - Hiểu - Vận dụng):</span>
                <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-semibold pt-1">
                  <div className={`p-1.5 rounded ${discrepancyModalData.cognitiveRatios.recognition.isMismatch ? 'bg-red-100 text-red-900 ring-1 ring-red-400' : 'bg-white text-slate-800'}`}>
                    Biết: {discrepancyModalData.cognitiveRatios.recognition.actual}% (chuẩn {discrepancyModalData.cognitiveRatios.recognition.target}%)
                  </div>
                  <div className={`p-1.5 rounded ${discrepancyModalData.cognitiveRatios.comprehension.isMismatch ? 'bg-red-100 text-red-900 ring-1 ring-red-400' : 'bg-white text-slate-800'}`}>
                    Hiểu: {discrepancyModalData.cognitiveRatios.comprehension.actual}% (chuẩn {discrepancyModalData.cognitiveRatios.comprehension.target}%)
                  </div>
                  <div className={`p-1.5 rounded ${discrepancyModalData.cognitiveRatios.application.isMismatch ? 'bg-red-100 text-red-900 ring-1 ring-red-400' : 'bg-white text-slate-800'}`}>
                    Vận dụng: {discrepancyModalData.cognitiveRatios.application.actual}% (chuẩn {discrepancyModalData.cognitiveRatios.application.target}%)
                  </div>
                </div>
              </div>

              {/* Chi tiết từng dạng câu */}
              <div className="space-y-1">
                <span className="font-bold text-slate-700 block">Điểm các dạng câu hỏi:</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] pt-0.5">
                  <div className={`p-1 rounded text-center ${discrepancyModalData.formatScores.multipleChoice.isMismatch ? 'bg-red-100 text-red-900 font-bold' : 'bg-white text-slate-700'}`}>
                    I. Nhiều lựa chọn: {discrepancyModalData.formatScores.multipleChoice.actual}đ / {discrepancyModalData.formatScores.multipleChoice.target}đ
                  </div>
                  <div className={`p-1 rounded text-center ${discrepancyModalData.formatScores.trueFalse.isMismatch ? 'bg-red-100 text-red-900 font-bold' : 'bg-white text-slate-700'}`}>
                    II. Đúng - Sai: {discrepancyModalData.formatScores.trueFalse.actual}đ / {discrepancyModalData.formatScores.trueFalse.target}đ
                  </div>
                  <div className={`p-1 rounded text-center ${discrepancyModalData.formatScores.shortAnswer.isMismatch ? 'bg-red-100 text-red-900 font-bold' : 'bg-white text-slate-700'}`}>
                    III. Trả lời ngắn: {discrepancyModalData.formatScores.shortAnswer.actual}đ / {discrepancyModalData.formatScores.shortAnswer.target}đ
                  </div>
                  <div className={`p-1 rounded text-center ${discrepancyModalData.formatScores.essay.isMismatch ? 'bg-red-100 text-red-900 font-bold' : 'bg-white text-slate-700'}`}>
                    IV. Tự luận: {discrepancyModalData.formatScores.essay.actual}đ / {discrepancyModalData.formatScores.essay.target}đ
                  </div>
                </div>
              </div>
            </div>

            {/* Danh sách gợi ý */}
            {discrepancyModalData.suggestions.length > 0 && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-red-900 text-xs">
                <div className="font-bold mb-1 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-red-600" />
                  <span>Gợi ý điều chỉnh để khớp chuẩn:</span>
                </div>
                <ul className="list-disc pl-5 space-y-1 text-[11px]">
                  {discrepancyModalData.suggestions.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
            )}

            <p className="text-xs text-slate-600 mb-5 leading-relaxed">
              Thầy/cô muốn tiếp tục lưu thay đổi này với các thông số hiện tại hay quay lại chỉnh sửa (hệ thống sẽ <strong>tô đỏ gợi ý</strong> các phần cần xem lại)?
            </p>

            <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleReturnToEdit}
                className="w-full sm:w-auto px-4 py-2.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>Quay lại chỉnh sửa (Tô đỏ gợi ý)</span>
              </button>

              <button
                type="button"
                onClick={handleConfirmSaveDespiteDiscrepancy}
                className="w-full sm:w-auto px-4 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-xl shadow-md transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>Tiếp tục lưu</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table Content or Empty State */}
      {plan.items.length === 0 ? (
        <div className="p-10 text-center bg-white border-t border-slate-200">
          <div className="w-14 h-14 mx-auto mb-3.5 rounded-2xl bg-slate-50 flex items-center justify-center text-slate-400 border border-slate-200">
            <BookOpen className="w-7 h-7" />
          </div>
          <h3 className="text-sm font-bold text-slate-800">Chưa có dữ liệu bản đặc tả đề kiểm tra</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 leading-relaxed">
            Bản đặc tả không hiển thị gì khi chưa nhập chủ đề (không hiển thị bản demo). Bảng này sẽ tự động cập nhật ngay khi bạn thêm chủ đề vào ma trận.
          </p>
        </div>
      ) : (
        <>
          <div id="spec-table-results" className="overflow-x-auto">
            <table className="w-full text-xs border-collapse text-center">
          <thead>
            {/* Header Row 1 */}
            <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
              <th rowSpan={3} className="p-2 border border-slate-300 w-10">TT</th>
              <th rowSpan={3} className="p-2 border border-slate-300 min-w-[130px] text-left">Chủ đề/Chương</th>
              <th rowSpan={3} className="p-2 border border-slate-300 min-w-[140px] text-left">Nội dung/đơn vị kiến thức</th>
              <th rowSpan={3} className="p-2 border border-slate-300 min-w-[280px] text-left bg-slate-50">
                Yêu cầu cần đạt
              </th>
              <th colSpan={totalSpecColSpan} className="p-2 border border-slate-300 bg-slate-200 text-slate-900">
                Số câu hỏi ở các mức độ đánh giá
              </th>
              <th rowSpan={3} className="p-2 border border-slate-300 w-14 print:hidden">
                Thao tác
              </th>
            </tr>

            {/* Header Row 2 */}
            <tr className="bg-slate-50 text-slate-800 font-semibold border-b border-slate-300">
              {tnkqColSpan > 0 && (
                <th colSpan={tnkqColSpan} className="p-1.5 border border-slate-300 bg-blue-50/60 text-blue-900">
                  TNKQ
                </th>
              )}
              {essayColSpan > 0 && (
                <th colSpan={essayColSpan} className="p-1.5 border border-slate-300 bg-emerald-50/60 text-emerald-900">
                  Tự luận
                </th>
              )}
              {totalSpecColSpan === 0 && (
                <th className="p-1.5 border border-slate-300 text-slate-400">Không có câu hỏi</th>
              )}
            </tr>

            {/* Header Row 3 */}
            <tr className="bg-slate-50 text-slate-700 font-medium border-b border-slate-300 text-[11px]">
              {activeFormats.map((f) => (
                <th
                  key={f.key}
                  colSpan={activeLevels.length}
                  className={`p-1 border border-slate-300 ${f.bgSubHeader}`}
                >
                  <div className={`font-bold ${f.textColor}`}>{f.label}</div>
                  <div
                    className="grid text-[10px] text-slate-500 pt-0.5 border-t border-slate-200"
                    style={{ gridTemplateColumns: `repeat(${activeLevels.length}, minmax(0, 1fr))` }}
                  >
                    {activeLevels.map((lvl) => (
                      <span key={lvl}>
                        {lvl === 'recognition' ? 'Biết' : lvl === 'comprehension' ? 'Hiểu' : 'VD'}
                      </span>
                    ))}
                  </div>
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="text-slate-800">
            {plan.items.flatMap((item, idx) => {
              const formatCell = (count: number, note?: string, formatKey?: string, score?: number) => {
                if (!count) return null;
                const isEssay = formatKey === 'essay';
                const scoreText =
                  isEssay && typeof score === 'number' && score > 0
                    ? ` (${score.toFixed(1).replace('.0', '').replace('.', ',')}đ)`
                    : '';
                return (
                  <div className="flex flex-col items-center">
                    <span className="font-bold">
                      {count}
                      {scoreText}
                    </span>
                    {note && (
                      <span className="text-[10px] text-slate-500 leading-tight">({note})⁶</span>
                    )}
                  </div>
                );
              };

              const fullObj = ensureCV7991LearningObjectives(item, plan.titleInfo.subject, plan.titleInfo.grade);
              const unitLevels = getUnitVisibleLevels(item);
              const unitRowSpan = unitLevels.length;

              const prevSub = idx > 0 ? (plan.items[idx - 1].subSubject || '').trim() : '';
              const currSub = (item.subSubject || '').trim();
              const showSubHeader =
                Boolean(plan.scoreSettings.enableSubSubjects && currSub) &&
                (idx === 0 || currSub.toLowerCase() !== prevSub.toLowerCase());
              const subConfig = (plan.scoreSettings.subSubjects || []).find(
                (s) => s.name.trim().toLowerCase() === currSub.toLowerCase()
              );

              const rows = unitLevels.map((rowLvl, levelIdx) => {
                const isFirstLevelOfUnit = levelIdx === 0;
                const isFirstRowOfTopic = topicSpans[idx] > 0 && isFirstLevelOfUnit;

                const levelLabel =
                  rowLvl === 'recognition'
                    ? '- Nhận biết:'
                    : rowLvl === 'comprehension'
                    ? '- Thông hiểu:'
                    : '- Vận dụng:';
                const levelBadgeClass =
                  rowLvl === 'recognition'
                    ? 'text-amber-900 bg-amber-50 border-amber-200'
                    : rowLvl === 'comprehension'
                    ? 'text-sky-900 bg-sky-50 border-sky-200'
                    : 'text-rose-900 bg-rose-50 border-rose-200';
                const levelText =
                  rowLvl === 'recognition'
                    ? fullObj.recognition
                    : rowLvl === 'comprehension'
                    ? fullObj.comprehension
                    : fullObj.application;

                return (
                  <tr key={`${item.id}-${rowLvl}`} className="hover:bg-slate-50/70 transition-colors border-b border-slate-300">
                    {/* TT (Spans all unit-level rows under this topic) */}
                    {isFirstRowOfTopic && (
                      <td
                        rowSpan={topicSpans[idx]}
                        className="p-2.5 border border-slate-300 font-bold text-slate-600 align-top bg-slate-50/40 text-center"
                      >
                        {topicOrderMap[idx]}
                      </td>
                    )}

                    {/* Topic (Spans all unit-level rows under this topic) */}
                    {isFirstRowOfTopic && (
                      <td
                        rowSpan={topicSpans[idx]}
                        className="p-2.5 border border-slate-300 text-left font-medium text-slate-900 align-top bg-slate-50/50"
                      >
                        {plan.scoreSettings.enableSubSubjects && item.subSubject && (
                          <div className="mb-1 inline-block px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold border border-indigo-200">
                            {item.subSubject}
                          </div>
                        )}
                        <div className="font-bold text-slate-900 leading-snug">{item.topicName}</div>
                        {topicUnitCounts[idx] > 1 && (
                          <div className="mt-1 inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-blue-100/80 text-blue-800 font-medium">
                            {topicUnitCounts[idx]} nội dung
                          </div>
                        )}
                      </td>
                    )}

                    {/* Unit (Spans all cognitive level rows of this unit) */}
                    {isFirstLevelOfUnit && (
                      <td
                        rowSpan={unitRowSpan}
                        className="p-2.5 border border-slate-300 text-left align-top bg-white"
                      >
                        <div className="font-semibold text-slate-900">{item.unitName}</div>
                      </td>
                    )}

                    {/* Learning Objective for this specific cognitive level - Tách đường kẻ bảng riêng */}
                    <td className="p-2.5 border border-slate-300 text-left text-xs leading-relaxed align-top">
                      {levelText.trim().length > 0 && (
                        <>
                          <span className={`font-bold px-1.5 py-0.5 rounded border text-[11px] inline-block mb-1 ${levelBadgeClass}`}>
                            {levelLabel}
                          </span>
                          <div className="text-slate-700 whitespace-pre-line pl-1.5">
                            {levelText}
                          </div>
                        </>
                      )}
                    </td>

                    {/* Dynamic Format Cells - Hiển thị số câu đúng trên hàng của mức độ tương ứng */}
                    {activeFormats.map((f) =>
                      activeLevels.map((lvl) => {
                        const isMatchingRowLevel = lvl === rowLvl;
                        const essayPt =
                          f.key === 'essay'
                            ? item.essayScores?.[lvl] ??
                              (item.essay[lvl] > 0
                                ? typeof item.allocatedScore === 'number' && item.allocatedScore > 0
                                  ? item.allocatedScore
                                  : 1.0
                                : undefined)
                            : undefined;
                        return (
                          <td
                            key={`${f.key}-${lvl}`}
                            className={`p-1 border border-slate-300 align-middle ${f.bgCell} ${f.textColor}`}
                          >
                            {isMatchingRowLevel
                              ? formatCell(item[f.key][lvl], item[f.key].note, f.key, essayPt)
                              : null}
                          </td>
                        );
                      })
                    )}

                    {/* Actions (Spans all cognitive level rows of this unit) */}
                    {isFirstLevelOfUnit && (
                      <td
                        rowSpan={unitRowSpan}
                        className="p-1 border border-slate-300 align-middle print:hidden bg-white"
                      >
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleStandardizeSingleItem(item)}
                            className="p-1.5 text-purple-600 hover:bg-purple-50 rounded inline-flex items-center transition-colors cursor-pointer"
                            title="Chuẩn hóa lại YCCĐ bài này theo đúng môn và lớp"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditUnit(item, 'spec')}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded inline-flex items-center transition-colors cursor-pointer"
                            title="Chỉnh sửa nội dung & Yêu cầu cần đạt chuẩn GDPT 2018"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              });

              if (showSubHeader) {
                return [
                  <tr key={`spec-sub-${idx}-${currSub}`} className="bg-indigo-100/90 text-indigo-950 font-bold border-y-2 border-indigo-300">
                    <td colSpan={4 + totalSpecColSpan} className="p-2 text-left pl-3 border border-indigo-200">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="uppercase tracking-tight text-xs font-extrabold text-indigo-950">
                          PHÂN MÔN: {currSub}
                        </span>
                        {subConfig && (
                          <span className="text-[11px] font-semibold text-indigo-800 bg-white/80 px-2 py-0.5 rounded border border-indigo-200">
                            Tổng điểm phân môn: <strong>{subConfig.totalScore}đ</strong> | TN:{' '}
                            <strong>{subConfig.multipleChoiceCount} câu ({subConfig.multipleChoiceScore}đ)</strong> | TL:{' '}
                            <strong>{subConfig.essayCount} câu ({subConfig.essayScore}đ)</strong>
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-1 border border-indigo-200 print:hidden" />
                  </tr>,
                  ...rows,
                ];
              }
              return rows;
            })}

            {/* Bottom Summary Rows */}
            <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300">
              <td colSpan={4} className="p-2.5 border border-slate-300 text-left font-bold pl-4">
                Tổng số câu
              </td>
              {activeFormats.map((f) =>
                activeLevels.map((lvl) => {
                  const val =
                    f.key === 'multipleChoice'
                      ? lvl === 'recognition' ? totals.mcRec : lvl === 'comprehension' ? totals.mcComp : totals.mcApp
                      : f.key === 'trueFalse'
                      ? lvl === 'recognition' ? totals.tfRec : lvl === 'comprehension' ? totals.tfComp : totals.tfApp
                      : f.key === 'shortAnswer'
                      ? lvl === 'recognition' ? totals.saRec : lvl === 'comprehension' ? totals.saComp : totals.saApp
                      : lvl === 'recognition' ? totals.esRec : lvl === 'comprehension' ? totals.esComp : totals.esApp;
                  return (
                    <td key={`spec-sum-q-${f.key}-${lvl}`} className={`p-1 border border-slate-300 ${f.textColor}`}>
                      {val || ''}
                    </td>
                  );
                })
              )}
              <td className="p-1 border border-slate-300 print:hidden"></td>
            </tr>

            {/* Dòng Tổng điểm theo mức độ của mỗi phần */}
            <tr className="bg-amber-50/50 font-bold text-slate-900 border-t border-slate-300">
              <td colSpan={4} className="p-2 border border-slate-300 text-left font-bold pl-4 text-slate-900">
                Tổng điểm
              </td>
              {activeFormats.map((f) =>
                activeLevels.map((lvl) => {
                  const pts =
                    totals.pointsByFormatAndLevel?.[f.key as keyof typeof totals.pointsByFormatAndLevel]?.[lvl] || 0;
                  return (
                    <td
                      key={`spec-sum-pts-lvl-${f.key}-${lvl}`}
                      className={`p-1 border border-slate-300 font-bold text-center ${f.textColor}`}
                    >
                      {pts > 0 ? pts.toFixed(2) : ''}
                    </td>
                  );
                })
              )}
              <td className="p-1 border border-slate-300 print:hidden"></td>
            </tr>

            <tr className="bg-slate-50 font-bold text-slate-900">
              <td colSpan={4} className="p-2.5 border border-slate-300 text-left font-bold pl-4">
                Tổng số điểm
              </td>
              {activeFormats.map((f) => {
                const isFormatMismatch = Boolean(showRedHighlights && checkMatrixDiscrepancy(plan).formatScores[f.key]?.isMismatch);
                return (
                  <td
                    key={`spec-sum-pts-${f.key}`}
                    colSpan={activeLevels.length}
                    className={`p-1 border border-slate-300 ${
                      isFormatMismatch
                        ? 'bg-red-100 text-red-950 ring-2 ring-red-400 font-black'
                        : `${f.bgHeader} ${f.textColor}`
                    }`}
                  >
                    {totals.pointsByFormat[f.key].toFixed(1).replace('.', ',')}
                    {isFormatMismatch && <span className="block text-[9px] text-red-700">⚠️ Lệch điểm</span>}
                  </td>
                );
              })}
              <td className="p-1 border border-slate-300 print:hidden"></td>
            </tr>

            <tr className="bg-slate-100 font-bold text-slate-900">
              <td colSpan={4} className="p-2.5 border border-slate-300 text-left font-bold pl-4">
                Tỉ lệ %
              </td>
              {activeFormats.map((f) => {
                const isFormatMismatch = Boolean(showRedHighlights && checkMatrixDiscrepancy(plan).formatScores[f.key]?.isMismatch);
                return (
                  <td
                    key={`spec-sum-ratio-${f.key}`}
                    colSpan={activeLevels.length}
                    className={`p-1 border border-slate-300 ${
                      isFormatMismatch
                        ? 'bg-red-100 text-red-950 ring-2 ring-red-400 font-black'
                        : `${f.bgHeader} ${f.textColor}`
                    }`}
                  >
                    {totals.ratioByFormat[f.key]}%
                  </td>
                );
              })}
              <td className="p-1 border border-slate-300 print:hidden"></td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Footnote 6 */}
      <div className="p-4 bg-slate-50 border-t border-slate-200 text-xs text-slate-600">
        <p className="italic">
          <strong>⁶</strong> Có ở trong một số ô của bản đặc tả, ghi tắt tên của năng lực (đã được quy định trong chương trình môn học/hoạt động giáo dục) hoặc số thứ tự câu hỏi trong đề kiểm tra.
        </p>
      </div>
        </>
      )}
    </div>
  );
};

