import {
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  AlignmentType,
  BorderStyle,
  VerticalAlign,
  HeadingLevel,
} from 'docx';
import { saveAs } from 'file-saver';
import { FullExamPlan } from '../types';
import { calculateTotals } from './calculations';
import { ensureCV7991LearningObjectives } from './gdpt2018';

const TABLE_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
  left: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
  right: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
};

function createCell(
  text: string,
  options: {
    bold?: boolean;
    rowSpan?: number;
    colSpan?: number;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    fill?: string;
    widthPercent?: number;
    italic?: boolean;
    fontSize?: number;
  } = {}
): TableCell {
  const paragraphs = text.split('\n').map((line) => {
    return new Paragraph({
      alignment: options.align || AlignmentType.CENTER,
      spacing: { before: 40, after: 40, line: 240 },
      children: [
        new TextRun({
          text: line,
          bold: options.bold,
          italics: options.italic,
          size: options.fontSize || 18, // 9pt (18 half-pts) or 10pt
          font: 'Times New Roman',
        }),
      ],
    });
  });

  return new TableCell({
    rowSpan: options.rowSpan,
    columnSpan: options.colSpan,
    shading: options.fill ? { fill: options.fill } : undefined,
    borders: TABLE_BORDER,
    verticalAlign: VerticalAlign.CENTER,
    width: options.widthPercent ? { size: options.widthPercent, type: WidthType.PERCENTAGE } : undefined,
    margins: { top: 60, bottom: 60, left: 60, right: 60 },
    children: paragraphs,
  });
}

