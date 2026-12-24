import React, { useState } from 'react';
import { TraditionalMatrixItem, TraditionalScoreConfig } from '../../types/traditionalExam';
import {
  autoSyncQuestionCodes,
  calculateTraditionalTotals,
  groupTraditionalItemsByTopic,
  splitQuestionCodeForTNAndTL,
} from '../../utils/traditionalCalculations';
import { cleanLearningObjectives } from '../../utils/vietnameseHelper';
import { ensureTraditionalLearningObjectives, generateTraditionalGDPTObjectives } from '../../utils/gdpt2018';
import { Edit2, RefreshCw, Sparkles, CheckCircle2, Filter } from 'lucide-react';

interface TraditionalSpecTableProps {
  items: TraditionalMatrixItem[];
  scoreConfig?: TraditionalScoreConfig;
  onUpdateItems: (items: TraditionalMatrixItem[]) => void;
  onEditItem: (item: TraditionalMatrixItem) => void;
  onSyncSpecFromMatrix?: () => void;
  subject?: string;
  grade?: string;
}

const DEFAULT_SCORE_CONFIG: TraditionalScoreConfig = {
  totalScore: 10.0,
  multipleChoiceScore: 7.0,
  multipleChoiceCount: 28,
  pointPerMC: 0.25,
  essayScore: 3.0,
  essayCount: 3,
  ratioRecognition: 40,
  ratioComprehension: 30,
  ratioApplication: 20,
  ratioAdvancedApplication: 10,
  ratioMultipleChoice: 70,
  ratioEssay: 30,
};

