import { CalculatedTotals, FullExamPlan, MatrixUnitItem, ScoreConfig, LevelDistribution } from '../types';

/**
 * Làm tròn mảng tỉ lệ % theo phương pháp Phần dư lớn nhất (Largest Remainder / Hamilton)
 * sao cho tổng các % làm tròn khớp chính xác tổng % thực tế (mặc định 100% khi tổng điểm = mẫu số).
 */
export function roundPercentagesToTarget(
  scores: number[],
  denominator: number,
  targetSumOverride?: number
): number[] {
  if (!scores.length || denominator <= 0) {
    return scores.map(() => 0);
  }
  const actualSum = scores.reduce((acc, s) => acc + Math.max(0, Number(s) || 0), 0);
  const targetSum =
    targetSumOverride !== undefined
      ? targetSumOverride
      : Math.round((actualSum / denominator) * 100);

  const rawPercents = scores.map((s) => (Math.max(0, Number(s) || 0) / denominator) * 100);
  const floors = rawPercents.map((p) => Math.floor(p));
  const floorSum = floors.reduce((a, b) => a + b, 0);
  const delta = targetSum - floorSum;

  if (delta > 0) {
    const order = rawPercents
      .map((p, idx) => ({ idx, rem: p - floors[idx], score: scores[idx] }))
      .sort((a, b) => (Math.abs(b.rem - a.rem) > 1e-9 ? b.rem - a.rem : b.score - a.score));
    for (let i = 0; i < delta && i < order.length; i++) {
      floors[order[i].idx] += 1;
    }
  } else if (delta < 0) {
    const order = rawPercents
      .map((p, idx) => ({ idx, rem: p - floors[idx], score: scores[idx] }))
      .sort((a, b) => (Math.abs(a.rem - b.rem) > 1e-9 ? a.rem - b.rem : a.score - b.score));
    let remToSubtract = -delta;
    for (let i = 0; i < order.length && remToSubtract > 0; i++) {
      if (floors[order[i].idx] > 0) {
        floors[order[i].idx] -= 1;
        remToSubtract -= 1;
      }
    }
  }

  return floors;
}

