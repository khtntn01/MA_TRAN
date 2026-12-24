import {
  FullTraditionalExamDossier,
  TraditionalMatrixItem,
  TraditionalScoreConfig,
  TraditionalTopicInput,
  TraditionalExamPaper,
  TraditionalExamTitleInfo,
  ConfigDiscrepancy,
} from '../types/traditionalExam';
import { ensureTraditionalLearningObjectives, inferKnowledgeUnitsForTopic } from './gdpt2018';
import { randomizeAndBalanceMCOptions } from './vietnameseHelper';
import { roundPercentagesToTarget } from './calculations';

export interface TraditionalCalculatedTotals {
  // Counts by cognitive level
  recTN: number;
  recTL: number;
  compTN: number;
  compTL: number;
  appTN: number;
  appTL: number;
  advTN: number;
  advTL: number;

  // Total counts
  totalTN: number;
  totalTL: number;
  totalQuestions: number;

  // Scores by level
  recScore: number;
  compScore: number;
  appScore: number;
  advScore: number;

  // Scores by format and level
  recScoreTN: number;
  recScoreTL: number;
  compScoreTN: number;
  compScoreTL: number;
  appScoreTN: number;
  appScoreTL: number;
  advScoreTN: number;
  advScoreTL: number;

  // Scores by format
  mcScore: number;
  essayScore: number;
  totalScore: number;

  // Percentages by level
  recPercent: number;
  compPercent: number;
  appPercent: number;
  advPercent: number;

  // Percentages by format
  mcPercent: number;
  essayPercent: number;

  // Scores per topic
  topicScores: Record<string, number>;
}

export function calculateTraditionalTotals(
  items: TraditionalMatrixItem[],
  pointPerMC = 0.25,
  defaultEssayPoint = 1.0,
  targetTotalScore = 10.0
): TraditionalCalculatedTotals {
  let recTN = 0, recTL = 0;
  let compTN = 0, compTL = 0;
  let appTN = 0, appTL = 0;
  let advTN = 0, advTL = 0;

  let recScoreTN = 0, recScoreTL = 0;
  let compScoreTN = 0, compScoreTL = 0;
  let appScoreTN = 0, appScoreTL = 0;
  let advScoreTN = 0, advScoreTL = 0;

  let totalMCScoreAcc = 0;
  let totalEssayScoreAcc = 0;
  const topicScores: Record<string, number> = {};

  for (const it of items) {
    const itRecTN = Number(it.recognition?.tn || 0);
    const itRecTL = Number(it.recognition?.tl || 0);
    const itCompTN = Number(it.comprehension?.tn || 0);
    const itCompTL = Number(it.comprehension?.tl || 0);
    const itAppTN = Number(it.application?.tn || 0);
    const itAppTL = Number(it.application?.tl || 0);
    const itAdvTN = Number(it.advanced?.tn || 0);
    const itAdvTL = Number(it.advanced?.tl || 0);

    recTN += itRecTN;
    recTL += itRecTL;
    compTN += itCompTN;
    compTL += itCompTL;
    appTN += itAppTN;
    appTL += itAppTL;
    advTN += itAdvTN;
    advTL += itAdvTL;

    const rowTN = itRecTN + itCompTN + itAppTN + itAdvTN;
    const rowTL = itRecTL + itCompTL + itAppTL + itAdvTL;
    const rowTNScore = rowTN * pointPerMC;

    let rowScore = it.rowScore;
    if (rowScore === undefined || rowScore === 0) {
      rowScore = rowTNScore + rowTL * defaultEssayPoint;
    }

    const rowTLScore = Math.max(0, rowScore - rowTNScore);
    const perTLPoint = rowTL > 0 ? rowTLScore / rowTL : defaultEssayPoint;

    const rScoreTN = itRecTN * pointPerMC;
    const cScoreTN = itCompTN * pointPerMC;
    const aScoreTN = itAppTN * pointPerMC;
    const adScoreTN = itAdvTN * pointPerMC;

    let rScoreTL = 0;
    let cScoreTL = 0;
    let aScoreTL = 0;
    let adScoreTL = 0;

    if (it.essayScores) {
      rScoreTL = itRecTL > 0 ? (it.essayScores.recognition ?? (itRecTL * perTLPoint)) : 0;
      cScoreTL = itCompTL > 0 ? (it.essayScores.comprehension ?? (itCompTL * perTLPoint)) : 0;
      aScoreTL = itAppTL > 0 ? (it.essayScores.application ?? (itAppTL * perTLPoint)) : 0;
      adScoreTL = itAdvTL > 0 ? (it.essayScores.advanced ?? (itAdvTL * perTLPoint)) : 0;
    } else {
      rScoreTL = itRecTL * perTLPoint;
      cScoreTL = itCompTL * perTLPoint;
      aScoreTL = itAppTL * perTLPoint;
      adScoreTL = itAdvTL * perTLPoint;
    }

    recScoreTN += rScoreTN;
    recScoreTL += rScoreTL;
    compScoreTN += cScoreTN;
    compScoreTL += cScoreTL;
    appScoreTN += aScoreTN;
    appScoreTL += aScoreTL;
    advScoreTN += adScoreTN;
    advScoreTL += adScoreTL;

    totalMCScoreAcc += rowTNScore;
    totalEssayScoreAcc += (rScoreTL + cScoreTL + aScoreTL + adScoreTL);

    // Accumulate topic score
    const topicKey = it.topicName || `Chủ đề ${it.topicIndex}`;
    topicScores[topicKey] = Number(((topicScores[topicKey] || 0) + rowTNScore + rScoreTL + cScoreTL + aScoreTL + adScoreTL).toFixed(2));
  }

  const totalTN = recTN + compTN + appTN + advTN;
  const totalTL = recTL + compTL + appTL + advTL;
  const totalQuestions = totalTN + totalTL;

  const mcScore = Number(totalMCScoreAcc.toFixed(2));
  const essayScore = Number(totalEssayScoreAcc.toFixed(2));

  const recScore = Number((recScoreTN + recScoreTL).toFixed(2));
  const compScore = Number((compScoreTN + compScoreTL).toFixed(2));
  const appScore = Number((appScoreTN + appScoreTL).toFixed(2));
  const advScore = Number((advScoreTN + advScoreTL).toFixed(2));

  const totalScore = Number((mcScore + essayScore).toFixed(2));
  const safeBaseForPercent = targetTotalScore > 0 ? targetTotalScore : (totalScore > 0 ? totalScore : 10.0);

  const [recPercent, compPercent, appPercent, advPercent] = roundPercentagesToTarget(
    [recScore, compScore, appScore, advScore],
    safeBaseForPercent
  );
  const [mcPercent, essayPercent] = roundPercentagesToTarget(
    [mcScore, essayScore],
    safeBaseForPercent
  );

  return {
    recTN,
    recTL,
    compTN,
    compTL,
    appTN,
    appTL,
    advTN,
    advTL,
    totalTN,
    totalTL,
    totalQuestions,
    recScore,
    compScore,
    appScore,
    advScore,
    recScoreTN: Number(recScoreTN.toFixed(2)),
    recScoreTL: Number(recScoreTL.toFixed(2)),
    compScoreTN: Number(compScoreTN.toFixed(2)),
    compScoreTL: Number(compScoreTL.toFixed(2)),
    appScoreTN: Number(appScoreTN.toFixed(2)),
    appScoreTL: Number(appScoreTL.toFixed(2)),
    advScoreTN: Number(advScoreTN.toFixed(2)),
    advScoreTL: Number(advScoreTL.toFixed(2)),
    mcScore,
    essayScore,
    totalScore,
    recPercent,
    compPercent,
    appPercent,
    advPercent,
    mcPercent,
    essayPercent,
    topicScores,
  };
}

function normalizeTopicLabel(name?: string): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .replace(/^(chủ đề|chương|phần)\s*\d+\s*[:.-]\s*/i, '')
    .replace(/\s+/g, ' ');
}

/**
 * Tìm đúng chỉ số (0-based) của chủ đề trong configuredTopics.
 * Khớp ưu tiên theo topicIndex trước, nếu không có mới khớp tên đầy đủ — tuyệt đối KHÔNG dùng .includes()
 * để tránh "Nguyên tố hóa học" (Chủ đề 5) khớp nhầm sang "Sơ lược Bảng tuần hoàn các nguyên tố hóa học" (Chủ đề 6).
 */
export function findMatchingConfiguredTopicIndex(
  configuredTopics: TraditionalTopicInput[] | undefined,
  topicIndex?: number | string,
  topicName?: string
): number {
  if (!configuredTopics || configuredTopics.length === 0) return -1;
  if (topicIndex !== undefined && topicIndex !== null && String(topicIndex).trim() !== '') {
    const cleanIdx = String(topicIndex).trim();
    const byIdx = configuredTopics.findIndex((_, idx) => String(idx + 1) === cleanIdx);
    if (byIdx !== -1) return byIdx;
  }
  const normTarget = normalizeTopicLabel(topicName);
  if (normTarget) {
    const byExact = configuredTopics.findIndex((ct) => normalizeTopicLabel(ct.topicName) === normTarget);
    if (byExact !== -1) return byExact;
  }
  return -1;
}

export function doesItemBelongToConfiguredTopic(
  item: Pick<TraditionalMatrixItem, 'topicIndex' | 'topicName'>,
  topic: Pick<TraditionalTopicInput, 'topicName'>,
  topicIdx: number
): boolean {
  if (item.topicIndex !== undefined && item.topicIndex !== null && String(item.topicIndex).trim() !== '') {
    return String(item.topicIndex).trim() === String(topicIdx + 1);
  }
  const itemNorm = normalizeTopicLabel(item.topicName);
  const ctNorm = normalizeTopicLabel(topic.topicName);
  return Boolean(itemNorm && ctNorm && itemNorm === ctNorm);
}

/**
 * Kiểm tra sự sai lệch giữa Ma trận hiện tại và Cấu hình ban đầu người dùng nhập
 */
