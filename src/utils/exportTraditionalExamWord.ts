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
  Header,
  Footer,
  PageNumber,
  PageOrientation,
  ImageRun,
} from 'docx';
import { saveAs } from 'file-saver';
import { FullTraditionalExamDossier } from '../types/traditionalExam';
import { calculateTraditionalTotals, splitQuestionCodeForTNAndTL } from './traditionalCalculations';
import { resolveQuestionImagePngBuffer } from './exportExamPaperWord';
import { isQuestionWithDiagram, isAnswerWithDiagram, fixVietnameseText, cleanLearningObjectives } from './vietnameseHelper';
import { ensureTraditionalLearningObjectives } from './gdpt2018';


async function buildTraditionalImageParagraphs(opts: {
  imageSvg?: string;
  imageUrl?: string;
  questionText?: string;
  imageDescription?: string;
  subject?: string;
  grade?: string;
  captionFallback: string;
  captionColor?: string;
  wrapParens?: boolean;
}): Promise<Paragraph[]> {
  const imgBuffer = await resolveQuestionImagePngBuffer({
    imageSvg: opts.imageSvg,
    imageUrl: opts.imageUrl,
    questionText: opts.questionText,
    imageDescription: opts.imageDescription,
    subject: opts.subject,
    grade: opts.grade,
    maxWidth: 360,
  });
  if (!imgBuffer || !imgBuffer.data || imgBuffer.data.length === 0) return [];
  const ratio = Math.min(1, 380 / Math.max(1, imgBuffer.width), 240 / Math.max(1, imgBuffer.height));
  const captionText = fixVietnameseText(opts.imageDescription || opts.captionFallback);
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 60, after: 40 },
      children: [
        new ImageRun({
          type: 'png',
          data: imgBuffer.data,
          transformation: {
            width: Math.max(1, Math.round(imgBuffer.width * ratio)),
            height: Math.max(1, Math.round(imgBuffer.height * ratio)),
          },
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 60 },
      children: [
        new TextRun({
          text: opts.wrapParens ? `(${captionText})` : captionText,
          italics: true,
          size: 18,
          font: 'Times New Roman',
          color: opts.captionColor || '555555',
        }),
      ],
    }),
  ];
}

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
    widthDxa?: number;
    italic?: boolean;
    fontSize?: number;
    color?: string;
  } = {}
): TableCell {
  const lines = text.split('\n');
  const paragraphs = lines.map((line) => {
    return new Paragraph({
      alignment: options.align || AlignmentType.CENTER,
      spacing: { before: 20, after: 20, line: 200 },
      children: [
        new TextRun({
          text: line,
          bold: options.bold,
          italics: options.italic,
          size: options.fontSize || 18, // 9pt
          color: options.color || '000000',
          font: 'Times New Roman',
        }),
      ],
    });
  });

  let widthConfig: any = undefined;
  if (options.widthDxa) {
    widthConfig = { size: options.widthDxa, type: WidthType.DXA };
  } else if (options.widthPercent) {
    widthConfig = { size: options.widthPercent * 100, type: WidthType.PERCENTAGE };
  }

  return new TableCell({
    rowSpan: options.rowSpan,
    columnSpan: options.colSpan,
    shading: options.fill ? { fill: options.fill } : undefined,
    borders: TABLE_BORDER,
    verticalAlign: VerticalAlign.CENTER,
    width: widthConfig,
    margins: { top: 40, bottom: 40, left: 60, right: 60 },
    children: paragraphs,
  });
}

