import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { FullTraditionalExamDossier } from '../types/traditionalExam';
import { calculateTraditionalTotals, splitQuestionCodeForTNAndTL } from './traditionalCalculations';
import { ensureTraditionalLearningObjectives } from './gdpt2018';
import { cleanLearningObjectives } from './vietnameseHelper';

export function exportTraditionalExamToExcel(dossier: FullTraditionalExamDossier) {
  const { titleInfo, scoreConfig, items, examPaper } = dossier;
  const totals = calculateTraditionalTotals(items, scoreConfig.pointPerMC, 1.0, scoreConfig.totalScore);

  const wb = XLSX.utils.book_new();

  // ==========================================
  // SHEET 1: KHUNG MA TRẬN
  // ==========================================
  const matrixData: any[][] = [];

  // Title rows
  matrixData.push([`KHUNG MA TRẬN ${titleInfo.examTitle.toUpperCase()}`]);
  matrixData.push([`MÔN: ${titleInfo.subject.toUpperCase()} - LỚP ${titleInfo.grade}${titleInfo.subField ? ` (${titleInfo.subField})` : ''}`]);
  matrixData.push([`Thời gian: ${titleInfo.durationMinutes} phút | Tỉ lệ: ${totals.mcPercent}% Trắc nghiệm - ${totals.essayPercent}% Tự luận`]);
  matrixData.push([]); // blank

  // Header 1
  matrixData.push([
    'STT',
    'Nội dung kiến thức',
    'Đơn vị kiến thức',
    'Nhận biết (TN)',
    'Nhận biết (TL)',
    'Thông hiểu (TN)',
    'Thông hiểu (TL)',
    'Vận dụng (TN)',
    'Vận dụng (TL)',
    'Vận dụng cao (TN)',
    'Vận dụng cao (TL)',
    'Tổng số câu TN',
    'Tổng số câu TL',
    'Điểm số',
  ]);

  // Data rows
  items.forEach((it) => {
    const rowTN = (it.recognition?.tn || 0) + (it.comprehension?.tn || 0) + (it.application?.tn || 0) + (it.advanced?.tn || 0);
    const rowTL = (it.recognition?.tl || 0) + (it.comprehension?.tl || 0) + (it.application?.tl || 0) + (it.advanced?.tl || 0);
    const rowScore = it.rowScore !== undefined ? it.rowScore : (rowTN * scoreConfig.pointPerMC + rowTL * 1.0);

    let unitNameFull = it.unitCode ? `${it.unitCode} ${it.unitName}` : it.unitName;
    if (it.subTopicHeader) {
      unitNameFull = `[${it.subTopicHeader}] ${unitNameFull}`;
    }

    matrixData.push([
      it.topicIndex,
      it.topicName,
      unitNameFull,
      it.recognition?.tn || '',
      it.recognition?.tl || '',
      it.comprehension?.tn || '',
      it.comprehension?.tl || '',
      it.application?.tn || '',
      it.application?.tl || '',
      it.advanced?.tn || '',
      it.advanced?.tl || '',
      rowTN || '',
      rowTL || '',
      rowScore > 0 ? `${rowScore}đ` : '',
    ]);
  });

  // Summary rows
  matrixData.push([
    'Tổng',
    '',
    '',
    totals.recTN > 0 ? totals.recTN : '',
    totals.recTL > 0 ? totals.recTL : '',
    totals.compTN > 0 ? totals.compTN : '',
    totals.compTL > 0 ? totals.compTL : '',
    totals.appTN > 0 ? totals.appTN : '',
    totals.appTL > 0 ? totals.appTL : '',
    totals.advTN > 0 ? totals.advTN : '',
    totals.advTL > 0 ? totals.advTL : '',
    totals.totalTN > 0 ? totals.totalTN : '',
    totals.totalTL > 0 ? totals.totalTL : '',
    `${totals.totalScore}đ`,
  ]);

  matrixData.push([
    'Tỉ lệ (%)',
    '',
    '',
    `${totals.recPercent}%`,
    '',
    `${totals.compPercent}%`,
    '',
    `${totals.appPercent}%`,
    '',
    `${totals.advPercent}%`,
    '',
    '100%',
    '',
    '100%',
  ]);

  matrixData.push([
    'Tỉ lệ chung (%)',
    '',
    '',
    `${totals.mcPercent}% Trắc nghiệm`,
    '',
    '',
    '',
    `${totals.essayPercent}% Tự luận`,
    '',
    '',
    '',
    '100%',
    '',
    '100%',
  ]);

  const wsMatrix = XLSX.utils.aoa_to_sheet(matrixData);
  XLSX.utils.book_append_sheet(wb, wsMatrix, 'Khung Ma Trận');

  // ==========================================
  // SHEET 2: BẢN ĐẶC TẢ (ĐỒNG NHẤT CẤU TRÚC TN - TL VỚI KHUNG MA TRẬN)
  // ==========================================
  const specData: any[][] = [];
  specData.push([`BẢN ĐẶC TẢ ${titleInfo.examTitle.toUpperCase()}`]);
  specData.push([`MÔN: ${titleInfo.subject.toUpperCase()} - LỚP ${titleInfo.grade}`]);
  specData.push([]);

  specData.push([
    'TT',
    'Nội dung kiến thức',
    'Đơn vị kiến thức',
    'Mức độ đánh giá / Yêu cầu cần đạt',
    'Nhận biết (TN)',
    'Nhận biết (TL)',
    'Thông hiểu (TN)',
    'Thông hiểu (TL)',
    'Vận dụng (TN)',
    'Vận dụng (TL)',
    'Vận dụng cao (TN)',
    'Vận dụng cao (TL)',
    'Tổng số câu TN',
    'Tổng số câu TL',
    'Điểm số',
  ]);

  items.forEach((it) => {
    const recTN = it.recognition?.tn || 0;
    const recTL = it.recognition?.tl || 0;
    const compTN = it.comprehension?.tn || 0;
    const compTL = it.comprehension?.tl || 0;
    const appTN = it.application?.tn || 0;
    const appTL = it.application?.tl || 0;
    const advTN = it.advanced?.tn || 0;
    const advTL = it.advanced?.tl || 0;

    const rowTN = recTN + compTN + appTN + advTN;
    const rowTL = recTL + compTL + appTL + advTL;
    const rowTNScore = rowTN * (scoreConfig.pointPerMC || 0.25);
    const rowScore = it.rowScore !== undefined ? it.rowScore : rowTNScore + rowTL * 1.0;
    const rowTLScore = Math.max(0, rowScore - rowTNScore);
    const perTLPoint = rowTL > 0 ? rowTLScore / rowTL : 1.0;

    const hasRec = recTN + recTL > 0;
    const hasComp = compTN + compTL > 0;
    const hasApp = appTN + appTL > 0;
    const hasAdv = advTN + advTL > 0;
    const hasAny = hasRec || hasComp || hasApp || hasAdv;

    const fullObj = ensureTraditionalLearningObjectives(it, titleInfo.subject, titleInfo.grade);
    const isUserCustom = Boolean(
      it.userProvidedObjectives || (it.customObjectivesRaw && it.customObjectivesRaw.trim().length > 0)
    );
    const fmtObj = (txt?: string) => (isUserCustom ? (txt || '').trim() : cleanLearningObjectives(txt || ''));
    type LevelKey = 'recognition' | 'comprehension' | 'application' | 'advanced';
    const subRows: Array<{ key: LevelKey; tn: number; tl: number; text: string }> = [];

    if (isUserCustom) {
      const recTxt = fmtObj(fullObj.recognition);
      const compTxt = fmtObj(fullObj.comprehension);
      const appTxt = fmtObj(fullObj.application);
      const advTxt = fmtObj(fullObj.advanced);
      if (hasRec || recTxt) subRows.push({ key: 'recognition', tn: recTN, tl: recTL, text: recTxt ? `Nhận biết:\n${recTxt}` : '' });
      if (hasComp || compTxt) subRows.push({ key: 'comprehension', tn: compTN, tl: compTL, text: compTxt ? `Thông hiểu:\n${compTxt}` : '' });
      if (hasApp || appTxt) subRows.push({ key: 'application', tn: appTN, tl: appTL, text: appTxt ? `Vận dụng:\n${appTxt}` : '' });
      if (hasAdv || advTxt) subRows.push({ key: 'advanced', tn: advTN, tl: advTL, text: advTxt ? `Vận dụng cao:\n${advTxt}` : '' });
      if (subRows.length === 0) subRows.push({ key: 'recognition', tn: recTN, tl: recTL, text: '' });
    } else {
      if ((hasRec || !hasAny) && fullObj.recognition) {
        subRows.push({ key: 'recognition', tn: recTN, tl: recTL, text: `Nhận biết:\n${fmtObj(fullObj.recognition)}` });
      }
      if ((hasComp || !hasAny) && fullObj.comprehension) {
        subRows.push({ key: 'comprehension', tn: compTN, tl: compTL, text: `Thông hiểu:\n${fmtObj(fullObj.comprehension)}` });
      }
      if (hasApp && fullObj.application) {
        subRows.push({ key: 'application', tn: appTN, tl: appTL, text: `Vận dụng:\n${fmtObj(fullObj.application)}` });
      }
      if (hasAdv && fullObj.advanced) {
        subRows.push({ key: 'advanced', tn: advTN, tl: advTL, text: `Vận dụng cao:\n${fmtObj(fullObj.advanced)}` });
      }
      if (subRows.length === 0) {
        subRows.push({ key: 'recognition', tn: recTN, tl: recTL, text: '- Thực hiện theo chuẩn kiến thức kĩ năng CT GDPT 2018.' });
      }
    }

    let unitNameFull = it.unitCode ? `${it.unitCode}. ${it.unitName}` : it.unitName;
    if (it.subTopicHeader) {
      unitNameFull = `[${it.subTopicHeader}] ${unitNameFull}`;
    }

    const fmtTN = (lvl: LevelKey, tn: number, tl: number, isCurrentRowLevel: boolean) => {
      if (!isCurrentRowLevel || tn <= 0) return '';
      const { tnCode } = splitQuestionCodeForTNAndTL(it.questionCodes?.[lvl] || '', tn, tl);
      return tnCode ? `${tn} (${tnCode})` : String(tn);
    };

    const fmtTL = (lvl: LevelKey, tn: number, tl: number, isCurrentRowLevel: boolean) => {
      if (!isCurrentRowLevel || tl <= 0) return '';
      const { tlCode } = splitQuestionCodeForTNAndTL(it.questionCodes?.[lvl] || '', tn, tl);
      const pts = it.essayScores?.[lvl] !== undefined ? it.essayScores[lvl]! : Number((tl * perTLPoint).toFixed(2));
      return tlCode ? `${tl} (${pts}đ - ${tlCode})` : `${tl} (${pts}đ)`;
    };

    subRows.forEach((subRow, subIdx) => {
      const isFirstLevelOfUnit = subIdx === 0;
      const lvlTN = subRow.tn;
      const lvlTL = subRow.tl;
      const lvlTNScore = lvlTN * (scoreConfig.pointPerMC || 0.25);
      const lvlTLScore =
        lvlTL > 0
          ? it.essayScores?.[subRow.key] !== undefined
            ? it.essayScores[subRow.key]!
            : Number((lvlTL * perTLPoint).toFixed(2))
          : 0;
      const lvlTotalScore = Number((lvlTNScore + lvlTLScore).toFixed(2));

      specData.push([
        isFirstLevelOfUnit ? it.topicIndex : '',
        isFirstLevelOfUnit ? it.topicName : '',
        isFirstLevelOfUnit ? unitNameFull : '',
        subRow.text,
        fmtTN('recognition', recTN, recTL, subRow.key === 'recognition'),
        fmtTL('recognition', recTN, recTL, subRow.key === 'recognition'),
        fmtTN('comprehension', compTN, compTL, subRow.key === 'comprehension'),
        fmtTL('comprehension', compTN, compTL, subRow.key === 'comprehension'),
        fmtTN('application', appTN, appTL, subRow.key === 'application'),
        fmtTL('application', appTN, appTL, subRow.key === 'application'),
        fmtTN('advanced', advTN, advTL, subRow.key === 'advanced'),
        fmtTL('advanced', advTN, advTL, subRow.key === 'advanced'),
        lvlTN > 0 ? lvlTN : '',
        lvlTL > 0 ? `${lvlTL} (${lvlTLScore}đ)` : '',
        lvlTotalScore > 0 ? `${lvlTotalScore}đ` : '',
      ]);
    });
  });

  specData.push([
    'Tổng số câu',
    '',
    '',
    '',
    totals.recTN || '',
    totals.recTL > 0 ? `${totals.recTL} (${totals.recScoreTL}đ)` : '',
    totals.compTN || '',
    totals.compTL > 0 ? `${totals.compTL} (${totals.compScoreTL}đ)` : '',
    totals.appTN || '',
    totals.appTL > 0 ? `${totals.appTL} (${totals.appScoreTL}đ)` : '',
    totals.advTN || '',
    totals.advTL > 0 ? `${totals.advTL} (${totals.advScoreTL}đ)` : '',
    totals.totalTN || '',
    totals.totalTL > 0 ? `${totals.totalTL} (${totals.essayScore}đ)` : '',
    `${totals.totalQuestions} câu`,
  ]);

  specData.push([
    'Tổng số điểm',
    '',
    '',
    '',
    `${totals.recScore}đ`,
    '',
    `${totals.compScore}đ`,
    '',
    `${totals.appScore}đ`,
    '',
    `${totals.advScore}đ`,
    '',
    `${totals.mcScore}đ`,
    `${totals.essayScore}đ`,
    `${totals.totalScore}đ`,
  ]);

  specData.push([
    'Tỉ lệ % điểm',
    '',
    '',
    '',
    `${totals.recPercent}%`,
    '',
    `${totals.compPercent}%`,
    '',
    `${totals.appPercent}%`,
    '',
    `${totals.advPercent}%`,
    '',
    `${totals.mcPercent}%`,
    `${totals.essayPercent}%`,
    '100%',
  ]);

  const wsSpec = XLSX.utils.aoa_to_sheet(specData);
  XLSX.utils.book_append_sheet(wb, wsSpec, 'Bản Đặc Tả');

  // ==========================================
  // SHEET 3: ĐÁP ÁN & HƯỚNG DẪN CHẤM
  // ==========================================
  const keyData: any[][] = [];
  keyData.push([`HƯỚNG DẪN CHẤM & ĐÁP ÁN ${titleInfo.examTitle.toUpperCase()}`]);
  keyData.push([]);
  keyData.push(['A. ĐÁP ÁN TRẮC NGHIỆM']);
  keyData.push(['BẢNG ĐÁP ÁN']);

  const mcList = examPaper.multipleChoiceQuestions || [];
  const mcGridRows = Math.max(1, Math.ceil(mcList.length / 10));
  for (let r = 0; r < mcGridRows; r++) {
    const rowCells: string[] = [];
    for (let c = 0; c < 10; c++) {
      const q = mcList[r * 10 + c];
      rowCells.push(q ? `${q.questionNumber}.${q.correctAnswer}` : '');
    }
    keyData.push(rowCells);
  }
  keyData.push([]);
  keyData.push(['Câu hỏi', 'Đáp án đúng', 'Mức độ', 'Đơn vị kiến thức']);

  examPaper.multipleChoiceQuestions.forEach((q) => {
    keyData.push([`Câu ${q.questionNumber}`, q.correctAnswer, q.level || '', q.unitCode || '']);
  });

  keyData.push([]);
  keyData.push(['B. THANG ĐIỂM TỰ LUẬN']);
  keyData.push(['Câu hỏi', 'Điểm', 'Nội dung các bước giải / Hướng dẫn chấm']);

  examPaper.essayQuestions.forEach((q) => {
    if (q.guideSteps && q.guideSteps.length > 0) {
      q.guideSteps.forEach((st) => {
        keyData.push([`Câu ${q.questionNumber}`, `${st.points}đ`, st.stepText]);
      });
    } else {
      keyData.push([`Câu ${q.questionNumber}`, `${q.points}đ`, q.detailedSolution || q.questionText]);
    }
  });

  const wsKey = XLSX.utils.aoa_to_sheet(keyData);
  XLSX.utils.book_append_sheet(wb, wsKey, 'Đáp Án & HDC');

  // Export
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbout], { type: 'application/octet-stream' });
  const cleanTitle = (titleInfo.examTitle || 'De_kiem_tra').replace(/[^a-zA-Z0-9_\u00C0-\u1EF9]/g, '_');
  saveAs(blob, `${cleanTitle}_${titleInfo.subject}_Lop${titleInfo.grade}_Excel.xlsx`);
}