export function checkConfigDiscrepancy(
  items: TraditionalMatrixItem[],
  config: TraditionalScoreConfig
): ConfigDiscrepancy {
  const totals = calculateTraditionalTotals(items, config.pointPerMC, 1.0, config.totalScore);
  const messages: string[] = [];

  const targetTotal = Number(config.totalScore || 10.0);
  const targetMCScore = Number(config.multipleChoiceScore || 7.0);
  const targetEssayScore = Number(config.essayScore || 3.0);

  const totalScoreDiff = Number((totals.totalScore - targetTotal).toFixed(2));
  const mcScoreDiff = Number((totals.mcScore - targetMCScore).toFixed(2));
  const essayScoreDiff = Number((totals.essayScore - targetEssayScore).toFixed(2));

  if (Math.abs(totalScoreDiff) >= 0.05) {
    messages.push(
      `Tổng điểm ma trận hiện tại là ${totals.totalScore.toLocaleString('vi-VN')}đ, ${
        totalScoreDiff > 0 ? `thừa +${totalScoreDiff.toLocaleString('vi-VN')}đ` : `thiếu ${totalScoreDiff.toLocaleString('vi-VN')}đ`
      } so với cấu hình ban đầu (${targetTotal.toLocaleString('vi-VN')}đ).`
    );
  }

  if (Math.abs(mcScoreDiff) >= 0.05) {
    messages.push(
      `Phần Trắc nghiệm đang có ${totals.totalTN} câu = ${totals.mcScore.toLocaleString('vi-VN')}đ (${
        mcScoreDiff > 0 ? `thừa +${mcScoreDiff.toLocaleString('vi-VN')}đ` : `thiếu ${mcScoreDiff.toLocaleString('vi-VN')}đ`
      } so với cấu hình ${targetMCScore.toLocaleString('vi-VN')}đ).`
    );
  }

  if (Math.abs(essayScoreDiff) >= 0.05) {
    messages.push(
      `Phần Tự luận đang có ${totals.totalTL} câu = ${totals.essayScore.toLocaleString('vi-VN')}đ (${
        essayScoreDiff > 0 ? `thừa +${essayScoreDiff.toLocaleString('vi-VN')}đ` : `thiếu ${essayScoreDiff.toLocaleString('vi-VN')}đ`
      } so với cấu hình ${targetEssayScore.toLocaleString('vi-VN')}đ).`
    );
  }

  // Cognitive ratio diffs
  const recPercentDiff = totals.recPercent - (config.ratioRecognition || 40);
  const compPercentDiff = totals.compPercent - (config.ratioComprehension || 30);
  const appPercentDiff = totals.appPercent - (config.ratioApplication || 20);
  const advPercentDiff = totals.advPercent - (config.ratioAdvancedApplication || 10);

  if (Math.abs(recPercentDiff) > 5) {
    messages.push(`Mức Nhận biết đang chiếm ${totals.recPercent}% (cấu hình mục tiêu: ${config.ratioRecognition || 40}%).`);
  }
  if (Math.abs(compPercentDiff) > 5) {
    messages.push(`Mức Thông hiểu đang chiếm ${totals.compPercent}% (cấu hình mục tiêu: ${config.ratioComprehension || 30}%).`);
  }
  if (Math.abs(appPercentDiff) > 5) {
    messages.push(`Mức Vận dụng đang chiếm ${totals.appPercent}% (cấu hình mục tiêu: ${config.ratioApplication || 20}%).`);
  }
  if (Math.abs(advPercentDiff) > 5) {
    messages.push(`Mức Vận dụng cao đang chiếm ${totals.advPercent}% (cấu hình mục tiêu: ${config.ratioAdvancedApplication || 10}%).`);
  }

  // Topic specific scores check
  const topicDiffs: { topicName: string; targetScore: number; currentScore: number; diff: number }[] = [];
  if (config.configuredTopics && config.configuredTopics.length > 0) {
    config.configuredTopics.forEach((ct, cIdx) => {
      // Khớp chính xác từng dòng item thuộc đúng chủ đề (theo topicIndex hoặc tên đầy đủ, không dùng .includes)
      let currentScore = 0;
      items.forEach((it) => {
        if (doesItemBelongToConfiguredTopic(it, ct, cIdx)) {
          const rowTN = (it.recognition?.tn || 0) + (it.comprehension?.tn || 0) + (it.application?.tn || 0) + (it.advanced?.tn || 0);
          const rowTL = (it.recognition?.tl || 0) + (it.comprehension?.tl || 0) + (it.application?.tl || 0) + (it.advanced?.tl || 0);
          const rScore = it.rowScore !== undefined ? it.rowScore : (rowTN * config.pointPerMC + rowTL * 1.0);
          currentScore += rScore;
        }
      });
      currentScore = Number(currentScore.toFixed(2));
      const targetAllocated = Number(ct.allocatedScore) || 0;
      const diff = Number((currentScore - targetAllocated).toFixed(2));
      if (Math.abs(diff) >= 0.01) {
        topicDiffs.push({
          topicName: ct.topicName || `Chủ đề ${cIdx + 1}`,
          targetScore: targetAllocated,
          currentScore,
          diff,
        });
        messages.push(
          `Chủ đề "${ct.topicName || `Chủ đề ${cIdx + 1}`}" có tổng điểm hiện tại là ${currentScore.toLocaleString('vi-VN')}đ (${
            diff > 0 ? `thừa +${diff.toLocaleString('vi-VN')}đ` : `thiếu ${diff.toLocaleString('vi-VN')}đ`
          } so với cấu hình yêu cầu ${targetAllocated.toLocaleString('vi-VN')}đ).`
        );
      }
    });
  }

  // Sub-subject (Phân môn) strict checks
  if (config.enableSubSubjects && config.subSubjects && config.subSubjects.length > 0) {
    config.subSubjects.forEach((sub) => {
      const subName = (sub.name || '').trim();
      if (!subName) return;
      const subItems = items.filter(
        (it) => (it.subSubject || '').trim().toLowerCase() === subName.toLowerCase()
      );
      const subTotals = calculateTraditionalTotals(subItems, config.pointPerMC, 1.0, sub.totalScore);
      const targetSubTotal = Number(sub.totalScore || 0);
      const targetSubMC = Number(sub.multipleChoiceScore || 0);
      const targetSubTL = Number(sub.essayScore || 0);
      const targetSubTNCount =
        sub.multipleChoiceCount !== undefined
          ? Number(sub.multipleChoiceCount)
          : Math.round(targetSubMC / (config.pointPerMC || 0.25));
      const targetSubTLCount = targetSubTL > 0 ? Math.max(1, Number(sub.essayCount) || 1) : 0;

      if (Math.abs(subTotals.totalScore - targetSubTotal) >= 0.05) {
        messages.push(
          `Phân môn "${subName}" đang có tổng điểm ${subTotals.totalScore.toLocaleString('vi-VN')}đ (cấu hình yêu cầu: ${targetSubTotal.toLocaleString('vi-VN')}đ).`
        );
      }
      if (Math.abs(subTotals.mcScore - targetSubMC) >= 0.05 || subTotals.totalTN !== targetSubTNCount) {
        messages.push(
          `Phân môn "${subName}" đang có ${subTotals.totalTN} câu TN = ${subTotals.mcScore.toLocaleString('vi-VN')}đ (cấu hình: ${targetSubTNCount} câu = ${targetSubMC.toLocaleString('vi-VN')}đ).`
        );
      }
      if (Math.abs(subTotals.essayScore - targetSubTL) >= 0.05 || subTotals.totalTL !== targetSubTLCount) {
        messages.push(
          `Phân môn "${subName}" đang có ${subTotals.totalTL} câu TL = ${subTotals.essayScore.toLocaleString('vi-VN')}đ (cấu hình: ${targetSubTLCount} câu = ${targetSubTL.toLocaleString('vi-VN')}đ).`
        );
      }
    });
  }

  return {
    hasDiscrepancy: messages.length > 0,
    messages,
    totalScoreDiff,
    mcScoreDiff,
    essayScoreDiff,
    recPercentDiff,
    compPercentDiff,
    appPercentDiff,
    advPercentDiff,
    topicDiffs,
  };
}

/**
 * Gom nhóm danh sách đơn vị kiến thức theo Chủ đề một cách đồng nhất giữa Bảng Ma Trận và Bản Đặc Tả
 */
export function groupTraditionalItemsByTopic(
  items: TraditionalMatrixItem[]
): Array<{
  topicKey: string;
  topicIndex: number | string;
  topicName: string;
  subSubject?: string;
  items: TraditionalMatrixItem[];
}> {
  const groups: Array<{
    topicKey: string;
    topicIndex: number | string;
    topicName: string;
    subSubject?: string;
    items: TraditionalMatrixItem[];
  }> = [];
  const keyMap = new Map<string, number>();

  items.forEach((it, idx) => {
    const cleanSub = (it.subSubject || '').trim().toLowerCase();
    const cleanName = (it.topicName || '').trim().toLowerCase();
    const rawIdx = String(it.topicIndex ?? '').trim();
    const key = cleanName
      ? `sub:${cleanSub}|name:${cleanName}`
      : `sub:${cleanSub}|idx:${rawIdx || idx + 1}`;

    if (keyMap.has(key)) {
      const gIdx = keyMap.get(key)!;
      groups[gIdx].items.push(it);
    } else {
      const newGroupIdx = groups.length;
      keyMap.set(key, newGroupIdx);
      groups.push({
        topicKey: key,
        topicIndex: it.topicIndex || newGroupIdx + 1,
        topicName: it.topicName || `Chủ đề ${newGroupIdx + 1}`,
        subSubject: it.subSubject,
        items: [it],
      });
    }
  });

  return groups;
}

/**
 * Tách chuỗi mã câu hỏi của một mức độ (VD: "C1, C2; C29") thành mã câu riêng cho cột TN và cột TL
 */
export function splitQuestionCodeForTNAndTL(
  rawCode: string = '',
  tnCount: number = 0,
  tlCount: number = 0
): { tnCode: string; tlCode: string } {
  const trimmed = (rawCode || '').trim();
  if (!trimmed) {
    return { tnCode: '', tlCode: '' };
  }
  if (tnCount > 0 && tlCount > 0) {
    if (trimmed.includes(';')) {
      const [first, ...rest] = trimmed.split(';');
      return {
        tnCode: (first || '').trim(),
        tlCode: rest.join(';').trim(),
      };
    }
    const tokens = trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length >= tnCount + tlCount) {
      return {
        tnCode: tokens.slice(0, tnCount).join(', '),
        tlCode: tokens.slice(tnCount).join(', '),
      };
    }
    return { tnCode: trimmed, tlCode: trimmed };
  }
  if (tnCount > 0) {
    return { tnCode: trimmed, tlCode: '' };
  }
  if (tlCount > 0) {
    return { tnCode: '', tlCode: trimmed };
  }
  return { tnCode: '', tlCode: '' };
}

/**
 * Tự động tạo và đồng bộ mã câu hỏi (C1, C2.. C28; C29.. C31), mã đơn vị kiến thức (1.1, 1.2...)
 * và Yêu cầu cần đạt cho Bản đặc tả khớp 100% với Khung Ma Trận.
 * Nếu ô nào có 0 câu thì xóa sạch mã câu cũ (không để sót mã câu rác).
 */
export function autoSyncQuestionCodes(
  items: TraditionalMatrixItem[],
  subject: string = '',
  grade: string = ''
): TraditionalMatrixItem[] {
  let currentMCIndex = 1;
  let totalTN = 0;
  for (const it of items) {
    totalTN +=
      (it.recognition?.tn || 0) +
      (it.comprehension?.tn || 0) +
      (it.application?.tn || 0) +
      (it.advanced?.tn || 0);
  }
  let currentEssayIndex = totalTN + 1;

  // Chuẩn hóa số thứ tự chủ đề và mã đơn vị kiến thức (1.1, 1.2...) theo nhóm chủ đề
  const topicCounters = new Map<string, { topicNumber: number; unitCount: number }>();
  let nextTopicNumber = 1;

  return items.map((it) => {
    const cleanTopicKey = (it.topicName || '').trim().toLowerCase() || `idx_${it.topicIndex || 1}`;
    let topicMeta = topicCounters.get(cleanTopicKey);
    if (!topicMeta) {
      const parsedIdx = Number(it.topicIndex);
      const tNum = !isNaN(parsedIdx) && parsedIdx > 0 ? parsedIdx : nextTopicNumber;
      nextTopicNumber = Math.max(nextTopicNumber, tNum + 1);
      topicMeta = { topicNumber: tNum, unitCount: 0 };
      topicCounters.set(cleanTopicKey, topicMeta);
    }
    topicMeta.unitCount += 1;

    const normalizedTopicIndex = it.topicIndex || topicMeta.topicNumber;
    const normalizedUnitCode = it.unitCode || `${normalizedTopicIndex}.${topicMeta.unitCount}`;

    const formatCodes = (count: number, isEssay: boolean) => {
      if (count <= 0) return '';
      const start = isEssay ? currentEssayIndex : currentMCIndex;
      const end = start + count - 1;
      if (isEssay) {
        currentEssayIndex += count;
      } else {
        currentMCIndex += count;
      }
      if (count === 1) return `C${start}`;
      const list: string[] = [];
      for (let i = start; i <= end; i++) {
        list.push(`C${i}`);
      }
      return list.join(', ');
    };

    const buildLevelCode = (tn: number, tl: number): string => {
      const parts: string[] = [];
      if (tn > 0) parts.push(formatCodes(tn, false));
      if (tl > 0) parts.push(formatCodes(tl, true));
      return parts.join('; ');
    };

    const recTN = it.recognition?.tn || 0;
    const recTL = it.recognition?.tl || 0;
    const compTN = it.comprehension?.tn || 0;
    const compTL = it.comprehension?.tl || 0;
    const appTN = it.application?.tn || 0;
    const appTL = it.application?.tl || 0;
    const advTN = it.advanced?.tn || 0;
    const advTL = it.advanced?.tl || 0;

    return {
      ...it,
      topicIndex: normalizedTopicIndex,
      unitCode: normalizedUnitCode,
      learningObjectives: ensureTraditionalLearningObjectives(it, subject, grade),
      questionCodes: {
        recognition: buildLevelCode(recTN, recTL),
        comprehension: buildLevelCode(compTN, compTL),
        application: buildLevelCode(appTN, appTL),
        advanced: buildLevelCode(advTN, advTL),
      },
    };
  });
}