export function distributeQuestionsForUnits(
  units: Array<{
    id: string;
    subSubject?: string;
    topicName: string;
    unitName: string;
    allocatedScore?: number;
    learningObjectives?: any;
    multipleChoice?: LevelDistribution;
    trueFalse?: LevelDistribution;
    shortAnswer?: LevelDistribution;
    essay?: LevelDistribution;
  }>,
  scoreSettings: ScoreConfig,
  variantIndex: number = 0
): MatrixUnitItem[] {
  if (!units || units.length === 0) return [];

  // Nếu bật chế độ Phân môn (enableSubSubjects), phân bổ độc lập theo cấu hình từng phân môn để khóa cứng điểm & số câu của từng phân môn
  if (
    scoreSettings.enableSubSubjects &&
    scoreSettings.subSubjects &&
    scoreSettings.subSubjects.length > 0
  ) {
    const validSubs = scoreSettings.subSubjects.filter((s) => (s.name || '').trim().length > 0);
    if (validSubs.length > 0) {
      const subNamesLower = validSubs.map((s) => s.name.trim().toLowerCase());
      const combined: MatrixUnitItem[] = [];

      validSubs.forEach((sub, sIdx) => {
        const subName = sub.name.trim();
        const subNameLower = subName.toLowerCase();
        const subUnits = units.filter((u) => {
          const uSub = (u.subSubject || '').trim().toLowerCase();
          if (uSub === subNameLower) return true;
          if (sIdx === 0 && (!uSub || !subNamesLower.includes(uSub))) return true;
          return false;
        });

        if (subUnits.length === 0) return;

        const ptMC = scoreSettings.pointPerMC && scoreSettings.pointPerMC > 0 ? scoreSettings.pointPerMC : 0.25;
        const subTotalScore = Number(sub.totalScore) || 0;
        const subMCScore = Number(sub.multipleChoiceScore ?? 0);
        const subTFScore = Number(sub.trueFalseScore ?? 0);
        const subSAScore = Number(sub.shortAnswerScore ?? 0);
        const subESScore = Number(
          sub.essayScore ??
            Math.max(0, Number((subTotalScore - subMCScore - subTFScore - subSAScore).toFixed(2)))
        );
        const subESCount =
          subESScore > 0
            ? Math.max(
                1,
                Number(sub.essayCount) ||
                  Math.round(subESScore / (scoreSettings.pointPerEssay || 1.0))
              )
            : 0;
        const subPointPerEssay =
          subESCount > 0 ? Number((subESScore / subESCount).toFixed(2)) : scoreSettings.pointPerEssay || 1.0;

        const scopedScoreSettings: ScoreConfig = {
          ...scoreSettings,
          totalScore: subTotalScore,
          multipleChoiceScore: subMCScore,
          trueFalseScore: subTFScore,
          shortAnswerScore: subSAScore,
          essayScore: subESScore,
          pointPerMC: ptMC,
          pointPerEssay: subPointPerEssay,
          enableSubSubjects: false,
          subSubjects: undefined,
        };

        // Bảo toàn tuyệt đối điểm số từng chủ đề/đơn vị (allocatedScore) mà giáo viên đã nhập
        const normalizedSubUnits = subUnits.map((u) => ({
          ...u,
          subSubject: subName,
          allocatedScore: u.allocatedScore,
        }));

        const distributedSub = distributeQuestionsForUnits(
          normalizedSubUnits,
          scopedScoreSettings,
          variantIndex
        );
        distributedSub.forEach((item) => {
          combined.push({
            ...item,
            subSubject: subName,
          });
        });
      });

      if (combined.length > 0) {
        return combined;
      }
    }
  }

  const totalScore = scoreSettings.totalScore || 10.0;
  const numUnits = units.length;

  // Normalized weights based on allocated scores
  const sumAllocated = units.reduce((acc, u) => acc + (u.allocatedScore || 0), 0);
  const weights = units.map((u) => {
    if (sumAllocated > 0) {
      return (u.allocatedScore || 0) / sumAllocated;
    }
    return 1 / numUnits;
  });

  // Lấy số điểm cho mỗi câu theo cấu hình người dùng
  const pointPerMC = scoreSettings.pointPerMC && scoreSettings.pointPerMC > 0 ? scoreSettings.pointPerMC : 0.25;
  const pointPerTF = scoreSettings.pointPerTF && scoreSettings.pointPerTF > 0 ? scoreSettings.pointPerTF : 1.0;
  const pointPerSA = scoreSettings.pointPerSA && scoreSettings.pointPerSA > 0 ? scoreSettings.pointPerSA : 0.5;
  const pointPerEssay = scoreSettings.pointPerEssay && scoreSettings.pointPerEssay > 0 ? scoreSettings.pointPerEssay : 1.0;

  // DỰA VÀO SỐ ĐIỂM MỖI CÂU VÀ TỔNG ĐIỂM CỦA MỖI PHẦN ĐỂ CHIA SỐ CÂU SỐ Ý CHÍNH XÁC:
  const totalMC = scoreSettings.multipleChoiceScore > 0 ? Math.round(scoreSettings.multipleChoiceScore / pointPerMC) : 0;
  const totalTFCau = scoreSettings.trueFalseScore > 0 ? Math.max(1, Math.round(scoreSettings.trueFalseScore / pointPerTF)) : 0;
  const totalSA = scoreSettings.shortAnswerScore > 0 ? Math.max(1, Math.round(scoreSettings.shortAnswerScore / pointPerSA)) : 0;
  const totalES = scoreSettings.essayScore > 0 ? Math.max(1, Math.round(scoreSettings.essayScore / pointPerEssay)) : 0;

  // Cognitive ratios
  const ratioRec = (scoreSettings.ratioRecognition ?? 40) / 100;
  const ratioComp = (scoreSettings.ratioComprehension ?? 30) / 100;
  const ratioApp = (scoreSettings.ratioApplication ?? 30) / 100;

  // Helper to distribute N integers across buckets with given weights and optional variant seed
  const distributeCount = (total: number, ws: number[], seedOffset = 0): number[] => {
    if (total <= 0) return ws.map(() => 0);
    const raw = ws.map((w) => w * total);
    const floored = raw.map(Math.floor);
    let remainder = total - floored.reduce((a, b) => a + b, 0);

    // Distribute remainder by highest fractional parts, with deterministic tie-breaking based on seedOffset
    const diffs = raw.map((r, i) => ({ index: i, diff: r - floored[i] }));
    diffs.sort((a, b) => {
      const delta = b.diff - a.diff;
      if (Math.abs(delta) < 0.001) {
        return ((b.index + seedOffset) % numUnits) - ((a.index + seedOffset) % numUnits);
      }
      return delta;
    });

    for (let i = 0; i < remainder && i < diffs.length; i++) {
      const targetIdx = (i + seedOffset) % diffs.length;
      floored[diffs[targetIdx].index]++;
    }
    return floored;
  };

  const mcPerUnit = distributeCount(totalMC, weights, variantIndex * 3);
  const tfCauPerUnit = distributeCount(totalTFCau, weights, variantIndex * 2 + 1);
  const saPerUnit = distributeCount(totalSA, weights, variantIndex + 2);
  const esPerUnit = distributeCount(totalES, weights, variantIndex * 4 + 3);

  // Distribute cognitive levels for general questions
  const splitCognitive = (count: number, unitIdx: number, isEssay = false): LevelDistribution => {
    if (count <= 0) return { recognition: 0, comprehension: 0, application: 0 };
    if (count === 1) {
      if (isEssay) return { recognition: 0, comprehension: 0, application: 1 };
      // For single questions in variant mode, alternate level smoothly if multiple units exist
      if (variantIndex > 0 && unitIdx % 2 === 1) {
        return { recognition: 0, comprehension: 1, application: 0 };
      }
      return { recognition: 1, comprehension: 0, application: 0 };
    }
    if (count === 2) {
      if (variantIndex > 0 && (unitIdx + variantIndex) % 2 === 1) {
        return { recognition: 1, comprehension: 0, application: 1 };
      }
      return { recognition: 1, comprehension: 1, application: 0 };
    }
    if (count === 3) {
      return { recognition: 1, comprehension: 1, application: 1 };
    }

    let rec = Math.round(count * ratioRec);
    let comp = Math.round(count * ratioComp);
    let app = count - rec - comp;
    if (app < 0) {
      if (rec > comp) rec += app;
      else comp += app;
      app = 0;
    }

    return { recognition: rec, comprehension: comp, application: app };
  };

  // QUY TẮC BẮT BUỘC CHO ĐÚNG - SAI:
  // Mỗi câu hỏi Đúng - Sai BẮT BUỘC CÓ ĐÚNG 4 Ý (lệnh hỏi a, b, c, d)
  const splitTrueFalseCognitive = (cauCount: number, unitIdx: number): LevelDistribution => {
    if (cauCount <= 0) return { recognition: 0, comprehension: 0, application: 0 };

    const totalItems = cauCount * 4; // BẮT BUỘC = số câu * 4 ý

    if (cauCount === 1) {
      if (variantIndex > 0 && (unitIdx + variantIndex) % 2 === 1) {
        return { recognition: 2, comprehension: 2, application: 0 };
      }
      let rec = Math.max(1, Math.round(4 * ratioRec));
      let comp = Math.max(1, Math.round(4 * ratioComp));
      let app = 4 - rec - comp;
      if (app < 0) {
        if (rec > comp) rec += app;
        else comp += app;
        app = 0;
      }
      return { recognition: rec, comprehension: comp, application: app };
    }

    let rec = Math.round(totalItems * ratioRec);
    let comp = Math.round(totalItems * ratioComp);
    let app = totalItems - rec - comp;
    if (app < 0) {
      rec += app;
      app = 0;
    }

    return { recognition: rec, comprehension: comp, application: app };
  };

  const resultItems: MatrixUnitItem[] = units.map((u, i) => {
    const mcCount = mcPerUnit[i];
    const tfCauCount = tfCauPerUnit[i];
    const saCount = saPerUnit[i];
    const esCount = esPerUnit[i];
    const esDist = splitCognitive(esCount, i, true);

    // Tính điểm của câu tự luận tương ứng với nội dung này
    const itemEssayScores: { recognition?: number; comprehension?: number; application?: number } = {};
    if (esCount > 0 && scoreSettings.essayScore > 0) {
      const ptMC = scoreSettings.pointPerMC || 0.25;
      const ptTFSub = scoreSettings.pointPerTF ? scoreSettings.pointPerTF / 4 : 0.25;
      const ptSA = scoreSettings.pointPerSA || 0.5;
      const otherPts = mcCount * ptMC + (tfCauCount * 4) * ptTFSub + saCount * ptSA;

      let unitEssayTotal = 0;
      if (typeof u.allocatedScore === 'number' && u.allocatedScore > otherPts) {
        unitEssayTotal = Number((u.allocatedScore - otherPts).toFixed(2));
      } else if (totalES > 0) {
        unitEssayTotal = Number(((scoreSettings.essayScore / totalES) * esCount).toFixed(2));
      } else {
        unitEssayTotal = esCount * 1.0;
      }

      const scorePerQuestionInUnit = Number((unitEssayTotal / esCount).toFixed(2));
      if (esDist.recognition > 0) itemEssayScores.recognition = Number((scorePerQuestionInUnit * esDist.recognition).toFixed(2));
      if (esDist.comprehension > 0) itemEssayScores.comprehension = Number((scorePerQuestionInUnit * esDist.comprehension).toFixed(2));
      if (esDist.application > 0) itemEssayScores.application = Number((scorePerQuestionInUnit * esDist.application).toFixed(2));
    }

    return {
      id: u.id || `u_${Date.now()}_${i}`,
      subSubject: u.subSubject,
      topicName: u.topicName,
      unitName: u.unitName,
      allocatedScore: u.allocatedScore,
      learningObjectives: u.learningObjectives || {
        recognition: `- Nhận biết các khái niệm về ${u.unitName}.`,
        comprehension: `- Hiểu và giải thích các tính chất của ${u.unitName}.`,
        application: `- Vận dụng kiến thức ${u.unitName} vào thực tế.`,
      },
      multipleChoice: splitCognitive(mcCount, i, false),
      trueFalse: splitTrueFalseCognitive(tfCauCount, i),
      shortAnswer: splitCognitive(saCount, i, false),
      essay: esDist,
      essayScores: Object.keys(itemEssayScores).length > 0 ? itemEssayScores : undefined,
    };
  });

  // ĐẢM BẢO TẤT CẢ CÁC MỨC ĐỘ NHẬN THỨC CÓ TỈ LỆ > 0 ĐỀU CÓ ÍT NHẤT 1 CÂU HỎI TRONG MA TRẬN (KHÔNG ĐỂ MỨC ĐỘ NÀO TRỐNG 0 CÂU)
  const levelKeys: Array<{ key: 'recognition' | 'comprehension' | 'application'; ratio: number }> = [
    { key: 'recognition', ratio: ratioRec },
    { key: 'comprehension', ratio: ratioComp },
    { key: 'application', ratio: ratioApp },
  ];
  const formatKeys: Array<'multipleChoice' | 'trueFalse' | 'shortAnswer' | 'essay'> = [
    'multipleChoice',
    'trueFalse',
    'shortAnswer',
    'essay',
  ];

  const getLevelTotalCount = (lvl: 'recognition' | 'comprehension' | 'application') =>
    resultItems.reduce(
      (sum, it) =>
        sum +
        (it.multipleChoice?.[lvl] || 0) +
        (it.trueFalse?.[lvl] || 0) +
        (it.shortAnswer?.[lvl] || 0) +
        (it.essay?.[lvl] || 0),
      0
    );

  for (const targetLvl of levelKeys) {
    if (targetLvl.ratio > 0 && getLevelTotalCount(targetLvl.key) === 0 && resultItems.length > 0) {
      // Tìm mức độ có nhiều câu hỏi nhất (> 1) để chuyển 1 câu sang mức độ đang bị 0 câu
      const donorCandidates = levelKeys
        .filter((l) => l.key !== targetLvl.key && getLevelTotalCount(l.key) > 1)
        .sort((a, b) => getLevelTotalCount(b.key) - getLevelTotalCount(a.key));

      if (donorCandidates.length > 0) {
        const donorKey = donorCandidates[0].key;
        let transferred = false;
        for (const fmt of formatKeys) {
          if (transferred) break;
          for (let idx = resultItems.length - 1; idx >= 0; idx--) {
            const cell = resultItems[idx][fmt];
            if (cell && (cell[donorKey] || 0) > 0) {
              cell[donorKey] -= 1;
              cell[targetLvl.key] = (cell[targetLvl.key] || 0) + 1;
              if (fmt === 'essay') {
                const esCount = (cell.recognition || 0) + (cell.comprehension || 0) + (cell.application || 0);
                const totalEsInUnit =
                  (resultItems[idx].essayScores?.recognition || 0) +
                  (resultItems[idx].essayScores?.comprehension || 0) +
                  (resultItems[idx].essayScores?.application || 0);
                const perQ = esCount > 0 && totalEsInUnit > 0 ? Number((totalEsInUnit / esCount).toFixed(2)) : 1.0;
                const newScores: { recognition?: number; comprehension?: number; application?: number } = {};
                if (cell.recognition > 0) newScores.recognition = Number((perQ * cell.recognition).toFixed(2));
                if (cell.comprehension > 0) newScores.comprehension = Number((perQ * cell.comprehension).toFixed(2));
                if (cell.application > 0) newScores.application = Number((perQ * cell.application).toFixed(2));
                resultItems[idx].essayScores = Object.keys(newScores).length > 0 ? newScores : undefined;
              }
              transferred = true;
              break;
            }
          }
        }
      }
    }
  }

  return resultItems;
}

