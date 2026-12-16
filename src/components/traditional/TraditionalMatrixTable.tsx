import React, { useState } from 'react';
import { TraditionalMatrixItem, TraditionalScoreConfig } from '../../types/traditionalExam';
import {
  calculateTraditionalTotals,
  groupTraditionalItemsByTopic,
  findMatchingConfiguredTopicIndex,
} from '../../utils/traditionalCalculations';
import { generateTraditionalGDPTObjectives } from '../../utils/gdpt2018';
import { Plus, Edit2, Trash2, ArrowUp, ArrowDown, HelpCircle, Sparkles, Save, RefreshCw, Loader2, CheckCircle2 } from 'lucide-react';

interface TraditionalMatrixTableProps {
  items: TraditionalMatrixItem[];
  scoreConfig: TraditionalScoreConfig;
  subject?: string;
  grade?: string;
  onUpdateItems: (items: TraditionalMatrixItem[]) => void;
  onEditItem: (item: TraditionalMatrixItem) => void;
  onAddItem: (afterIndex?: number) => void;
  onUpdateScoreConfig?: (newScoreConfig: TraditionalScoreConfig) => void;
  onSaveMatrix?: () => void;
  onSyncSpecFromMatrix?: () => void;
  onAIGenerateFromTopics?: () => void;
  isAIGeneratingTopics?: boolean;
}