/**
 * Đồng bộ ngược các Đơn vị kiến thức (units) từ danh sách items của Ma trận
 * vào configuredTopics (đặc biệt khi người dùng để trống đơn vị kiến thức và AI tự phân tích thêm vào).
 */
export function syncConfiguredTopicsFromMatrixItems(
  configuredTopics: TraditionalTopicInput[] | undefined,
  items: TraditionalMatrixItem[],
  pointPerMC: number = 0.25
): TraditionalTopicInput[] {
  if (!items || items.length === 0) {
    return configuredTopics || [];
  }

  // Gom nhóm items theo topicIndex hoặc topicName
  const groupedByTopic = new Map<string, TraditionalMatrixItem[]>();
  items.forEach((it, idx) => {
    const key = String(it.topicIndex || idx + 1);
    const list = groupedByTopic.get(key) || [];
    list.push(it);
    groupedByTopic.set(key, list);
  });

  if (configuredTopics && configuredTopics.length > 0) {
    return configuredTopics.map((ct, idx) => {
      const topicIdxStr = String(idx + 1);
      let matchedItems = groupedByTopic.get(topicIdxStr) || [];
      if (matchedItems.length === 0 && ct.topicName) {
        matchedItems = items.filter(
          (it) => doesItemBelongToConfiguredTopic(it, ct, idx)
        );
      }

      if (matchedItems.length > 0) {
        const extractedUnits = matchedItems
          .map((it, uIdx) => ({
            id: `u_${idx + 1}_${uIdx + 1}`,
            unitName: (it.unitName || '').trim(),
            learningObjectives: ct.units?.[uIdx]?.learningObjectives || it.customObjectivesRaw || undefined,
          }))
          .filter((u) => u.unitName.length > 0);

        if (extractedUnits.length > 0) {
          return {
            ...ct,
            id: ct.id || `t_${idx + 1}`,
            subSubject: ct.subSubject || matchedItems[0]?.subSubject,
            topicName: ct.topicName || matchedItems[0].topicName,
            units: extractedUnits,
            unitName: extractedUnits.map((u) => u.unitName).join('\n'),
            learningObjectives: ct.learningObjectives || matchedItems[0]?.customObjectivesRaw || undefined,
          };
        }
      }
      return ct;
    });
  }

  // Nếu chưa có configuredTopics, trích xuất toàn bộ từ items
  const result: TraditionalTopicInput[] = [];
  Array.from(groupedByTopic.entries()).forEach(([key, groupItems], idx) => {
    let sumScore = 0;
    const units = groupItems
      .map((it, uIdx) => {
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
        const rScore =
          it.rowScore !== undefined && it.rowScore > 0
            ? it.rowScore
            : rTN * pointPerMC + rTL * 1.0;
        sumScore += rScore;
        return {
          id: `u_${idx + 1}_${uIdx + 1}`,
          unitName: (it.unitName || '').trim(),
          learningObjectives: it.customObjectivesRaw || undefined,
        };
      })
      .filter((u) => u.unitName.length > 0);

    result.push({
      id: `ct_${key}`,
      subSubject: groupItems[0]?.subSubject,
      topicName: groupItems[0]?.topicName || `Chủ đề ${idx + 1}`,
      allocatedScore: Math.max(0.25, Math.round(sumScore * 4) / 4),
      units,
      unitName: units.map((u) => u.unitName).join('\n'),
      learningObjectives: groupItems[0]?.customObjectivesRaw || undefined,
    });
  });

  return result;
}

/**
 * Tự động phân bổ lại số câu và điểm số trong Ma trận và Bản đặc tả khớp 100% với Cấu hình ban đầu.
 * Đồng thời nếu chủ đề chưa có đơn vị kiến thức cụ thể (để trống hoặc chỉ có tên chung chung),
 * tự động phân tích và thêm đơn vị kiến thức phù hợp với nội dung chủ đề, môn học, lớp học.
 * Đảm bảo TẤT CẢ các mức độ nhận thức có tỉ lệ > 0% ĐỀU CÓ CÂU HỎI (không để mức độ nào bị 0 câu).
 * Nếu người dùng có nhập Yêu cầu cần đạt (learningObjectives) cho chủ đề/đơn vị kiến thức thì tạo Ma trận & Bản đặc tả dựa trên nội dung người dùng nhập.
 * Khi bật chế độ Phân môn (enableSubSubjects), đảm bảo tuyệt đối từng phân môn giữ nguyên tổng điểm, số câu TN, số câu TL, điểm TN, điểm TL và cấu trúc mức độ nhận thức.
 */