// Kiểm tra 2 ma trận phân bổ câu hỏi có giống hệt nhau không
export function isMatrixDistributionEqual(a: MatrixUnitItem[], b: MatrixUnitItem[]): boolean {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const itemA = a[i];
    const itemB = b[i];
    if (itemA.unitName !== itemB.unitName) return false;

    const formats: Array<'multipleChoice' | 'trueFalse' | 'shortAnswer' | 'essay'> = [
      'multipleChoice',
      'trueFalse',
      'shortAnswer',
      'essay',
    ];
    for (const f of formats) {
      if ((itemA[f]?.recognition || 0) !== (itemB[f]?.recognition || 0)) return false;
      if ((itemA[f]?.comprehension || 0) !== (itemB[f]?.comprehension || 0)) return false;
      if ((itemA[f]?.application || 0) !== (itemB[f]?.application || 0)) return false;
    }
  }
  return true;
}

// Thiết kế phương án ma trận mới: nếu có phương án khác biệt thì trả về, nếu không thì trả về null (đã tối ưu)
export function generateAlternativeMatrix(
  currentItems: MatrixUnitItem[],
  scoreSettings: ScoreConfig,
  currentVariant: number = 0
): { newItems: MatrixUnitItem[] | null; nextVariant: number } {
  if (!currentItems || currentItems.length <= 1) {
    // Chỉ có 1 bài học hoặc rỗng: không thể luân chuyển câu hỏi sang bài khác
    return { newItems: null, nextVariant: currentVariant };
  }

  // Thử đến 8 seed luân chuyển khác nhau để tìm một phương án khác biệt và hợp lệ
  for (let offset = 1; offset <= 8; offset++) {
    const candidateVariant = currentVariant + offset;
    const candidateItems = distributeQuestionsForUnits(currentItems, scoreSettings, candidateVariant);
    if (!isMatrixDistributionEqual(candidateItems, currentItems)) {
      return { newItems: candidateItems, nextVariant: candidateVariant };
    }
  }

  return { newItems: null, nextVariant: currentVariant };
}

