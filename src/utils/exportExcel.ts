import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { FullExamPlan } from '../types';
import { calculateTotals } from './calculations';
import { ensureCV7991LearningObjectives } from './gdpt2018';

export function exportExamToExcel(plan: FullExamPlan) {
  const totals = calculateTotals(plan);
  const wb = XLSX.utils.book_new();

  // -------------------------------------------------------------
  // 1. SHEET MA TRẬN ĐỀ KIỂM TRA
  // -------------------------------------------------------------
  const matrixData: any[][] = [];

  // Metadata headers
  matrixData.push([plan.titleInfo.departmentName.toUpperCase()]);
  matrixData.push([plan.titleInfo.schoolName.toUpperCase()]);
  matrixData.push(['PHỤ LỤC (Kèm theo Công văn số 7991/BGDĐT-GDTrH ngày 17/12/2024 của Bộ GDĐT)']);
  matrixData.push(['1. MA TRẬN ĐỀ KIỂM TRA ĐỊNH KÌ']);
  matrixData.push([`Môn: ${plan.titleInfo.subject} - Lớp: ${plan.titleInfo.grade} | Năm học: ${plan.titleInfo.academicYear} | Thời gian làm bài: ${plan.titleInfo.durationMinutes} phút`]);
  matrixData.push([]); // Empty line

  // Table Headers (Row index 6, 7, 8)
  matrixData.push([
    'TT',
    'Chủ đề/Chương',
    'Nội dung/đơn vị kiến thức',
    'Mức độ đánh giá', '', '', '', '', '', '', '', '', '', '', '', // 12 columns
    'Tổng', '', '', // 3 columns
    'Tổng điểm',
    'Tỉ lệ % điểm',
  ]);

  matrixData.push([
    '', '', '',
    'TNKQ', '', '', '', '', '', '', '', '',
    'Tự luận', '', '',
    'Biết', 'Hiểu', 'Vận dụng',
    '',
    '',
  ]);

  matrixData.push([
    '', '', '',
    'Nhiều lựa chọn', '', '',
    '“Đúng – Sai”²', '', '',
    'Trả lời ngắn³', '', '',
    'Biết', 'Hiểu', 'Vận dụng',
    '', '', '',
    '',
    '',
  ]);

  matrixData.push([
    '', '', '',
    'Biết', 'Hiểu', 'Vận dụng',
    'Biết', 'Hiểu', 'Vận dụng',
    'Biết', 'Hiểu', 'Vận dụng',
    '', '', '',
    '', '', '',
    '',
    '',
  ]);

  // Data rows
  plan.items.forEach((item, idx) => {
    const rowRec = (item.multipleChoice.recognition || 0) + (item.trueFalse.recognition || 0) + (item.shortAnswer.recognition || 0) + (item.essay.recognition || 0);
    const rowComp = (item.multipleChoice.comprehension || 0) + (item.trueFalse.comprehension || 0) + (item.shortAnswer.comprehension || 0) + (item.essay.comprehension || 0);
    const rowApp = (item.multipleChoice.application || 0) + (item.trueFalse.application || 0) + (item.shortAnswer.application || 0) + (item.essay.application || 0);

    const fmtEssay = (count?: number, score?: number) => {
      if (!count) return '';
      const pts = typeof score === 'number' && score > 0 ? score : (typeof item.allocatedScore === 'number' && item.allocatedScore > 0 ? item.allocatedScore : 1.0);
      return `${count} (${pts.toString().replace('.', ',')}đ)`;
    };

    const getRowScore = () => {
      if (typeof item.allocatedScore === 'number' && item.allocatedScore > 0) {
        return item.allocatedScore;
      }
      const ptMC = plan.scoreSettings.pointPerMC || 0.25;
      const ptTF = plan.scoreSettings.pointPerTF ? plan.scoreSettings.pointPerTF / 4 : 0.25;
      const ptSA = plan.scoreSettings.pointPerSA || 0.5;
      const mcPts = ((item.multipleChoice.recognition || 0) + (item.multipleChoice.comprehension || 0) + (item.multipleChoice.application || 0)) * ptMC;
      const tfPts = ((item.trueFalse.recognition || 0) + (item.trueFalse.comprehension || 0) + (item.trueFalse.application || 0)) * ptTF;
      const saPts = ((item.shortAnswer.recognition || 0) + (item.shortAnswer.comprehension || 0) + (item.shortAnswer.application || 0)) * ptSA;
      const esPts = (item.essayScores?.recognition || 0) + (item.essayScores?.comprehension || 0) + (item.essayScores?.application || 0);
      return Number((mcPts + tfPts + saPts + esPts).toFixed(2));
    };

    const rowScore = getRowScore();
    const rowRatio = totals.pointsByFormat.total > 0 ? Math.round((rowScore / totals.pointsByFormat.total) * 100) : 0;

    matrixData.push([
      idx + 1,
      item.topicName,
      item.unitName,
      item.multipleChoice.recognition || '',
      item.multipleChoice.comprehension || '',
      item.multipleChoice.application || '',
      item.trueFalse.recognition || '',
      item.trueFalse.comprehension || '',
      item.trueFalse.application || '',
      item.shortAnswer.recognition || '',
      item.shortAnswer.comprehension || '',
      item.shortAnswer.application || '',
      fmtEssay(item.essay.recognition, item.essayScores?.recognition),
      fmtEssay(item.essay.comprehension, item.essayScores?.comprehension),
      fmtEssay(item.essay.application, item.essayScores?.application),
      rowRec || '',
      rowComp || '',
      rowApp || '',
      `${rowScore.toString().replace('.', ',')} đ`,
      `${rowRatio}%`,
    ]);
  });

  // Summary Rows
  matrixData.push([
    'Tổng số câu', '', '',
    totals.mcRec || '', totals.mcComp || '', totals.mcApp || '',
    totals.tfRec || '', totals.tfComp || '', totals.tfApp || '',
    totals.saRec || '', totals.saComp || '', totals.saApp || '',
    totals.esRec || '', totals.esComp || '', totals.esApp || '',
    totals.totalRec, totals.totalComp, totals.totalApp,
    `${totals.pointsByFormat.total.toFixed(1).replace('.', ',')} đ`,
    `${totals.grandTotalQuestions} câu`,
  ]);

  matrixData.push([
    'Tổng điểm', '', '',
    totals.pointsByFormatAndLevel?.multipleChoice.recognition || '',
    totals.pointsByFormatAndLevel?.multipleChoice.comprehension || '',
    totals.pointsByFormatAndLevel?.multipleChoice.application || '',
    totals.pointsByFormatAndLevel?.trueFalse.recognition || '',
    totals.pointsByFormatAndLevel?.trueFalse.comprehension || '',
    totals.pointsByFormatAndLevel?.trueFalse.application || '',
    totals.pointsByFormatAndLevel?.shortAnswer.recognition || '',
    totals.pointsByFormatAndLevel?.shortAnswer.comprehension || '',
    totals.pointsByFormatAndLevel?.shortAnswer.application || '',
    totals.pointsByFormatAndLevel?.essay.recognition || '',
    totals.pointsByFormatAndLevel?.essay.comprehension || '',
    totals.pointsByFormatAndLevel?.essay.application || '',
    totals.pointsByLevel.recognition,
    totals.pointsByLevel.comprehension,
    totals.pointsByLevel.application,
    `${totals.pointsByFormat.total.toFixed(2).replace('.', ',')} điểm`,
    '100%',
  ]);

  matrixData.push([
    'Tổng số điểm', '', '',
    `${totals.pointsByFormat.multipleChoice.toFixed(2).replace('.', ',')} điểm`, '', '',
    `${totals.pointsByFormat.trueFalse.toFixed(2).replace('.', ',')} điểm`, '', '',
    `${totals.pointsByFormat.shortAnswer.toFixed(2).replace('.', ',')} điểm`, '', '',
    `${totals.pointsByFormat.essay.toFixed(2).replace('.', ',')} điểm`, '', '',
    `${totals.pointsByLevel.recognition.toFixed(2).replace('.', ',')}`,
    `${totals.pointsByLevel.comprehension.toFixed(2).replace('.', ',')}`,
    `${totals.pointsByLevel.application.toFixed(2).replace('.', ',')}`,
    `${totals.pointsByFormat.total.toFixed(2).replace('.', ',')} điểm`,
    '100%',
  ]);

  matrixData.push([
    'Tỉ lệ %', '', '',
    `${totals.ratioByFormat.multipleChoice}%`, '', '',
    `${totals.ratioByFormat.trueFalse}%`, '', '',
    `${totals.ratioByFormat.shortAnswer}%`, '', '',
    `${totals.ratioByFormat.essay}%`, '', '',
    `${totals.ratioByLevel.recognition}%`,
    `${totals.ratioByLevel.comprehension}%`,
    `${totals.ratioByLevel.application}%`,
    '100%',
    '100%',
  ]);

  matrixData.push([]);
  matrixData.push(['² Mỗi câu hỏi bao gồm 4 ý nhỏ, mỗi ý học sinh phải chọn đúng hoặc sai.']);
  matrixData.push(['³ Đối với môn học không sử dụng dạng này thì chuyển toàn bộ số điểm cho dạng “Đúng – Sai” hoặc Tự luận.']);
  matrixData.push(['⁴ Có ở trong một số ô của ma trận, thể hiện số câu hỏi hoặc câu hỏi số bao nhiêu.']);
  matrixData.push(['⁵ Lựa chọn sao cho được khoảng 3,0 điểm, tương ứng với tỉ lệ khoảng 30%; tương tự như thế đối với các dạng khác.']);

  const wsMatrix = XLSX.utils.aoa_to_sheet(matrixData);

  // Set column widths
  wsMatrix['!cols'] = [
    { wch: 6 }, // TT
    { wch: 28 }, // Chủ đề
    { wch: 32 }, // Đơn vị kiến thức
    { wch: 8 }, { wch: 8 }, { wch: 10 }, // MC
    { wch: 8 }, { wch: 8 }, { wch: 10 }, // TF
    { wch: 8 }, { wch: 8 }, { wch: 10 }, // SA
    { wch: 8 }, { wch: 8 }, { wch: 10 }, // Essay
    { wch: 8 }, { wch: 8 }, { wch: 10 }, // Tổng
    { wch: 14 }, // Tỉ lệ
  ];

  XLSX.utils.book_append_sheet(wb, wsMatrix, '1. Ma tran de kiem tra');

  // -------------------------------------------------------------
  // 2. SHEET BẢN ĐẶC TẢ ĐỀ KIỂM TRA
  // -------------------------------------------------------------
  const specData: any[][] = [];

  specData.push([plan.titleInfo.departmentName.toUpperCase()]);
  specData.push([plan.titleInfo.schoolName.toUpperCase()]);
  specData.push(['2. BẢN ĐẶC TẢ ĐỀ KIỂM TRA ĐỊNH KÌ']);
  specData.push([`Môn: ${plan.titleInfo.subject} - Lớp: ${plan.titleInfo.grade} | Năm học: ${plan.titleInfo.academicYear} | Thời gian: ${plan.titleInfo.durationMinutes} phút`]);
  specData.push([]);

  specData.push([
    'TT',
    'Chủ đề/Chương',
    'Nội dung/đơn vị kiến thức',
    'Yêu cầu cần đạt',
    'Số câu hỏi ở các mức độ đánh giá', '', '', '', '', '', '', '', '', '', '', '',
  ]);

  specData.push([
    '', '', '', '',
    'TNKQ', '', '', '', '', '', '', '', '',
    'Tự luận', '', '',
  ]);

  specData.push([
    '', '', '', '',
    'Nhiều lựa chọn', '', '',
    '“Đúng – Sai”', '', '',
    'Trả lời ngắn', '', '',
    'Biết', 'Hiểu', 'Vận dụng',
  ]);

  specData.push([
    '', '', '', '',
    'Biết', 'Hiểu', 'Vận dụng',
    'Biết', 'Hiểu', 'Vận dụng',
    'Biết', 'Hiểu', 'Vận dụng',
    '', '', '',
  ]);

  plan.items.forEach((item, idx) => {
    const fullObj = ensureCV7991LearningObjectives(item, plan.titleInfo.subject, plan.titleInfo.grade);
    const isUserCustom = Boolean(
      item.userProvidedObjectives || (item.customObjectivesRaw && item.customObjectivesRaw.trim().length > 0)
    );
    type CVLevelKey = 'recognition' | 'comprehension' | 'application';
    const rawSubRows: Array<{ key: CVLevelKey; text: string; hasQ: boolean }> = [
      {
        key: 'recognition',
        text: fullObj.recognition?.trim() ? `Nhận biết:\n${fullObj.recognition}` : '',
        hasQ:
          (item.multipleChoice?.recognition || 0) +
            (item.trueFalse?.recognition || 0) +
            (item.shortAnswer?.recognition || 0) +
            (item.essay?.recognition || 0) >
          0,
      },
      {
        key: 'comprehension',
        text: fullObj.comprehension?.trim() ? `Thông hiểu:\n${fullObj.comprehension}` : '',
        hasQ:
          (item.multipleChoice?.comprehension || 0) +
            (item.trueFalse?.comprehension || 0) +
            (item.shortAnswer?.comprehension || 0) +
            (item.essay?.comprehension || 0) >
          0,
      },
      {
        key: 'application',
        text: fullObj.application?.trim() ? `Vận dụng:\n${fullObj.application}` : '',
        hasQ:
          (item.multipleChoice?.application || 0) +
            (item.trueFalse?.application || 0) +
            (item.shortAnswer?.application || 0) +
            (item.essay?.application || 0) >
          0,
      },
    ];
    const subRows = isUserCustom ? rawSubRows.filter((r) => r.text.length > 0 || r.hasQ) : rawSubRows;
    if (subRows.length === 0) subRows.push(rawSubRows[0]);

    const cellFmt = (val: number, note?: string, isCurrentLevel = true) => {
      if (!isCurrentLevel || !val) return '';
      return note ? `${val} (${note})` : `${val}`;
    };

    subRows.forEach((subRow, subIdx) => {
      const isFirstLevel = subIdx === 0;
      specData.push([
        isFirstLevel ? idx + 1 : '',
        isFirstLevel ? item.topicName : '',
        isFirstLevel ? item.unitName : '',
        subRow.text,
        cellFmt(item.multipleChoice.recognition, item.multipleChoice.note, subRow.key === 'recognition'),
        cellFmt(item.multipleChoice.comprehension, undefined, subRow.key === 'comprehension'),
        cellFmt(item.multipleChoice.application, undefined, subRow.key === 'application'),
        cellFmt(item.trueFalse.recognition, item.trueFalse.note, subRow.key === 'recognition'),
        cellFmt(item.trueFalse.comprehension, undefined, subRow.key === 'comprehension'),
        cellFmt(item.trueFalse.application, undefined, subRow.key === 'application'),
        cellFmt(item.shortAnswer.recognition, item.shortAnswer.note, subRow.key === 'recognition'),
        cellFmt(item.shortAnswer.comprehension, undefined, subRow.key === 'comprehension'),
        cellFmt(item.shortAnswer.application, undefined, subRow.key === 'application'),
        cellFmt(
          item.essay.recognition,
          item.essayScores?.recognition
            ? `${item.essayScores.recognition.toString().replace('.', ',')}đ`
            : item.essay.note,
          subRow.key === 'recognition'
        ),
        cellFmt(
          item.essay.comprehension,
          item.essayScores?.comprehension
            ? `${item.essayScores.comprehension.toString().replace('.', ',')}đ`
            : undefined,
          subRow.key === 'comprehension'
        ),
        cellFmt(
          item.essay.application,
          item.essayScores?.application
            ? `${item.essayScores.application.toString().replace('.', ',')}đ`
            : undefined,
          subRow.key === 'application'
        ),
      ]);
    });
  });

  // Spec Summary
  specData.push([
    'Tổng số câu', '', '', '',
    totals.mcRec || '', totals.mcComp || '', totals.mcApp || '',
    totals.tfRec || '', totals.tfComp || '', totals.tfApp || '',
    totals.saRec || '', totals.saComp || '', totals.saApp || '',
    totals.esRec || '', totals.esComp || '', totals.esApp || '',
  ]);

  specData.push([
    'Tổng điểm', '', '', '',
    totals.pointsByFormatAndLevel?.multipleChoice.recognition || '',
    totals.pointsByFormatAndLevel?.multipleChoice.comprehension || '',
    totals.pointsByFormatAndLevel?.multipleChoice.application || '',
    totals.pointsByFormatAndLevel?.trueFalse.recognition || '',
    totals.pointsByFormatAndLevel?.trueFalse.comprehension || '',
    totals.pointsByFormatAndLevel?.trueFalse.application || '',
    totals.pointsByFormatAndLevel?.shortAnswer.recognition || '',
    totals.pointsByFormatAndLevel?.shortAnswer.comprehension || '',
    totals.pointsByFormatAndLevel?.shortAnswer.application || '',
    totals.pointsByFormatAndLevel?.essay.recognition || '',
    totals.pointsByFormatAndLevel?.essay.comprehension || '',
    totals.pointsByFormatAndLevel?.essay.application || '',
  ]);

  specData.push([
    'Tổng số điểm', '', '', '',
    `${totals.pointsByFormat.multipleChoice.toFixed(2).replace('.', ',')}`, '', '',
    `${totals.pointsByFormat.trueFalse.toFixed(2).replace('.', ',')}`, '', '',
    `${totals.pointsByFormat.shortAnswer.toFixed(2).replace('.', ',')}`, '', '',
    `${totals.pointsByFormat.essay.toFixed(2).replace('.', ',')}`, '', '',
  ]);

  specData.push([
    'Tỉ lệ %', '', '', '',
    `${totals.ratioByFormat.multipleChoice}%`, '', '',
    `${totals.ratioByFormat.trueFalse}%`, '', '',
    `${totals.ratioByFormat.shortAnswer}%`, '', '',
    `${totals.ratioByFormat.essay}%`, '', '',
  ]);

  specData.push([]);
  specData.push(['⁶ Có ở trong một số ô của bản đặc tả, ghi tắt tên của năng lực (đã được quy định trong chương trình môn học/hoạt động giáo dục).']);

  const wsSpec = XLSX.utils.aoa_to_sheet(specData);
  wsSpec['!cols'] = [
    { wch: 6 },
    { wch: 25 },
    { wch: 28 },
    { wch: 50 },
    { wch: 8 }, { wch: 8 }, { wch: 10 },
    { wch: 8 }, { wch: 8 }, { wch: 10 },
    { wch: 8 }, { wch: 8 }, { wch: 10 },
    { wch: 8 }, { wch: 8 }, { wch: 10 },
  ];

  XLSX.utils.book_append_sheet(wb, wsSpec, '2. Ban dac ta de kiem tra');

  const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const cleanSubject = plan.titleInfo.subject.replace(/[^a-zA-Z0-9\p{L}]/gu, '_');
  saveAs(blob, `Ma_tran_va_Ban_dac_ta_CV7991_${cleanSubject}_Lop${plan.titleInfo.grade}.xlsx`);
}