export function rebalanceMatrixToScoreConfig(
  items: TraditionalMatrixItem[],
  config: TraditionalScoreConfig,
  subject: string = '',
  grade: string = ''
): TraditionalMatrixItem[] {
  const pointPerMC = Number(config.pointPerMC) || 0.25;

  // Nếu bật chế độ Phân môn (enableSubSubjects), phân bổ độc lập cho từng phân môn để khóa cứng điểm & số câu từng phân môn
  if (config.enableSubSubjects && config.subSubjects && config.subSubjects.length > 0) {
    const validSubSubjects = config.subSubjects.filter((s) => (s.name || '').trim().length > 0);
    if (validSubSubjects.length > 0) {
      const subNamesLower = validSubSubjects.map((s) => s.name.trim().toLowerCase());
      const allConfiguredTopics = config.configuredTopics || [];
      let combinedItems: TraditionalMatrixItem[] = [];
      let globalTopicIndex = 1;

      validSubSubjects.forEach((sub, sIdx) => {
        const subName = sub.name.trim();
        const subNameLower = subName.toLowerCase();

        // Lấy danh sách chủ đề thuộc phân môn này
        let subTopics = allConfiguredTopics.filter((ct) => {
          const ctSub = (ct.subSubject || '').trim().toLowerCase();
          if (ctSub === subNameLower) return true;
          // Nếu chủ đề chưa gán phân môn hoặc phân môn không nằm trong danh sách, gán vào phân môn đầu tiên
          if (sIdx === 0 && (!ctSub || !subNamesLower.includes(ctSub))) return true;
          return false;
        });

        const subTargetTotal = Number(sub.totalScore) || 0;
        const subTargetMCScore = Number(sub.multipleChoiceScore ?? 0);
        const subTargetEssayScore = Number(
          sub.essayScore ?? Math.max(0, Number((subTargetTotal - subTargetMCScore).toFixed(2)))
        );
        const subTargetMCCount =
          sub.multipleChoiceCount !== undefined
            ? Number(sub.multipleChoiceCount)
            : Math.round(subTargetMCScore / pointPerMC);
        const subTargetEssayCount =
          subTargetEssayScore > 0 ? Math.max(1, Number(sub.essayCount) || 1) : 0;

        if (subTopics.length === 0) {
          subTopics = [
            {
              id: `ct_sub_${sIdx + 1}_1`,
              subSubject: subName,
              topicName: `Chủ đề ${globalTopicIndex}: ${subName}`,
              allocatedScore: subTargetTotal,
            },
          ];
        } else {
          // Bảo toàn tuyệt đối điểm từng chủ đề (allocatedScore) mà người dùng đã nhập!
          const sumTopicAllocated = subTopics.reduce(
            (sum, t) => sum + (Number(t.allocatedScore) || 0),
            0
          );
          if (sumTopicAllocated <= 0 && subTargetTotal > 0) {
            const perTopic = Number((subTargetTotal / subTopics.length).toFixed(2));
            subTopics = subTopics.map((t) => ({
              ...t,
              subSubject: subName,
              allocatedScore: perTopic,
            }));
          } else {
            subTopics = subTopics.map((t) => ({
              ...t,
              subSubject: subName,
              allocatedScore: Number(t.allocatedScore) || 0,
            }));
          }
        }

        // Lọc các items hiện có thuộc phân môn này
        const subExistingItems = (items || []).filter((it) => {
          const itSub = (it.subSubject || '').trim().toLowerCase();
          if (itSub === subNameLower) return true;
          if (sIdx === 0 && (!itSub || !subNamesLower.includes(itSub))) return true;
          return false;
        });

        const scopedConfig: TraditionalScoreConfig = {
          ...config,
          totalScore: subTargetTotal,
          multipleChoiceScore: subTargetMCScore,
          multipleChoiceCount: subTargetMCCount,
          pointPerMC,
          essayScore: subTargetEssayScore,
          essayCount: subTargetEssayCount,
          configuredTopics: subTopics,
          enableSubSubjects: false,
          subSubjects: undefined,
        };

        const subRebalanced = rebalanceMatrixToScoreConfig(
          subExistingItems,
          scopedConfig,
          subName || subject,
          grade
        );

        // Chuẩn hóa lại topicIndex nối tiếp nhau trên toàn đề (bắt đầu từ Chủ đề 1 cho phân môn đầu tiên) và gắn subSubject
        const localTopicToGlobal = new Map<string, { globalIdx: number; unitCursor: number }>();
        subRebalanced.forEach((it) => {
          const localKey = String(it.topicIndex || it.topicName);
          let meta = localTopicToGlobal.get(localKey);
          if (!meta) {
            meta = { globalIdx: globalTopicIndex++, unitCursor: 0 };
            localTopicToGlobal.set(localKey, meta);
          }
          meta.unitCursor += 1;
          const rawTopicName = (it.topicName || '').trim();
          const normalizedTopicName =
            !rawTopicName || /^Chủ đề\s+\d+$/i.test(rawTopicName)
              ? `Chủ đề ${meta.globalIdx}`
              : rawTopicName.replace(/^Chủ đề\s+\d+\s*:/i, `Chủ đề ${meta.globalIdx}:`);
          combinedItems.push({
            ...it,
            subSubject: subName,
            topicIndex: meta.globalIdx,
            topicName: normalizedTopicName,
            unitCode: `${meta.globalIdx}.${meta.unitCursor}`,
          });
        });
      });

      return autoSyncQuestionCodes(combinedItems, subject, grade);
    }
  }

  const totalScore = Number(config.totalScore) || 10.0;
  const mcScoreTarget = Number(config.multipleChoiceScore ?? 7.0);
  const essayScoreTarget = Number(config.essayScore ?? Math.max(0, totalScore - mcScoreTarget));
  const targetTN = Math.max(0, Math.round(mcScoreTarget / pointPerMC));
  const targetTL = essayScoreTarget > 0 ? Math.max(1, Number(config.essayCount) || 3) : 0;

  // 1. Đảm bảo danh sách items khớp với configuredTopics và có đầy đủ đơn vị kiến thức chi tiết
  let workingItems: TraditionalMatrixItem[] = [];

  if (config.configuredTopics && config.configuredTopics.length > 0) {
    config.configuredTopics.forEach((ct, tIdx) => {
      const topicIndex = tIdx + 1;
      const topicName = (ct.topicName || `Chủ đề ${topicIndex}`).trim();
      const topicCustomObj = (ct.learningObjectives || '').trim();

      // Lấy các đơn vị kiến thức người dùng đã nhập (nếu có)
      const explicitUnitsFromArr = Array.isArray(ct.units)
        ? ct.units
            .map((u) => ({
              unitName: (u.unitName || '').trim(),
              learningObjectives: (u.learningObjectives || topicCustomObj || '').trim(),
            }))
            .filter((u) => u.unitName.length > 0)
        : [];
      const explicitUnitsFromStr =
        explicitUnitsFromArr.length === 0 && ct.unitName && ct.unitName.trim().length > 0
          ? ct.unitName
              .split('\n')
              .map((s) => s.trim())
              .filter((s) => s.length > 0)
              .map((uName) => ({
                unitName: uName,
                learningObjectives: topicCustomObj,
              }))
          : [];
      const explicitUnits =
        explicitUnitsFromArr.length > 0 ? explicitUnitsFromArr : explicitUnitsFromStr;

      // Tìm các dòng hiện có trong items thuộc chủ đề này (ưu tiên khớp tên đầy đủ khi đang chạy theo từng phân môn, tránh lệch global/local index)
      const normctName = normalizeTopicLabel(topicName);
      const exactNameItems = (items || []).filter(
        (it) => normctName && normalizeTopicLabel(it.topicName) === normctName
      );
      const existingTopicItems =
        exactNameItems.length > 0
          ? exactNameItems
          : (items || []).filter((it) => String(it.topicIndex) === String(topicIndex));

      // Kiểm tra xem existingTopicItems có phải chỉ là 1 dòng placeholder "Nội dung cơ bản của..." không
      const isGenericSingleItem =
        existingTopicItems.length === 1 &&
        (existingTopicItems[0].unitName.toLowerCase().startsWith('nội dung cơ bản của') ||
          existingTopicItems[0].unitName.trim().toLowerCase() === topicName.toLowerCase());

      if (explicitUnits.length > 0) {
        explicitUnits.forEach((uObj, uIdx) => {
          const uName = uObj.unitName;
          const matchedExisting =
            existingTopicItems.find(
              (it) => it.unitName.trim().toLowerCase() === uName.toLowerCase()
            ) || existingTopicItems[uIdx];

          const explicitUserCustom = uObj.learningObjectives || '';
          const effectiveCustomObj =
            explicitUserCustom || matchedExisting?.customObjectivesRaw || undefined;
          const isUserProvided = Boolean(effectiveCustomObj) || Boolean(matchedExisting?.userProvidedObjectives);

          // Nếu người dùng mới nhập hoặc thay đổi customObjectivesRaw thì dùng nguyên văn nội dung người dùng nhập
          const shouldRecomputeFromCustom =
            Boolean(effectiveCustomObj) &&
            matchedExisting?.customObjectivesRaw !== effectiveCustomObj;

          workingItems.push({
            id: matchedExisting?.id || `item_${topicIndex}_${uIdx + 1}_${Date.now()}`,
            subSubject: ct.subSubject || matchedExisting?.subSubject,
            topicIndex,
            topicName,
            unitCode: `${topicIndex}.${uIdx + 1}`,
            unitName: uName,
            subTopicHeader: matchedExisting?.subTopicHeader,
            recognition: { tn: 0, tl: 0 },
            comprehension: { tn: 0, tl: 0 },
            application: { tn: 0, tl: 0 },
            advanced: { tn: 0, tl: 0 },
            rowScore: 0,
            topicAllocatedScore: Number(ct.allocatedScore) || 0,
            customObjectivesRaw: effectiveCustomObj,
            userProvidedObjectives: isUserProvided || undefined,
            learningObjectives: ensureTraditionalLearningObjectives(
              {
                unitName: uName,
                topicName,
                customObjectivesRaw: effectiveCustomObj,
                userProvidedObjectives: isUserProvided || undefined,
                learningObjectives: shouldRecomputeFromCustom
                  ? undefined
                  : matchedExisting?.learningObjectives,
              },
              subject,
              grade
            ),
          });
        });
      } else if (existingTopicItems.length > 0 && !isGenericSingleItem) {
        existingTopicItems.forEach((it, uIdx) => {
          const effectiveCustomObj = topicCustomObj || it.customObjectivesRaw || undefined;
          const isUserProvided = Boolean(effectiveCustomObj) || Boolean(it.userProvidedObjectives);
          const shouldRecomputeFromCustom =
            Boolean(effectiveCustomObj) && it.customObjectivesRaw !== effectiveCustomObj;

          workingItems.push({
            ...it,
            subSubject: ct.subSubject || it.subSubject,
            topicIndex,
            topicName,
            unitCode: `${topicIndex}.${uIdx + 1}`,
            recognition: { tn: 0, tl: 0 },
            comprehension: { tn: 0, tl: 0 },
            application: { tn: 0, tl: 0 },
            advanced: { tn: 0, tl: 0 },
            rowScore: 0,
            topicAllocatedScore: Number(ct.allocatedScore) || 0,
            customObjectivesRaw: effectiveCustomObj,
            userProvidedObjectives: isUserProvided || undefined,
            learningObjectives: ensureTraditionalLearningObjectives(
              {
                ...it,
                topicName,
                customObjectivesRaw: effectiveCustomObj,
                userProvidedObjectives: isUserProvided || undefined,
                learningObjectives: shouldRecomputeFromCustom ? undefined : it.learningObjectives,
              },
              subject,
              grade
            ),
          });
        });
      } else {
        // Người dùng để trống đơn vị kiến thức -> tự động phân tích và thêm đơn vị kiến thức chuẩn GDPT 2018
        const inferredUnits = inferKnowledgeUnitsForTopic(topicName, subject, grade);
        inferredUnits.forEach((uName, uIdx) => {
          const isUserProvided = Boolean(topicCustomObj);
          workingItems.push({
            id: `item_${topicIndex}_${uIdx + 1}_${Date.now()}_${uIdx}`,
            subSubject: ct.subSubject,
            topicIndex,
            topicName,
            unitCode: `${topicIndex}.${uIdx + 1}`,
            unitName: uName,
            recognition: { tn: 0, tl: 0 },
            comprehension: { tn: 0, tl: 0 },
            application: { tn: 0, tl: 0 },
            advanced: { tn: 0, tl: 0 },
            rowScore: 0,
            topicAllocatedScore: Number(ct.allocatedScore) || 0,
            customObjectivesRaw: topicCustomObj || undefined,
            userProvidedObjectives: isUserProvided || undefined,
            learningObjectives: ensureTraditionalLearningObjectives(
              {
                unitName: uName,
                topicName,
                customObjectivesRaw: topicCustomObj || undefined,
                userProvidedObjectives: isUserProvided || undefined,
              },
              subject,
              grade
            ),
          });
        });
      }
    });
  } else if (items && items.length > 0) {
    workingItems = items.map((it) => ({
      ...it,
      recognition: { tn: 0, tl: 0 },
      comprehension: { tn: 0, tl: 0 },
      application: { tn: 0, tl: 0 },
      advanced: { tn: 0, tl: 0 },
      rowScore: 0,
      learningObjectives: ensureTraditionalLearningObjectives(it, subject, grade),
    }));
  }

  if (workingItems.length === 0) return [];

  // 2. Gom nhóm workingItems theo chủ đề để khóa chặt đúng điểm allocatedScore của từng chủ đề
  const topicGroupsMap = new Map<string, TraditionalMatrixItem[]>();
  workingItems.forEach((it) => {
    const key = String(it.topicIndex);
    const list = topicGroupsMap.get(key) || [];
    list.push(it);
    topicGroupsMap.set(key, list);
  });
  const topicKeys = Array.from(topicGroupsMap.keys());

  const topicTargetScores: Record<string, number> = {};
  topicKeys.forEach((k, idx) => {
    const group = topicGroupsMap.get(k)!;
    const tIndex = group[0]?.topicIndex;
    const tName = (group[0]?.topicName || '').trim().toLowerCase();

    const matchedIdx = findMatchingConfiguredTopicIndex(config.configuredTopics, tIndex, group[0]?.topicName);
    const matchedConfig = matchedIdx !== -1 ? config.configuredTopics?.[matchedIdx] : undefined;

    const configured =
      matchedConfig?.allocatedScore ??
      config.configuredTopics?.[idx]?.allocatedScore ??
      group[0]?.topicAllocatedScore ??
      Number((totalScore / topicKeys.length).toFixed(2));

    const exactTarget = Math.max(0, Number(configured) || 0);
    topicTargetScores[k] = exactTarget;
    group.forEach((it) => {
      it.topicAllocatedScore = exactTarget;
      it.essayScores = {};
    });
  });

  // Các mức độ được cấu hình (> 0%)
  const ratioRec = config.ratioRecognition ?? 40;
  const ratioComp = config.ratioComprehension ?? 30;
  const ratioApp = config.ratioApplication ?? 20;
  const ratioAdv = config.ratioAdvancedApplication ?? 10;

  const recScoreTarget = (totalScore * ratioRec) / 100;
  const compScoreTarget = (totalScore * ratioComp) / 100;
  const appScoreTarget = (totalScore * ratioApp) / 100;
  const advScoreTarget = (totalScore * ratioAdv) / 100;

  // 3. Phân bổ số câu TL & TN sao cho:
  //    (số câu TN_k * pointPerMC) + (tổng điểm TL_k) === ĐÚNG CHÍNH XÁC topicTargetScores[k] cho MỌI chủ đề!
  const topicTLCount: Record<string, number> = {};
  const topicTargetTN: Record<string, number> = {};
  const topicEssayBudget: Record<string, number> = {};
  topicKeys.forEach((k) => {
    topicTLCount[k] = 0;
    topicTargetTN[k] = 0;
    topicEssayBudget[k] = 0;
  });

  const needsEssayForFraction = (score: number): boolean => {
    if (score <= 0 || pointPerMC <= 0) return false;
    const nearestMC = Math.round(score / pointPerMC) * pointPerMC;
    return Math.abs(score - nearestMC) >= 0.01;
  };

  if (targetTL > 0 && essayScoreTarget > 0) {
    const minEssayUnit = 0.25;
    // 3a. Phân bổ số lượng câu TL cho từng chủ đề (ưu tiên chủ đề có phần lẻ không chia hết pointPerMC và chủ đề điểm lớn)
    let remainingTL = targetTL;

    const fractionalKeys = topicKeys
      .filter((k) => needsEssayForFraction(topicTargetScores[k]) && topicTargetScores[k] >= minEssayUnit)
      .sort((a, b) => topicTargetScores[b] - topicTargetScores[a]);

    for (const k of fractionalKeys) {
      if (remainingTL <= 0) break;
      topicTLCount[k]++;
      remainingTL--;
    }

    // Phân bổ tiếp các câu TL còn lại theo tỷ lệ điểm chủ đề & quỹ essayScoreTarget
    while (remainingTL > 0) {
      let bestK: string | null = null;
      let bestScore = -1e9;
      for (const k of topicKeys) {
        const cap = Math.floor(topicTargetScores[k] / minEssayUnit + 1e-6);
        if (topicTLCount[k] + 1 <= cap) {
          // Ưu tiên chủ đề có điểm dư lớn nhất sau khi trừ đi các câu TL đã gán
          const estPerTL = essayScoreTarget / Math.max(1, targetTL);
          const spare = topicTargetScores[k] - topicTLCount[k] * estPerTL;
          if (spare > bestScore) {
            bestScore = spare;
            bestK = k;
          }
        }
      }
      if (!bestK) {
        // Bất khả kháng (khi điểm chủ đề quá nhỏ < 0.25đ): dồn vào chủ đề lớn nhất
        bestK = [...topicKeys].sort((a, b) => topicTargetScores[b] - topicTargetScores[a])[0];
      }
      topicTLCount[bestK]++;
      remainingTL--;
    }

    // 3b. Khóa số câu TN cho các chủ đề KHÔNG có câu TL (tlCount === 0):
    //     Để điểm chủ đề không TL giữ đúng 100% topicTargetScores[k], tnCount_k = round(topicTargetScores[k] / pointPerMC).
    let lockedTNSum = 0;
    const tlKeys = topicKeys.filter((k) => topicTLCount[k] > 0);
    const nonTlKeys = topicKeys.filter((k) => topicTLCount[k] === 0);

    for (const k of nonTlKeys) {
      const exactTN = Math.max(0, Math.round(topicTargetScores[k] / pointPerMC));
      topicTargetTN[k] = exactTN;
      lockedTNSum += exactTN;
    }

    // Nếu nonTlKeys chiếm quá targetTN (do tổng điểm chủ đề != totalScore), cắt bớt phần thừa một cách tối thiểu
    while (lockedTNSum > targetTN && nonTlKeys.length > 0) {
      let maxK = nonTlKeys[0];
      for (const k of nonTlKeys) {
        if (topicTargetTN[k] > topicTargetTN[maxK]) maxK = k;
      }
      if (topicTargetTN[maxK] <= 0) break;
      topicTargetTN[maxK]--;
      lockedTNSum--;
    }

    // 3c. Chia số câu TN còn lại (targetTN - lockedTNSum) vào các chủ đề CÓ câu TL
    //     sao cho mỗi chủ đề vẫn giữ ít nhất minEssayUnit * tlCount[k] cho phần Tự luận!
    let remTNForTLTopics = Math.max(0, targetTN - lockedTNSum);
    if (tlKeys.length > 0) {
      const maxTNPerTLTopic: Record<string, number> = {};
      const desiredTNWeight: Record<string, number> = {};
      let sumMaxTN = 0;

      for (const k of tlKeys) {
        const minEssayNeeded = minEssayUnit * topicTLCount[k];
        const maxMcBudget = Math.max(0, topicTargetScores[k] - minEssayNeeded);
        maxTNPerTLTopic[k] = Math.max(0, Math.floor((maxMcBudget + 1e-6) / pointPerMC));
        sumMaxTN += maxTNPerTLTopic[k];
        // Mục tiêu TN lý tưởng tương ứng tỷ lệ TN của chủ đề
        const idealTopicMC = Math.max(0, topicTargetScores[k] - (topicTLCount[k] * (essayScoreTarget / Math.max(1, targetTL))));
        desiredTNWeight[k] = Math.max(0.01, idealTopicMC);
      }

      // Nếu không đủ chỗ cho TN ở nhóm tlKeys -> giảm bớt TN ở nonTlKeys có điểm lớn nhất nếu cần
      while (remTNForTLTopics > sumMaxTN && nonTlKeys.length > 0) {
        let maxK = nonTlKeys[0];
        for (const k of nonTlKeys) {
          if (topicTargetTN[k] > topicTargetTN[maxK]) maxK = k;
        }
        if (topicTargetTN[maxK] <= 0) break;
        topicTargetTN[maxK]--;
        remTNForTLTopics++;
      }

      const sumDesiredWeight = Object.values(desiredTNWeight).reduce((a, b) => a + b, 0) || 1;
      for (const k of tlKeys) {
        const raw = (desiredTNWeight[k] / sumDesiredWeight) * remTNForTLTopics;
        topicTargetTN[k] = Math.min(maxTNPerTLTopic[k], Math.floor(raw));
      }
      let assignedTLTopicsTN = tlKeys.reduce((s, k) => s + topicTargetTN[k], 0);
      let leftTN = remTNForTLTopics - assignedTLTopicsTN;

      // Bù phần dư cho đến khi đủ targetTN (không vượt quá maxTNPerTLTopic[k])
      const sortedBySpareTN = [...tlKeys].sort(
        (a, b) => (maxTNPerTLTopic[b] - topicTargetTN[b]) - (maxTNPerTLTopic[a] - topicTargetTN[a])
      );
      let guard = 0;
      while (leftTN > 0 && guard < 200) {
        let progressed = false;
        for (const k of sortedBySpareTN) {
          if (leftTN <= 0) break;
          if (topicTargetTN[k] < maxTNPerTLTopic[k]) {
            topicTargetTN[k]++;
            leftTN--;
            progressed = true;
          }
        }
        if (!progressed) {
          // Bắt buộc đặt phần còn lại nếu maxTN đã cạn (khi tổng điểm chủ đề nhỏ hơn cấu hình)
          const fallbackK = tlKeys[guard % tlKeys.length];
          topicTargetTN[fallbackK]++;
          leftTN--;
        }
        guard++;
      }

      // 3d. TÍNH ĐIỂM TỰ LUẬN ĐÍCH CHO MỖI CHỦ ĐỀ = topicTargetScores[k] - tnCount_k * pointPerMC (CHÍNH XÁC TUYỆT ĐỐI!)
      for (const k of tlKeys) {
        topicEssayBudget[k] = Math.max(
          0,
          Number((topicTargetScores[k] - topicTargetTN[k] * pointPerMC).toFixed(2))
        );
      }
    }
  } else {
    // Không có Tự luận -> toàn bộ điểm là Trắc nghiệm
    let allocatedTNSum = 0;
    for (const k of topicKeys) {
      const tnCount = Math.max(0, Math.round(topicTargetScores[k] / pointPerMC));
      topicTargetTN[k] = tnCount;
      allocatedTNSum += tnCount;
    }
    while (allocatedTNSum < targetTN) {
      // Bổ sung vào chủ đề có phần điểm chưa đủ so với topicTargetScores
      let bestK = topicKeys[allocatedTNSum % topicKeys.length];
      let maxShortfall = -1e9;
      for (const k of topicKeys) {
        const shortfall = topicTargetScores[k] - topicTargetTN[k] * pointPerMC;
        if (shortfall > maxShortfall) {
          maxShortfall = shortfall;
          bestK = k;
        }
      }
      topicTargetTN[bestK]++;
      allocatedTNSum++;
    }
    while (allocatedTNSum > targetTN) {
      let maxK = topicKeys[0];
      let maxSurplus = -1e9;
      for (const k of topicKeys) {
        const surplus = topicTargetTN[k] * pointPerMC - topicTargetScores[k];
        if (topicTargetTN[k] > 0 && surplus > maxSurplus) {
          maxSurplus = surplus;
          maxK = k;
        }
      }
      if (topicTargetTN[maxK] <= 0) break;
      topicTargetTN[maxK]--;
      allocatedTNSum--;
    }
  }

  // 4. Tạo danh sách câu hỏi Tự luận cho từng chủ đề (tổng đúng = topicEssayBudget[k], phân mức độ phù hợp)
  const itemEssayScoreMap = new Map<string, number>();
  const essayEntries: Array<{
    topicKey: string;
    targetItem: TraditionalMatrixItem;
    points: number;
    level: 'recognition' | 'comprehension' | 'application' | 'advanced';
  }> = [];

  for (const k of topicKeys) {
    const countTL = topicTLCount[k] || 0;
    const budget = topicEssayBudget[k] || 0;
    if (countTL <= 0) continue;

    const group = topicGroupsMap.get(k)!;
    const qPtsList: number[] = [];

    // Kiểm tra budget có chia hết 0.25 không
    const quartersTotal = Math.round(budget * 4);
    if (Math.abs(quartersTotal * 0.25 - budget) < 0.01 && quartersTotal >= countTL) {
      const baseQ = Math.floor(quartersTotal / countTL);
      let remQ = quartersTotal - baseQ * countTL;
      for (let i = 0; i < countTL; i++) {
        qPtsList.push(Number((baseQ * 0.25).toFixed(2)));
      }
      for (let i = countTL - 1; i >= 0 && remQ > 0; i--) {
        qPtsList[i] = Number((qPtsList[i] + 0.25).toFixed(2));
        remQ--;
      }
    } else {
      const base = Number((budget / countTL).toFixed(2));
      let running = 0;
      for (let i = 0; i < countTL - 1; i++) {
        qPtsList.push(base);
        running += base;
      }
      qPtsList.push(Math.max(0, Number((budget - running).toFixed(2))));
    }

    for (let i = 0; i < countTL; i++) {
      const targetItem =
        group[(group.length - 1 - i + group.length) % group.length];
      essayEntries.push({
        topicKey: k,
        targetItem,
        points: qPtsList[i],
        level: 'application',
      });
    }
  }

  // Sắp xếp gán mức độ nhận thức cho các câu Tự luận theo thứ tự điểm từ lớn đến nhỏ / ưu tiên VDC -> VD -> TH -> NB
  const sortedEssayByPts = [...essayEntries].sort((a, b) => b.points - a.points);
  let accumulatedAdvScore = 0;
  let accumulatedAppScore = 0;
  let accumulatedCompScore = 0;

  for (let i = 0; i < sortedEssayByPts.length; i++) {
    const entry = sortedEssayByPts[i];
    const pts = entry.points;
    let chosenLevel: 'recognition' | 'comprehension' | 'application' | 'advanced';

    if (
      ratioAdv > 0 &&
      (sortedEssayByPts.filter((e) => e.level === 'advanced' && e !== entry).length === 0 && i === 0 ||
        accumulatedAdvScore + pts <= advScoreTarget + 0.25)
    ) {
      chosenLevel = 'advanced';
      accumulatedAdvScore += pts;
    } else if (
      ratioApp > 0 &&
      (accumulatedAppScore === 0 || accumulatedAppScore + pts <= appScoreTarget + 0.5)
    ) {
      chosenLevel = 'application';
      accumulatedAppScore += pts;
    } else if (
      ratioComp > 0 &&
      (mcScoreTarget <= recScoreTarget + 0.5 ||
        accumulatedCompScore + pts <= compScoreTarget + 0.5 ||
        sortedEssayByPts.length >= 3)
    ) {
      chosenLevel = 'comprehension';
      accumulatedCompScore += pts;
    } else if (ratioRec > 0 && targetTN === 0) {
      chosenLevel = 'recognition';
    } else {
      chosenLevel = ratioApp > 0 ? 'application' : ratioComp > 0 ? 'comprehension' : 'recognition';
    }

    entry.level = chosenLevel;
  }

  // Nếu không có TN, bảo đảm đủ các mức độ hoạt động trong TL nếu đủ câu TL
  if (targetTN === 0 && sortedEssayByPts.length > 0) {
    const activeLevelsList: Array<'recognition' | 'comprehension' | 'application' | 'advanced'> = [];
    if (ratioRec > 0) activeLevelsList.push('recognition');
    if (ratioComp > 0) activeLevelsList.push('comprehension');
    if (ratioApp > 0) activeLevelsList.push('application');
    if (ratioAdv > 0) activeLevelsList.push('advanced');

    for (const reqLvl of activeLevelsList) {
      if (!sortedEssayByPts.some((e) => e.level === reqLvl)) {
        const donor = sortedEssayByPts.find(
          (e) => sortedEssayByPts.filter((x) => x.level === e.level).length >= 2
        );
        if (donor) donor.level = reqLvl;
      }
    }
  }

  // Ghi nhận các câu TL + essayScores vào từng dòng item
  for (const entry of essayEntries) {
    entry.targetItem[entry.level].tl = (entry.targetItem[entry.level].tl || 0) + 1;
    if (!entry.targetItem.essayScores) entry.targetItem.essayScores = {};
    entry.targetItem.essayScores[entry.level] = Number(
      ((entry.targetItem.essayScores[entry.level] || 0) + entry.points).toFixed(2)
    );
    itemEssayScoreMap.set(
      entry.targetItem.id,
      Number(((itemEssayScoreMap.get(entry.targetItem.id) || 0) + entry.points).toFixed(2))
    );
  }

  // 5 & 6. Tính số lượng câu TN theo 4 mức độ nhận thức trên toàn đề
  let recTLCount = 0;
  let compTLCount = 0;
  let appTLCount = 0;
  let advTLCount = 0;
  let recTLScore = 0;
  let compTLScore = 0;
  let appTLScore = 0;
  let advTLScore = 0;

  for (const entry of essayEntries) {
    const lvl = entry.level;
    const pts = entry.points;
    if (lvl === 'recognition') {
      recTLCount++;
      recTLScore += pts;
    } else if (lvl === 'comprehension') {
      compTLCount++;
      compTLScore += pts;
    } else if (lvl === 'application') {
      appTLCount++;
      appTLScore += pts;
    } else if (lvl === 'advanced') {
      advTLCount++;
      advTLScore += pts;
    }
  }

  // Điểm còn thiếu của từng mức độ cần bù bằng câu hỏi Trắc nghiệm (TN)
  const remRecScore = ratioRec > 0 ? Math.max(0, recScoreTarget - recTLScore) : 0;
  const remCompScore = ratioComp > 0 ? Math.max(0, compScoreTarget - compTLScore) : 0;
  const remAppScore = ratioApp > 0 ? Math.max(0, appScoreTarget - appTLScore) : 0;
  const remAdvScore = ratioAdv > 0 ? Math.max(0, advScoreTarget - advTLScore) : 0;

  const remWeights = [
    ratioRec > 0 && recTLCount === 0 ? Math.max(pointPerMC, remRecScore) : remRecScore,
    ratioComp > 0 && compTLCount === 0 ? Math.max(pointPerMC, remCompScore) : remCompScore,
    ratioApp > 0 && appTLCount === 0 ? Math.max(pointPerMC, remAppScore) : remAppScore,
    ratioAdv > 0 && advTLCount === 0 ? Math.max(pointPerMC, remAdvScore) : remAdvScore,
  ];
  const sumRemWeights = remWeights.reduce((a, b) => a + b, 0);

  const tnCounts = [0, 0, 0, 0]; // [rec, comp, app, adv]
  if (targetTN > 0) {
    const normWeights =
      sumRemWeights > 0
        ? remWeights.map((w) => w / sumRemWeights)
        : [ratioRec, ratioComp, ratioApp, ratioAdv].map(
            (r) => r / Math.max(1, ratioRec + ratioComp + ratioApp + ratioAdv)
          );

    const rawCounts = normWeights.map((w) => w * targetTN);
    for (let i = 0; i < 4; i++) {
      tnCounts[i] = Math.floor(rawCounts[i]);
    }
    let remTN = targetTN - tnCounts.reduce((a, b) => a + b, 0);
    const fracOrder = rawCounts
      .map((r, idx) => ({ idx, frac: r - tnCounts[idx] }))
      .sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < remTN && i < fracOrder.length; i++) {
      tnCounts[fracOrder[i].idx]++;
    }

    // BẮT BUỘC: Mọi mức độ có ratio > 0 mà chưa có câu TL (tlCount === 0) VÀ tnCount === 0 thì PHẢI được cấp ít nhất 1 câu TN!
    const activeFlags = [ratioRec > 0, ratioComp > 0, ratioApp > 0, ratioAdv > 0];
    const tlCountsArr = [recTLCount, compTLCount, appTLCount, advTLCount];

    for (let lvlIdx = 0; lvlIdx < 4; lvlIdx++) {
      if (activeFlags[lvlIdx] && tlCountsArr[lvlIdx] + tnCounts[lvlIdx] === 0) {
        // Tìm mức độ đang có nhiều câu TN nhất (và tổng số câu >= 2) để chuyển 1 câu sang
        let donorIdx = -1;
        let maxDonorTN = 0;
        for (let d = 0; d < 4; d++) {
          if (d !== lvlIdx && tnCounts[d] > maxDonorTN && tnCounts[d] + tlCountsArr[d] >= 2) {
            maxDonorTN = tnCounts[d];
            donorIdx = d;
          }
        }
        if (donorIdx !== -1) {
          tnCounts[donorIdx]--;
          tnCounts[lvlIdx]++;
        }
      }
    }
  }

  let [globalRecTN, globalCompTN, globalAppTN, globalAdvTN] = tnCounts;

  // Rải câu hỏi TN vào từng chủ đề và từng đơn vị kiến thức
  topicKeys.forEach((k) => {
    const group = topicGroupsMap.get(k)!;
    const countForTopic = topicTargetTN[k] || 0;
    for (let c = 0; c < countForTopic; c++) {
      const targetItem = group[c % group.length];
      if (globalRecTN > 0) {
        targetItem.recognition.tn++;
        globalRecTN--;
      } else if (globalCompTN > 0) {
        targetItem.comprehension.tn++;
        globalCompTN--;
      } else if (globalAppTN > 0) {
        targetItem.application.tn++;
        globalAppTN--;
      } else if (globalAdvTN > 0) {
        targetItem.advanced.tn++;
        globalAdvTN--;
      } else {
        targetItem.recognition.tn++;
      }
    }
  });

  // Hậu kiểm toàn ma trận: Đảm bảo không có bất kỳ mức độ nhận thức nào (có ratio > 0) bị 0 câu hỏi
  const levelKeysList: Array<{
    key: 'recognition' | 'comprehension' | 'application' | 'advanced';
    active: boolean;
  }> = [
    { key: 'recognition', active: ratioRec > 0 },
    { key: 'comprehension', active: ratioComp > 0 },
    { key: 'application', active: ratioApp > 0 },
    { key: 'advanced', active: ratioAdv > 0 },
  ];

  for (const lvlMeta of levelKeysList) {
    if (!lvlMeta.active) continue;
    const totalInLvl = workingItems.reduce(
      (sum, it) => sum + (it[lvlMeta.key]?.tn || 0) + (it[lvlMeta.key]?.tl || 0),
      0
    );
    if (totalInLvl === 0) {
      // Tìm mức độ có nhiều câu hỏi nhất (>= 2) và chuyển 1 câu TN sang lvlMeta.key trên cùng 1 dòng (để không bao giờ làm lệch điểm chủ đề!)
      let bestDonorKey: 'recognition' | 'comprehension' | 'application' | 'advanced' | null = null;
      let maxDonorTotal = 1;
      for (const candidate of levelKeysList) {
        if (candidate.key === lvlMeta.key) continue;
        const cTotal = workingItems.reduce(
          (sum, it) => sum + (it[candidate.key]?.tn || 0) + (it[candidate.key]?.tl || 0),
          0
        );
        if (cTotal > maxDonorTotal) {
          maxDonorTotal = cTotal;
          bestDonorKey = candidate.key;
        }
      }
      if (bestDonorKey) {
        const donorItem =
          workingItems.find((it) => (it[bestDonorKey!]?.tn || 0) > 0) ||
          workingItems.find((it) => (it[bestDonorKey!]?.tl || 0) > 0);
        if (donorItem) {
          if ((donorItem[bestDonorKey]?.tn || 0) > 0) {
            donorItem[bestDonorKey].tn--;
            donorItem[lvlMeta.key].tn++;
          } else if ((donorItem[bestDonorKey]?.tl || 0) > 0) {
            const movedEssayPts = donorItem.essayScores?.[bestDonorKey]
              ? Number((donorItem.essayScores[bestDonorKey]! / donorItem[bestDonorKey].tl).toFixed(2))
              : 0;
            donorItem[bestDonorKey].tl--;
            donorItem[lvlMeta.key].tl++;
            if (movedEssayPts > 0 && donorItem.essayScores) {
              donorItem.essayScores[bestDonorKey] = Math.max(
                0,
                Number(((donorItem.essayScores[bestDonorKey] || 0) - movedEssayPts).toFixed(2))
              );
              donorItem.essayScores[lvlMeta.key] = Number(
                ((donorItem.essayScores[lvlMeta.key] || 0) + movedEssayPts).toFixed(2)
              );
            }
          }
        }
      }
    }
  }

  // 7. Tính chính xác rowScore cho từng dòng = điểm TN + điểm TL của dòng đó
  workingItems.forEach((it) => {
    const rTN =
      (it.recognition?.tn || 0) +
      (it.comprehension?.tn || 0) +
      (it.application?.tn || 0) +
      (it.advanced?.tn || 0);
    const rTLScore = itemEssayScoreMap.get(it.id) || 0;
    it.rowScore = Number((rTN * pointPerMC + rTLScore).toFixed(2));
  });

  return autoSyncQuestionCodes(workingItems, subject, grade);
}