export function buildMatrixAndSpecParagraphs(plan: FullExamPlan): any[] {
  const totals = calculateTotals(plan);

  // Group items by topic for row spanning if desired
  const items = plan.items;

  // --- BUILD MA TRẬN TABLE ---
  const matrixHeaderRows: TableRow[] = [
    // Row 1
    new TableRow({
      tableHeader: true,
      children: [
        createCell('TT', { bold: true, rowSpan: 3, widthPercent: 3 }),
        createCell('Chủ đề/Chương', { bold: true, rowSpan: 3, widthPercent: 15 }),
        createCell('Nội dung/đơn vị\nkiến thức', { bold: true, rowSpan: 3, widthPercent: 18 }),
        createCell('Mức độ đánh giá', { bold: true, colSpan: 12 }),
        createCell('Tổng', { bold: true, colSpan: 3, rowSpan: 2 }),
        createCell('Tỉ lệ\n%\nđiểm', { bold: true, rowSpan: 3, widthPercent: 6 }),
      ],
    }),
    // Row 2
    new TableRow({
      tableHeader: true,
      children: [
        createCell('TNKQ', { bold: true, colSpan: 9 }),
        createCell('Tự luận', { bold: true, colSpan: 3 }),
      ],
    }),
    // Row 3
    new TableRow({
      tableHeader: true,
      children: [
        // Dưới TNKQ: Nhiều lựa chọn
        createCell('Nhiều lựa chọn', { bold: true, colSpan: 3 }),
        // "Đúng – Sai"
        createCell('“Đúng – Sai”²', { bold: true, colSpan: 3 }),
        // Trả lời ngắn
        createCell('Trả lời ngắn³', { bold: true, colSpan: 3 }),
        // Dưới Tự luận
        createCell('Biết', { bold: true }),
        createCell('Hiểu', { bold: true }),
        createCell('Vận\ndụng', { bold: true }),
        // Dưới Tổng
        createCell('Biết', { bold: true }),
        createCell('Hiểu', { bold: true }),
        createCell('Vận\ndụng', { bold: true }),
      ],
    }),
    // Row 3.5 sub-columns for TNKQ
    new TableRow({
      tableHeader: true,
      children: [
        // Empty cells for first 3 columns are handled by rowSpan: 3, but let's see row structure:
        // Notice in CV 7991: Row 3 has "Nhiều lựa chọn" (Biết, Hiểu, Vận dụng), "Đúng - Sai" (Biết, Hiểu, Vận dụng), "Trả lời ngắn" (Biết, Hiểu, Vận dụng), Tự luận (Biết, Hiểu, Vận dụng), Tổng (Biết, Hiểu, Vận dụng).
      ],
    }),
  ];

  // Let's create the matrix header cleanly matching CV 7991 exactly:
  // Row 1:
  // TT (rowSpan 3) | Chủ đề/Chương (rowSpan 3) | Nội dung/đơn vị kiến thức (rowSpan 3) | Mức độ đánh giá (colSpan 12) | Tổng (colSpan 3, rowSpan 2) | Tỉ lệ % điểm (rowSpan 3)
  // Row 2:
  // TNKQ (colSpan 9) | Tự luận (colSpan 3)
  // Row 3:
  // Nhiều lựa chọn (Biết | Hiểu | Vận dụng) -- wait, in CV 7991:
  // Row 2 has: TNKQ (Nhiều lựa chọn, "Đúng-Sai", Trả lời ngắn), Tự luận
  // And under each sub-type: Biết | Hiểu | Vận dụng!
  // Let's make it 3 clean rows:
  const matrixHeaders: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: [
        createCell('TT', { bold: true, rowSpan: 3, widthPercent: 3, fill: 'F3F4F6' }),
        createCell('Chủ đề/Chương', { bold: true, rowSpan: 3, widthPercent: 16, fill: 'F3F4F6' }),
        createCell('Nội dung/đơn vị kiến thức', { bold: true, rowSpan: 3, widthPercent: 17, fill: 'F3F4F6' }),
        createCell('Mức độ đánh giá', { bold: true, colSpan: 12, fill: 'E5E7EB' }),
        createCell('Tổng', { bold: true, colSpan: 3, fill: 'E5E7EB' }),
        createCell('Tổng điểm', { bold: true, rowSpan: 3, widthPercent: 6, fill: 'E5E7EB' }),
        createCell('Tỉ lệ\n% điểm', { bold: true, rowSpan: 3, widthPercent: 6, fill: 'F3F4F6' }),
      ],
    }),
    new TableRow({
      tableHeader: true,
      children: [
        createCell('TNKQ', { bold: true, colSpan: 9, fill: 'F9FAFB' }),
        createCell('Tự luận', { bold: true, colSpan: 3, fill: 'F9FAFB' }),
        createCell('Biết', { bold: true, rowSpan: 2, fill: 'F3F4F6' }),
        createCell('Hiểu', { bold: true, rowSpan: 2, fill: 'F3F4F6' }),
        createCell('Vận dụng', { bold: true, rowSpan: 2, fill: 'F3F4F6' }),
      ],
    }),
    new TableRow({
      tableHeader: true,
      children: [
        createCell('Nhiều lựa chọn (Biết | Hiểu | VD)', { bold: true, colSpan: 3, fill: 'F9FAFB' }),
        createCell('“Đúng – Sai”² (Biết | Hiểu | VD)', { bold: true, colSpan: 3, fill: 'F9FAFB' }),
        createCell('Trả lời ngắn³ (Biết | Hiểu | VD)', { bold: true, colSpan: 3, fill: 'F9FAFB' }),
        createCell('Biết', { bold: true, fill: 'F9FAFB' }),
        createCell('Hiểu', { bold: true, fill: 'F9FAFB' }),
        createCell('Vận dụng', { bold: true, fill: 'F9FAFB' }),
      ],
    }),
  ];

  // Data rows for Matrix
  const matrixDataRows: TableRow[] = items.map((item, idx) => {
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

    return new TableRow({
      children: [
        createCell(`${idx + 1}`, { widthPercent: 3 }),
        createCell(item.topicName, { align: AlignmentType.LEFT, widthPercent: 16 }),
        createCell(item.unitName, { align: AlignmentType.LEFT, widthPercent: 17 }),
        // Multiple choice (Biết, Hiểu, Vận dụng)
        createCell(item.multipleChoice.recognition ? `${item.multipleChoice.recognition}` : ''),
        createCell(item.multipleChoice.comprehension ? `${item.multipleChoice.comprehension}` : ''),
        createCell(item.multipleChoice.application ? `${item.multipleChoice.application}` : ''),
        // True false (Biết, Hiểu, Vận dụng)
        createCell(item.trueFalse.recognition ? `${item.trueFalse.recognition}` : ''),
        createCell(item.trueFalse.comprehension ? `${item.trueFalse.comprehension}` : ''),
        createCell(item.trueFalse.application ? `${item.trueFalse.application}` : ''),
        // Short answer (Biết, Hiểu, Vận dụng)
        createCell(item.shortAnswer.recognition ? `${item.shortAnswer.recognition}` : ''),
        createCell(item.shortAnswer.comprehension ? `${item.shortAnswer.comprehension}` : ''),
        createCell(item.shortAnswer.application ? `${item.shortAnswer.application}` : ''),
        // Essay (Biết, Hiểu, Vận dụng)
        createCell(fmtEssay(item.essay.recognition, item.essayScores?.recognition)),
        createCell(fmtEssay(item.essay.comprehension, item.essayScores?.comprehension)),
        createCell(fmtEssay(item.essay.application, item.essayScores?.application)),
        // Total (Biết, Hiểu, Vận dụng)
        createCell(rowRec ? `${rowRec}` : '', { bold: true }),
        createCell(rowComp ? `${rowComp}` : '', { bold: true }),
        createCell(rowApp ? `${rowApp}` : '', { bold: true }),
        // Tổng điểm
        createCell(`${rowScore.toString().replace('.', ',')} đ`, { bold: true }),
        // Tỉ lệ %
        createCell(`${rowRatio}%`, { widthPercent: 6 }),
      ],
    });
  });

  // Summary Rows for Matrix
  const matrixSummaryRows: TableRow[] = [
    new TableRow({
      children: [
        createCell('Tổng số câu', { bold: true, colSpan: 3, fill: 'F3F4F6' }),
        createCell(`${totals.mcRec || ''}`, { bold: true }),
        createCell(`${totals.mcComp || ''}`, { bold: true }),
        createCell(`${totals.mcApp || ''}`, { bold: true }),
        createCell(`${totals.tfRec || ''}`, { bold: true }),
        createCell(`${totals.tfComp || ''}`, { bold: true }),
        createCell(`${totals.tfApp || ''}`, { bold: true }),
        createCell(`${totals.saRec || ''}`, { bold: true }),
        createCell(`${totals.saComp || ''}`, { bold: true }),
        createCell(`${totals.saApp || ''}`, { bold: true }),
        createCell(`${totals.esRec || ''}`, { bold: true }),
        createCell(`${totals.esComp || ''}`, { bold: true }),
        createCell(`${totals.esApp || ''}`, { bold: true }),
        createCell(`${totals.totalRec}`, { bold: true, fill: 'E5E7EB' }),
        createCell(`${totals.totalComp}`, { bold: true, fill: 'E5E7EB' }),
        createCell(`${totals.totalApp}`, { bold: true, fill: 'E5E7EB' }),
        createCell(`${totals.pointsByFormat.total.toFixed(1).replace('.', ',')} đ`, { bold: true, fill: 'E5E7EB' }),
        createCell(`${totals.grandTotalQuestions} câu`, { bold: true, fill: 'E5E7EB' }),
      ],
    }),
    new TableRow({
      children: [
        createCell('Tổng điểm', { bold: true, colSpan: 3, fill: 'FEF3C7' }),
        createCell(totals.pointsByFormatAndLevel?.multipleChoice.recognition ? `${totals.pointsByFormatAndLevel.multipleChoice.recognition.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.multipleChoice.comprehension ? `${totals.pointsByFormatAndLevel.multipleChoice.comprehension.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.multipleChoice.application ? `${totals.pointsByFormatAndLevel.multipleChoice.application.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.trueFalse.recognition ? `${totals.pointsByFormatAndLevel.trueFalse.recognition.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.trueFalse.comprehension ? `${totals.pointsByFormatAndLevel.trueFalse.comprehension.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.trueFalse.application ? `${totals.pointsByFormatAndLevel.trueFalse.application.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.shortAnswer.recognition ? `${totals.pointsByFormatAndLevel.shortAnswer.recognition.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.shortAnswer.comprehension ? `${totals.pointsByFormatAndLevel.shortAnswer.comprehension.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.shortAnswer.application ? `${totals.pointsByFormatAndLevel.shortAnswer.application.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.essay.recognition ? `${totals.pointsByFormatAndLevel.essay.recognition.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.essay.comprehension ? `${totals.pointsByFormatAndLevel.essay.comprehension.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.essay.application ? `${totals.pointsByFormatAndLevel.essay.application.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(`${totals.pointsByLevel.recognition.toFixed(2).replace('.', ',')}`, { bold: true, fill: 'E5E7EB' }),
        createCell(`${totals.pointsByLevel.comprehension.toFixed(2).replace('.', ',')}`, { bold: true, fill: 'E5E7EB' }),
        createCell(`${totals.pointsByLevel.application.toFixed(2).replace('.', ',')}`, { bold: true, fill: 'E5E7EB' }),
        createCell(`${totals.pointsByFormat.total.toFixed(2).replace('.', ',')} đ`, { bold: true, fill: 'E5E7EB' }),
        createCell('100%', { bold: true, fill: 'E5E7EB' }),
      ],
    }),
    new TableRow({
      children: [
        createCell('Tổng số điểm', { bold: true, colSpan: 3, fill: 'F3F4F6' }),
        createCell(`${totals.pointsByFormat.multipleChoice.toFixed(2).replace('.', ',')} đ`, { bold: true, colSpan: 3 }),
        createCell(`${totals.pointsByFormat.trueFalse.toFixed(2).replace('.', ',')} đ`, { bold: true, colSpan: 3 }),
        createCell(`${totals.pointsByFormat.shortAnswer.toFixed(2).replace('.', ',')} đ`, { bold: true, colSpan: 3 }),
        createCell(`${totals.pointsByFormat.essay.toFixed(2).replace('.', ',')} đ`, { bold: true, colSpan: 3 }),
        createCell(`${totals.pointsByLevel.recognition.toFixed(1).replace('.', ',')}`, { bold: true, fill: 'E5E7EB' }),
        createCell(`${totals.pointsByLevel.comprehension.toFixed(1).replace('.', ',')}`, { bold: true, fill: 'E5E7EB' }),
        createCell(`${totals.pointsByLevel.application.toFixed(1).replace('.', ',')}`, { bold: true, fill: 'E5E7EB' }),
        createCell(`${totals.pointsByFormat.total.toFixed(1).replace('.', ',')} đ`, { bold: true, fill: 'E5E7EB' }),
        createCell('100%', { bold: true, fill: 'E5E7EB' }),
      ],
    }),
    new TableRow({
      children: [
        createCell('Tỉ lệ %', { bold: true, colSpan: 3, fill: 'F3F4F6' }),
        createCell(`${totals.ratioByFormat.multipleChoice}%`, { bold: true, colSpan: 3 }),
        createCell(`${totals.ratioByFormat.trueFalse}%`, { bold: true, colSpan: 3 }),
        createCell(`${totals.ratioByFormat.shortAnswer}%`, { bold: true, colSpan: 3 }),
        createCell(`${totals.ratioByFormat.essay}%`, { bold: true, colSpan: 3 }),
        createCell(`${totals.ratioByLevel.recognition}%`, { bold: true, fill: 'E5E7EB' }),
        createCell(`${totals.ratioByLevel.comprehension}%`, { bold: true, fill: 'E5E7EB' }),
        createCell(`${totals.ratioByLevel.application}%`, { bold: true, fill: 'E5E7EB' }),
        createCell('100%', { bold: true, fill: 'E5E7EB' }),
        createCell('100%', { bold: true, fill: 'E5E7EB' }),
      ],
    }),
  ];

  // --- BUILD BẢN ĐẶC TẢ TABLE ---
  const specHeaders: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: [
        createCell('TT', { bold: true, rowSpan: 3, widthPercent: 3, fill: 'F3F4F6' }),
        createCell('Chủ đề/Chương', { bold: true, rowSpan: 3, widthPercent: 14, fill: 'F3F4F6' }),
        createCell('Nội dung/đơn vị kiến thức', { bold: true, rowSpan: 3, widthPercent: 15, fill: 'F3F4F6' }),
        createCell('Yêu cầu cần đạt', { bold: true, rowSpan: 3, widthPercent: 36, fill: 'F3F4F6' }),
        createCell('Số câu hỏi ở các mức độ đánh giá', { bold: true, colSpan: 12, fill: 'E5E7EB' }),
      ],
    }),
    new TableRow({
      tableHeader: true,
      children: [
        createCell('TNKQ', { bold: true, colSpan: 9, fill: 'F9FAFB' }),
        createCell('Tự luận', { bold: true, colSpan: 3, fill: 'F9FAFB' }),
      ],
    }),
    new TableRow({
      tableHeader: true,
      children: [
        createCell('Nhiều lựa chọn', { bold: true, colSpan: 3, fill: 'F9FAFB' }),
        createCell('“Đúng – Sai”', { bold: true, colSpan: 3, fill: 'F9FAFB' }),
        createCell('Trả lời ngắn', { bold: true, colSpan: 3, fill: 'F9FAFB' }),
        createCell('Biết', { bold: true, fill: 'F9FAFB' }),
        createCell('Hiểu', { bold: true, fill: 'F9FAFB' }),
        createCell('Vận dụng', { bold: true, fill: 'F9FAFB' }),
      ],
    }),
  ];

  const specDataRows: TableRow[] = items.flatMap((item, idx) => {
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
    const levelSubRows = isUserCustom
      ? rawSubRows.filter((r) => r.text.length > 0 || r.hasQ)
      : rawSubRows;
    if (levelSubRows.length === 0) levelSubRows.push(rawSubRows[0]);
    const unitRowSpan = levelSubRows.length;

    const cellNote = (count: number, note?: string, isCurrentLevel = true) => {
      if (!isCurrentLevel || !count) return '';
      return note ? `${count}\n(${note})` : `${count}`;
    };

    return levelSubRows.map((subRow, subIdx) => {
      const isFirstLevel = subIdx === 0;
      const rowCells: TableCell[] = [];

      if (isFirstLevel) {
        rowCells.push(
          createCell(`${idx + 1}`, { widthPercent: 3, rowSpan: unitRowSpan }),
          createCell(item.topicName, { align: AlignmentType.LEFT, widthPercent: 14, rowSpan: unitRowSpan }),
          createCell(item.unitName, { align: AlignmentType.LEFT, widthPercent: 15, rowSpan: unitRowSpan })
        );
      }

      rowCells.push(
        createCell(subRow.text, { align: AlignmentType.LEFT, widthPercent: 36, fontSize: 16 }),
        // Multiple choice (Biết, Hiểu, VD)
        createCell(cellNote(item.multipleChoice.recognition, item.multipleChoice.note, subRow.key === 'recognition')),
        createCell(cellNote(item.multipleChoice.comprehension, undefined, subRow.key === 'comprehension')),
        createCell(cellNote(item.multipleChoice.application, undefined, subRow.key === 'application')),
        // True false (Biết, Hiểu, VD)
        createCell(cellNote(item.trueFalse.recognition, item.trueFalse.note, subRow.key === 'recognition')),
        createCell(cellNote(item.trueFalse.comprehension, undefined, subRow.key === 'comprehension')),
        createCell(cellNote(item.trueFalse.application, undefined, subRow.key === 'application')),
        // Short answer (Biết, Hiểu, VD)
        createCell(cellNote(item.shortAnswer.recognition, item.shortAnswer.note, subRow.key === 'recognition')),
        createCell(cellNote(item.shortAnswer.comprehension, undefined, subRow.key === 'comprehension')),
        createCell(cellNote(item.shortAnswer.application, undefined, subRow.key === 'application')),
        // Essay (Biết, Hiểu, VD)
        createCell(
          cellNote(
            item.essay.recognition,
            item.essayScores?.recognition
              ? `${item.essayScores.recognition.toString().replace('.', ',')}đ`
              : item.essay.note,
            subRow.key === 'recognition'
          )
        ),
        createCell(
          cellNote(
            item.essay.comprehension,
            item.essayScores?.comprehension
              ? `${item.essayScores.comprehension.toString().replace('.', ',')}đ`
              : undefined,
            subRow.key === 'comprehension'
          )
        ),
        createCell(
          cellNote(
            item.essay.application,
            item.essayScores?.application
              ? `${item.essayScores.application.toString().replace('.', ',')}đ`
              : undefined,
            subRow.key === 'application'
          )
        )
      );

      return new TableRow({ children: rowCells });
    });
  });

  const specSummaryRows: TableRow[] = [
    new TableRow({
      children: [
        createCell('Tổng số câu', { bold: true, colSpan: 4, fill: 'F3F4F6' }),
        createCell(`${totals.mcRec || ''}`, { bold: true }),
        createCell(`${totals.mcComp || ''}`, { bold: true }),
        createCell(`${totals.mcApp || ''}`, { bold: true }),
        createCell(`${totals.tfRec || ''}`, { bold: true }),
        createCell(`${totals.tfComp || ''}`, { bold: true }),
        createCell(`${totals.tfApp || ''}`, { bold: true }),
        createCell(`${totals.saRec || ''}`, { bold: true }),
        createCell(`${totals.saComp || ''}`, { bold: true }),
        createCell(`${totals.saApp || ''}`, { bold: true }),
        createCell(`${totals.esRec || ''}`, { bold: true }),
        createCell(`${totals.esComp || ''}`, { bold: true }),
        createCell(`${totals.esApp || ''}`, { bold: true }),
      ],
    }),
    new TableRow({
      children: [
        createCell('Tổng điểm', { bold: true, colSpan: 4, fill: 'FEF3C7' }),
        createCell(totals.pointsByFormatAndLevel?.multipleChoice.recognition ? `${totals.pointsByFormatAndLevel.multipleChoice.recognition.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.multipleChoice.comprehension ? `${totals.pointsByFormatAndLevel.multipleChoice.comprehension.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.multipleChoice.application ? `${totals.pointsByFormatAndLevel.multipleChoice.application.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.trueFalse.recognition ? `${totals.pointsByFormatAndLevel.trueFalse.recognition.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.trueFalse.comprehension ? `${totals.pointsByFormatAndLevel.trueFalse.comprehension.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.trueFalse.application ? `${totals.pointsByFormatAndLevel.trueFalse.application.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.shortAnswer.recognition ? `${totals.pointsByFormatAndLevel.shortAnswer.recognition.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.shortAnswer.comprehension ? `${totals.pointsByFormatAndLevel.shortAnswer.comprehension.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.shortAnswer.application ? `${totals.pointsByFormatAndLevel.shortAnswer.application.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.essay.recognition ? `${totals.pointsByFormatAndLevel.essay.recognition.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.essay.comprehension ? `${totals.pointsByFormatAndLevel.essay.comprehension.toFixed(2).replace('.', ',')}` : '', { bold: true }),
        createCell(totals.pointsByFormatAndLevel?.essay.application ? `${totals.pointsByFormatAndLevel.essay.application.toFixed(2).replace('.', ',')}` : '', { bold: true }),
      ],
    }),
    new TableRow({
      children: [
        createCell('Tổng số điểm', { bold: true, colSpan: 4, fill: 'F3F4F6' }),
        createCell(`${totals.pointsByFormat.multipleChoice.toFixed(1).replace('.', ',')}`, { bold: true, colSpan: 3 }),
        createCell(`${totals.pointsByFormat.trueFalse.toFixed(1).replace('.', ',')}`, { bold: true, colSpan: 3 }),
        createCell(`${totals.pointsByFormat.shortAnswer.toFixed(1).replace('.', ',')}`, { bold: true, colSpan: 3 }),
        createCell(`${totals.pointsByFormat.essay.toFixed(1).replace('.', ',')}`, { bold: true, colSpan: 3 }),
      ],
    }),
    new TableRow({
      children: [
        createCell('Tỉ lệ %', { bold: true, colSpan: 4, fill: 'F3F4F6' }),
        createCell(`${totals.ratioByFormat.multipleChoice}%`, { bold: true, colSpan: 3 }),
        createCell(`${totals.ratioByFormat.trueFalse}%`, { bold: true, colSpan: 3 }),
        createCell(`${totals.ratioByFormat.shortAnswer}%`, { bold: true, colSpan: 3 }),
        createCell(`${totals.ratioByFormat.essay}%`, { bold: true, colSpan: 3 }),
      ],
    }),
  ];

  return [
    // Header Top
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({ text: `${plan.titleInfo.departmentName.toUpperCase()}\n`, bold: true, size: 20 }),
        new TextRun({ text: `${plan.titleInfo.schoolName.toUpperCase()}\n\n`, bold: true, size: 22 }),
        new TextRun({ text: 'PHỤ LỤC\n', bold: true, size: 22 }),
        new TextRun({
          text: '(Kèm theo Công văn số 7991/BGDĐT-GDTrH ngày 17/12/2024 của Bộ GDĐT)\n\n',
          italics: true,
          size: 20,
        }),
      ],
    }),

    // Heading 1: Ma trận
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 100, after: 150 },
      children: [
        new TextRun({ text: '1. MA TRẬN ĐỀ KIỂM TRA ĐỊNH KÌ\n', bold: true, size: 26 }),
        new TextRun({
          text: `Môn: ${plan.titleInfo.subject} - Lớp: ${plan.titleInfo.grade} | Năm học: ${plan.titleInfo.academicYear} | Thời gian: ${plan.titleInfo.durationMinutes} phút`,
          italics: true,
          size: 20,
        }),
      ],
    }),

    // Matrix Table
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [...matrixHeaders, ...matrixDataRows, ...matrixSummaryRows],
    }),

    // Matrix Notes
    new Paragraph({
      spacing: { before: 150, after: 200 },
      children: [
        new TextRun({
          text: '² Mỗi câu hỏi bao gồm 4 ý nhỏ, mỗi ý học sinh phải chọn đúng hoặc sai.\n',
          italics: true,
          size: 18,
        }),
        new TextRun({
          text: '³ Đối với môn học không sử dụng dạng này thì chuyển toàn bộ số điểm cho dạng “Đúng – Sai” hoặc Tự luận.\n',
          italics: true,
          size: 18,
        }),
        new TextRun({
          text: '⁴ Có ở trong một số ô của ma trận, thể hiện số câu hỏi hoặc câu hỏi số bao nhiêu.\n',
          italics: true,
          size: 18,
        }),
        new TextRun({
          text: '⁵ Lựa chọn sao cho được khoảng 3,0 điểm, tương ứng với tỉ lệ khoảng 30%; tương tự như thế đối với các dạng khác.\n',
          italics: true,
          size: 18,
        }),
      ],
    }),

    // Page Break to Spec Table
    new Paragraph({
      pageBreakBefore: true,
      alignment: AlignmentType.CENTER,
      spacing: { before: 100, after: 150 },
      children: [
        new TextRun({ text: '2. BẢN ĐẶC TẢ ĐỀ KIỂM TRA ĐỊNH KÌ\n', bold: true, size: 26 }),
        new TextRun({
          text: `Môn: ${plan.titleInfo.subject} - Lớp: ${plan.titleInfo.grade} | Năm học: ${plan.titleInfo.academicYear} | Thời gian: ${plan.titleInfo.durationMinutes} phút`,
          italics: true,
          size: 20,
        }),
      ],
    }),

    // Spec Table
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [...specHeaders, ...specDataRows, ...specSummaryRows],
    }),

    // Spec Notes
    new Paragraph({
      spacing: { before: 150, after: 300 },
      children: [
        new TextRun({
          text: '⁶ Có ở trong một số ô của bản đặc tả, ghi tắt tên của năng lực (đã được quy định trong chương trình môn học/hoạt động giáo dục).\n',
          italics: true,
          size: 18,
        }),
      ],
    }),

    // Signatures
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: { style: BorderStyle.NONE },
        bottom: { style: BorderStyle.NONE },
        left: { style: BorderStyle.NONE },
        right: { style: BorderStyle.NONE },
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: 'TỔ TRƯỞNG CHUYÊN MÔN\n(Ký và ghi rõ họ tên)', bold: true })],
                }),
              ],
            }),
            new TableCell({
              borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: 'NGƯỜI RA ĐỀ\n(Ký và ghi rõ họ tên)', bold: true })],
                }),
              ],
            }),
            new TableCell({
              borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: 'DUYỆT CỦA BẢN GIÁM HIỆU\n(Ký, đóng dấu)', bold: true })],
                }),
              ],
            }),
          ],
        }),
      ],
    }),
  ];
}

export async function exportExamToWord(plan: FullExamPlan) {
  const children = buildMatrixAndSpecParagraphs(plan);
  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: 'Times New Roman',
            size: 22, // 11pt
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 720, // 0.5 inch
              right: 720,
              bottom: 720,
              left: 720,
            },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const cleanSubject = plan.titleInfo.subject.replace(/[^a-zA-Z0-9\p{L}]/gu, '_');
  saveAs(blob, `Ma_tran_va_Ban_dac_ta_CV7991_${cleanSubject}_Lop${plan.titleInfo.grade}.docx`);
}