// Kiểu kết quả kiểm tra sai lệch (Discrepancy Check) giữa ma trận chỉnh sửa thủ công và Cài đặt ban đầu
export interface MatrixDiscrepancyResult {
  hasDiscrepancy: boolean;
  totalScore: {
    actual: number;
    target: number;
    diff: number;
    isMismatch: boolean;
  };
  cognitiveRatios: {
    recognition: { actual: number; target: number; diff: number; isMismatch: boolean };
    comprehension: { actual: number; target: number; diff: number; isMismatch: boolean };
    application: { actual: number; target: number; diff: number; isMismatch: boolean };
  };
  formatScores: {
    multipleChoice: { actual: number; target: number; diff: number; isMismatch: boolean };
    trueFalse: { actual: number; target: number; diff: number; isMismatch: boolean };
    shortAnswer: { actual: number; target: number; diff: number; isMismatch: boolean };
    essay: { actual: number; target: number; diff: number; isMismatch: boolean };
  };
  suggestions: string[];
  highlightHints: {
    highlightTotalScore: boolean;
    highlightRecognition: boolean;
    highlightComprehension: boolean;
    highlightApplication: boolean;
    highlightMC: boolean;
    highlightTF: boolean;
    highlightSA: boolean;
    highlightES: boolean;
  };
}