/**
 * Kiểm tra và chuẩn hóa Ma trận từ AI trả về:
 * - Nếu chủ đề nào người dùng để trống đơn vị kiến thức mà AI chỉ trả về 1 dòng chung chung, tự động tách thành các đơn vị kiến thức chuẩn GDPT 2018.
 * - Nếu người dùng có nhập Yêu cầu cần đạt (learningObjectives) cho chủ đề/đơn vị kiến thức thì áp dụng vào Ma trận & Bản đặc tả.
 * - Nếu tổng số câu TN, số câu TL, tổng điểm chủ đề từ AI bị lệch, hoặc có mức độ nhận thức bị 0 câu hỏi, tự động chuẩn hóa lại khớp 100%.
 * - Đảm bảo Yêu cầu cần đạt 4 mức độ chi tiết và mã câu hỏi C1..Cn khớp tuyệt đối với Ma trận.
 */
export function normalizeAndSyncTraditionalMatrix(
  items: TraditionalMatrixItem[],
  config: TraditionalScoreConfig,
  subject: string = '',
  grade: string = ''
): TraditionalMatrixItem[] {
  const pointPerMC = Number(config.pointPerMC) || 0.25;
  const targetTN = Math.max(0, Math.round((Number(config.multipleChoiceScore) || 7.0) / pointPerMC));
  const targetTL = (Number(config.essayScore) || 0) > 0 ? Math.max(1, Number(config.essayCount) || 3) : 0;

  if (!items || items.length === 0) {
    return rebalanceMatrixToScoreConfig([], config, subject, grade);
  }

  // 1. Kiểm tra nếu người dùng không nhập đơn vị kiến thức mà AI chỉ sinh 1 dòng trùng tên chủ đề -> mở rộng đơn vị kiến thức
  let expandedItems: TraditionalMatrixItem[] = [];
  if (config.configuredTopics && config.configuredTopics.length > 0) {
    config.configuredTopics.forEach((ct, tIdx) => {
      const topicIndex = tIdx + 1;
      const topicName = (ct.topicName || `Chủ đề ${topicIndex}`).trim();
      const topicCustomObj = (ct.learningObjectives || '').trim();
      const userUnits = [
        ...(Array.isArray(ct.units) ? ct.units.map((u) => (u.unitName || '').trim()) : []),
        ...(ct.unitName ? ct.unitName.split('\n').map((s) => s.trim()) : []),
      ].filter(Boolean);

      const topicItems = items.filter(
        (it) =>
          String(it.topicIndex) === String(topicIndex) ||
          (it.topicName && it.topicName.trim().toLowerCase() === topicName.toLowerCase())
      );

      if (
        userUnits.length === 0 &&
        topicItems.length === 1 &&
        (topicItems[0].unitName.trim().toLowerCase() === topicName.toLowerCase() ||
          topicItems[0].unitName.toLowerCase().startsWith('nội dung cơ bản'))
      ) {
        const inferred = inferKnowledgeUnitsForTopic(topicName, subject, grade);
        const orig = topicItems[0];
        inferred.forEach((uName, uIdx) => {
          const isUserProvided = Boolean(topicCustomObj);
          expandedItems.push({
            ...orig,
            id: `item_${topicIndex}_${uIdx + 1}_${Date.now()}_${uIdx}`,
            subSubject: ct.subSubject || orig.subSubject,
            topicIndex,
            topicName,
            unitCode: `${topicIndex}.${uIdx + 1}`,
            unitName: uName,
            recognition: uIdx === 0 ? orig.recognition : { tn: 0, tl: 0 },
            comprehension: uIdx === 0 ? orig.comprehension : { tn: 0, tl: 0 },
            application: uIdx === 0 ? orig.application : { tn: 0, tl: 0 },
            advanced: uIdx === 0 ? orig.advanced : { tn: 0, tl: 0 },
            rowScore: uIdx === 0 ? orig.rowScore : 0,
            customObjectivesRaw: topicCustomObj || undefined,
            userProvidedObjectives: isUserProvided || undefined,
            learningObjectives: ensureTraditionalLearningObjectives(
              {
                unitName: uName,
                topicName,
                customObjectivesRaw: topicCustomObj || undefined,
                userProvidedObjectives: isUserProvided || undefined,
              },
              subject,
              grade
            ),
          });
        });
      } else if (topicItems.length > 0) {
        topicItems.forEach((it, uIdx) => {
          const unitCustomObj =
            (ct.units?.[uIdx]?.learningObjectives || topicCustomObj || it.customObjectivesRaw || '').trim();
          const hasExplicitCustom = Boolean(unitCustomObj) || Boolean(it.userProvidedObjectives);
          expandedItems.push({
            ...it,
            id: it.id || `item_${topicIndex}_${uIdx + 1}_${Date.now()}`,
            subSubject: ct.subSubject || it.subSubject,
            topicIndex,
            topicName: it.topicName || topicName,
            unitCode: it.unitCode || `${topicIndex}.${uIdx + 1}`,
            customObjectivesRaw: unitCustomObj || undefined,
            userProvidedObjectives: hasExplicitCustom || undefined,
            learningObjectives: ensureTraditionalLearningObjectives(
              {
                ...it,
                topicName: it.topicName || topicName,
                customObjectivesRaw: unitCustomObj || undefined,
                userProvidedObjectives: hasExplicitCustom || undefined,
                // Khi người dùng đã tự nhập YCCĐ, bỏ qua mọi phần thêm bớt AI sinh ra
                learningObjectives: unitCustomObj ? undefined : it.learningObjectives,
              },
              subject,
              grade
            ),
          });
        });
      } else {
        const unitsToCreate =
          userUnits.length > 0 ? userUnits : inferKnowledgeUnitsForTopic(topicName, subject, grade);
        unitsToCreate.forEach((uName, uIdx) => {
          const unitCustomObj = (ct.units?.[uIdx]?.learningObjectives || topicCustomObj || '').trim();
          const isUserProvided = Boolean(unitCustomObj);
          expandedItems.push({
            id: `item_${topicIndex}_${uIdx + 1}_${Date.now()}_${uIdx}`,
            subSubject: ct.subSubject,
            topicIndex,
            topicName,
            unitCode: `${topicIndex}.${uIdx + 1}`,
            unitName: uName,
            recognition: { tn: 0, tl: 0 },
            comprehension: { tn: 0, tl: 0 },
            application: { tn: 0, tl: 0 },
            advanced: { tn: 0, tl: 0 },
            rowScore: 0,
            customObjectivesRaw: unitCustomObj || undefined,
            userProvidedObjectives: isUserProvided || undefined,
            learningObjectives: ensureTraditionalLearningObjectives(
              {
                unitName: uName,
                topicName,
                customObjectivesRaw: unitCustomObj || undefined,
                userProvidedObjectives: isUserProvided || undefined,
              },
              subject,
              grade
            ),
          });
        });
      }
    });
  } else {
    expandedItems = items.map((it, idx) => ({
      ...it,
      id: it.id || `item_${idx + 1}_${Date.now()}`,
      learningObjectives: ensureTraditionalLearningObjectives(it, subject, grade),
    }));
  }

  // 2. Đảm bảo rowScore mỗi dòng nhất quán với số câu TN và TL trước khi kiểm tra lệch điểm chủ đề
  const defaultEssayPt =
    targetTL > 0
      ? Math.max(0.25, Math.round(((Number(config.essayScore) || 3.0) / targetTL) * 4) / 4)
      : 1.0;

  expandedItems.forEach((it) => {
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
    if (rTL === 0) {
      it.rowScore = Number((rTN * pointPerMC).toFixed(2));
    } else if (!it.rowScore || it.rowScore <= rTN * pointPerMC) {
      it.rowScore = Number((rTN * pointPerMC + rTL * defaultEssayPt).toFixed(2));
    }
  });

  // 3. Kiểm tra tổng số câu TN, TL, điểm từng chủ đề (tuyệt đối không để lệch điểm chủ đề!) và mức độ nhận thức
  const totals = calculateTraditionalTotals(expandedItems, pointPerMC, 1.0, config.totalScore);
  const discrepancy = checkConfigDiscrepancy(expandedItems, config);
  const hasZeroCountRowsAll = expandedItems.some((it) => {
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
    return rTN === 0 && rTL === 0;
  });

  // Kiểm tra xem có mức độ nhận thức nào (có tỉ lệ > 0%) bị 0 câu hỏi không
  const hasMissingCognitiveLevel =
    ((config.ratioRecognition ?? 40) > 0 && totals.recTN + totals.recTL === 0) ||
    ((config.ratioComprehension ?? 30) > 0 && totals.compTN + totals.compTL === 0) ||
    ((config.ratioApplication ?? 20) > 0 && totals.appTN + totals.appTL === 0) ||
    ((config.ratioAdvancedApplication ?? 10) > 0 && totals.advTN + totals.advTL === 0);

  if (
    totals.totalTN !== targetTN ||
    totals.totalTL !== targetTL ||
    discrepancy.hasDiscrepancy ||
    discrepancy.topicDiffs.length > 0 ||
    hasZeroCountRowsAll ||
    hasMissingCognitiveLevel
  ) {
    return rebalanceMatrixToScoreConfig(expandedItems, config, subject, grade);
  }

  return autoSyncQuestionCodes(expandedItems, subject, grade);
}