export async function exportTraditionalExamToWord(
  dossier: FullTraditionalExamDossier,
  exportType: 'full' | 'exam_only' | 'matrix_spec_only' = 'full'
) {
  const { titleInfo, scoreConfig, items, examPaper } = dossier;
  const totals = calculateTraditionalTotals(items, scoreConfig.pointPerMC, 1.0, scoreConfig.totalScore);
  const totalPercentDisplay = `${totals.recPercent + totals.compPercent + totals.appPercent + totals.advPercent}%`;

  const sections: any[] = [];

  // Group items by topic for rowspan in matrix and spec
  const topicGroups: { [key: string]: typeof items } = {};
  items.forEach((item) => {
    const key = `${item.topicIndex}_${item.topicName}`;
    if (!topicGroups[key]) topicGroups[key] = [];
    topicGroups[key].push(item);
  });

  // ==========================================
  // SECTION 1 & 2: MA TRẬN & BẢN ĐẶC TẢ
  // ==========================================
  if (exportType === 'full' || exportType === 'matrix_spec_only') {
    const matrixDocChildren: (Paragraph | Table)[] = [];

    // Header text
    matrixDocChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 60 },
        children: [
          new TextRun({
            text: `KHUNG MA TRẬN VÀ ĐẶC TẢ ${titleInfo.examTitle.toUpperCase()}`,
            bold: true,
            size: 24, // 12pt
            font: 'Times New Roman',
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 120 },
        children: [
          new TextRun({
            text: `MÔN ${titleInfo.subject.toUpperCase()} LỚP ${titleInfo.grade}${titleInfo.subField ? ` (${titleInfo.subField.toUpperCase()})` : ''}`,
            bold: true,
            size: 24,
            font: 'Times New Roman',
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 0, after: 40 },
        children: [
          new TextRun({
            text: `- Thời điểm kiểm tra: `,
            bold: true,
            size: 20,
            font: 'Times New Roman',
          }),
          new TextRun({
            text: titleInfo.examTiming || `Kiểm tra định kì môn ${titleInfo.subject} lớp ${titleInfo.grade}`,
            size: 20,
            font: 'Times New Roman',
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 0, after: 40 },
        children: [
          new TextRun({
            text: `- Thời gian làm bài: `,
            bold: true,
            size: 20,
            font: 'Times New Roman',
          }),
          new TextRun({
            text: `${titleInfo.durationMinutes} phút.`,
            size: 20,
            font: 'Times New Roman',
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 0, after: 40 },
        children: [
          new TextRun({
            text: `- Hình thức kiểm tra: `,
            bold: true,
            size: 20,
            font: 'Times New Roman',
          }),
          new TextRun({
            text: (() => {
              if (titleInfo.examFormat) return titleInfo.examFormat;
              if (totals.totalTN > 0 && totals.totalTL > 0) {
                return `Kết hợp giữa trắc nghiệm và tự luận (tỉ lệ ${totals.mcPercent}% trắc nghiệm, ${totals.essayPercent}% tự luận).`;
              }
              if (totals.totalTN > 0) {
                return `Trắc nghiệm khách quan (100% trắc nghiệm).`;
              }
              return `Tự luận (100% tự luận).`;
            })(),
            size: 20,
            font: 'Times New Roman',
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 0, after: 80 },
        children: [
          new TextRun({
            text: (() => {
              const mcParts = [
                totals.recTN > 0 ? `Nhận biết: ${totals.recTN} câu` : '',
                totals.compTN > 0 ? `Thông hiểu: ${totals.compTN} câu` : '',
                totals.appTN > 0 ? `Vận dụng: ${totals.appTN} câu` : '',
                totals.advTN > 0 ? `Vận dụng cao: ${totals.advTN} câu` : '',
              ].filter(Boolean);
              const tlParts = [
                totals.recTL > 0 ? `Nhận biết: ${totals.recTL} câu` : '',
                totals.compTL > 0 ? `Thông hiểu: ${totals.compTL} câu` : '',
                totals.appTL > 0 ? `Vận dụng: ${totals.appTL} câu` : '',
                totals.advTL > 0 ? `Vận dụng cao: ${totals.advTL} câu` : '',
              ].filter(Boolean);

              const lines = [
                `- Cấu trúc:`,
                `  + Mức độ đề: ${totals.recPercent}% Nhận biết; ${totals.compPercent}% Thông hiểu; ${totals.appPercent}% Vận dụng; ${totals.advPercent}% Vận dụng cao.`,
              ];
              if (totals.totalTN > 0) {
                lines.push(
                  `  + Phần trắc nghiệm: ${totals.mcScore.toLocaleString('vi-VN')} điểm (gồm ${totals.totalTN} câu hỏi${mcParts.length ? `: ${mcParts.join(', ')}` : ''}), mỗi câu ${scoreConfig.pointPerMC.toLocaleString('vi-VN')} điểm${totals.totalTL > 0 ? ';' : '.'}`
                );
              }
              if (totals.totalTL > 0) {
                lines.push(
                  `  + Phần tự luận: ${totals.essayScore.toLocaleString('vi-VN')} điểm (${totals.totalTL} câu${tlParts.length ? `: ${tlParts.join(', ')}` : ''}).`
                );
              }
              return lines.join('\n');
            })(),
            size: 20,
            font: 'Times New Roman',
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 80, after: 120 },
        children: [
          new TextRun({
            text: `KHUNG MA TRẬN`,
            bold: true,
            size: 22,
            font: 'Times New Roman',
          }),
        ],
      })
    );

    // Build Matrix Table
    // Landscape A4 width: 16838 dxa, margin: 850*2 = 1700 dxa -> table width: 15138 dxa
    const MATRIX_COL_WIDTHS = [600, 2400, 3500, 750, 750, 750, 750, 750, 750, 750, 750, 800, 800, 838];
    const matrixRows: TableRow[] = [];

    // Header row 1
    matrixRows.push(
      new TableRow({
        tableHeader: true,
        children: [
          createCell('STT', { bold: true, rowSpan: 3, widthDxa: 600, fill: 'F1F5F9' }),
          createCell('Nội dung\nkiến thức', { bold: true, rowSpan: 3, widthDxa: 2400, fill: 'F1F5F9' }),
          createCell('Đơn vị kiến thức', { bold: true, rowSpan: 3, widthDxa: 3500, fill: 'F1F5F9' }),
          createCell('MỨC ĐỘ ĐÁNH GIÁ', { bold: true, colSpan: 8, widthDxa: 6000, fill: 'F1F5F9' }),
          createCell('Tổng số câu\nTN / Tổng số ý\nTL', { bold: true, colSpan: 2, widthDxa: 1600, fill: 'F1F5F9' }),
          createCell('Điểm\nsố', { bold: true, rowSpan: 3, widthDxa: 838, fill: 'F1F5F9' }),
        ],
      })
    );

    // Header row 2
    matrixRows.push(
      new TableRow({
        tableHeader: true,
        children: [
          createCell('Nhận\nbiết', { bold: true, colSpan: 2, widthDxa: 1500, fill: 'F8FAFC' }),
          createCell('Thông\nhiểu', { bold: true, colSpan: 2, widthDxa: 1500, fill: 'F8FAFC' }),
          createCell('Vận dụng', { bold: true, colSpan: 2, widthDxa: 1500, fill: 'F8FAFC' }),
          createCell('Vận dụng\ncao', { bold: true, colSpan: 2, widthDxa: 1500, fill: 'F8FAFC' }),
          createCell('TN', { bold: true, rowSpan: 2, widthDxa: 800, fill: 'F8FAFC' }),
          createCell('TL', { bold: true, rowSpan: 2, widthDxa: 800, fill: 'F8FAFC' }),
        ],
      })
    );

    // Header row 3 (Sub-levels: TN TL TN TL TN TL TN TL)
    matrixRows.push(
      new TableRow({
        tableHeader: true,
        children: [
          createCell('TN', { bold: true, widthDxa: 750, fill: 'F1F5F9' }),
          createCell('TL', { bold: true, widthDxa: 750, fill: 'F1F5F9' }),
          createCell('TN', { bold: true, widthDxa: 750, fill: 'F1F5F9' }),
          createCell('TL', { bold: true, widthDxa: 750, fill: 'F1F5F9' }),
          createCell('TN', { bold: true, widthDxa: 750, fill: 'F1F5F9' }),
          createCell('TL', { bold: true, widthDxa: 750, fill: 'F1F5F9' }),
          createCell('TN', { bold: true, widthDxa: 750, fill: 'F1F5F9' }),
          createCell('TL', { bold: true, widthDxa: 750, fill: 'F1F5F9' }),
        ],
      })
    );

    // Body rows
    Object.keys(topicGroups).forEach((topicKey) => {
      const groupItems = topicGroups[topicKey];
      const topicIndex = groupItems[0].topicIndex;
      const topicName = groupItems[0].topicName;

      let renderedSubtopicHeader = '';

      groupItems.forEach((it, idx) => {
        const isFirstInTopic = idx === 0;
        const rowCells: TableCell[] = [];

        if (isFirstInTopic) {
          rowCells.push(
            createCell(String(topicIndex), { bold: true, rowSpan: groupItems.length, widthDxa: 600, align: AlignmentType.CENTER }),
            createCell(topicName, { bold: true, rowSpan: groupItems.length, widthDxa: 2400, align: AlignmentType.LEFT })
          );
        }

        let unitDisplay = it.unitCode ? `${it.unitCode} ${it.unitName}` : it.unitName;
        if (it.subTopicHeader && it.subTopicHeader !== renderedSubtopicHeader) {
          renderedSubtopicHeader = it.subTopicHeader;
          unitDisplay = `[${it.subTopicHeader}]\n${unitDisplay}`;
        }

        rowCells.push(
          createCell(unitDisplay, {
            align: AlignmentType.LEFT,
            widthDxa: 3500,
            bold: !!it.subTopicHeader && unitDisplay.startsWith('['),
            color: it.subTopicHeader && unitDisplay.startsWith('[') ? 'B91C1C' : '000000',
          }),
          // Nhận biết
          createCell(it.recognition?.tn ? String(it.recognition.tn) : '', { widthDxa: 750 }),
          createCell(it.recognition?.tl ? String(it.recognition.tl) : '', { widthDxa: 750 }),
          // Thông hiểu
          createCell(it.comprehension?.tn ? String(it.comprehension.tn) : '', { widthDxa: 750 }),
          createCell(it.comprehension?.tl ? String(it.comprehension.tl) : '', { widthDxa: 750 }),
          // Vận dụng
          createCell(it.application?.tn ? String(it.application.tn) : '', { widthDxa: 750 }),
          createCell(it.application?.tl ? String(it.application.tl) : '', { widthDxa: 750 }),
          // Vận dụng cao
          createCell(it.advanced?.tn ? String(it.advanced.tn) : '', { widthDxa: 750 }),
          createCell(it.advanced?.tl ? String(it.advanced.tl) : '', { widthDxa: 750 })
        );

        // Row total TN & TL
        const rowTN = (it.recognition?.tn || 0) + (it.comprehension?.tn || 0) + (it.application?.tn || 0) + (it.advanced?.tn || 0);
        const rowTL = (it.recognition?.tl || 0) + (it.comprehension?.tl || 0) + (it.application?.tl || 0) + (it.advanced?.tl || 0);

        rowCells.push(
          createCell(rowTN > 0 ? String(rowTN) : '', { widthDxa: 800 }),
          createCell(rowTL > 0 ? String(rowTL) : '', { widthDxa: 800 })
        );

        // Row score
        const rowScore = it.rowScore !== undefined ? it.rowScore : Number((rowTN * scoreConfig.pointPerMC + rowTL * 1.0).toFixed(2));
        rowCells.push(createCell(rowScore > 0 ? `${rowScore.toLocaleString('vi-VN')}đ` : '', { widthDxa: 838, bold: true }));

        matrixRows.push(new TableRow({ children: rowCells }));
      });
    });

    // Summary Rows
    // 1. Tổng
    matrixRows.push(
      new TableRow({
        children: [
          createCell('Tổng', { bold: true, colSpan: 3, widthDxa: 6500, align: AlignmentType.CENTER, fill: 'F1F5F9' }),
          createCell(totals.recTN > 0 ? String(totals.recTN) : '', { bold: true, widthDxa: 750, fill: 'F1F5F9' }),
          createCell(totals.recTL > 0 ? String(totals.recTL) : '', { bold: true, widthDxa: 750, fill: 'F1F5F9' }),
          createCell(totals.compTN > 0 ? String(totals.compTN) : '', { bold: true, widthDxa: 750, fill: 'F1F5F9' }),
          createCell(totals.compTL > 0 ? String(totals.compTL) : '', { bold: true, widthDxa: 750, fill: 'F1F5F9' }),
          createCell(totals.appTN > 0 ? String(totals.appTN) : '', { bold: true, widthDxa: 750, fill: 'F1F5F9' }),
          createCell(totals.appTL > 0 ? String(totals.appTL) : '', { bold: true, widthDxa: 750, fill: 'F1F5F9' }),
          createCell(totals.advTN > 0 ? String(totals.advTN) : '', { bold: true, widthDxa: 750, fill: 'F1F5F9' }),
          createCell(totals.advTL > 0 ? String(totals.advTL) : '', { bold: true, widthDxa: 750, fill: 'F1F5F9' }),
          createCell(totals.totalTN > 0 ? String(totals.totalTN) : '', { bold: true, widthDxa: 800, fill: 'E2E8F0' }),
          createCell(totals.totalTL > 0 ? String(totals.totalTL) : '', { bold: true, widthDxa: 800, fill: 'E2E8F0' }),
          createCell(`${totals.totalScore.toLocaleString('vi-VN')}đ`, { bold: true, widthDxa: 838, fill: 'E2E8F0' }),
        ],
      })
    );

    // 2. Tỉ lệ (%)
    matrixRows.push(
      new TableRow({
        children: [
          createCell('Tỉ lệ (%)', { bold: true, colSpan: 3, widthDxa: 6500, align: AlignmentType.CENTER, fill: 'F8FAFC' }),
          createCell(`${totals.recPercent}%`, { bold: true, colSpan: 2, widthDxa: 1500, fill: 'F8FAFC' }),
          createCell(`${totals.compPercent}%`, { bold: true, colSpan: 2, widthDxa: 1500, fill: 'F8FAFC' }),
          createCell(`${totals.appPercent}%`, { bold: true, colSpan: 2, widthDxa: 1500, fill: 'F8FAFC' }),
          createCell(`${totals.advPercent}%`, { bold: true, colSpan: 2, widthDxa: 1500, fill: 'F8FAFC' }),
          createCell(totalPercentDisplay, { bold: true, colSpan: 3, widthDxa: 2438, fill: 'F8FAFC' }),
        ],
      })
    );

    // 3. Tỉ lệ chung (%)
    matrixRows.push(
      new TableRow({
        children: [
          createCell('Tỉ lệ chung (%)', { bold: true, colSpan: 3, widthDxa: 6500, align: AlignmentType.CENTER, fill: 'F1F5F9' }),
          createCell(`${totals.mcPercent}% Trắc nghiệm`, { bold: true, colSpan: 4, widthDxa: 3000, fill: 'F1F5F9' }),
          createCell(`${totals.essayPercent}% Tự luận`, { bold: true, colSpan: 4, widthDxa: 3000, fill: 'F1F5F9' }),
          createCell(totalPercentDisplay, { bold: true, colSpan: 3, widthDxa: 2438, fill: 'F1F5F9' }),
        ],
      })
    );

    const matrixTable = new Table({
      width: { size: 15138, type: WidthType.DXA },
      columnWidths: MATRIX_COL_WIDTHS,
      rows: matrixRows,
    });
    matrixDocChildren.push(matrixTable);

    // ------------------------------------------
    // BẢN ĐẶC TẢ
    // ------------------------------------------
    matrixDocChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 240, after: 120 },
        children: [
          new TextRun({
            text: `2. BẢN ĐẶC TẢ ${titleInfo.examTitle.toUpperCase()}`,
            bold: true,
            size: 22,
            font: 'Times New Roman',
          }),
        ],
      })
    );

    // 15 cột đồng nhất với Khung Ma Trận: TT, Nội dung, Đơn vị KT, YCCĐ, 8 cột (NB TN|TL, TH TN|TL, VD TN|TL, VDC TN|TL), Tổng TN, Tổng TL, Điểm số
    const SPEC_COL_WIDTHS = [450, 1700, 1950, 4288, 520, 620, 520, 620, 520, 620, 520, 620, 520, 620, 650];
    const specRows: TableRow[] = [];

    // Header row 1
    specRows.push(
      new TableRow({
        tableHeader: true,
        children: [
          createCell('TT', { bold: true, rowSpan: 3, widthDxa: 450, fill: 'F1F5F9' }),
          createCell('Nội dung\nkiến thức', { bold: true, rowSpan: 3, widthDxa: 1700, fill: 'F1F5F9' }),
          createCell('Đơn vị kiến thức', { bold: true, rowSpan: 3, widthDxa: 1950, fill: 'F1F5F9' }),
          createCell('Mức độ đánh giá /\nYêu cầu cần đạt', {
            bold: true,
            rowSpan: 3,
            widthDxa: 4288,
            fill: 'F1F5F9',
          }),
          createCell('Số câu hỏi theo mức độ nhận thức', { bold: true, colSpan: 8, widthDxa: 4560, fill: 'F1F5F9' }),
          createCell('Tổng số câu\nTN / TL', { bold: true, colSpan: 2, widthDxa: 1140, fill: 'F1F5F9' }),
          createCell('Điểm\nsố', { bold: true, rowSpan: 3, widthDxa: 650, fill: 'F1F5F9' }),
        ],
      })
    );

    // Header row 2
    specRows.push(
      new TableRow({
        tableHeader: true,
        children: [
          createCell('Nhận biết', { bold: true, colSpan: 2, widthDxa: 1140, fill: 'F8FAFC' }),
          createCell('Thông hiểu', { bold: true, colSpan: 2, widthDxa: 1140, fill: 'F8FAFC' }),
          createCell('Vận dụng', { bold: true, colSpan: 2, widthDxa: 1140, fill: 'F8FAFC' }),
          createCell('Vận dụng cao', { bold: true, colSpan: 2, widthDxa: 1140, fill: 'F8FAFC' }),
          createCell('TN', { bold: true, rowSpan: 2, widthDxa: 520, fill: 'F8FAFC' }),
          createCell('TL', { bold: true, rowSpan: 2, widthDxa: 620, fill: 'F8FAFC' }),
        ],
      })
    );

    // Header row 3
    specRows.push(
      new TableRow({
        tableHeader: true,
        children: [
          createCell('TN', { bold: true, widthDxa: 520, fill: 'F8FAFC' }),
          createCell('TL', { bold: true, widthDxa: 620, fill: 'F8FAFC' }),
          createCell('TN', { bold: true, widthDxa: 520, fill: 'F8FAFC' }),
          createCell('TL', { bold: true, widthDxa: 620, fill: 'F8FAFC' }),
          createCell('TN', { bold: true, widthDxa: 520, fill: 'F8FAFC' }),
          createCell('TL', { bold: true, widthDxa: 620, fill: 'F8FAFC' }),
          createCell('TN', { bold: true, widthDxa: 520, fill: 'F8FAFC' }),
          createCell('TL', { bold: true, widthDxa: 620, fill: 'F8FAFC' }),
        ],
      })
    );

    // Body rows - Tách mỗi mức độ nhận thức thành một dòng bảng (TableRow) riêng có đường kẻ bảng riêng hết cả cột Tổng số câu TN/TL và Điểm số
    Object.keys(topicGroups).forEach((topicKey) => {
      const groupItems = topicGroups[topicKey];
      const topicIndex = groupItems[0].topicIndex;
      const topicName = groupItems[0].topicName;

      let renderedSubtopic = '';

      type LevelKey = 'recognition' | 'comprehension' | 'application' | 'advanced';
      interface WordLevelSubRow {
        key: LevelKey;
        tn: number;
        tl: number;
        text: string;
      }

      const unitSubRowsList = groupItems.map((it) => {
        const recTN = it.recognition?.tn || 0;
        const recTL = it.recognition?.tl || 0;
        const compTN = it.comprehension?.tn || 0;
        const compTL = it.comprehension?.tl || 0;
        const appTN = it.application?.tn || 0;
        const appTL = it.application?.tl || 0;
        const advTN = it.advanced?.tn || 0;
        const advTL = it.advanced?.tl || 0;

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
        const subRows: WordLevelSubRow[] = [];

        if (isUserCustom) {
          const recTxt = fmtObj(fullObj.recognition);
          const compTxt = fmtObj(fullObj.comprehension);
          const appTxt = fmtObj(fullObj.application);
          const advTxt = fmtObj(fullObj.advanced);

          if (hasRec || recTxt) {
            subRows.push({ key: 'recognition', tn: recTN, tl: recTL, text: recTxt ? `Nhận biết:\n${recTxt}` : '' });
          }
          if (hasComp || compTxt) {
            subRows.push({ key: 'comprehension', tn: compTN, tl: compTL, text: compTxt ? `Thông hiểu:\n${compTxt}` : '' });
          }
          if (hasApp || appTxt) {
            subRows.push({ key: 'application', tn: appTN, tl: appTL, text: appTxt ? `Vận dụng:\n${appTxt}` : '' });
          }
          if (hasAdv || advTxt) {
            subRows.push({ key: 'advanced', tn: advTN, tl: advTL, text: advTxt ? `Vận dụng cao:\n${advTxt}` : '' });
          }
          if (subRows.length === 0) {
            subRows.push({ key: 'recognition', tn: recTN, tl: recTL, text: '' });
          }
        } else {
          if ((hasRec || !hasAny) && fullObj.recognition) {
            subRows.push({
              key: 'recognition',
              tn: recTN,
              tl: recTL,
              text: `Nhận biết:\n${fmtObj(fullObj.recognition)}`,
            });
          }
          if ((hasComp || !hasAny) && fullObj.comprehension) {
            subRows.push({
              key: 'comprehension',
              tn: compTN,
              tl: compTL,
              text: `Thông hiểu:\n${fmtObj(fullObj.comprehension)}`,
            });
          }
          if (hasApp && fullObj.application) {
            subRows.push({
              key: 'application',
              tn: appTN,
              tl: appTL,
              text: `Vận dụng:\n${fmtObj(fullObj.application)}`,
            });
          }
          if (hasAdv && fullObj.advanced) {
            subRows.push({
              key: 'advanced',
              tn: advTN,
              tl: advTL,
              text: `Vận dụng cao:\n${fmtObj(fullObj.advanced)}`,
            });
          }

          if (subRows.length === 0) {
            subRows.push({
              key: 'recognition',
              tn: recTN,
              tl: recTL,
              text: '- Thực hiện theo chuẩn kiến thức kĩ năng CT GDPT 2018.',
            });
          }
        }

        return {
          it,
          recTN,
          recTL,
          compTN,
          compTL,
          appTN,
          appTL,
          advTN,
          advTL,
          subRows,
        };
      });

      const topicTotalSubRows = unitSubRowsList.reduce((sum, u) => sum + u.subRows.length, 0);

      unitSubRowsList.forEach((unitData, idx) => {
        const { it, recTN, recTL, compTN, compTL, appTN, appTL, advTN, advTL, subRows } = unitData;
        const isFirstUnit = idx === 0;
        const unitRowSpan = subRows.length;

        let unitText = it.unitCode ? `${it.unitCode}. ${it.unitName}` : it.unitName;
        if (it.subTopicHeader && it.subTopicHeader !== renderedSubtopic) {
          renderedSubtopic = it.subTopicHeader;
          unitText = `[${it.subTopicHeader}]\n${unitText}`;
        }

        const rowTN = recTN + compTN + appTN + advTN;
        const rowTL = recTL + compTL + appTL + advTL;
        const rowTNScore = rowTN * (scoreConfig.pointPerMC || 0.25);
        const rawRowScore = it.rowScore !== undefined ? it.rowScore : rowTNScore + rowTL * 1.0;
        const rowTLScore = Math.max(0, rawRowScore - rowTNScore);
        const perTLPoint = rowTL > 0 ? rowTLScore / rowTL : 1.0;

        const formatTNCellWord = (
          levelKey: LevelKey,
          tnCount: number,
          tlCount: number,
          isCurrentRowLevel: boolean
        ) => {
          if (!isCurrentRowLevel || tnCount <= 0) return '';
          const { tnCode } = splitQuestionCodeForTNAndTL(it.questionCodes?.[levelKey] || '', tnCount, tlCount);
          return tnCode ? `${tnCount}\n(${tnCode})` : String(tnCount);
        };

        const formatTLCellWord = (
          levelKey: LevelKey,
          tnCount: number,
          tlCount: number,
          isCurrentRowLevel: boolean
        ) => {
          if (!isCurrentRowLevel || tlCount <= 0) return '';
          const { tlCode } = splitQuestionCodeForTNAndTL(it.questionCodes?.[levelKey] || '', tnCount, tlCount);
          const pts =
            it.essayScores?.[levelKey] !== undefined
              ? it.essayScores[levelKey]!
              : Number((tlCount * perTLPoint).toFixed(2));
          const base = `${tlCount} (${pts.toLocaleString('vi-VN')}đ)`;
          return tlCode ? `${base}\n(${tlCode})` : base;
        };

        subRows.forEach((subRow, subIdx) => {
          const isFirstLevelOfUnit = subIdx === 0;
          const isFirstRowOfTopic = isFirstUnit && isFirstLevelOfUnit;
          const rowCells: TableCell[] = [];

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

          if (isFirstRowOfTopic) {
            rowCells.push(
              createCell(String(topicIndex), {
                bold: true,
                rowSpan: topicTotalSubRows,
                widthDxa: 450,
                align: AlignmentType.CENTER,
              }),
              createCell(topicName, {
                bold: true,
                rowSpan: topicTotalSubRows,
                widthDxa: 1700,
                align: AlignmentType.LEFT,
              })
            );
          }

          if (isFirstLevelOfUnit) {
            rowCells.push(
              createCell(unitText, {
                align: AlignmentType.LEFT,
                rowSpan: unitRowSpan,
                widthDxa: 1950,
                bold: !!it.subTopicHeader && unitText.startsWith('['),
                color: it.subTopicHeader && unitText.startsWith('[') ? 'B91C1C' : '000000',
              })
            );
          }

          rowCells.push(
            createCell(subRow.text, { align: AlignmentType.LEFT, widthDxa: 4288 }),
            createCell(formatTNCellWord('recognition', recTN, recTL, subRow.key === 'recognition'), { widthDxa: 520 }),
            createCell(formatTLCellWord('recognition', recTN, recTL, subRow.key === 'recognition'), { widthDxa: 620 }),
            createCell(formatTNCellWord('comprehension', compTN, compTL, subRow.key === 'comprehension'), { widthDxa: 520 }),
            createCell(formatTLCellWord('comprehension', compTN, compTL, subRow.key === 'comprehension'), { widthDxa: 620 }),
            createCell(formatTNCellWord('application', appTN, appTL, subRow.key === 'application'), { widthDxa: 520 }),
            createCell(formatTLCellWord('application', appTN, appTL, subRow.key === 'application'), { widthDxa: 620 }),
            createCell(formatTNCellWord('advanced', advTN, advTL, subRow.key === 'advanced'), { widthDxa: 520 }),
            createCell(formatTLCellWord('advanced', advTN, advTL, subRow.key === 'advanced'), { widthDxa: 620 }),
            createCell(lvlTN > 0 ? String(lvlTN) : '', { bold: true, widthDxa: 520 }),
            createCell(lvlTL > 0 ? `${lvlTL} (${lvlTLScore.toLocaleString('vi-VN')}đ)` : '', { bold: true, widthDxa: 620 }),
            createCell(lvlTotalScore > 0 ? `${lvlTotalScore.toLocaleString('vi-VN')}đ` : '', { bold: true, widthDxa: 650 })
          );

          specRows.push(new TableRow({ children: rowCells }));
        });
      });
    });

    // 4 Dòng tổng hợp cuối Bảng Đặc Tả đồng nhất với Khung Ma Trận
    specRows.push(
      new TableRow({
        children: [
          createCell('Tổng số câu', { bold: true, colSpan: 4, widthDxa: 8388, align: AlignmentType.CENTER, fill: 'F1F5F9' }),
          createCell(totals.recTN > 0 ? String(totals.recTN) : '', { bold: true, widthDxa: 520, fill: 'F1F5F9' }),
          createCell(totals.recTL > 0 ? `${totals.recTL} (${totals.recScoreTL.toLocaleString('vi-VN')}đ)` : '', { bold: true, widthDxa: 620, fill: 'F1F5F9' }),
          createCell(totals.compTN > 0 ? String(totals.compTN) : '', { bold: true, widthDxa: 520, fill: 'F1F5F9' }),
          createCell(totals.compTL > 0 ? `${totals.compTL} (${totals.compScoreTL.toLocaleString('vi-VN')}đ)` : '', { bold: true, widthDxa: 620, fill: 'F1F5F9' }),
          createCell(totals.appTN > 0 ? String(totals.appTN) : '', { bold: true, widthDxa: 520, fill: 'F1F5F9' }),
          createCell(totals.appTL > 0 ? `${totals.appTL} (${totals.appScoreTL.toLocaleString('vi-VN')}đ)` : '', { bold: true, widthDxa: 620, fill: 'F1F5F9' }),
          createCell(totals.advTN > 0 ? String(totals.advTN) : '', { bold: true, widthDxa: 520, fill: 'F1F5F9' }),
          createCell(totals.advTL > 0 ? `${totals.advTL} (${totals.advScoreTL.toLocaleString('vi-VN')}đ)` : '', { bold: true, widthDxa: 620, fill: 'F1F5F9' }),
          createCell(totals.totalTN > 0 ? String(totals.totalTN) : '', { bold: true, widthDxa: 520, fill: 'F1F5F9' }),
          createCell(totals.totalTL > 0 ? `${totals.totalTL} (${totals.essayScore.toLocaleString('vi-VN')}đ)` : '', { bold: true, widthDxa: 620, fill: 'F1F5F9' }),
          createCell(`${totals.totalQuestions} câu`, { bold: true, widthDxa: 650, fill: 'F1F5F9' }),
        ],
      }),
      new TableRow({
        children: [
          createCell('Tổng số điểm', { bold: true, colSpan: 4, widthDxa: 8388, align: AlignmentType.CENTER, fill: 'F8FAFC' }),
          createCell(`${totals.recScore.toLocaleString('vi-VN')}đ`, { bold: true, colSpan: 2, widthDxa: 1140, fill: 'F8FAFC' }),
          createCell(`${totals.compScore.toLocaleString('vi-VN')}đ`, { bold: true, colSpan: 2, widthDxa: 1140, fill: 'F8FAFC' }),
          createCell(`${totals.appScore.toLocaleString('vi-VN')}đ`, { bold: true, colSpan: 2, widthDxa: 1140, fill: 'F8FAFC' }),
          createCell(`${totals.advScore.toLocaleString('vi-VN')}đ`, { bold: true, colSpan: 2, widthDxa: 1140, fill: 'F8FAFC' }),
          createCell(`${totals.mcScore.toLocaleString('vi-VN')}đ`, { bold: true, widthDxa: 520, fill: 'F8FAFC' }),
          createCell(`${totals.essayScore.toLocaleString('vi-VN')}đ`, { bold: true, widthDxa: 620, fill: 'F8FAFC' }),
          createCell(`${totals.totalScore.toLocaleString('vi-VN')}đ`, { bold: true, widthDxa: 650, fill: 'F8FAFC' }),
        ],
      }),
      new TableRow({
        children: [
          createCell('Tỉ lệ % điểm', { bold: true, colSpan: 4, widthDxa: 8388, align: AlignmentType.CENTER, fill: 'F1F5F9' }),
          createCell(`${totals.recPercent}%`, { bold: true, colSpan: 2, widthDxa: 1140, fill: 'F1F5F9' }),
          createCell(`${totals.compPercent}%`, { bold: true, colSpan: 2, widthDxa: 1140, fill: 'F1F5F9' }),
          createCell(`${totals.appPercent}%`, { bold: true, colSpan: 2, widthDxa: 1140, fill: 'F1F5F9' }),
          createCell(`${totals.advPercent}%`, { bold: true, colSpan: 2, widthDxa: 1140, fill: 'F1F5F9' }),
          createCell(`${totals.mcPercent}%`, { bold: true, widthDxa: 520, fill: 'F1F5F9' }),
          createCell(`${totals.essayPercent}%`, { bold: true, widthDxa: 620, fill: 'F1F5F9' }),
          createCell(totalPercentDisplay, { bold: true, widthDxa: 650, fill: 'F1F5F9' }),
        ],
      }),
      new TableRow({
        children: [
          createCell('Tỉ lệ chung', { bold: true, colSpan: 4, widthDxa: 8388, align: AlignmentType.CENTER, fill: 'F8FAFC' }),
          createCell(`${totals.recPercent + totals.compPercent}% (NB + TH)`, { bold: true, colSpan: 4, widthDxa: 2280, fill: 'F8FAFC' }),
          createCell(`${totals.appPercent + totals.advPercent}% (VD + VDC)`, { bold: true, colSpan: 4, widthDxa: 2280, fill: 'F8FAFC' }),
          createCell(`${totals.mcPercent}% TN - ${totals.essayPercent}% TL`, { bold: true, colSpan: 2, widthDxa: 1140, fill: 'F8FAFC' }),
          createCell(totalPercentDisplay, { bold: true, widthDxa: 650, fill: 'F8FAFC' }),
        ],
      })
    );

    const specTable = new Table({
      width: { size: 15138, type: WidthType.DXA },
      columnWidths: SPEC_COL_WIDTHS,

      rows: specRows,
    });
    matrixDocChildren.push(specTable);

    sections.push({
      properties: {
        page: {
          size: {
            orientation: PageOrientation.LANDSCAPE,
            width: 16838,
            height: 11906,
          },
          margin: { top: 850, right: 850, bottom: 850, left: 850 }, // ~1.5cm margins
        },
      },
      headers: {
        default: new Header({
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({
                  text: `${titleInfo.schoolName} - MA TRẬN & ĐẶC TẢ`,
                  size: 16,
                  color: '666666',
                  font: 'Times New Roman',
                }),
              ],
            }),
          ],
        }),
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({ text: 'Trang ', size: 18, font: 'Times New Roman' }),
                new TextRun({ children: [PageNumber.CURRENT], size: 18, font: 'Times New Roman' }),
                new TextRun({ text: ' / ', size: 18, font: 'Times New Roman' }),
                new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 18, font: 'Times New Roman' }),
              ],
            }),
          ],
        }),
      },
      children: matrixDocChildren,
    });
  }

  // ==========================================
  // SECTION 3: ĐỀ KIỂM TRA & HƯỚNG DẪN CHẤM
  // ==========================================
  if (exportType === 'full' || exportType === 'exam_only') {
    const examDocChildren: (Paragraph | Table)[] = [];

    // Header 2 columns table (School & Exam title)
    const headerTable = new Table({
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
              width: { size: 45, type: WidthType.PERCENTAGE },
              borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: (titleInfo.departmentName || 'PHÒNG GIÁO DỤC VÀ ĐÀO TẠO').toUpperCase(), size: 20, font: 'Times New Roman' })],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: (titleInfo.schoolName || 'TRƯỜNG THCS').toUpperCase(), bold: true, size: 20, font: 'Times New Roman' })],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: '(Đề kiểm tra gồm có 03 trang)', italics: true, size: 18, font: 'Times New Roman' })],
                }),
              ],
            }),
            new TableCell({
              width: { size: 55, type: WidthType.PERCENTAGE },
              borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: `${titleInfo.examTitle.toUpperCase()}`, bold: true, size: 20, font: 'Times New Roman' })],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: `NĂM HỌC ${titleInfo.academicYear}`, bold: true, size: 20, font: 'Times New Roman' })],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: `MÔN: ${titleInfo.subject.toUpperCase()} – LỚP ${titleInfo.grade}`, bold: true, size: 20, font: 'Times New Roman' })],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: `Thời gian làm bài: ${titleInfo.durationMinutes} phút, không kể thời gian giao đề`, italics: true, size: 18, font: 'Times New Roman' })],
                }),
                ...(examPaper.examCode ? [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 40 },
                    children: [new TextRun({ text: `(MÃ ĐỀ: ${examPaper.examCode})`, bold: true, size: 20, font: 'Times New Roman' })],
                  })
                ] : []),
              ],
            }),
          ],
        }),
      ],
    });

    examDocChildren.push(headerTable);

    // Separator line
    examDocChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 60, after: 120 },
        children: [new TextRun({ text: '----------------------------------------', size: 16, color: '666666' })],
      })
    );

    // Part I: Trắc nghiệm
    examDocChildren.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 60, after: 80 },
        children: [
          new TextRun({
            text: examPaper.multipleChoicePartTitle || `I. PHẦN TRẮC NGHIỆM (${totals.mcScore.toLocaleString('vi-VN')} điểm, gồm ${totals.totalTN} câu, mỗi câu ${scoreConfig.pointPerMC.toLocaleString('vi-VN')} điểm)`,
            bold: true,
            size: 22,
            font: 'Times New Roman',
          }),
        ],
      })
    );

    // Questions
    for (const q of examPaper.multipleChoiceQuestions) {
      examDocChildren.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 60, after: 40 },
          children: [
            new TextRun({ text: `Câu ${q.questionNumber}: `, bold: true, size: 20, font: 'Times New Roman' }),
            new TextRun({ text: q.questionText, size: 20, font: 'Times New Roman' }),
          ],
        })
      );

      // Nhúng hình vẽ nếu câu hỏi trắc nghiệm có hình vẽ hoặc đồ thị
      if (isQuestionWithDiagram(q, titleInfo.subject)) {
        try {
          const imgParagraphs = await buildTraditionalImageParagraphs({
            imageSvg: q.imageSvg,
            imageUrl: q.imageUrl,
            questionText: q.questionText,
            imageDescription: q.imageDescription,
            subject: titleInfo.subject,
            grade: titleInfo.grade,
            captionFallback: `Hình vẽ minh họa Câu ${q.questionNumber}`,
          });
          examDocChildren.push(...imgParagraphs);
        } catch (imgErr) {
          console.warn('Lỗi khi chèn hình vẽ trắc nghiệm vào Word:', imgErr);
        }
      }

      examDocChildren.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 20, after: 20 },
          indent: { left: 360 },
          children: [
            new TextRun({ text: `A. `, bold: true, size: 20, font: 'Times New Roman' }),
            new TextRun({ text: `${q.optionA}    `, size: 20, font: 'Times New Roman' }),
            new TextRun({ text: `B. `, bold: true, size: 20, font: 'Times New Roman' }),
            new TextRun({ text: `${q.optionB}`, size: 20, font: 'Times New Roman' }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 20, after: 60 },
          indent: { left: 360 },
          children: [
            new TextRun({ text: `C. `, bold: true, size: 20, font: 'Times New Roman' }),
            new TextRun({ text: `${q.optionC}    `, size: 20, font: 'Times New Roman' }),
            new TextRun({ text: `D. `, bold: true, size: 20, font: 'Times New Roman' }),
            new TextRun({ text: `${q.optionD}`, size: 20, font: 'Times New Roman' }),
          ],
        })
      );
    }

    // Part II: Tự luận
    examDocChildren.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 180, after: 80 },
        children: [
          new TextRun({
            text: examPaper.essayPartTitle || `II. PHẦN TỰ LUẬN (${totals.essayScore.toLocaleString('vi-VN')} điểm, gồm ${totals.totalTL} câu)`,
            bold: true,
            size: 22,
            font: 'Times New Roman',
          }),
        ],
      })
    );

    for (const q of examPaper.essayQuestions) {
      examDocChildren.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 80, after: 60 },
          children: [
            new TextRun({ text: `Câu ${q.questionNumber} (${q.points.toLocaleString('vi-VN')}đ): `, bold: true, size: 20, font: 'Times New Roman' }),
            new TextRun({ text: q.questionText, size: 20, font: 'Times New Roman' }),
          ],
        })
      );

      // Nhúng hình vẽ nếu câu hỏi tự luận có hình vẽ hoặc đồ thị
      if (isQuestionWithDiagram(q, titleInfo.subject)) {
        try {
          const imgParagraphs = await buildTraditionalImageParagraphs({
            imageSvg: q.imageSvg,
            imageUrl: q.imageUrl,
            questionText: q.questionText,
            imageDescription: q.imageDescription,
            subject: titleInfo.subject,
            grade: titleInfo.grade,
            captionFallback: `Hình vẽ minh họa Câu ${q.questionNumber}`,
          });
          examDocChildren.push(...imgParagraphs);
        } catch (imgErr) {
          console.warn('Lỗi khi chèn hình vẽ tự luận vào Word:', imgErr);
        }
      }
    }


    // End of exam mark
    examDocChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 180, after: 240 },
        children: [new TextRun({ text: '---------- HẾT ----------', bold: true, size: 20, font: 'Times New Roman' })],
      })
    );

    // ==========================================
    // HƯỚNG DẪN CHẤM & ĐÁP ÁN (HDC)
    // ==========================================
    examDocChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 240, after: 60 },
        children: [
          new TextRun({
            text: `HƯỚNG DẪN CHẤM ĐỀ KIỂM TRA ${titleInfo.examTitle.toUpperCase()}`,
            bold: true,
            size: 22,
            font: 'Times New Roman',
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 60 },
        children: [
          new TextRun({
            text: `NĂM HỌC ${titleInfo.academicYear}`,
            bold: true,
            size: 20,
            font: 'Times New Roman',
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 120 },
        children: [
          new TextRun({
            text: `MÔN: ${titleInfo.subject.toUpperCase()} – LỚP ${titleInfo.grade}`,
            bold: true,
            size: 20,
            font: 'Times New Roman',
          }),
        ],
      }),
      ...(examPaper.examCode ? [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 100 },
          children: [
            new TextRun({
              text: `(ÁP DỤNG CHO MÃ ĐỀ: ${examPaper.examCode})`,
              bold: true,
              size: 20,
              font: 'Times New Roman',
            }),
          ],
        })
      ] : []),
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 80, after: 60 },
        children: [
          new TextRun({
            text: `A. PHẦN TRẮC NGHIỆM (${totals.totalTN} câu, mỗi câu ${scoreConfig.pointPerMC.toLocaleString('vi-VN')} điểm)`,
            bold: true,
            size: 20,
            font: 'Times New Roman',
          }),
        ],
      })
    );

    // Bảng đáp án trắc nghiệm chuẩn 10 cột theo mẫu (BẢNG ĐÁP ÁN)
    const mcQuestions = examPaper.multipleChoiceQuestions;
    if (mcQuestions.length > 0) {
      examDocChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 80, after: 100 },
          children: [
            new TextRun({
              text: 'BẢNG ĐÁP ÁN',
              bold: true,
              size: 24, // 12pt
              color: '800000',
              font: 'Times New Roman',
            }),
          ],
        })
      );

      const gridRowCount = Math.max(1, Math.ceil(mcQuestions.length / 10));
      const gridRows: TableRow[] = [];
      for (let r = 0; r < gridRowCount; r++) {
        const cells: TableCell[] = [];
        for (let c = 0; c < 10; c++) {
          const q = mcQuestions[r * 10 + c];
          cells.push(
            createCell(q ? `${q.questionNumber}.${q.correctAnswer}` : '', {
              bold: false,
              widthPercent: 10,
              fontSize: 22, // 11pt
              align: AlignmentType.CENTER,
            })
          );
        }
        gridRows.push(new TableRow({ children: cells }));
      }

      examDocChildren.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: gridRows,
        })
      );
    }

    // B. Tự luận
    examDocChildren.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 180, after: 60 },
        children: [
          new TextRun({
            text: `B. PHẦN TỰ LUẬN (${totals.essayScore.toLocaleString('vi-VN')} điểm)`,
            bold: true,
            size: 20,
            font: 'Times New Roman',
          }),
        ],
      })
    );

    const essayTableRows: TableRow[] = [
      new TableRow({
        tableHeader: true,
        children: [
          createCell('Số câu', { bold: true, widthPercent: 15, fill: 'F1F5F9' }),
          createCell('Nội dung', { bold: true, widthPercent: 70, fill: 'F1F5F9' }),
          createCell('Điểm', { bold: true, widthPercent: 15, fill: 'F1F5F9' }),
        ],
      }),
    ];

    for (const q of examPaper.essayQuestions) {
      const hasAnsDiag = isAnswerWithDiagram(q, titleInfo.subject);
      let ansImgParagraphs: Paragraph[] = [];
      if (hasAnsDiag) {
        try {
          ansImgParagraphs = await buildTraditionalImageParagraphs({
            imageSvg: q.answerImageSvg,
            imageUrl: q.answerImageUrl,
            questionText: `${q.questionText || ''} ${q.detailedSolution || ''} ${(q.guideSteps || []).map((s) => s.stepText).join(' ')}`,
            imageDescription: q.answerImageDescription || q.imageDescription || `Hình vẽ đáp án Câu ${q.questionNumber}`,
            subject: titleInfo.subject,
            grade: titleInfo.grade,
            captionFallback: `Hình vẽ đáp án Câu ${q.questionNumber}`,
            captionColor: '047857',
            wrapParens: true,
          });
        } catch (err) {
          console.warn('Lỗi khi chèn hình vẽ đáp án tự luận vào Word:', err);
        }
      }

      if (q.guideSteps && q.guideSteps.length > 0) {
        const joinedSteps = q.guideSteps.map((st) => (st.stepText || '').trim()).join('\n');
        const showDistinctSol = Boolean(
          q.detailedSolution &&
            q.detailedSolution.trim() &&
            q.detailedSolution.trim() !== joinedSteps.trim()
        );
        q.guideSteps.forEach((step, sIdx) => {
          const isFirstStep = sIdx === 0;
          const isLastStep = sIdx === q.guideSteps.length - 1;
          const cells: TableCell[] = [];
          if (isFirstStep) {
            cells.push(
              createCell(`Câu ${q.questionNumber}\n(${q.points.toLocaleString('vi-VN')}đ)`, {
                bold: true,
                rowSpan: q.guideSteps.length,
                align: AlignmentType.CENTER,
              })
            );
          }

          const contentParas: Paragraph[] = [];
          if (isFirstStep && showDistinctSol) {
            contentParas.push(
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { before: 20, after: 30, line: 200 },
                children: [
                  new TextRun({ text: 'Lời giải chi tiết: ', bold: true, size: 18, font: 'Times New Roman' }),
                  new TextRun({ text: q.detailedSolution || '', size: 18, font: 'Times New Roman' }),
                ],
              })
            );
          }
          (step.stepText || '').split('\n').forEach((line) => {
            contentParas.push(
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { before: 20, after: 20, line: 200 },
                children: [new TextRun({ text: line, size: 18, font: 'Times New Roman' })],
              })
            );
          });
          if (isLastStep && ansImgParagraphs.length > 0) {
            contentParas.push(...ansImgParagraphs);
          }
          cells.push(
            new TableCell({
              borders: TABLE_BORDER,
              verticalAlign: VerticalAlign.CENTER,
              margins: { top: 40, bottom: 40, left: 60, right: 60 },
              children: contentParas,
            }),
            createCell(`${step.points.toLocaleString('vi-VN')}đ`, { bold: true, align: AlignmentType.CENTER })
          );
          essayTableRows.push(new TableRow({ children: cells }));
        });
      } else {
        const solText = q.detailedSolution || q.questionText;
        const solLines = solText.split('\n').map(
          (line) =>
            new Paragraph({
              alignment: AlignmentType.LEFT,
              spacing: { before: 20, after: 20, line: 200 },
              children: [
                new TextRun({
                  text: line,
                  size: 18,
                  font: 'Times New Roman',
                }),
              ],
            })
        );
        essayTableRows.push(
          new TableRow({
            children: [
              createCell(`Câu ${q.questionNumber}\n(${q.points.toLocaleString('vi-VN')}đ)`, { bold: true, align: AlignmentType.CENTER }),
              new TableCell({
                borders: TABLE_BORDER,
                verticalAlign: VerticalAlign.CENTER,
                margins: { top: 40, bottom: 40, left: 60, right: 60 },
                children: [...solLines, ...ansImgParagraphs],
              }),
              createCell(`${q.points.toLocaleString('vi-VN')}đ`, { bold: true, align: AlignmentType.CENTER }),
            ],
          })
        );
      }
    }

    examDocChildren.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: essayTableRows,
      })
    );

    sections.push({
      properties: {
        page: {
          margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
        },
      },
      headers: {
        default: new Header({
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({
                  text: `${titleInfo.schoolName} - ĐỀ KIỂM TRA & HDC`,
                  size: 16,
                  color: '666666',
                  font: 'Times New Roman',
                }),
              ],
            }),
          ],
        }),
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({ text: 'Trang ', size: 18, font: 'Times New Roman' }),
                new TextRun({ children: [PageNumber.CURRENT], size: 18, font: 'Times New Roman' }),
                new TextRun({ text: ' / ', size: 18, font: 'Times New Roman' }),
                new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 18, font: 'Times New Roman' }),
              ],
            }),
          ],
        }),
      },
      children: examDocChildren,
    });
  }

  const doc = new Document({
    sections,
  });

  const blob = await Packer.toBlob(doc);
  const cleanTitle = (titleInfo.examTitle || 'De_kiem_tra').replace(/[^a-zA-Z0-9_\u00C0-\u1EF9]/g, '_');
  const filename = `${cleanTitle}_${titleInfo.subject}_Lop${titleInfo.grade}_${exportType}.docx`;
  saveAs(blob, filename);
}