export const TraditionalSpecTable: React.FC<TraditionalSpecTableProps> = ({
  items,
  scoreConfig = DEFAULT_SCORE_CONFIG,
  onUpdateItems,
  onEditItem,
  onSyncSpecFromMatrix,
  subject = '',
  grade = '',
}) => {
  const [showOnlyActiveLevels, setShowOnlyActiveLevels] = useState<boolean>(true);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const pointPerMC = Number(scoreConfig?.pointPerMC) || 0.25;
  const targetTotalScore = Number(scoreConfig?.totalScore) || 10.0;
  const totals = calculateTraditionalTotals(items, pointPerMC, 1.0, targetTotalScore);

  const triggerNotice = (msg: string) => {
    setSyncNotice(msg);
    setTimeout(() => setSyncNotice(null), 3500);
  };

  const handleFullSyncFromMatrix = () => {
    if (onSyncSpecFromMatrix) {
      onSyncSpecFromMatrix();
      triggerNotice('✓ Đã đồng bộ Bảng đặc tả (YCCĐ, số câu TN/TL, điểm số và mã câu C1..Cn) khớp 100% với Khung Ma Trận!');
      return;
    }
    const updated = items.map((it) => ({
      ...it,
      learningObjectives: generateTraditionalGDPTObjectives(
        it.unitName,
        it.topicName,
        subject,
        grade
      ),
    }));
    onUpdateItems(autoSyncQuestionCodes(updated, subject, grade));
    triggerNotice('✓ Đã đồng bộ Bảng đặc tả khớp 100% với Khung Ma Trận!');
  };

  const handleAutoSyncCodes = () => {
    const updated = autoSyncQuestionCodes(items, subject, grade);
    onUpdateItems(updated);
    triggerNotice('✓ Đã đánh lại mã câu hỏi (C1..Cn) khớp với số câu trong Khung Ma Trận!');
  };

  const handleStandardizeAllObjectives = () => {
    let preservedCount = 0;
    const updated = items.map((it) => {
      if (it.userProvidedObjectives || (it.customObjectivesRaw && it.customObjectivesRaw.trim().length > 0)) {
        preservedCount += 1;
        return it;
      }
      return {
        ...it,
        learningObjectives: generateTraditionalGDPTObjectives(
          it.unitName,
          it.topicName,
          subject,
          grade
        ),
      };
    });
    onUpdateItems(autoSyncQuestionCodes(updated, subject, grade));
    triggerNotice(
      preservedCount > 0
        ? `✓ Đã chuẩn hóa các mục tự động (giữ nguyên văn ${preservedCount} mục thầy/cô đã nhập)!`
        : '✓ Đã làm mới Yêu cầu cần đạt chuẩn GDPT 2018 theo đúng tên Chủ đề & Đơn vị kiến thức!'
    );
  };

  const handleQuestionCodePartChange = (
    item: TraditionalMatrixItem,
    level: 'recognition' | 'comprehension' | 'application' | 'advanced',
    part: 'tn' | 'tl',
    newPartValue: string
  ) => {
    const tnCount = item[level]?.tn || 0;
    const tlCount = item[level]?.tl || 0;
    const currentRaw = item.questionCodes?.[level] || '';
    const { tnCode, tlCode } = splitQuestionCodeForTNAndTL(currentRaw, tnCount, tlCount);

    const nextTNCode = part === 'tn' ? newPartValue : tnCode;
    const nextTLCode = part === 'tl' ? newPartValue : tlCode;

    const combined = [
      tnCount > 0 ? nextTNCode.trim() : '',
      tlCount > 0 ? nextTLCode.trim() : '',
    ]
      .filter(Boolean)
      .join('; ');

    const newCodes = { ...(item.questionCodes || {}), [level]: combined };
    onUpdateItems(items.map((it) => (it.id === item.id ? { ...it, questionCodes: newCodes } : it)));
  };

  // Group items by topic identically to TraditionalMatrixTable
  const topicGroups = groupTraditionalItemsByTopic(items);

  return (
    <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
      {/* Title bar */}
      <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-base font-bold text-slate-800 uppercase tracking-wide">
              2. Bản Đặc Tả Đề Kiểm Tra (Chuẩn Mẫu TN - TL)
            </h3>
            <span className="px-2 py-0.5 rounded-full text-2xs font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
              Đồng bộ 100% cấu trúc TN - TL với Khung Ma Trận
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Hiển thị Yêu cầu cần đạt, số câu hỏi tách riêng Trắc nghiệm (TN) - Tự luận (TL), điểm câu tự luận, mã câu (C1..Cn) và tổng điểm từng đơn vị kiến thức khớp tuyệt đối với Ma trận đã chỉnh sửa
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowOnlyActiveLevels(!showOnlyActiveLevels)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
              showOnlyActiveLevels
                ? 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100'
                : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
            }`}
            title="Chuyển đổi giữa chế độ chỉ hiển thị YCCĐ ở các mức độ có câu hỏi trong Ma trận hoặc hiển thị cả 4 mức độ"
          >
            <Filter className="w-3.5 h-3.5 text-blue-600" />
            <span>
              {showOnlyActiveLevels
                ? 'YCCĐ: Khớp mức độ có câu hỏi'
                : 'YCCĐ: Hiện đủ cả 4 mức độ'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleFullSyncFromMatrix}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-extrabold shadow-2xs transition-colors cursor-pointer"
            title="Cập nhật lại toàn bộ Yêu cầu cần đạt, số câu TN/TL và mã câu hỏi C1..Cn khớp 100% với Bảng Ma Trận ở trên"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>🔄 Cập Nhật Bảng Đặc Tả Khớp Ma Trận</span>
          </button>

          <button
            type="button"
            onClick={handleStandardizeAllObjectives}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            title="Làm mới Yêu cầu cần đạt chuẩn GDPT 2018 theo đúng tên Chủ đề và Đơn vị kiến thức"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Chuẩn hóa YCCĐ GDPT 2018</span>
          </button>

          <button
            type="button"
            onClick={handleAutoSyncCodes}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            title="Tự động sắp xếp và đánh số thứ tự các câu hỏi C1..Cn từ ma trận"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Đánh lại mã câu (C1..Cn)</span>
          </button>
        </div>
      </div>

      {syncNotice && (
        <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2 animate-in fade-in duration-150">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{syncNotice}</span>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse">
          <thead>
            {/* Header Level 1 - Đồng nhất cấu trúc với 1. Khung Ma Trận */}
            <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-300 text-center uppercase">
              <th rowSpan={3} className="border border-slate-300 px-2 py-2.5 w-10">TT</th>
              <th rowSpan={3} className="border border-slate-300 px-3 py-2.5 w-40">Nội dung kiến thức</th>
              <th rowSpan={3} className="border border-slate-300 px-3 py-2.5 min-w-[180px]">Đơn vị kiến thức</th>
              <th rowSpan={3} className="border border-slate-300 px-3.5 py-2.5 min-w-[300px]">
                Mức độ đánh giá / Yêu cầu cần đạt
              </th>
              <th colSpan={8} className="border border-slate-300 px-2 py-2 bg-slate-200/70">
                Số câu hỏi theo mức độ nhận thức
              </th>
              <th colSpan={2} className="border border-slate-300 px-2 py-2 bg-slate-200/70">
                Tổng số câu TN / TL
              </th>
              <th rowSpan={3} className="border border-slate-300 px-2 py-2.5 w-14">Điểm số</th>
              <th rowSpan={3} className="border border-slate-300 px-2 py-2.5 w-12 print:hidden">Sửa</th>
            </tr>
            {/* Header Level 2 */}
            <tr className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-300 text-center">
              <th colSpan={2} className="border border-slate-300 px-2 py-1.5 text-blue-800">Nhận biết</th>
              <th colSpan={2} className="border border-slate-300 px-2 py-1.5 text-indigo-800">Thông hiểu</th>
              <th colSpan={2} className="border border-slate-300 px-2 py-1.5 text-amber-800">Vận dụng</th>
              <th colSpan={2} className="border border-slate-300 px-2 py-1.5 text-red-800">Vận dụng cao</th>
              <th rowSpan={2} className="border border-slate-300 px-1.5 py-1.5 w-11 bg-blue-50/50 text-blue-800">TN</th>
              <th rowSpan={2} className="border border-slate-300 px-1.5 py-1.5 w-12 bg-amber-50/50 text-amber-800">TL</th>
            </tr>
            {/* Header Level 3 */}
            <tr className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-300 text-center text-2xs">
              <th className="border border-slate-300 px-1 py-1 w-12 text-blue-700">TN</th>
              <th className="border border-slate-300 px-1 py-1 w-12 text-amber-700">TL</th>
              <th className="border border-slate-300 px-1 py-1 w-12 text-blue-700">TN</th>
              <th className="border border-slate-300 px-1 py-1 w-12 text-amber-700">TL</th>
              <th className="border border-slate-300 px-1 py-1 w-12 text-blue-700">TN</th>
              <th className="border border-slate-300 px-1 py-1 w-12 text-amber-700">TL</th>
              <th className="border border-slate-300 px-1 py-1 w-12 text-blue-700">TN</th>
              <th className="border border-slate-300 px-1 py-1 w-12 text-amber-700">TL</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={16} className="text-center py-10 text-slate-400">
                  Chưa có nội dung nào trong bản đặc tả.
                </td>
              </tr>
            ) : (
              (() => {
                let lastRenderedSubSubject = '';
                return topicGroups.map((group) => {
                  const { topicKey, topicIndex, topicName, subSubject, items: groupItems } = group;
                  let renderedSubtopic = '';

                  const cleanSubName = (subSubject || '').trim();
                  const isFirstOfSubSubject =
                    Boolean(cleanSubName) &&
                    cleanSubName.toLowerCase() !== lastRenderedSubSubject.toLowerCase();
                  if (cleanSubName) {
                    lastRenderedSubSubject = cleanSubName;
                  }

                  const subSubjectItems = isFirstOfSubSubject
                    ? items.filter(
                        (it) =>
                          (it.subSubject || '').trim().toLowerCase() === cleanSubName.toLowerCase()
                      )
                    : [];
                  const subTotals = isFirstOfSubSubject
                    ? calculateTraditionalTotals(
                        subSubjectItems,
                        pointPerMC,
                        1.0,
                        subSubjectItems.reduce((acc, it) => acc + (it.rowScore || 0), 0) ||
                          targetTotalScore
                      )
                    : null;

                  // Tính tổng điểm của chủ đề giống hệt Khung Ma Trận
                  let topicSubtotalScore = 0;
                groupItems.forEach((it) => {
                  const rTN =
                    (it.recognition?.tn || 0) +
                    (it.comprehension?.tn || 0) +
                    (it.application?.tn || 0) +
                    (it.advanced?.tn || 0);
                  const rTL =
                    (it.recognition?.tl || 0) +
                    (it.comprehension?.tl || 0) +
                    (it.application?.tl || 0) +
                    (it.advanced?.tl || 0);
                  const rTNScore = rTN * pointPerMC;
                  const rawRow = it.rowScore !== undefined ? it.rowScore : rTNScore + rTL * 1.0;
                  const rTLScore = rTL > 0 ? Math.max(0, rawRow - rTNScore) : 0;
                  topicSubtotalScore += rTNScore + rTLScore;
                });
                topicSubtotalScore = Number(topicSubtotalScore.toFixed(2));

                type LevelKey = 'recognition' | 'comprehension' | 'application' | 'advanced';
                interface LevelRowSpec {
                  key: LevelKey;
                  label: string;
                  tn: number;
                  tl: number;
                  hasQ: boolean;
                  objectiveText: string;
                  labelColor: string;
                  badgeClass: string;
                  rowTint: string;
                }

                // Chuẩn bị danh sách các dòng mức độ (sub-rows) cho từng đơn vị kiến thức trong chủ đề
                const unitPreparedList = groupItems.map((item) => {
                  const fullObjectives = ensureTraditionalLearningObjectives(item, subject, grade);
                  const isUserCustom = Boolean(
                    item.userProvidedObjectives || (item.customObjectivesRaw && item.customObjectivesRaw.trim().length > 0)
                  );
                  const formatObj = (txt?: string) =>
                    isUserCustom ? (txt || '').trim() : cleanLearningObjectives(txt || '');

                  const recTN = item.recognition?.tn || 0;
                  const recTL = item.recognition?.tl || 0;
                  const compTN = item.comprehension?.tn || 0;
                  const compTL = item.comprehension?.tl || 0;
                  const appTN = item.application?.tn || 0;
                  const appTL = item.application?.tl || 0;
                  const advTN = item.advanced?.tn || 0;
                  const advTL = item.advanced?.tl || 0;

                  const hasRecQ = recTN + recTL > 0;
                  const hasCompQ = compTN + compTL > 0;
                  const hasAppQ = appTN + appTL > 0;
                  const hasAdvQ = advTN + advTL > 0;
                  const hasAnyQ = hasRecQ || hasCompQ || hasAppQ || hasAdvQ;

                  const allLevels: LevelRowSpec[] = [
                    {
                      key: 'recognition',
                      label: 'Nhận biết',
                      tn: recTN,
                      tl: recTL,
                      hasQ: hasRecQ,
                      objectiveText: formatObj(fullObjectives.recognition),
                      labelColor: 'text-blue-900',
                      badgeClass: 'bg-blue-100 text-blue-800 border-blue-200',
                      rowTint: 'bg-blue-50/20',
                    },
                    {
                      key: 'comprehension',
                      label: 'Thông hiểu',
                      tn: compTN,
                      tl: compTL,
                      hasQ: hasCompQ,
                      objectiveText: formatObj(fullObjectives.comprehension),
                      labelColor: 'text-indigo-900',
                      badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
                      rowTint: 'bg-indigo-50/20',
                    },
                    {
                      key: 'application',
                      label: 'Vận dụng',
                      tn: appTN,
                      tl: appTL,
                      hasQ: hasAppQ,
                      objectiveText: formatObj(fullObjectives.application),
                      labelColor: 'text-amber-900',
                      badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
                      rowTint: 'bg-amber-50/20',
                    },
                    {
                      key: 'advanced',
                      label: 'Vận dụng cao',
                      tn: advTN,
                      tl: advTL,
                      hasQ: hasAdvQ,
                      objectiveText: formatObj(fullObjectives.advanced),
                      labelColor: 'text-red-900',
                      badgeClass: 'bg-red-100 text-red-800 border-red-200',
                      rowTint: 'bg-red-50/20',
                    },
                  ];

                  const visibleLevels = allLevels.filter((lvl) => {
                    if (isUserCustom) {
                      return showOnlyActiveLevels
                        ? lvl.hasQ || lvl.objectiveText.trim().length > 0
                        : true;
                    }
                    if (!showOnlyActiveLevels) return true;
                    if (hasAnyQ) return lvl.hasQ;
                    return lvl.key === 'recognition' || lvl.key === 'comprehension';
                  });

                  const finalLevels = visibleLevels.length > 0 ? visibleLevels : [allLevels[0]];

                  return {
                    item,
                    recTN,
                    recTL,
                    compTN,
                    compTL,
                    appTN,
                    appTL,
                    advTN,
                    advTL,
                    levels: finalLevels,
                  };
                });

                const topicTotalSubRows = unitPreparedList.reduce(
                  (sum, u) => sum + u.levels.length,
                  0
                );

                return (
                  <React.Fragment key={topicKey}>
                    {isFirstOfSubSubject && subTotals && (
                      <tr className="bg-indigo-50/90 border-y-2 border-indigo-300 text-indigo-950">
                        <td colSpan={4} className="border border-slate-300 px-3 py-2 font-black uppercase tracking-wide text-xs">
                          <span>PHÂN MÔN: {cleanSubName}</span>
                          <span className="ml-2 px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-extrabold">
                            {subTotals.totalScore.toLocaleString('vi-VN')} điểm ({subTotals.totalTN} TN = {subTotals.mcScore.toLocaleString('vi-VN')}đ | {subTotals.totalTL} TL = {subTotals.essayScore.toLocaleString('vi-VN')}đ)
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
                          {subTotals.totalTN} TN
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1.5 text-center font-extrabold text-amber-800 bg-amber-100/60 text-2xs">
                          {subTotals.totalTL} TL
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 text-center font-black text-indigo-900 bg-indigo-100/70 text-xs">
                          {subTotals.totalScore.toLocaleString('vi-VN')}đ
                        </td>
                        <td className="border border-slate-300 print:hidden bg-indigo-50/90" />
                      </tr>
                    )}
                    {unitPreparedList.flatMap((unitData, itemIdx) => {
                      const {
                        item,
                        recTN,
                        recTL,
                        compTN,
                        compTL,
                        appTN,
                        appTL,
                        advTN,
                        advTL,
                        levels,
                      } = unitData;

                      const isFirstUnitInTopic = itemIdx === 0;
                      const unitRowSpan = levels.length;

                      const showSubtopic =
                        item.subTopicHeader && item.subTopicHeader !== renderedSubtopic;
                      if (showSubtopic) {
                        renderedSubtopic = item.subTopicHeader!;
                      }

                      const rowTN = recTN + compTN + appTN + advTN;
                      const rowTL = recTL + compTL + appTL + advTL;
                      const rowTNScore = rowTN * pointPerMC;
                      const rawRowScore =
                        item.rowScore !== undefined ? item.rowScore : rowTNScore + rowTL * 1.0;
                      const rowTLScore = Math.max(0, rawRowScore - rowTNScore);
                      const perTLPoint = rowTL > 0 ? rowTLScore / rowTL : 1.0;

                      const renderTNSpecCell = (
                        levelKey: LevelKey,
                        tnCount: number,
                        tlCount: number,
                        isCurrentRowLevel: boolean
                      ) => {
                        if (!isCurrentRowLevel || tnCount <= 0) {
                          return null;
                        }
                        const { tnCode } = splitQuestionCodeForTNAndTL(
                          item.questionCodes?.[levelKey] || '',
                          tnCount,
                          tlCount
                        );
                        return (
                          <div className="flex flex-col items-center justify-center p-0.5">
                            <span className="font-extrabold text-blue-700 text-xs">{tnCount}</span>
                            <input
                              type="text"
                              value={tnCode}
                              placeholder="C..."
                              onChange={(e) =>
                                handleQuestionCodePartChange(item, levelKey, 'tn', e.target.value)
                              }
                              title="Mã câu hỏi Trắc nghiệm (tự động đồng bộ từ Ma trận, có thể sửa)"
                              className="w-full text-center px-0.5 py-0.5 mt-0.5 rounded border border-transparent hover:border-blue-300 focus:border-blue-500 bg-blue-100/60 text-[10px] font-bold text-blue-900"
                            />
                          </div>
                        );
                      };

                      const renderTLSpecCell = (
                        levelKey: LevelKey,
                        tnCount: number,
                        tlCount: number,
                        isCurrentRowLevel: boolean
                      ) => {
                        if (!isCurrentRowLevel || tlCount <= 0) {
                          return null;
                        }
                        const { tlCode } = splitQuestionCodeForTNAndTL(
                          item.questionCodes?.[levelKey] || '',
                          tnCount,
                          tlCount
                        );
                        const cellEssayPt =
                          item.essayScores?.[levelKey] !== undefined
                            ? item.essayScores[levelKey]!
                            : Number((tlCount * perTLPoint).toFixed(2));

                        return (
                          <div className="flex flex-col items-center justify-center p-0.5">
                            <span className="font-extrabold text-amber-800 text-xs">{tlCount}</span>
                            <span className="text-[10px] font-black text-amber-900 bg-amber-100/80 px-1 rounded border border-amber-300">
                              ({cellEssayPt.toLocaleString('vi-VN')}đ)
                            </span>
                            <input
                              type="text"
                              value={tlCode}
                              placeholder="C..."
                              onChange={(e) =>
                                handleQuestionCodePartChange(item, levelKey, 'tl', e.target.value)
                              }
                              title="Mã câu hỏi Tự luận (tự động đồng bộ từ Ma trận, có thể sửa)"
                              className="w-full text-center px-0.5 py-0.5 mt-0.5 rounded border border-transparent hover:border-amber-300 focus:border-amber-500 bg-amber-100/60 text-[10px] font-bold text-amber-900"
                            />
                          </div>
                        );
                      };

                      return levels.map((lvl, levelIdx) => {
                        const isFirstLevelOfUnit = levelIdx === 0;
                        const isFirstRowOfTopic = isFirstUnitInTopic && isFirstLevelOfUnit;

                        const lvlTN = lvl.tn;
                        const lvlTL = lvl.tl;
                        const lvlTNScore = lvlTN * pointPerMC;
                        const lvlTLScore =
                          lvlTL > 0
                            ? item.essayScores?.[lvl.key] !== undefined
                              ? item.essayScores[lvl.key]!
                              : Number((lvlTL * perTLPoint).toFixed(2))
                            : 0;
                        const lvlTotalScore = Number((lvlTNScore + lvlTLScore).toFixed(2));

                        return (
                          <tr
                            key={`${item.id}-${lvl.key}`}
                            className="hover:bg-blue-50/20 transition-colors border-b border-slate-300"
                          >
                            {/* Topic Index (Spans all unit-level rows in this topic) */}
                            {isFirstRowOfTopic && (
                              <td
                                rowSpan={topicTotalSubRows}
                                className="border border-slate-300 px-2 py-2.5 text-center font-bold text-slate-800 bg-slate-50/60 align-top"
                              >
                                {topicIndex}
                              </td>
                            )}

                            {/* Topic Name & Topic Subtotal (Spans all unit-level rows in this topic) */}
                            {isFirstRowOfTopic && (
                              <td
                                rowSpan={topicTotalSubRows}
                                className="border border-slate-300 px-3 py-2.5 font-bold text-slate-800 bg-slate-50/60 align-top"
                              >
                                {cleanSubName && (
                                  <div className="mb-1">
                                    <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 border border-indigo-200 text-[10px] font-extrabold uppercase">
                                      {cleanSubName}
                                    </span>
                                  </div>
                                )}
                                <div>{topicName}</div>
                                <div className="mt-1.5 inline-block px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-extrabold text-emerald-800">
                                  Tổng điểm chủ đề: {topicSubtotalScore.toLocaleString('vi-VN')}đ
                                </div>
                              </td>
                            )}

                        {/* Unit Name & Subtopic (Spans all cognitive level rows of this unit) */}
                        {isFirstLevelOfUnit && (
                          <td
                            rowSpan={unitRowSpan}
                            className="border border-slate-300 px-3 py-2.5 align-top bg-white"
                          >
                            {showSubtopic && (
                              <div className="font-bold text-red-600 mb-1 text-xs">
                                {item.subTopicHeader}
                              </div>
                            )}
                            <div className="text-slate-800 font-medium">
                              {item.unitCode ? (
                                <span className="font-semibold text-slate-600">
                                  {item.unitCode}.{' '}
                                </span>
                              ) : null}
                              <span>{item.unitName}</span>
                            </div>
                          </td>
                        )}

                        {/* Mức độ đánh giá / Yêu cầu cần đạt - Tách đường kẻ bảng riêng cho từng mức độ */}
                        <td
                          className={`border border-slate-300 px-3.5 py-2 align-top text-slate-700 leading-relaxed whitespace-pre-line ${
                            lvl.hasQ ? lvl.rowTint : 'bg-white opacity-85'
                          }`}
                        >
                          {(lvl.objectiveText.trim().length > 0 || lvl.hasQ) && (
                            <div className="flex items-center justify-between gap-1.5 mb-0.5">
                              {lvl.objectiveText.trim().length > 0 ? (
                                <span className={`font-bold ${lvl.labelColor}`}>{lvl.label}:</span>
                              ) : (
                                <span />
                              )}
                              {lvl.hasQ && (
                                <span
                                  className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded border ${lvl.badgeClass}`}
                                >
                                  {[
                                    lvl.tn > 0 ? `${lvl.tn} TN` : '',
                                    lvl.tl > 0 ? `${lvl.tl} TL` : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' + ')}
                                </span>
                              )}
                            </div>
                          )}
                          {lvl.objectiveText.trim().length > 0 && (
                            <span className="text-slate-700 font-sans text-xs block">
                              {lvl.objectiveText}
                            </span>
                          )}
                        </td>

                        {/* 8 Cột Số câu hỏi theo mức độ nhận thức - Hiển thị đúng trên hàng của mức độ tương ứng */}
                        <td className="border border-slate-300 p-1 text-center align-middle bg-blue-50/10">
                          {renderTNSpecCell('recognition', recTN, recTL, lvl.key === 'recognition')}
                        </td>
                        <td className="border border-slate-300 p-1 text-center align-middle bg-amber-50/10">
                          {renderTLSpecCell('recognition', recTN, recTL, lvl.key === 'recognition')}
                        </td>

                        <td className="border border-slate-300 p-1 text-center align-middle bg-blue-50/10">
                          {renderTNSpecCell(
                            'comprehension',
                            compTN,
                            compTL,
                            lvl.key === 'comprehension'
                          )}
                        </td>
                        <td className="border border-slate-300 p-1 text-center align-middle bg-amber-50/10">
                          {renderTLSpecCell(
                            'comprehension',
                            compTN,
                            compTL,
                            lvl.key === 'comprehension'
                          )}
                        </td>

                        <td className="border border-slate-300 p-1 text-center align-middle bg-blue-50/10">
                          {renderTNSpecCell('application', appTN, appTL, lvl.key === 'application')}
                        </td>
                        <td className="border border-slate-300 p-1 text-center align-middle bg-amber-50/10">
                          {renderTLSpecCell('application', appTN, appTL, lvl.key === 'application')}
                        </td>

                        <td className="border border-slate-300 p-1 text-center align-middle bg-blue-50/10">
                          {renderTNSpecCell('advanced', advTN, advTL, lvl.key === 'advanced')}
                        </td>
                        <td className="border border-slate-300 p-1 text-center align-middle bg-amber-50/10">
                          {renderTLSpecCell('advanced', advTN, advTL, lvl.key === 'advanced')}
                        </td>

                        {/* Tổng số câu TN / TL của từng dòng mức độ - Đường kẻ bảng kẻ thông suốt qua các cột này */}
                        <td className="border border-slate-300 px-1.5 py-2 text-center align-middle font-bold text-blue-700 bg-blue-50/30">
                          {lvlTN > 0 ? lvlTN : ''}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-2 text-center align-middle font-bold text-amber-700 bg-amber-50/30">
                          {lvlTL > 0 ? (
                            <div>
                              <div>{lvlTL} câu</div>
                              <div className="text-[10px] text-amber-800 font-extrabold">
                                ({lvlTLScore.toLocaleString('vi-VN')}đ)
                              </div>
                            </div>
                          ) : (
                            ''
                          )}
                        </td>

                        {/* Điểm số của từng dòng mức độ - Đường kẻ bảng kẻ thông suốt hết cột Điểm số */}
                        <td className="border border-slate-300 px-2 py-2 text-center align-middle font-extrabold text-emerald-800 bg-emerald-50/20">
                          {lvlTotalScore > 0 ? `${lvlTotalScore.toLocaleString('vi-VN')}đ` : ''}
                        </td>

                        {/* Edit Button (Gộp theo đơn vị kiến thức) */}
                        {isFirstLevelOfUnit && (
                          <td
                            rowSpan={unitRowSpan}
                            className="border border-slate-300 px-1.5 py-2 text-center align-middle print:hidden bg-white"
                          >
                            <button
                              onClick={() => onEditItem(item)}
                              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                              title="Chỉnh sửa yêu cầu cần đạt và mã câu hỏi"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  });
                })}
                  </React.Fragment>
                );
              });
            })()
            )}
          </tbody>

          {/* 4 Dòng Tổng Hợp Cuối Bảng - Đồng Nhất 100% Với 1. Khung Ma Trận */}
          {items.length > 0 && (
            <tfoot>
              {/* 1. Tổng số câu */}
              <tr className="bg-slate-100 font-bold text-slate-800 border-t-2 border-slate-300 text-center">
                <td colSpan={4} className="border border-slate-300 px-3 py-2 text-center uppercase tracking-wide">
                  Tổng số câu
                </td>
                <td className="border border-slate-300 px-1 py-1 text-blue-700">
                  {totals.recTN > 0 ? totals.recTN : ''}
                </td>
                <td className="border border-slate-300 px-1 py-1 text-amber-700">
                  {totals.recTL > 0 ? `${totals.recTL} câu (${totals.recScoreTL.toLocaleString('vi-VN')}đ)` : ''}
                </td>
                <td className="border border-slate-300 px-1 py-1 text-blue-700">
                  {totals.compTN > 0 ? totals.compTN : ''}
                </td>
                <td className="border border-slate-300 px-1 py-1 text-amber-700">
                  {totals.compTL > 0 ? `${totals.compTL} câu (${totals.compScoreTL.toLocaleString('vi-VN')}đ)` : ''}
                </td>
                <td className="border border-slate-300 px-1 py-1 text-blue-700">
                  {totals.appTN > 0 ? totals.appTN : ''}
                </td>
                <td className="border border-slate-300 px-1 py-1 text-amber-700">
                  {totals.appTL > 0 ? `${totals.appTL} câu (${totals.appScoreTL.toLocaleString('vi-VN')}đ)` : ''}
                </td>
                <td className="border border-slate-300 px-1 py-1 text-blue-700">
                  {totals.advTN > 0 ? totals.advTN : ''}
                </td>
                <td className="border border-slate-300 px-1 py-1 text-amber-700">
                  {totals.advTL > 0 ? `${totals.advTL} câu (${totals.advScoreTL.toLocaleString('vi-VN')}đ)` : ''}
                </td>
                <td className="border border-slate-300 px-2 py-1 text-blue-800 bg-blue-100/50 text-xs">
                  {totals.totalTN > 0 ? `${totals.totalTN} câu` : ''}
                </td>
                <td className="border border-slate-300 px-2 py-1 text-amber-800 bg-amber-100/50 text-xs">
                  {totals.totalTL > 0 ? `${totals.totalTL} câu (${totals.essayScore.toLocaleString('vi-VN')}đ)` : ''}
                </td>
                <td className="border border-slate-300 px-2 py-1 text-emerald-800 bg-emerald-100/50 text-xs font-extrabold">
                  {totals.totalQuestions} câu
                </td>
                <td className="border border-slate-300 print:hidden bg-slate-100" />
              </tr>

              {/* 2. Tổng số điểm */}
              <tr className="bg-slate-50 font-bold text-slate-800 text-center">
                <td colSpan={4} className="border border-slate-300 px-3 py-1.5 text-center">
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
                <td className="border border-slate-300 print:hidden bg-slate-50" />
              </tr>

              {/* 3. Tỉ lệ % điểm */}
              <tr className="bg-blue-50/50 font-bold text-slate-800 text-center">
                <td colSpan={4} className="border border-slate-300 px-3 py-1.5 text-center">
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
                  {Math.round((totals.totalScore / targetTotalScore) * 100)}%
                </td>
                <td className="border border-slate-300 print:hidden bg-blue-50/50" />
              </tr>

              {/* 4. Tỉ lệ chung */}
              <tr className="bg-slate-100/80 font-bold text-slate-800 text-center">
                <td colSpan={4} className="border border-slate-300 px-3 py-1.5 text-center">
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
                  {Math.round((totals.totalScore / targetTotalScore) * 100)}%
                </td>
                <td className="border border-slate-300 print:hidden bg-slate-100/80" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};