// Hàm phân tích toàn diện ma trận để tìm điểm lệch, gợi ý chỉnh sửa và tô đỏ các phần lệch
export function checkMatrixDiscrepancy(plan: FullExamPlan): MatrixDiscrepancyResult {
  const totals = calculateTotals(plan);
  const settings = plan.scoreSettings;

  const targetTotal = Number((settings.totalScore || 10.0).toFixed(2));
  const ptMC = settings.pointPerMC || 0.25;
  const ptTFSub = settings.pointPerTF ? settings.pointPerTF / 4 : 0.25;
  const ptSA = settings.pointPerSA || 0.5;

  const actualMCScore = Number((totals.mcTotal * ptMC).toFixed(2));
  const actualTFScore = Number((totals.tfSubQuestions * ptTFSub).toFixed(2));
  const actualSAScore = Number((totals.saTotal * ptSA).toFixed(2));

  let actualESScore = 0;
  plan.items.forEach((it) => {
    const rec = it.essay?.recognition || 0;
    const comp = it.essay?.comprehension || 0;
    const app = it.essay?.application || 0;
    if (it.essayScores) {
      if (rec > 0) actualESScore += it.essayScores.recognition ?? 1.0;
      if (comp > 0) actualESScore += it.essayScores.comprehension ?? 1.0;
      if (app > 0) actualESScore += it.essayScores.application ?? 1.0;
    } else {
      actualESScore += (rec + comp + app) * (settings.pointPerEssay || 1.0);
    }
  });
  actualESScore = Number(actualESScore.toFixed(2));

  const actualTotalScore = Number((actualMCScore + actualTFScore + actualSAScore + actualESScore).toFixed(2));
  const totalScoreDiff = Number((actualTotalScore - targetTotal).toFixed(2));
  const isTotalMismatch = Math.abs(totalScoreDiff) > 0.05;

  // Tính điểm từng mức độ nhận thức
  const actualRecPts = Number(
    (
      totals.mcRec * ptMC +
      totals.tfRec * ptTFSub +
      totals.saRec * ptSA +
      (totals.pointsByFormatAndLevel.essay.recognition || 0)
    ).toFixed(2)
  );
  const actualCompPts = Number(
    (
      totals.mcComp * ptMC +
      totals.tfComp * ptTFSub +
      totals.saComp * ptSA +
      (totals.pointsByFormatAndLevel.essay.comprehension || 0)
    ).toFixed(2)
  );
  const actualAppPts = Number(
    (
      totals.mcApp * ptMC +
      totals.tfApp * ptTFSub +
      totals.saApp * ptSA +
      (totals.pointsByFormatAndLevel.essay.application || 0)
    ).toFixed(2)
  );

  const baseForRatio = actualTotalScore > 0 ? actualTotalScore : targetTotal;
  const [actualRecRatio, actualCompRatio, actualAppRatio] = roundPercentagesToTarget(
    [actualRecPts, actualCompPts, actualAppPts],
    baseForRatio
  );

  const targetRecRatio = settings.ratioRecognition ?? 40;
  const targetCompRatio = settings.ratioComprehension ?? 30;
  const targetAppRatio = settings.ratioApplication ?? 30;

  const diffRecRatio = actualRecRatio - targetRecRatio;
  const diffCompRatio = actualCompRatio - targetCompRatio;
  const diffAppRatio = actualAppRatio - targetAppRatio;

  const isRecMismatch = Math.abs(diffRecRatio) > 2;
  const isCompMismatch = Math.abs(diffCompRatio) > 2;
  const isAppMismatch = Math.abs(diffAppRatio) > 2;

  // Điểm các dạng câu hỏi
  const targetMC = Number((settings.multipleChoiceScore || 0).toFixed(2));
  const targetTF = Number((settings.trueFalseScore || 0).toFixed(2));
  const targetSA = Number((settings.shortAnswerScore || 0).toFixed(2));
  const targetES = Number((settings.essayScore || 0).toFixed(2));

  const diffMC = Number((actualMCScore - targetMC).toFixed(2));
  const diffTF = Number((actualTFScore - targetTF).toFixed(2));
  const diffSA = Number((actualSAScore - targetSA).toFixed(2));
  const diffES = Number((actualESScore - targetES).toFixed(2));

  const isMCMismatch = Math.abs(diffMC) > 0.05;
  const isTFMismatch = Math.abs(diffTF) > 0.05;
  const isSAMismatch = Math.abs(diffSA) > 0.05;
  const isESMismatch = Math.abs(diffES) > 0.05;

  const hasDiscrepancy =
    isTotalMismatch ||
    isRecMismatch ||
    isCompMismatch ||
    isAppMismatch ||
    isMCMismatch ||
    isTFMismatch ||
    isSAMismatch ||
    isESMismatch;

  const suggestions: string[] = [];

  if (isTotalMismatch) {
    if (totalScoreDiff > 0) {
      suggestions.push(
        `Tổng điểm đang là ${actualTotalScore}đ (thừa +${totalScoreDiff}đ so với mức chuẩn ${targetTotal}đ). Hãy giảm bớt số câu hỏi hoặc giảm điểm câu tự luận.`
      );
    } else {
      suggestions.push(
        `Tổng điểm đang là ${actualTotalScore}đ (thiếu ${totalScoreDiff}đ so với mức chuẩn ${targetTotal}đ). Hãy tăng thêm câu hỏi hoặc tăng điểm tự luận để đạt đúng ${targetTotal}đ.`
      );
    }
  }

  if (isRecMismatch) {
    if (diffRecRatio > 0) {
      suggestions.push(
        `Mức Nhận biết đang chiếm ${actualRecRatio}% (vượt +${diffRecRatio}% so với mục tiêu ${targetRecRatio}%). Gợi ý: Chuyển bớt câu Nhận biết sang Thông hiểu hoặc Vận dụng.`
      );
    } else {
      suggestions.push(
        `Mức Nhận biết đang chiếm ${actualRecRatio}% (thiếu ${diffRecRatio}% so với mục tiêu ${targetRecRatio}%). Gợi ý: Tăng thêm câu hỏi Nhận biết.`
      );
    }
  }

  if (isCompMismatch) {
    if (diffCompRatio > 0) {
      suggestions.push(
        `Mức Thông hiểu đang chiếm ${actualCompRatio}% (vượt +${diffCompRatio}% so với mục tiêu ${targetCompRatio}%).`
      );
    } else {
      suggestions.push(
        `Mức Thông hiểu đang chiếm ${actualCompRatio}% (thiếu ${diffCompRatio}% so với mục tiêu ${targetCompRatio}%).`
      );
    }
  }

  if (isAppMismatch) {
    if (diffAppRatio > 0) {
      suggestions.push(
        `Mức Vận dụng đang chiếm ${actualAppRatio}% (vượt +${diffAppRatio}% so với mục tiêu ${targetAppRatio}%).`
      );
    } else {
      suggestions.push(
        `Mức Vận dụng đang chiếm ${actualAppRatio}% (thiếu ${diffAppRatio}% so với mục tiêu ${targetAppRatio}%).`
      );
    }
  }

  if (isMCMismatch) {
    suggestions.push(
      `Phần TN Nhiều lựa chọn: ${actualMCScore}đ / ${targetMC}đ (${diffMC > 0 ? `thừa +${diffMC}đ` : `thiếu ${diffMC}đ`}).`
    );
  }
  if (isTFMismatch) {
    suggestions.push(
      `Phần Đúng - Sai: ${actualTFScore}đ / ${targetTF}đ (${diffTF > 0 ? `thừa +${diffTF}đ` : `thiếu ${diffTF}đ`}). Mỗi câu Đúng-Sai gồm 4 ý.`
    );
  }
  if (isSAMismatch) {
    suggestions.push(
      `Phần Trả lời ngắn: ${actualSAScore}đ / ${targetSA}đ (${diffSA > 0 ? `thừa +${diffSA}đ` : `thiếu ${diffSA}đ`}).`
    );
  }
  if (isESMismatch) {
    suggestions.push(
      `Phần Tự luận: ${actualESScore}đ / ${targetES}đ (${diffES > 0 ? `thừa +${diffES}đ` : `thiếu ${diffES}đ`}).`
    );
  }

  return {
    hasDiscrepancy,
    totalScore: {
      actual: actualTotalScore,
      target: targetTotal,
      diff: totalScoreDiff,
      isMismatch: isTotalMismatch,
    },
    cognitiveRatios: {
      recognition: { actual: actualRecRatio, target: targetRecRatio, diff: diffRecRatio, isMismatch: isRecMismatch },
      comprehension: { actual: actualCompRatio, target: targetCompRatio, diff: diffCompRatio, isMismatch: isCompMismatch },
      application: { actual: actualAppRatio, target: targetAppRatio, diff: diffAppRatio, isMismatch: isAppMismatch },
    },
    formatScores: {
      multipleChoice: { actual: actualMCScore, target: targetMC, diff: diffMC, isMismatch: isMCMismatch },
      trueFalse: { actual: actualTFScore, target: targetTF, diff: diffTF, isMismatch: isTFMismatch },
      shortAnswer: { actual: actualSAScore, target: targetSA, diff: diffSA, isMismatch: isSAMismatch },
      essay: { actual: actualESScore, target: targetES, diff: diffES, isMismatch: isESMismatch },
    },
    suggestions,
    highlightHints: {
      highlightTotalScore: isTotalMismatch,
      highlightRecognition: isRecMismatch,
      highlightComprehension: isCompMismatch,
      highlightApplication: isAppMismatch,
      highlightMC: isMCMismatch,
      highlightTF: isTFMismatch,
      highlightSA: isSAMismatch,
      highlightES: isESMismatch,
    },
  };
}