export interface QuestionSpecBlueprintItem {
  questionNumber: number;
  questionCode: string;
  questionType: 'TN' | 'TL';
  topicIndex: number | string;
  topicName: string;
  unitCode: string;
  unitName: string;
  levelKey: 'recognition' | 'comprehension' | 'application' | 'advanced';
  levelLabel: 'Nhận biết' | 'Thông hiểu' | 'Vận dụng' | 'Vận dụng cao';
  points: number;
  requiredObjective: string;
}

/**
 * Xây dựng Bản thiết kế chi tiết từng câu hỏi (1-đối-1) từ Bản đặc tả (items)
 * để đảm bảo Đề thi tạo ra có số câu, mã câu (C1..Cn), số điểm và nội dung đúng 100% với Bản đặc tả.
 */
export function buildQuestionBlueprintFromSpec(
  items: TraditionalMatrixItem[],
  scoreConfig: TraditionalScoreConfig,
  subject: string = '',
  grade: string = ''
): {
  mcBlueprint: QuestionSpecBlueprintItem[];
  essayBlueprint: QuestionSpecBlueprintItem[];
  syncedItems: TraditionalMatrixItem[];
} {
  const pointPerMC = Number(scoreConfig?.pointPerMC) || 0.25;
  const targetEssayScore = Number(scoreConfig?.essayScore) || 3.0;

  let totalTN = 0;
  let totalTL = 0;
  items.forEach((it) => {
    totalTN +=
      (it.recognition?.tn || 0) +
      (it.comprehension?.tn || 0) +
      (it.application?.tn || 0) +
      (it.advanced?.tn || 0);
    totalTL +=
      (it.recognition?.tl || 0) +
      (it.comprehension?.tl || 0) +
      (it.application?.tl || 0) +
      (it.advanced?.tl || 0);
  });

  let currentMCIndex = 1;
  let currentEssayIndex = totalTN + 1;

  const mcBlueprint: QuestionSpecBlueprintItem[] = [];
  const essayBlueprint: QuestionSpecBlueprintItem[] = [];

  const levelConfigs: Array<{
    key: 'recognition' | 'comprehension' | 'application' | 'advanced';
    label: 'Nhận biết' | 'Thông hiểu' | 'Vận dụng' | 'Vận dụng cao';
  }> = [
    { key: 'recognition', label: 'Nhận biết' },
    { key: 'comprehension', label: 'Thông hiểu' },
    { key: 'application', label: 'Vận dụng' },
    { key: 'advanced', label: 'Vận dụng cao' },
  ];

  const defaultEssayPt =
    totalTL > 0 ? Math.max(0.25, Math.round((targetEssayScore / totalTL) * 4) / 4) : 1.0;

  items.forEach((it) => {
    const fullObj = ensureTraditionalLearningObjectives(it, subject, grade);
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

    const rowTNScore = rowTN * pointPerMC;
    const rawRowTLScore =
      it.rowScore !== undefined && it.rowScore > rowTNScore
        ? Number((it.rowScore - rowTNScore).toFixed(2))
        : rowTL * defaultEssayPt;

    // Ưu tiên lấy đúng điểm từng mức độ từ it.essayScores (do bộ giải khóa điểm chủ đề sinh ra)
    const lvlEssayPtsMap: Record<'recognition' | 'comprehension' | 'application' | 'advanced', number[]> = {
      recognition: [],
      comprehension: [],
      application: [],
      advanced: [],
    };
    const explicitEssaySum =
      (it.recognition?.tl ? Number(it.essayScores?.recognition || 0) : 0) +
      (it.comprehension?.tl ? Number(it.essayScores?.comprehension || 0) : 0) +
      (it.application?.tl ? Number(it.essayScores?.application || 0) : 0) +
      (it.advanced?.tl ? Number(it.essayScores?.advanced || 0) : 0);

    if (rowTL > 0 && it.essayScores && Math.abs(explicitEssaySum - rawRowTLScore) < 0.05 && explicitEssaySum > 0) {
      for (const lvl of levelConfigs) {
        const cnt = it[lvl.key]?.tl || 0;
        if (cnt > 0) {
          const lvlTotal = Number(it.essayScores[lvl.key] || 0) || Number(((rawRowTLScore / rowTL) * cnt).toFixed(2));
          const perQ = Number((lvlTotal / cnt).toFixed(2));
          let acc = 0;
          for (let q = 0; q < cnt - 1; q++) {
            lvlEssayPtsMap[lvl.key].push(perQ);
            acc += perQ;
          }
          lvlEssayPtsMap[lvl.key].push(Math.max(0.25, Number((lvlTotal - acc).toFixed(2))));
        }
      }
    } else if (rowTL > 0) {
      // Chia điểm tự luận của dòng này cho số câu TL trên dòng (bội số của 0.25 nếu chia hết)
      const rowEssayPtsList: number[] = [];
      const basePt = Math.max(0.25, Math.floor((rawRowTLScore / rowTL) * 4) / 4);
      let sumRowTL = 0;
      for (let i = 0; i < rowTL; i++) {
        rowEssayPtsList.push(basePt);
        sumRowTL += basePt;
      }
      let remQ = Math.round((rawRowTLScore - sumRowTL) * 4);
      let idx = 0;
      while (remQ > 0) {
        rowEssayPtsList[idx % rowTL] = Number((rowEssayPtsList[idx % rowTL] + 0.25).toFixed(2));
        remQ--;
        idx++;
      }
      let cursor = 0;
      for (const lvl of levelConfigs) {
        const cnt = it[lvl.key]?.tl || 0;
        for (let q = 0; q < cnt; q++) {
          lvlEssayPtsMap[lvl.key].push(rowEssayPtsList[cursor++] || defaultEssayPt);
        }
      }
    }

    for (const lvl of levelConfigs) {
      const tnCount = it[lvl.key]?.tn || 0;
      const tlCount = it[lvl.key]?.tl || 0;
      const objText = fullObj[lvl.key] || '';

      for (let i = 0; i < tnCount; i++) {
        const qNum = currentMCIndex++;
        mcBlueprint.push({
          questionNumber: qNum,
          questionCode: `C${qNum}`,
          questionType: 'TN',
          topicIndex: it.topicIndex,
          topicName: it.topicName,
          unitCode: it.unitCode || `${it.topicIndex}.1`,
          unitName: it.unitName,
          levelKey: lvl.key,
          levelLabel: lvl.label,
          points: pointPerMC,
          requiredObjective: objText,
        });
      }

      for (let i = 0; i < tlCount; i++) {
        const qNum = currentEssayIndex++;
        const pts = lvlEssayPtsMap[lvl.key][i] ?? defaultEssayPt;
        essayBlueprint.push({
          questionNumber: qNum,
          questionCode: `C${qNum}`,
          questionType: 'TL',
          topicIndex: it.topicIndex,
          topicName: it.topicName,
          unitCode: it.unitCode || `${it.topicIndex}.1`,
          unitName: it.unitName,
          levelKey: lvl.key,
          levelLabel: lvl.label,
          points: pts,
          requiredObjective: objText,
        });
      }
    }
  });

  // Đảm bảo tổng điểm trong essayBlueprint bằng đúng targetEssayScore
  if (essayBlueprint.length > 0 && targetEssayScore > 0) {
    const sumEssay = essayBlueprint.reduce((s, b) => s + b.points, 0);
    let diffQuarters = Math.round((targetEssayScore - sumEssay) * 4);
    let idx = essayBlueprint.length - 1;
    while (diffQuarters > 0) {
      essayBlueprint[idx % essayBlueprint.length].points = Number(
        (essayBlueprint[idx % essayBlueprint.length].points + 0.25).toFixed(2)
      );
      diffQuarters--;
      idx = (idx - 1 + essayBlueprint.length) % essayBlueprint.length;
    }
    while (diffQuarters < 0) {
      const target = essayBlueprint[idx % essayBlueprint.length];
      if (target.points > 0.25) {
        target.points = Number((target.points - 0.25).toFixed(2));
        diffQuarters++;
      }
      idx = (idx - 1 + essayBlueprint.length) % essayBlueprint.length;
      if (idx === 0 && diffQuarters < 0) break;
    }
  }

  const syncedItems = autoSyncQuestionCodes(items, subject, grade);
  return { mcBlueprint, essayBlueprint, syncedItems };
}