export const TraditionalMatrixTable: React.FC<TraditionalMatrixTableProps> = ({
  items,
  scoreConfig,
  subject = '',
  grade = '',
  onUpdateItems,
  onEditItem,
  onAddItem,
  onUpdateScoreConfig,
  onSaveMatrix,
  onSyncSpecFromMatrix,
  onAIGenerateFromTopics,
  isAIGeneratingTopics = false,
}) => {
  const totals = calculateTraditionalTotals(items, scoreConfig.pointPerMC, 1.0, scoreConfig.totalScore);
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [unitNameDraft, setUnitNameDraft] = useState('');
  const [editingTopicKey, setEditingTopicKey] = useState<string | null>(null);
  const [topicNameDraft, setTopicNameDraft] = useState('');
  const [topicScoreDraft, setTopicScoreDraft] = useState<{ key: string; value: string } | null>(null);

  const handleRowScoreChange = (itemId: string, valStr: string) => {
    const rawVal = parseFloat(valStr);
    const newScore = isNaN(rawVal) ? 0 : Math.max(0, Math.round(rawVal * 100) / 100);
    const updated = items.map((it) => (it.id === itemId ? { ...it, rowScore: newScore } : it));
    onUpdateItems(updated);
  };

  const handleEssayScoreCellChange = (
    itemId: string,
    level: 'recognition' | 'comprehension' | 'application' | 'advanced',
    valStr: string
  ) => {
    const rawVal = parseFloat(valStr);
    const newScore = isNaN(rawVal) ? 0 : Math.max(0, Math.round(rawVal * 100) / 100);

    const updated = items.map((it) => {
      if (it.id !== itemId) return it;
      const itRecTL = it.recognition?.tl || 0;
      const itCompTL = it.comprehension?.tl || 0;
      const itAppTL = it.application?.tl || 0;
      const itAdvTL = it.advanced?.tl || 0;
      const rowTL = itRecTL + itCompTL + itAppTL + itAdvTL;

      const itRecTN = it.recognition?.tn || 0;
      const itCompTN = it.comprehension?.tn || 0;
      const itAppTN = it.application?.tn || 0;
      const itAdvTN = it.advanced?.tn || 0;
      const rowTNScore = (itRecTN + itCompTN + itAppTN + itAdvTN) * scoreConfig.pointPerMC;

      const currentRawRowScore = it.rowScore !== undefined ? it.rowScore : (rowTNScore + rowTL * 1.0);
      const currentTLTotalScore = Math.max(0, currentRawRowScore - rowTNScore);
      const defaultCellPoint = rowTL > 0 ? currentTLTotalScore / rowTL : 1.0;

      const newEssayScores = {
        recognition: it.essayScores?.recognition ?? (itRecTL * defaultCellPoint),
        comprehension: it.essayScores?.comprehension ?? (itCompTL * defaultCellPoint),
        application: it.essayScores?.application ?? (itAppTL * defaultCellPoint),
        advanced: it.essayScores?.advanced ?? (itAdvTL * defaultCellPoint),
        [level]: newScore,
      };

      const rTLScore = itRecTL > 0 ? newEssayScores.recognition : 0;
      const cTLScore = itCompTL > 0 ? newEssayScores.comprehension : 0;
      const aTLScore = itAppTL > 0 ? newEssayScores.application : 0;
      const adTLScore = itAdvTL > 0 ? newEssayScores.advanced : 0;

      const newRowScore = Number((rowTNScore + rTLScore + cTLScore + aTLScore + adTLScore).toFixed(2));

      return {
        ...it,
        essayScores: newEssayScores,
        rowScore: newRowScore,
      };
    });
    onUpdateItems(updated);
  };

  const handleUpdateTopicScoreInMatrix = (tIndex: number | string, tName: string, newScore: number) => {
    if (!onUpdateScoreConfig) return;
    const cleanScore = Math.max(0, Math.round(newScore * 4) / 4);

    let currentTopics = scoreConfig.configuredTopics || [];
    if (currentTopics.length === 0) {
      const map = new Map<string, string>();
      items.forEach((it) => map.set(String(it.topicIndex), it.topicName));
      currentTopics = Array.from(map.entries()).map(([k, name]) => ({
        id: `ct_${k}`,
        topicName: name,
        allocatedScore: String(k) === String(tIndex) ? cleanScore : Number((scoreConfig.totalScore / map.size).toFixed(2)),
      }));
    } else {
      const matchedIdx = findMatchingConfiguredTopicIndex(currentTopics, tIndex, tName);
      if (matchedIdx !== -1) {
        currentTopics = currentTopics.map((ct, idx) =>
          idx === matchedIdx ? { ...ct, allocatedScore: cleanScore } : ct
        );
      } else {
        currentTopics = [
          ...currentTopics,
          {
            id: `ct_${tIndex}_${Date.now()}`,
            topicName: tName,
            allocatedScore: cleanScore,
          },
        ];
      }
    }

    onUpdateScoreConfig({
      ...scoreConfig,
      configuredTopics: currentTopics,
    });
  };

  const handleDeleteItem = (id: string) => {
    if (confirm('Thầy/cô có chắc muốn xóa đơn vị kiến thức này khỏi ma trận?')) {
      onUpdateItems(items.filter((it) => it.id !== id));
    }
  };

  const handleMove = (index: number, direction: 'up' | 'down') => {
    if ((direction === 'up' && index === 0) || (direction === 'down' && index === items.length - 1)) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const newItems = [...items];
    const temp = newItems[index];
    newItems[index] = newItems[targetIndex];
    newItems[targetIndex] = temp;
    onUpdateItems(newItems);
  };

  const handleCellChange = (
    itemId: string,
    level: 'recognition' | 'comprehension' | 'application' | 'advanced',
    type: 'tn' | 'tl',
    valStr: string
  ) => {
    const val = Math.max(0, parseInt(valStr) || 0);
    const updated = items.map((it) => {
      if (it.id !== itemId) return it;
      const currentLevel = it[level] || { tn: 0, tl: 0 };
      const newLevelObj = { ...currentLevel, [type]: val };

      const itRecTN = level === 'recognition' && type === 'tn' ? newLevelObj.tn : (it.recognition?.tn || 0);
      const itRecTL = level === 'recognition' && type === 'tl' ? newLevelObj.tl : (it.recognition?.tl || 0);
      const itCompTN = level === 'comprehension' && type === 'tn' ? newLevelObj.tn : (it.comprehension?.tn || 0);
      const itCompTL = level === 'comprehension' && type === 'tl' ? newLevelObj.tl : (it.comprehension?.tl || 0);
      const itAppTN = level === 'application' && type === 'tn' ? newLevelObj.tn : (it.application?.tn || 0);
      const itAppTL = level === 'application' && type === 'tl' ? newLevelObj.tl : (it.application?.tl || 0);
      const itAdvTN = level === 'advanced' && type === 'tn' ? newLevelObj.tn : (it.advanced?.tn || 0);
      const itAdvTL = level === 'advanced' && type === 'tl' ? newLevelObj.tl : (it.advanced?.tl || 0);

      const rowTN = itRecTN + itCompTN + itAppTN + itAdvTN;
      const rowTNScore = rowTN * scoreConfig.pointPerMC;

      const updatedEssayScores = it.essayScores ? { ...it.essayScores } : undefined;
      if (updatedEssayScores && type === 'tl') {
        if (val === 0) {
          updatedEssayScores[level] = 0;
        } else if (!updatedEssayScores[level] || updatedEssayScores[level] <= 0) {
          updatedEssayScores[level] = val * 1.0;
        }
      }

      const rTLScore = itRecTL > 0 ? (updatedEssayScores?.recognition ?? itRecTL * 1.0) : 0;
      const cTLScore = itCompTL > 0 ? (updatedEssayScores?.comprehension ?? itCompTL * 1.0) : 0;
      const aTLScore = itAppTL > 0 ? (updatedEssayScores?.application ?? itAppTL * 1.0) : 0;
      const adTLScore = itAdvTL > 0 ? (updatedEssayScores?.advanced ?? itAdvTL * 1.0) : 0;

      const autoScore = Number((rowTNScore + rTLScore + cTLScore + aTLScore + adTLScore).toFixed(2));

      return {
        ...it,
        [level]: newLevelObj,
        essayScores: updatedEssayScores,
        rowScore: autoScore,
      };
    });
    onUpdateItems(updated);
  };

  const handleStartEditUnitName = (item: TraditionalMatrixItem) => {
    setEditingUnitId(item.id);
    setUnitNameDraft(item.unitName);
  };

  const handleSaveUnitName = (id: string) => {
    const cleanNewName = unitNameDraft.trim();
    if (cleanNewName.length > 0) {
      onUpdateItems(
        items.map((it) =>
          it.id === id
            ? {
                ...it,
                unitName: cleanNewName,
                learningObjectives: generateTraditionalGDPTObjectives(
                  cleanNewName,
                  it.topicName,
                  subject,
                  grade
                ),
              }
            : it
        )
      );
    }
    setEditingUnitId(null);
  };

  const handleStartEditTopicName = (topicKey: string, currentName: string) => {
    setEditingTopicKey(topicKey);
    setTopicNameDraft(currentName);
  };

  const handleSaveTopicName = (groupItemIds: string[]) => {
    const cleanTopic = topicNameDraft.trim();
    if (cleanTopic.length > 0) {
      const idSet = new Set(groupItemIds);
      onUpdateItems(
        items.map((it) =>
          idSet.has(it.id)
            ? {
                ...it,
                topicName: cleanTopic,
                learningObjectives: generateTraditionalGDPTObjectives(
                  it.unitName,
                  cleanTopic,
                  subject,
                  grade
                ),
              }
            : it
        )
      );
    }
    setEditingTopicKey(null);
  };

  // Group items by topic consistently with Specification Table
  const topicGroups = groupTraditionalItemsByTopic(items);

  return (
    <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
      {/* Table Title Bar */}
      <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-slate-800 uppercase tracking-wide">
              1. Khung Ma Trận Đề Kiểm Tra (Chuẩn Mẫu TN - TL)
            </h3>
            <span className="px-2 py-0.5 rounded-full text-2xs font-extrabold bg-blue-100 text-blue-800 border border-blue-200">
              Có thể nhập sửa trực tiếp số câu &amp; số điểm câu tự luận
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Phân phối 4 mức độ (Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao) tách riêng Trắc nghiệm (TN: {scoreConfig.pointPerMC}đ/câu) và Tự luận (TL)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Nút 1: Thêm đơn vị kiến thức */}
          <button
            onClick={() => onAddItem()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer"
            title="Thêm một đơn vị kiến thức mới vào ma trận"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm đơn vị kiến thức</span>
          </button>

          {/* Nút 2: Lưu Ma Trận */}
          {onSaveMatrix && (
            <button
              onClick={onSaveMatrix}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold shadow-2xs transition-colors cursor-pointer"
              title="Lưu lại toàn bộ thông tin và số điểm của ma trận đã chỉnh sửa"
            >
              <Save className="w-3.5 h-3.5 text-emerald-100" />
              <span>💾 Lưu Ma Trận</span>
            </button>
          )}

          {/* Nút 3: Cập nhật lại Bảng đặc tả để khớp với Ma trận đã sửa thủ công */}
          {onSyncSpecFromMatrix && (
            <button
              onClick={onSyncSpecFromMatrix}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              title="Đồng bộ lại mã câu hỏi C1..Cn và các mức độ trên Bảng đặc tả khớp 100% với Ma trận vừa sửa"
            >
              <RefreshCw className="w-3.5 h-3.5 text-indigo-600" />
              <span>🔄 Cập Nhật Bảng Đặc Tả Khớp Ma Trận</span>
            </button>
          )}

          {/* Nút 4: AI Tạo Lại Ma Trận & Đặc Tả Theo Chủ Đề Này */}
          {onAIGenerateFromTopics && (
            <button
              onClick={onAIGenerateFromTopics}
              disabled={isAIGeneratingTopics}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer disabled:opacity-50"
              title="Yêu cầu AI phân tích GDPT 2018 và tính toán lại phân bổ số câu, điểm số cho các chủ đề này hợp lý nhất"
            >
              {isAIGeneratingTopics ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />
                  <span>AI Đang Phân Tích &amp; Phân Bổ Lại...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>✨ AI Tạo Lại Ma Trận &amp; Đặc Tả Theo Chủ Đề Này</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse">
          <thead>
            {/* Header Level 1 */}
            <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-300 text-center uppercase">
              <th rowSpan={3} className="border border-slate-300 px-2 py-2.5 w-10">STT</th>
              <th rowSpan={3} className="border border-slate-300 px-3 py-2.5 w-44">Nội dung kiến thức</th>
              <th rowSpan={3} className="border border-slate-300 px-3 py-2.5 min-w-[210px]">Đơn vị kiến thức</th>
              <th colSpan={8} className="border border-slate-300 px-2 py-2 bg-slate-200/70">MỨC ĐỘ</th>
              <th colSpan={2} className="border border-slate-300 px-2 py-2 bg-slate-200/70">
                Tổng số câu TN / Tổng số ý TL
              </th>
              <th rowSpan={3} className="border border-slate-300 px-2 py-2.5 w-16">Điểm số</th>
              <th rowSpan={3} className="border border-slate-300 px-2 py-2.5 w-20 print:hidden">Thao tác</th>
            </tr>
            {/* Header Level 2 */}
            <tr className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-300 text-center">
              <th colSpan={2} className="border border-slate-300 px-2 py-1.5">Nhận biết</th>
              <th colSpan={2} className="border border-slate-300 px-2 py-1.5">Thông hiểu</th>
              <th colSpan={2} className="border border-slate-300 px-2 py-1.5">Vận dụng</th>
              <th colSpan={2} className="border border-slate-300 px-2 py-1.5">Vận dụng cao</th>
              <th rowSpan={2} className="border border-slate-300 px-2 py-1.5 w-12 bg-blue-50/50">TN</th>
              <th rowSpan={2} className="border border-slate-300 px-2 py-1.5 w-12 bg-amber-50/50">TL</th>
            </tr>
            {/* Header Level 3 */}
            <tr className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-300 text-center text-2xs">
              <th className="border border-slate-300 px-1 py-1 w-10 text-blue-700">TN</th>
              <th className="border border-slate-300 px-1 py-1 w-10 text-amber-700">TL</th>
              <th className="border border-slate-300 px-1 py-1 w-10 text-blue-700">TN</th>
              <th className="border border-slate-300 px-1 py-1 w-10 text-amber-700">TL</th>
              <th className="border border-slate-300 px-1 py-1 w-10 text-blue-700">TN</th>
              <th className="border border-slate-300 px-1 py-1 w-10 text-amber-700">TL</th>
              <th className="border border-slate-300 px-1 py-1 w-10 text-blue-700">TN</th>
              <th className="border border-slate-300 px-1 py-1 w-10 text-amber-700">TL</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={15} className="text-center py-10 text-slate-400">
                  Chưa có đơn vị kiến thức nào. Vui lòng bấm &quot;Thêm đơn vị kiến thức&quot; hoặc &quot;AI Tạo Trọn Bộ&quot;.
                </td>
              </tr>
            ) : (
              (() => {
                let lastRenderedSubSubject = '';
                return topicGroups.map((group) => {
                  const { topicKey, topicIndex, topicName, subSubject, items: groupItems } = group;
                  const groupItemIds = groupItems.map((g) => g.id);
                  let renderedSubtopic = '';

                  const cleanSubName = (subSubject || '').trim();
                  const isFirstOfSubSubject =
                    Boolean(cleanSubName) &&
                    cleanSubName.toLowerCase() !== lastRenderedSubSubject.toLowerCase();
                  if (cleanSubName) {
                    lastRenderedSubSubject = cleanSubName;
                  }

                  // Compute sub-subject totals if this is the first topic of that sub-subject
                  const subSubjectItems = isFirstOfSubSubject
                    ? items.filter(
                        (it) =>
                          (it.subSubject || '').trim().toLowerCase() === cleanSubName.toLowerCase()
                      )
                    : [];
                  const subTotals = isFirstOfSubSubject
                    ? calculateTraditionalTotals(
                        subSubjectItems,
                        scoreConfig.pointPerMC,
                        1.0,
                        subSubjectItems.reduce((acc, it) => acc + (it.rowScore || 0), 0) ||
                          scoreConfig.totalScore
                      )
                    : null;

                  // Calculate subtotal score of this topic
                  let topicSubtotalScore = 0;
                  groupItems.forEach((it) => {
                    const rowTN =
                      (it.recognition?.tn || 0) +
                      (it.comprehension?.tn || 0) +
                      (it.application?.tn || 0) +
                      (it.advanced?.tn || 0);
                    const rowTL =
                      (it.recognition?.tl || 0) +
                      (it.comprehension?.tl || 0) +
                      (it.application?.tl || 0) +
                      (it.advanced?.tl || 0);
                    const rowTNScore = rowTN * scoreConfig.pointPerMC;
                    const rawRowScore =
                      it.rowScore !== undefined ? it.rowScore : rowTNScore + rowTL * 1.0;
                    const rowTLScore = rowTL > 0 ? Math.max(0, rawRowScore - rowTNScore) : 0;
                    topicSubtotalScore += rowTNScore + rowTLScore;
                  });
                  topicSubtotalScore = Number(topicSubtotalScore.toFixed(2));

                  return (
                    <React.Fragment key={topicKey}>
                      {isFirstOfSubSubject && subTotals && (
                        <tr className="bg-indigo-50/90 border-y-2 border-indigo-300 text-indigo-950">
                          <td colSpan={3} className="border border-slate-300 px-3 py-2 font-black uppercase tracking-wide text-xs">
                            <span>PHÂN MÔN: {cleanSubName}</span>
                            <span className="ml-2 px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-extrabold">
                              {subTotals.totalScore.toLocaleString('vi-VN')} điểm
                            </span>
                          </td>
                          <td className="border border-slate-300 px-1 py-1.5 text-center font-bold text-blue-800 text-2xs">
                            {subTotals.recTN > 0 ? subTotals.recTN : ''}
                          </td>
                          <td className="border border-slate-300 px-1 py-1.5 text-center font-bold text-amber-800 text-2xs">
                            {subTotals.recTL > 0 ? subTotals.recTL : ''}
                          </td>
                          <td className="border border-slate-300 px-1 py-1.5 text-center font-bold text-blue-800 text-2xs">
                            {subTotals.compTN > 0 ? subTotals.compTN : ''}
                          </td>
                          <td className="border border-slate-300 px-1 py-1.5 text-center font-bold text-amber-800 text-2xs">
                            {subTotals.compTL > 0 ? subTotals.compTL : ''}
                          </td>
                          <td className="border border-slate-300 px-1 py-1.5 text-center font-bold text-blue-800 text-2xs">
                            {subTotals.appTN > 0 ? subTotals.appTN : ''}
                          </td>
                          <td className="border border-slate-300 px-1 py-1.5 text-center font-bold text-amber-800 text-2xs">
                            {subTotals.appTL > 0 ? subTotals.appTL : ''}
                          </td>
                          <td className="border border-slate-300 px-1 py-1.5 text-center font-bold text-blue-800 text-2xs">
                            {subTotals.advTN > 0 ? subTotals.advTN : ''}
                          </td>
                          <td className="border border-slate-300 px-1 py-1.5 text-center font-bold text-amber-800 text-2xs">
                            {subTotals.advTL > 0 ? subTotals.advTL : ''}
                          </td>
                          <td className="border border-slate-300 px-1.5 py-1.5 text-center font-extrabold text-blue-800 bg-blue-100/60 text-2xs">
                            {subTotals.totalTN} TN ({subTotals.mcScore.toLocaleString('vi-VN')}đ)
                          </td>
                          <td className="border border-slate-300 px-1.5 py-1.5 text-center font-extrabold text-amber-800 bg-amber-100/60 text-2xs">
                            {subTotals.totalTL} TL ({subTotals.essayScore.toLocaleString('vi-VN')}đ)
                          </td>
                          <td className="border border-slate-300 px-2 py-1.5 text-center font-black text-indigo-900 bg-indigo-100/70 text-xs">
                            {subTotals.totalScore.toLocaleString('vi-VN')}đ
                          </td>
                          <td className="border border-slate-300 print:hidden bg-indigo-50/90" />
                        </tr>
                      )}
                      {groupItems.map((item, itemIdx) => {
                        const isFirstInTopic = itemIdx === 0;
                        const rowTN =
                          (item.recognition?.tn || 0) +
                          (item.comprehension?.tn || 0) +
                          (item.application?.tn || 0) +
                          (item.advanced?.tn || 0);
                        const rowTL =
                          (item.recognition?.tl || 0) +
                          (item.comprehension?.tl || 0) +
                          (item.application?.tl || 0) +
                          (item.advanced?.tl || 0);
                        const rowTNScore = rowTN * scoreConfig.pointPerMC;
                        const rawRowScore =
                          item.rowScore !== undefined ? item.rowScore : rowTNScore + rowTL * 1.0;
                        const rowTLScore = Math.max(0, rawRowScore - rowTNScore);
                        const perTLPoint = rowTL > 0 ? rowTLScore / rowTL : 1.0;

                        const showSubtopic =
                          item.subTopicHeader && item.subTopicHeader !== renderedSubtopic;
                        if (showSubtopic) {
                          renderedSubtopic = item.subTopicHeader!;
                        }

                        const globalIdx = items.findIndex((it) => it.id === item.id);

                        return (
                          <tr
                            key={item.id}
                            className="hover:bg-blue-50/20 transition-colors border-b border-slate-200"
                          >
                            {/* Topic Index */}
                            {isFirstInTopic && (
                              <td
                                rowSpan={groupItems.length}
                                className="border border-slate-300 px-2 py-2 text-center font-bold text-slate-800 bg-slate-50/60 align-top"
                              >
                                {topicIndex}
                              </td>
                            )}

                            {/* Topic Name & Editable Topic Score */}
                            {isFirstInTopic &&
                              (() => {
                                const matchedTopicIdx = findMatchingConfiguredTopicIndex(
                                  scoreConfig.configuredTopics,
                                  topicIndex,
                                  topicName
                                );
                                const configuredTopic =
                                  matchedTopicIdx !== -1
                                    ? scoreConfig.configuredTopics?.[matchedTopicIdx]
                                    : undefined;
                                const targetAllocated = configuredTopic
                                  ? Number(configuredTopic.allocatedScore)
                                  : topicSubtotalScore;
                                const isAllocatedMatch =
                                  Math.abs(topicSubtotalScore - targetAllocated) < 0.05;
                                const activeScoreValue =
                                  topicScoreDraft && topicScoreDraft.key === topicKey
                                    ? topicScoreDraft.value
                                    : String(targetAllocated);

                                return (
                                  <td
                                    rowSpan={groupItems.length}
                                    className="border border-slate-300 px-3 py-2 font-bold text-slate-800 bg-slate-50/60 align-top"
                                  >
                                    {cleanSubName && (
                                      <div className="mb-1">
                                        <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 border border-indigo-200 text-[10px] font-extrabold uppercase">
                                          {cleanSubName}
                                        </span>
                                      </div>
                                    )}
                                    {editingTopicKey === topicKey ? (
                                      <input
                                        type="text"
                                        value={topicNameDraft}
                                        autoFocus
                                        onChange={(e) => setTopicNameDraft(e.target.value)}
                                        onBlur={() => handleSaveTopicName(groupItemIds)}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') handleSaveTopicName(groupItemIds);
                                          if (e.key === 'Escape') setEditingTopicKey(null);
                                        }}
                                        className="w-full px-2 py-1 rounded border border-blue-500 text-xs font-bold bg-white"
                                      />
                                    ) : (
                                      <div
                                        onClick={() => handleStartEditTopicName(topicKey, topicName)}
                                        title="Click để sửa nhanh tên chủ đề (tự động đồng bộ sang Bản đặc tả)"
                                        className="hover:text-blue-700 cursor-pointer"
                                      >
                                        {topicName}
                                      </div>
                                    )}

                            {/* Khung sửa điểm chủ đề trực tiếp trong ma trận */}
                            <div className="mt-2 p-1.5 bg-white rounded-lg border border-slate-300 shadow-2xs space-y-1">
                              <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-700">
                                <span>Điểm chủ đề:</span>
                                <div className="flex items-center gap-1">
                                  <input
                                    type="number"
                                    min="0"
                                    max="10"
                                    step="0.25"
                                    value={activeScoreValue}
                                    onFocus={() =>
                                      setTopicScoreDraft({
                                        key: topicKey,
                                        value: String(targetAllocated),
                                      })
                                    }
                                    onChange={(e) => {
                                      const rawStr = e.target.value;
                                      setTopicScoreDraft({ key: topicKey, value: rawStr });
                                      const parsed = parseFloat(rawStr);
                                      if (rawStr.trim() !== '' && !isNaN(parsed) && !rawStr.endsWith('.')) {
                                        handleUpdateTopicScoreInMatrix(topicIndex, topicName, parsed);
                                      }
                                    }}
                                    onBlur={() => {
                                      if (topicScoreDraft && topicScoreDraft.key === topicKey) {
                                        const parsed = parseFloat(topicScoreDraft.value);
                                        const finalVal = isNaN(parsed) ? 0 : parsed;
                                        setTopicScoreDraft(null);
                                        if (Math.abs(finalVal - targetAllocated) >= 0.01) {
                                          handleUpdateTopicScoreInMatrix(topicIndex, topicName, finalVal);
                                        }
                                      }
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        (e.target as HTMLInputElement).blur();
                                      }
                                    }}
                                    className="w-14 px-1.5 py-0.5 border border-emerald-500 rounded text-center font-extrabold text-emerald-900 bg-emerald-50 focus:bg-white focus:ring-1 focus:ring-emerald-600 text-xs"
                                    title="Nhập sửa điểm của chủ đề này trực tiếp trong khung ma trận"
                                  />
                                  <span>đ</span>
                                </div>
                              </div>

                              <div className="text-[10px] font-semibold flex items-center justify-between gap-1">
                                <span className="text-slate-500">Hiện tại: {topicSubtotalScore.toLocaleString('vi-VN')}đ</span>
                                <span
                                  className={`font-bold ${
                                    isAllocatedMatch ? 'text-emerald-700' : 'text-amber-800 font-extrabold'
                                  }`}
                                >
                                  {isAllocatedMatch
                                    ? '✓ Chuẩn'
                                    : `⚠️ Lệch ${(topicSubtotalScore - targetAllocated).toFixed(2)}đ`}
                                </span>
                              </div>
                            </div>
                          </td>
                        );
                      })()}

                      {/* Unit Name & Subtopic */}
                      <td className="border border-slate-300 px-3 py-2">
                        {showSubtopic && (
                          <div className="font-bold text-red-600 mb-1 text-xs">
                            {item.subTopicHeader}
                          </div>
                        )}
                        {editingUnitId === item.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={unitNameDraft}
                              autoFocus
                              onChange={(e) => setUnitNameDraft(e.target.value)}
                              onBlur={() => handleSaveUnitName(item.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveUnitName(item.id);
                                if (e.key === 'Escape') setEditingUnitId(null);
                              }}
                              className="w-full px-2 py-1 rounded border border-blue-500 text-xs font-medium"
                            />
                          </div>
                        ) : (
                          <div
                            onClick={() => handleStartEditUnitName(item)}
                            title="Click để sửa nhanh tên đơn vị kiến thức"
                            className="text-slate-800 font-medium hover:text-blue-700 cursor-pointer"
                          >
                            {item.unitCode ? <span className="font-semibold text-slate-600">{item.unitCode}. </span> : null}
                            <span>{item.unitName}</span>
                          </div>
                        )}
                      </td>

                      {/* Direct Inline Editable Cells for 4 Cognitive Levels */}

                      {/* 1. Nhận biết TN */}
                      <td className="border border-slate-300 p-0 text-center font-medium bg-blue-50/10">
                        <input
                          type="number"
                          min="0"
                          value={item.recognition?.tn ? item.recognition.tn : ''}
                          onChange={(e) => handleCellChange(item.id, 'recognition', 'tn', e.target.value)}
                          className="w-full h-8 text-center font-bold text-blue-700 bg-transparent hover:bg-blue-50/50 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-blue-500 rounded text-xs transition-colors"
                        />
                      </td>

                      {/* 1. Nhận biết TL */}
                      <td className="border border-slate-300 p-0 text-center font-medium bg-amber-50/10">
                        <input
                          type="number"
                          min="0"
                          value={item.recognition?.tl ? item.recognition.tl : ''}
                          onChange={(e) => handleCellChange(item.id, 'recognition', 'tl', e.target.value)}
                          className="w-full h-7 text-center font-bold text-amber-700 bg-transparent hover:bg-amber-50/50 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-amber-500 rounded text-xs transition-colors"
                        />
                        {item.recognition?.tl ? (
                          <div className="flex items-center justify-center gap-0.5 pb-1 px-0.5">
                            <span className="text-[10px] text-amber-800 font-bold">(</span>
                            <input
                              type="number"
                              step="0.25"
                              min="0"
                              max="10"
                              value={
                                item.essayScores?.recognition !== undefined
                                  ? item.essayScores.recognition
                                  : Number(((item.recognition.tl || 0) * perTLPoint).toFixed(2))
                              }
                              onChange={(e) => handleEssayScoreCellChange(item.id, 'recognition', e.target.value)}
                              className="w-11 text-center font-black text-amber-900 bg-amber-100/70 hover:bg-amber-100 focus:bg-white focus:ring-1 focus:ring-amber-600 rounded text-[10px] py-0 px-0.5 border border-amber-300"
                              title="Nhập sửa trực tiếp số điểm trong ngoặc cho câu tự luận này"
                            />
                            <span className="text-[10px] text-amber-800 font-bold">đ)</span>
                          </div>
                        ) : null}
                      </td>

                      {/* 2. Thông hiểu TN */}
                      <td className="border border-slate-300 p-0 text-center font-medium bg-blue-50/10">
                        <input
                          type="number"
                          min="0"
                          value={item.comprehension?.tn ? item.comprehension.tn : ''}
                          onChange={(e) => handleCellChange(item.id, 'comprehension', 'tn', e.target.value)}
                          className="w-full h-8 text-center font-bold text-blue-700 bg-transparent hover:bg-blue-50/50 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-blue-500 rounded text-xs transition-colors"
                        />
                      </td>

                      {/* 2. Thông hiểu TL */}
                      <td className="border border-slate-300 p-0 text-center font-medium bg-amber-50/10">
                        <input
                          type="number"
                          min="0"
                          value={item.comprehension?.tl ? item.comprehension.tl : ''}
                          onChange={(e) => handleCellChange(item.id, 'comprehension', 'tl', e.target.value)}
                          className="w-full h-7 text-center font-bold text-amber-700 bg-transparent hover:bg-amber-50/50 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-amber-500 rounded text-xs transition-colors"
                        />
                        {item.comprehension?.tl ? (
                          <div className="flex items-center justify-center gap-0.5 pb-1 px-0.5">
                            <span className="text-[10px] text-amber-800 font-bold">(</span>
                            <input
                              type="number"
                              step="0.25"
                              min="0"
                              max="10"
                              value={
                                item.essayScores?.comprehension !== undefined
                                  ? item.essayScores.comprehension
                                  : Number(((item.comprehension.tl || 0) * perTLPoint).toFixed(2))
                              }
                              onChange={(e) => handleEssayScoreCellChange(item.id, 'comprehension', e.target.value)}
                              className="w-11 text-center font-black text-amber-900 bg-amber-100/70 hover:bg-amber-100 focus:bg-white focus:ring-1 focus:ring-amber-600 rounded text-[10px] py-0 px-0.5 border border-amber-300"
                              title="Nhập sửa trực tiếp số điểm trong ngoặc cho câu tự luận này"
                            />
                            <span className="text-[10px] text-amber-800 font-bold">đ)</span>
                          </div>
                        ) : null}
                      </td>

                      {/* 3. Vận dụng TN */}
                      <td className="border border-slate-300 p-0 text-center font-medium bg-blue-50/10">
                        <input
                          type="number"
                          min="0"
                          value={item.application?.tn ? item.application.tn : ''}
                          onChange={(e) => handleCellChange(item.id, 'application', 'tn', e.target.value)}
                          className="w-full h-8 text-center font-bold text-blue-700 bg-transparent hover:bg-blue-50/50 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-blue-500 rounded text-xs transition-colors"
                        />
                      </td>

                      {/* 3. Vận dụng TL */}
                      <td className="border border-slate-300 p-0 text-center font-medium bg-amber-50/10">
                        <input
                          type="number"
                          min="0"
                          value={item.application?.tl ? item.application.tl : ''}
                          onChange={(e) => handleCellChange(item.id, 'application', 'tl', e.target.value)}
                          className="w-full h-7 text-center font-bold text-amber-700 bg-transparent hover:bg-amber-50/50 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-amber-500 rounded text-xs transition-colors"
                        />
                        {item.application?.tl ? (
                          <div className="flex items-center justify-center gap-0.5 pb-1 px-0.5">
                            <span className="text-[10px] text-amber-800 font-bold">(</span>
                            <input
                              type="number"
                              step="0.25"
                              min="0"
                              max="10"
                              value={
                                item.essayScores?.application !== undefined
                                  ? item.essayScores.application
                                  : Number(((item.application.tl || 0) * perTLPoint).toFixed(2))
                              }
                              onChange={(e) => handleEssayScoreCellChange(item.id, 'application', e.target.value)}
                              className="w-11 text-center font-black text-amber-900 bg-amber-100/70 hover:bg-amber-100 focus:bg-white focus:ring-1 focus:ring-amber-600 rounded text-[10px] py-0 px-0.5 border border-amber-300"
                              title="Nhập sửa trực tiếp số điểm trong ngoặc cho câu tự luận này"
                            />
                            <span className="text-[10px] text-amber-800 font-bold">đ)</span>
                          </div>
                        ) : null}
                      </td>

                      {/* 4. Vận dụng cao TN */}
                      <td className="border border-slate-300 p-0 text-center font-medium bg-blue-50/10">
                        <input
                          type="number"
                          min="0"
                          value={item.advanced?.tn ? item.advanced.tn : ''}
                          onChange={(e) => handleCellChange(item.id, 'advanced', 'tn', e.target.value)}
                          className="w-full h-8 text-center font-bold text-blue-700 bg-transparent hover:bg-blue-50/50 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-blue-500 rounded text-xs transition-colors"
                        />
                      </td>

                      {/* 4. Vận dụng cao TL */}
                      <td className="border border-slate-300 p-0 text-center font-medium bg-amber-50/10">
                        <input
                          type="number"
                          min="0"
                          value={item.advanced?.tl ? item.advanced.tl : ''}
                          onChange={(e) => handleCellChange(item.id, 'advanced', 'tl', e.target.value)}
                          className="w-full h-7 text-center font-bold text-amber-700 bg-transparent hover:bg-amber-50/50 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-amber-500 rounded text-xs transition-colors"
                        />
                        {item.advanced?.tl ? (
                          <div className="flex items-center justify-center gap-0.5 pb-1 px-0.5">
                            <span className="text-[10px] text-amber-800 font-bold">(</span>
                            <input
                              type="number"
                              step="0.25"
                              min="0"
                              max="10"
                              value={
                                item.essayScores?.advanced !== undefined
                                  ? item.essayScores.advanced
                                  : Number(((item.advanced.tl || 0) * perTLPoint).toFixed(2))
                              }
                              onChange={(e) => handleEssayScoreCellChange(item.id, 'advanced', e.target.value)}
                              className="w-11 text-center font-black text-amber-900 bg-amber-100/70 hover:bg-amber-100 focus:bg-white focus:ring-1 focus:ring-amber-600 rounded text-[10px] py-0 px-0.5 border border-amber-300"
                              title="Nhập sửa trực tiếp số điểm trong ngoặc cho câu tự luận này"
                            />
                            <span className="text-[10px] text-amber-800 font-bold">đ)</span>
                          </div>
                        ) : null}
                      </td>

                      {/* Row Totals */}
                      <td className="border border-slate-300 px-2 py-1 text-center font-bold text-blue-700 bg-blue-50/30">
                        {rowTN > 0 ? rowTN : ''}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-center font-bold text-amber-700 bg-amber-50/30">
                        {rowTL > 0 ? (
                          <div>
                            <div>{rowTL} câu</div>
                            <div className="text-[10px] text-amber-800 font-extrabold">({rowTLScore.toLocaleString('vi-VN')}đ)</div>
                          </div>
                        ) : ''}
                      </td>

                      {/* Row Score - Editable Input Column */}
                      <td className="border border-slate-300 p-0 text-center font-bold text-emerald-700 bg-emerald-50/20">
                        <input
                          type="number"
                          min="0"
                          max="10"
                          step="0.25"
                          value={rawRowScore > 0 ? rawRowScore : ''}
                          onChange={(e) => handleRowScoreChange(item.id, e.target.value)}
                          placeholder="0"
                          className="w-full h-8 text-center font-extrabold text-emerald-800 bg-transparent hover:bg-emerald-100/50 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-emerald-500 rounded text-xs transition-colors"
                          title="Nhập sửa điểm số trực tiếp cho đơn vị kiến thức này"
                        />
                      </td>

                      {/* Actions */}
                      <td className="border border-slate-300 px-1.5 py-1 text-center print:hidden">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => onEditItem(item)}
                            title="Chỉnh sửa chi tiết đơn vị kiến thức & yêu cầu cần đạt"
                            className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleMove(globalIdx, 'up')}
                            disabled={globalIdx === 0}
                            title="Di chuyển lên"
                            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 cursor-pointer"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => handleMove(globalIdx, 'down')}
                            disabled={globalIdx === items.length - 1}
                            title="Di chuyển xuống"
                            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 cursor-pointer"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => handleDeleteItem(item.id)}
                            title="Xóa mục này"
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </React.Fragment>
            );
          });
        })()
      )}
    </tbody>

          {/* Table Summary Footer */}
          <tfoot>
            {/* 1. Tổng số câu */}
            <tr className="bg-slate-100 font-bold text-slate-800 border-t-2 border-slate-300 text-center">
              <td colSpan={3} className="border border-slate-300 px-3 py-2 text-center uppercase tracking-wide">
                Tổng số câu
              </td>
              <td className="border border-slate-300 px-1 py-1 text-blue-700">{totals.recTN > 0 ? totals.recTN : ''}</td>
              <td className="border border-slate-300 px-1 py-1 text-amber-700">
                {totals.recTL > 0 ? `${totals.recTL} câu (${totals.recScoreTL.toLocaleString('vi-VN')}đ)` : ''}
              </td>
              <td className="border border-slate-300 px-1 py-1 text-blue-700">{totals.compTN > 0 ? totals.compTN : ''}</td>
              <td className="border border-slate-300 px-1 py-1 text-amber-700">
                {totals.compTL > 0 ? `${totals.compTL} câu (${totals.compScoreTL.toLocaleString('vi-VN')}đ)` : ''}
              </td>
              <td className="border border-slate-300 px-1 py-1 text-blue-700">{totals.appTN > 0 ? totals.appTN : ''}</td>
              <td className="border border-slate-300 px-1 py-1 text-amber-700">
                {totals.appTL > 0 ? `${totals.appTL} câu (${totals.appScoreTL.toLocaleString('vi-VN')}đ)` : ''}
              </td>
              <td className="border border-slate-300 px-1 py-1 text-blue-700">{totals.advTN > 0 ? totals.advTN : ''}</td>
              <td className="border border-slate-300 px-1 py-1 text-amber-700">
                {totals.advTL > 0 ? `${totals.advTL} câu (${totals.advScoreTL.toLocaleString('vi-VN')}đ)` : ''}
              </td>
              <td className="border border-slate-300 px-2 py-1 text-blue-800 bg-blue-100/50 text-sm">
                {totals.totalTN > 0 ? `${totals.totalTN} câu` : ''}
              </td>
              <td className="border border-slate-300 px-2 py-1 text-amber-800 bg-amber-100/50 text-sm">
                {totals.totalTL > 0 ? `${totals.totalTL} câu (${totals.essayScore.toLocaleString('vi-VN')}đ)` : ''}
              </td>
              <td className="border border-slate-300 px-2 py-1 text-emerald-800 bg-emerald-100/50 text-sm font-extrabold">
                {totals.totalQuestions} câu
              </td>
              <td className="border border-slate-300 print:hidden bg-slate-100"></td>
            </tr>

            {/* 2. Tổng số điểm (Dòng mới: hiện số điểm từng mức độ, điểm TN, điểm TL) */}
            <tr className="bg-slate-50 font-bold text-slate-800 text-center">
              <td colSpan={3} className="border border-slate-300 px-3 py-1.5 text-center">
                Tổng số điểm
              </td>
              <td colSpan={2} className="border border-slate-300 px-2 py-1.5 text-blue-700">
                {totals.recScore.toLocaleString('vi-VN')}đ
              </td>
              <td colSpan={2} className="border border-slate-300 px-2 py-1.5 text-indigo-700">
                {totals.compScore.toLocaleString('vi-VN')}đ
              </td>
              <td colSpan={2} className="border border-slate-300 px-2 py-1.5 text-amber-700">
                {totals.appScore.toLocaleString('vi-VN')}đ
              </td>
              <td colSpan={2} className="border border-slate-300 px-2 py-1.5 text-red-700">
                {totals.advScore.toLocaleString('vi-VN')}đ
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-blue-800 bg-blue-100/50 font-extrabold">
                {totals.mcScore.toLocaleString('vi-VN')}đ
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-amber-800 bg-amber-100/50 font-extrabold">
                {totals.essayScore.toLocaleString('vi-VN')}đ
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-emerald-800 bg-emerald-100/50 font-black text-sm">
                {totals.totalScore.toLocaleString('vi-VN')}đ
              </td>
              <td className="border border-slate-300 print:hidden bg-slate-50"></td>
            </tr>

            {/* 3. Tỉ lệ % điểm (Tính theo tỉ lệ số điểm so với Cấu hình ban đầu) */}
            <tr className="bg-blue-50/50 font-bold text-slate-800 text-center">
              <td colSpan={3} className="border border-slate-300 px-3 py-1.5 text-center">
                Tỉ lệ % điểm
              </td>
              <td colSpan={2} className="border border-slate-300 px-2 py-1.5 text-blue-700">
                {totals.recPercent}%
              </td>
              <td colSpan={2} className="border border-slate-300 px-2 py-1.5 text-indigo-700">
                {totals.compPercent}%
              </td>
              <td colSpan={2} className="border border-slate-300 px-2 py-1.5 text-amber-700">
                {totals.appPercent}%
              </td>
              <td colSpan={2} className="border border-slate-300 px-2 py-1.5 text-red-700">
                {totals.advPercent}%
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-blue-700 font-extrabold">
                {totals.mcPercent}%
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-amber-700 font-extrabold">
                {totals.essayPercent}%
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-emerald-700 font-black">
                {Math.round((totals.totalScore / (scoreConfig.totalScore || 10.0)) * 100)}%
              </td>
              <td className="border border-slate-300 print:hidden bg-blue-50/50"></td>
            </tr>

            {/* 4. Tỉ lệ chung (Nhận biết + Thông hiểu vs Vận dụng + Vận dụng cao & TN vs TL) */}
            <tr className="bg-slate-100/80 font-bold text-slate-800 text-center">
              <td colSpan={3} className="border border-slate-300 px-3 py-1.5 text-center">
                Tỉ lệ chung
              </td>
              <td colSpan={4} className="border border-slate-300 px-2 py-1.5 text-blue-800 bg-blue-50/60">
                {totals.recPercent + totals.compPercent}% (NB + TH: {(totals.recScore + totals.compScore).toLocaleString('vi-VN')}đ)
              </td>
              <td colSpan={4} className="border border-slate-300 px-2 py-1.5 text-amber-800 bg-amber-50/60">
                {totals.appPercent + totals.advPercent}% (VD + VDC: {(totals.appScore + totals.advScore).toLocaleString('vi-VN')}đ)
              </td>
              <td colSpan={2} className="border border-slate-300 px-2 py-1.5 text-slate-800 bg-slate-200/50 font-extrabold">
                {totals.mcPercent}% TN - {totals.essayPercent}% TL
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-emerald-800 bg-emerald-100/60 font-black">
                {Math.round((totals.totalScore / (scoreConfig.totalScore || 10.0)) * 100)}%
              </td>
              <td className="border border-slate-300 print:hidden bg-slate-100/80"></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};