export function calculateTotals(plan: FullExamPlan): CalculatedTotals {
  let mcRec = 0;
  let mcComp = 0;
  let mcApp = 0;

  let tfRec = 0;
  let tfComp = 0;
  let tfApp = 0;

  let saRec = 0;
  let saComp = 0;
  let saApp = 0;

  let esRec = 0;
  let esComp = 0;
  let esApp = 0;

  plan.items.forEach((item) => {
    mcRec += item.multipleChoice?.recognition || 0;
    mcComp += item.multipleChoice?.comprehension || 0;
    mcApp += item.multipleChoice?.application || 0;

    tfRec += item.trueFalse?.recognition || 0;
    tfComp += item.trueFalse?.comprehension || 0;
    tfApp += item.trueFalse?.application || 0;

    saRec += item.shortAnswer?.recognition || 0;
    saComp += item.shortAnswer?.comprehension || 0;
    saApp += item.shortAnswer?.application || 0;

    esRec += item.essay?.recognition || 0;
    esComp += item.essay?.comprehension || 0;
    esApp += item.essay?.application || 0;
  });

  const mcTotal = mcRec + mcComp + mcApp;
  const tfSubQuestions = tfRec + tfComp + tfApp; // Tổng số ý Đúng - Sai (lệnh hỏi)
  // Mỗi câu Đúng - Sai bắt buộc gồm 4 ý:
  const tfQuestions = Math.round(tfSubQuestions / 4);
  const tfTotal = tfSubQuestions; // Giữ để tương thích

  const saTotal = saRec + saComp + saApp;
  const esTotal = esRec + esComp + esApp;

  const totalRec = mcRec + tfRec + saRec + esRec;
  const totalComp = mcComp + tfComp + saComp + esComp;
  const totalApp = mcApp + tfApp + saApp + esApp;

  // Tổng số câu đề thi = MC câu + TF câu + SA câu + TL câu
  const grandTotalQuestions = mcTotal + tfQuestions + saTotal + esTotal;
  // Tổng số lệnh hỏi/ý toàn đề = MC ý + TF 4 ý/câu + SA ý + TL câu
  const grandTotalSubQuestions = mcTotal + tfSubQuestions + saTotal + esTotal;

  // Điểm cho mỗi đơn vị câu hỏi / ý theo cấu hình thang điểm:
  const ptMC = plan.scoreSettings.pointPerMC ?? 0.25;
  const ptTFSub = plan.scoreSettings.pointPerTF ? plan.scoreSettings.pointPerTF / 4 : 0.25;
  const ptSA = plan.scoreSettings.pointPerSA ?? 0.5;
  const ptEssayDefault = plan.scoreSettings.pointPerEssay ?? 1.0;

  // Tính tổng điểm tự luận thực tế từ từng câu nếu có essayScores hoặc phân bổ điểm
  let esRecPts = 0;
  let esCompPts = 0;
  let esAppPts = 0;

  plan.items.forEach((item) => {
    const rCount = item.essay?.recognition || 0;
    const cCount = item.essay?.comprehension || 0;
    const aCount = item.essay?.application || 0;
    const totalEsInItem = rCount + cCount + aCount;

    if (totalEsInItem > 0) {
      if (item.essayScores) {
        if (rCount > 0) {
          esRecPts += typeof item.essayScores.recognition === 'number'
            ? item.essayScores.recognition
            : rCount * ptEssayDefault;
        }
        if (cCount > 0) {
          esCompPts += typeof item.essayScores.comprehension === 'number'
            ? item.essayScores.comprehension
            : cCount * ptEssayDefault;
        }
        if (aCount > 0) {
          esAppPts += typeof item.essayScores.application === 'number'
            ? item.essayScores.application
            : aCount * ptEssayDefault;
        }
      } else {
        esRecPts += rCount * ptEssayDefault;
        esCompPts += cCount * ptEssayDefault;
        esAppPts += aCount * ptEssayDefault;
      }
    }
  });

  esRecPts = Number(esRecPts.toFixed(2));
  esCompPts = Number(esCompPts.toFixed(2));
  esAppPts = Number(esAppPts.toFixed(2));
  const actualESScore = Number((esRecPts + esCompPts + esAppPts).toFixed(2));

  // Điểm thực tế của từng dạng thức câu hỏi:
  const actualMCScore = Number((mcTotal * ptMC).toFixed(2));
  const actualTFScore = Number((tfSubQuestions * ptTFSub).toFixed(2));
  const actualSAScore = Number((saTotal * ptSA).toFixed(2));

  // Tổng điểm thực tế toàn đề:
  const actualTotalScore = Number((actualMCScore + actualTFScore + actualSAScore + actualESScore).toFixed(2));

  // Điểm thực tế theo từng mức độ nhận thức:
  const recScore = Number((mcRec * ptMC + tfRec * ptTFSub + saRec * ptSA + esRecPts).toFixed(2));
  const compScore = Number((mcComp * ptMC + tfComp * ptTFSub + saComp * ptSA + esCompPts).toFixed(2));
  const appScore = Number((mcApp * ptMC + tfApp * ptTFSub + saApp * ptSA + esAppPts).toFixed(2));

  // Tỉ lệ % điểm theo dạng thức câu hỏi và mức độ nhận thức (bảo toàn tổng % chính xác)
  const baseTotal = actualTotalScore > 0 ? actualTotalScore : (plan.scoreSettings.totalScore || 10.0);
  const [mcRatio, tfRatio, saRatio, esRatio] = roundPercentagesToTarget(
    [actualMCScore, actualTFScore, actualSAScore, actualESScore],
    baseTotal
  );
  const [recRatio, compRatio, appRatio] = roundPercentagesToTarget(
    [recScore, compScore, appScore],
    baseTotal
  );

  return {
    mcRec,
    mcComp,
    mcApp,
    mcTotal,

    tfRec,
    tfComp,
    tfApp,
    tfTotal,
    tfQuestions,
    tfSubQuestions,

    saRec,
    saComp,
    saApp,
    saTotal,

    esRec,
    esComp,
    esApp,
    esTotal,

    totalRec,
    totalComp,
    totalApp,
    grandTotalQuestions,
    grandTotalSubQuestions,

    pointsByFormat: {
      multipleChoice: actualMCScore,
      trueFalse: actualTFScore,
      shortAnswer: actualSAScore,
      essay: actualESScore,
      total: actualTotalScore,
    },

    pointsByLevel: {
      recognition: recScore,
      comprehension: compScore,
      application: appScore,
      total: actualTotalScore,
    },

    pointsByFormatAndLevel: {
      multipleChoice: {
        recognition: Number((mcRec * ptMC).toFixed(2)),
        comprehension: Number((mcComp * ptMC).toFixed(2)),
        application: Number((mcApp * ptMC).toFixed(2)),
      },
      trueFalse: {
        recognition: Number((tfRec * ptTFSub).toFixed(2)),
        comprehension: Number((tfComp * ptTFSub).toFixed(2)),
        application: Number((tfApp * ptTFSub).toFixed(2)),
      },
      shortAnswer: {
        recognition: Number((saRec * ptSA).toFixed(2)),
        comprehension: Number((saComp * ptSA).toFixed(2)),
        application: Number((saApp * ptSA).toFixed(2)),
      },
      essay: {
        recognition: esRecPts,
        comprehension: esCompPts,
        application: esAppPts,
      },
    },

    ratioByFormat: {
      multipleChoice: mcRatio,
      trueFalse: tfRatio,
      shortAnswer: saRatio,
      essay: esRatio,
    },

    ratioByLevel: {
      recognition: recRatio,
      comprehension: compRatio,
      application: appRatio,
    },
  };
}