/**
 * Hậu xử lý Đề thi (examPaper) để cam kết 100%:
 * - Số lượng câu TN = đúng số câu TN trong Bản đặc tả (mcBlueprint.length)
 * - Số lượng câu TL = đúng số câu TL trong Bản đặc tả (essayBlueprint.length)
 * - Mã câu hỏi (questionNumber), Đơn vị kiến thức (unitCode), Mức độ (level), Điểm số (points)
 *   của từng câu hỏi khớp tuyệt đối 1-đối-1 với Bản đặc tả!
 */
export function enforceExamPaperMatchesBlueprint(
  examPaper: Partial<TraditionalExamPaper> | undefined,
  items: TraditionalMatrixItem[],
  scoreConfig: TraditionalScoreConfig,
  titleInfo?: Partial<TraditionalExamTitleInfo>
): TraditionalExamPaper {
  const subject = titleInfo?.subject || 'Khoa học tự nhiên';
  const grade = titleInfo?.grade || '7';
  const { mcBlueprint, essayBlueprint } = buildQuestionBlueprintFromSpec(
    items,
    scoreConfig,
    subject,
    grade
  );
  const totals = calculateTraditionalTotals(items, scoreConfig.pointPerMC, 1.0);

  const rawMCList = Array.isArray(examPaper?.multipleChoiceQuestions)
    ? examPaper!.multipleChoiceQuestions
    : [];
  const rawEssayList = Array.isArray(examPaper?.essayQuestions)
    ? examPaper!.essayQuestions
    : [];

  // 1. Chuẩn hóa danh sách câu hỏi Trắc nghiệm khớp 1-đối-1 với mcBlueprint
  const finalMCQuestions = mcBlueprint.map((bp, idx) => {
    const found =
      rawMCList.find((q) => Number(q.questionNumber) === bp.questionNumber) ||
      rawMCList[idx];

    const cleanObjectiveLine =
      bp.requiredObjective
        .split('\n')
        .map((l) => l.replace(/^[-•+*]\s*/, '').trim())
        .filter(Boolean)[0] || bp.unitName;

    if (found && found.questionText && found.questionText.trim().length > 0) {
      return {
        ...found,
        questionNumber: bp.questionNumber,
        unitCode: `${bp.unitCode} - ${bp.unitName}`,
        level: bp.levelLabel,
        correctAnswer: (['A', 'B', 'C', 'D'].includes(found.correctAnswer)
          ? found.correctAnswer
          : 'A') as 'A' | 'B' | 'C' | 'D',
      };
    }

      return {
        questionNumber: bp.questionNumber,
        questionText: `[${bp.unitName} - ${bp.levelLabel}] Nội dung nào sau đây là đúng khi tìm hiểu về "${bp.unitName}" (thuộc chủ đề ${bp.topicName})?`,
        optionA: cleanObjectiveLine,
        optionB: `Một phát biểu chưa chính xác về bản chất của ${bp.unitName}.`,
        optionC: `Một nhận định không phù hợp với quy luật trong ${bp.unitName}.`,
        optionD: `Một kết luận trái ngược với tính chất của ${bp.unitName}.`,
        correctAnswer: 'A' as const,
        explanation: `Theo yêu cầu cần đạt mức ${bp.levelLabel} của bài "${bp.unitName}": ${cleanObjectiveLine}`,
        level: bp.levelLabel,
        unitCode: `${bp.unitCode} - ${bp.unitName}`,
      };
    });

  // Phân phối ngẫu nhiên và cân bằng đáp án đúng cho các phương án A, B, C, D (không tập trung vào phương án nào)
  const balancedMCQuestions = randomizeAndBalanceMCOptions(finalMCQuestions);

  // 2. Chuẩn hóa danh sách câu hỏi Tự luận khớp 1-đối-1 với essayBlueprint (cả số câu, mã câu, điểm số, barem)
  const finalEssayQuestions = essayBlueprint.map((bp, idx) => {
    const found =
      rawEssayList.find((q) => Number(q.questionNumber) === bp.questionNumber) ||
      rawEssayList[idx];

    const targetPoints = bp.points;
    const cleanObjectives = bp.requiredObjective
      .split('\n')
      .map((l) => l.replace(/^[-•+*]\s*/, '').trim())
      .filter(Boolean);

    if (found && found.questionText && found.questionText.trim().length > 0) {
      let guideSteps = Array.isArray(found.guideSteps) && found.guideSteps.length > 0
        ? found.guideSteps.map((st) => ({
            stepText: st.stepText || '',
            points: Math.max(0.25, Math.round((Number(st.points) || 0.25) * 4) / 4),
          }))
        : [
            {
              stepText: found.detailedSolution || `Trình bày đầy đủ lời giải về ${bp.unitName}.`,
              points: targetPoints,
            },
          ];

      // Cân bằng tổng điểm guideSteps bằng đúng targetPoints của câu hỏi trong Bản đặc tả
      const currentStepSum = guideSteps.reduce((s, st) => s + st.points, 0);
      const stepDiff = Number((targetPoints - currentStepSum).toFixed(2));
      if (Math.abs(stepDiff) >= 0.05 && guideSteps.length > 0) {
        const lastIdx = guideSteps.length - 1;
        if (guideSteps[lastIdx].points + stepDiff >= 0.25) {
          guideSteps[lastIdx].points = Number(
            (guideSteps[lastIdx].points + stepDiff).toFixed(2)
          );
        } else {
          // Phân bổ lại đều theo bội số 0.25
          const stepCount = Math.min(guideSteps.length, Math.max(1, Math.round(targetPoints / 0.25)));
          guideSteps = guideSteps.slice(0, stepCount);
          const baseStepPt = Math.max(0.25, Math.floor((targetPoints / stepCount) * 4) / 4);
          let sumS = 0;
          guideSteps.forEach((st) => {
            st.points = baseStepPt;
            sumS += baseStepPt;
          });
          let remS = Math.round((targetPoints - sumS) * 4);
          let sCursor = 0;
          while (remS > 0 && guideSteps.length > 0) {
            guideSteps[sCursor % guideSteps.length].points = Number(
              (guideSteps[sCursor % guideSteps.length].points + 0.25).toFixed(2)
            );
            remS--;
            sCursor++;
          }
        }
      }

      return {
        ...found,
        questionNumber: bp.questionNumber,
        points: targetPoints,
        level: bp.levelLabel,
        unitCode: `${bp.unitCode} - ${bp.unitName}`,
        guideSteps,
      };
    }

    const halfPt = Math.max(0.25, Math.round((targetPoints / 2) * 4) / 4);
    const remPt = Math.max(0.25, Number((targetPoints - halfPt).toFixed(2)));
    return {
      questionNumber: bp.questionNumber,
      points: targetPoints,
      questionText: `Vận dụng kiến thức về "${bp.unitName}" (Chủ đề: ${bp.topicName}), em hãy phân tích và giải quyết yêu cầu sau: ${cleanObjectives.join('; ') || bp.unitName}.`,
      level: bp.levelLabel,
      unitCode: `${bp.unitCode} - ${bp.unitName}`,
      detailedSolution: cleanObjectives.join('\n'),
      guideSteps:
        targetPoints >= 0.5
          ? [
              {
                stepText: `Nêu đúng cơ sở lí thuyết, khái niệm hoặc công thức trọng tâm về ${bp.unitName}: ${cleanObjectives[0] || bp.unitName}.`,
                points: halfPt,
              },
              {
                stepText: `Phân tích, giải thích và trình bày kết quả/lời giải hoàn chỉnh theo yêu cầu đề bài: ${cleanObjectives.slice(1).join('; ') || bp.unitName}.`,
                points: remPt,
              },
            ]
          : [
              {
                stepText: `Trình bày đầy đủ, chính xác lời giải về ${bp.unitName}: ${cleanObjectives.join('; ')}.`,
                points: targetPoints,
              },
            ],
    };
  });

  return {
    title: examPaper?.title || titleInfo?.examTitle || 'ĐỀ KIỂM TRA ĐỊNH KÌ',
    departmentHeader:
      examPaper?.departmentHeader || titleInfo?.departmentName || 'UBND PHƯỜNG BÁCH QUANG',
    schoolHeader:
      examPaper?.schoolHeader || titleInfo?.schoolName || 'TRƯỜNG TH&THCS BÁCH QUANG',
    subjectTitle:
      examPaper?.subjectTitle || `${subject.toUpperCase()} – LỚP ${grade}`,
    academicYear:
      examPaper?.academicYear || titleInfo?.academicYear || '2026 - 2027',
    durationMinutes:
      examPaper?.durationMinutes || titleInfo?.durationMinutes || 90,
    examCode: examPaper?.examCode || '101',
    multipleChoicePartTitle: `I. PHẦN TRẮC NGHIỆM (${totals.mcScore.toLocaleString('vi-VN')} điểm, gồm ${totals.totalTN} câu, mỗi câu ${(scoreConfig.pointPerMC || 0.25).toLocaleString('vi-VN')} điểm)`,
    multipleChoiceQuestions: balancedMCQuestions,
    essayPartTitle: `II. PHẦN TỰ LUẬN (${totals.essayScore.toLocaleString('vi-VN')} điểm, gồm ${totals.totalTL} câu)`,
    essayQuestions: finalEssayQuestions,
  };
}


