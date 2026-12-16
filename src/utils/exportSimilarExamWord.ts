import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  BorderStyle,
  Header,
  Footer,
  PageNumber,
  ImageRun,
  VerticalAlign,
} from 'docx';
import { saveAs } from 'file-saver';
import { GeneratedExamPaper, OriginalExamAnalysis } from '../types';
import { resolveQuestionImagePngBuffer } from './exportExamPaperWord';
import { fixVietnameseText, isQuestionWithDiagram, isAnswerWithDiagram } from './vietnameseHelper';

const FONT_NAME = 'Times New Roman';
const FONT_SIZE_14 = 28; // 14pt
const FONT_SIZE_13 = 26; // 13pt
const FONT_SIZE_12 = 24; // 12pt
const FONT_SIZE_11 = 22; // 11pt

const noBorder = {
  top: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  left: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  right: { style: BorderStyle.NONE, size: 0, color: 'auto' },
};

async function createSimilarImageParagraph(opts: {
  imageSvg?: string;
  imageUrl?: string;
  questionText?: string;
  imageDescription?: string;
  subject?: string;
  grade?: string;
  questionNumber?: number | string;
}): Promise<Paragraph | null> {
  try {
    const img = await resolveQuestionImagePngBuffer({
      imageSvg: opts.imageSvg,
      imageUrl: opts.imageUrl,
      questionText: opts.questionText,
      imageDescription: opts.imageDescription,
      subject: opts.subject,
      grade: opts.grade,
      maxWidth: 380,
    });
    if (!img || !img.data || img.data.length === 0) return null;
    const ratio = Math.min(1, 380 / Math.max(1, img.width), 260 / Math.max(1, img.height));
    return new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 60, after: 60 },
      children: [
        new ImageRun({
          type: 'png',
          data: img.data,
          transformation: {
            width: Math.max(1, Math.round(img.width * ratio)),
            height: Math.max(1, Math.round(img.height * ratio)),
          },
        }),
      ],
    });
  } catch (e) {
    console.warn(`Could not render image for Q${opts.questionNumber}:`, e);
    return null;
  }
}

const thinBorder = {
  top: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' },
  left: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' },
  right: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' },
};

function createBorderedCell(
  text: string,
  isHeader = false,
  widthPercent = 20,
  fontSize = FONT_SIZE_13,
  align: any = AlignmentType.CENTER
) {
  return new TableCell({
    width: { size: widthPercent, type: WidthType.PERCENTAGE },
    borders: thinBorder,
    children: [
      new Paragraph({
        alignment: align,
        spacing: { before: 50, after: 50 },
        children: [
          new TextRun({
            text: fixVietnameseText(text),
            font: FONT_NAME,
            size: fontSize,
            bold: isHeader,
          }),
        ],
      }),
    ],
    shading: isHeader ? { fill: 'F1F5F9' } : undefined,
  });
}

/**
 * Tạo các đoạn văn bản (Paragraphs) cho 1 đề thi tương tự hoàn chỉnh
 */
async function buildSimilarExamParagraphs(exam: GeneratedExamPaper, isStandalone = true): Promise<Paragraph[]> {
  const paragraphs: Paragraph[] = [];

  const school = exam.schoolName || 'TRƯỜNG THPT CHUYÊN';
  const dept = exam.departmentName || 'SỞ GIÁO DỤC VÀ ĐÀO TẠO';
  const title = exam.title || 'ĐỀ KIỂM TRA ĐỊNH KÌ TƯƠNG TỰ';
  const subject = exam.subject || 'Toán học';
  const grade = exam.grade || '12';
  const duration = exam.durationMinutes || 90;
  const year = exam.academicYear || '2024 - 2025';
  const code = exam.examCode || '101';

  // 1. Header Table
  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: noBorder,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 45, type: WidthType.PERCENTAGE },
            borders: noBorder,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: fixVietnameseText(dept.toUpperCase()), font: FONT_NAME, size: FONT_SIZE_12 }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: fixVietnameseText(school.toUpperCase()), font: FONT_NAME, size: FONT_SIZE_12, bold: true }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 80 },
                children: [
                  new TextRun({ text: '--------------------', font: FONT_NAME, size: FONT_SIZE_11, color: '666666' }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 55, type: WidthType.PERCENTAGE },
            borders: noBorder,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: fixVietnameseText(title.toUpperCase()), font: FONT_NAME, size: FONT_SIZE_13, bold: true }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: fixVietnameseText(`MÔN: ${subject.toUpperCase()} - KHỐI ${grade}`),
                    font: FONT_NAME,
                    size: FONT_SIZE_12,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: fixVietnameseText(`Năm học: ${year} | Thời gian: ${duration} phút (không kể thời gian phát đề)`),
                    font: FONT_NAME,
                    size: FONT_SIZE_11,
                    italics: true,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  paragraphs.push(new Paragraph({ children: [] }));
  // Wrap table in paragraph by appending table to paragraphs
  (paragraphs as any).push(headerTable);

  // Mã đề & Thông tin thí sinh
  const candidateInfoTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: thinBorder,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 70, type: WidthType.PERCENTAGE },
            borders: thinBorder,
            children: [
              new Paragraph({
                spacing: { before: 40, after: 40 },
                children: [
                  new TextRun({ text: 'Họ và tên thí sinh: ..................................................................... ', font: FONT_NAME, size: FONT_SIZE_12 }),
                  new TextRun({ text: 'Số báo danh: .....................', font: FONT_NAME, size: FONT_SIZE_12 }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 30, type: WidthType.PERCENTAGE },
            borders: thinBorder,
            shading: { fill: 'EFF6FF' },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40, after: 40 },
                children: [
                  new TextRun({ text: fixVietnameseText(`MÃ ĐỀ THI: ${code}`), font: FONT_NAME, size: FONT_SIZE_13, bold: true, color: '1E3A8A' }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
  (paragraphs as any).push(candidateInfoTable);

  paragraphs.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 100, after: 120 },
      children: [
        new TextRun({
          text: '(Đề thi gồm có các phần trắc nghiệm và tự luận theo đúng định dạng đề gốc)',
          font: FONT_NAME,
          size: FONT_SIZE_11,
          italics: true,
        }),
      ],
    })
  );

  // PHẦN I: TRẮC NGHIỆM 4 PHƯƠNG ÁN LỰA CHỌN
  if (exam.part1 && exam.part1.questions && exam.part1.questions.length > 0) {
    paragraphs.push(
      new Paragraph({
        spacing: { before: 160, after: 60 },
        children: [
          new TextRun({
            text: fixVietnameseText(exam.part1.title || 'PHẦN I. CÂU TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN'),
            font: FONT_NAME,
            size: FONT_SIZE_13,
            bold: true,
            color: '1E3A8A',
          }),
        ],
      })
    );

    const p1ScoreText = exam.scoreScale?.part1Score ? ` (${exam.scoreScale.part1Score} điểm)` : '';
    paragraphs.push(
      new Paragraph({
        spacing: { after: 100 },
        children: [
          new TextRun({
            text: fixVietnameseText(
              exam.part1.instructions ||
                `Thí sinh trả lời từ câu 1 đến câu ${exam.part1.questions.length}. Mỗi câu hỏi thí sinh chỉ chọn một phương án đúng${p1ScoreText}.`
            ),
            font: FONT_NAME,
            size: FONT_SIZE_12,
            italics: true,
          }),
        ],
      })
    );

    for (const q of exam.part1.questions) {
      paragraphs.push(
        new Paragraph({
          spacing: { before: 80, after: 40 },
          children: [
            new TextRun({ text: `Câu ${q.questionNumber}: `, font: FONT_NAME, size: FONT_SIZE_13, bold: true }),
            new TextRun({ text: fixVietnameseText(q.questionText || ''), font: FONT_NAME, size: FONT_SIZE_13 }),
          ],
        })
      );

      // Embedded diagram
      if (isQuestionWithDiagram(q, subject)) {
        const imgPara = await createSimilarImageParagraph({
          imageSvg: q.imageSvg,
          imageUrl: q.imageUrl,
          questionText: q.questionText,
          imageDescription: q.imageDescription || `Hình vẽ câu ${q.questionNumber}`,
          subject,
          grade,
          questionNumber: q.questionNumber,
        });
        if (imgPara) paragraphs.push(imgPara);
      }

      // Options A, B, C, D
      paragraphs.push(
        new Paragraph({
          spacing: { before: 20, after: 20 },
          indent: { left: 360 },
          children: [
            new TextRun({ text: 'A. ', font: FONT_NAME, size: FONT_SIZE_13, bold: true }),
            new TextRun({ text: fixVietnameseText(q.optionA || '') + '        ', font: FONT_NAME, size: FONT_SIZE_13 }),
            new TextRun({ text: 'B. ', font: FONT_NAME, size: FONT_SIZE_13, bold: true }),
            new TextRun({ text: fixVietnameseText(q.optionB || ''), font: FONT_NAME, size: FONT_SIZE_13 }),
          ],
        }),
        new Paragraph({
          spacing: { before: 20, after: 40 },
          indent: { left: 360 },
          children: [
            new TextRun({ text: 'C. ', font: FONT_NAME, size: FONT_SIZE_13, bold: true }),
            new TextRun({ text: fixVietnameseText(q.optionC || '') + '        ', font: FONT_NAME, size: FONT_SIZE_13 }),
            new TextRun({ text: 'D. ', font: FONT_NAME, size: FONT_SIZE_13, bold: true }),
            new TextRun({ text: fixVietnameseText(q.optionD || ''), font: FONT_NAME, size: FONT_SIZE_13 }),
          ],
        })
      );
    }
  }

  // PHẦN II: TRẮC NGHIỆM ĐÚNG SAI
  if (exam.part2 && exam.part2.questions && exam.part2.questions.length > 0) {
    const startQ = (exam.part1?.questions?.length || 0) + 1;
    const endQ = startQ + exam.part2.questions.length - 1;

    paragraphs.push(
      new Paragraph({
        spacing: { before: 180, after: 60 },
        children: [
          new TextRun({
            text: fixVietnameseText(exam.part2.title || 'PHẦN II. CÂU TRẮC NGHIỆM ĐÚNG SAI'),
            font: FONT_NAME,
            size: FONT_SIZE_13,
            bold: true,
            color: '1E3A8A',
          }),
        ],
      })
    );

    const p2ScoreText = exam.scoreScale?.part2Score ? ` (${exam.scoreScale.part2Score} điểm)` : '';
    paragraphs.push(
      new Paragraph({
        spacing: { after: 100 },
        children: [
          new TextRun({
            text: fixVietnameseText(
              exam.part2.instructions ||
                `Thí sinh trả lời từ câu ${startQ} đến câu ${endQ}. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai${p2ScoreText}.`
            ),
            font: FONT_NAME,
            size: FONT_SIZE_12,
            italics: true,
          }),
        ],
      })
    );

    for (const q of exam.part2.questions) {
      paragraphs.push(
        new Paragraph({
          spacing: { before: 80, after: 40 },
          children: [
            new TextRun({ text: `Câu ${q.questionNumber}: `, font: FONT_NAME, size: FONT_SIZE_13, bold: true }),
            new TextRun({ text: fixVietnameseText(q.contextText || ''), font: FONT_NAME, size: FONT_SIZE_13 }),
          ],
        })
      );

      if (isQuestionWithDiagram(q, subject)) {
        const fullContext = `${q.contextText || ''} ${(q.items || []).map((i) => i.text || '').join(' ')}`;
        const imgPara = await createSimilarImageParagraph({
          imageSvg: q.imageSvg,
          imageUrl: q.imageUrl,
          questionText: fullContext,
          imageDescription: q.imageDescription || `Hình vẽ câu ${q.questionNumber}`,
          subject,
          grade,
          questionNumber: q.questionNumber,
        });
        if (imgPara) paragraphs.push(imgPara);
      }

      if (q.items && Array.isArray(q.items)) {
        for (const item of q.items) {
          paragraphs.push(
            new Paragraph({
              spacing: { before: 20, after: 20 },
              indent: { left: 360 },
              children: [
                new TextRun({ text: `${item.label}) `, font: FONT_NAME, size: FONT_SIZE_13, bold: true }),
                new TextRun({ text: fixVietnameseText(item.text || ''), font: FONT_NAME, size: FONT_SIZE_13 }),
              ],
            })
          );
        }
      }
    }
  }

  // PHẦN III: TRẢ LỜI NGẮN
  if (exam.part3 && exam.part3.questions && exam.part3.questions.length > 0) {
    const p1Count = exam.part1?.questions?.length || 0;
    const p2Count = exam.part2?.questions?.length || 0;
    const startQ = p1Count + p2Count + 1;
    const endQ = startQ + exam.part3.questions.length - 1;

    paragraphs.push(
      new Paragraph({
        spacing: { before: 180, after: 60 },
        children: [
          new TextRun({
            text: fixVietnameseText(exam.part3.title || 'PHẦN III. CÂU TRẮC NGHIỆM TRẢ LỜI NGẮN'),
            font: FONT_NAME,
            size: FONT_SIZE_13,
            bold: true,
            color: '1E3A8A',
          }),
        ],
      })
    );

    const p3ScoreText = exam.scoreScale?.part3Score ? ` (${exam.scoreScale.part3Score} điểm)` : '';
    paragraphs.push(
      new Paragraph({
        spacing: { after: 100 },
        children: [
          new TextRun({
            text: fixVietnameseText(
              exam.part3.instructions ||
                `Thí sinh trả lời từ câu ${startQ} đến câu ${endQ}. Thí sinh điền đáp án số hoặc phân số tối giản vào ô trả lời${p3ScoreText}.`
            ),
            font: FONT_NAME,
            size: FONT_SIZE_12,
            italics: true,
          }),
        ],
      })
    );

    for (const q of exam.part3.questions) {
      paragraphs.push(
        new Paragraph({
          spacing: { before: 80, after: 40 },
          children: [
            new TextRun({ text: `Câu ${q.questionNumber}: `, font: FONT_NAME, size: FONT_SIZE_13, bold: true }),
            new TextRun({ text: fixVietnameseText(q.questionText || ''), font: FONT_NAME, size: FONT_SIZE_13 }),
          ],
        })
      );

      if (isQuestionWithDiagram(q, subject)) {
        const imgPara = await createSimilarImageParagraph({
          imageSvg: q.imageSvg,
          imageUrl: q.imageUrl,
          questionText: q.questionText,
          imageDescription: q.imageDescription || `Hình vẽ câu ${q.questionNumber}`,
          subject,
          grade,
          questionNumber: q.questionNumber,
        });
        if (imgPara) paragraphs.push(imgPara);
      }
    }
  }

  // PHẦN IV: TỰ LUẬN
  if (exam.part4 && exam.part4.questions && exam.part4.questions.length > 0) {
    paragraphs.push(
      new Paragraph({
        spacing: { before: 180, after: 60 },
        children: [
          new TextRun({
            text: fixVietnameseText(exam.part4.title || 'PHẦN IV. TỰ LUẬN'),
            font: FONT_NAME,
            size: FONT_SIZE_13,
            bold: true,
            color: '1E3A8A',
          }),
        ],
      })
    );

    const p4ScoreText = exam.scoreScale?.part4Score ? ` (${exam.scoreScale.part4Score} điểm)` : '';
    paragraphs.push(
      new Paragraph({
        spacing: { after: 100 },
        children: [
          new TextRun({
            text: fixVietnameseText(
              exam.part4.instructions ||
                `Thí sinh trình bày chi tiết lời giải và các bước tính toán vào giấy thi${p4ScoreText}.`
            ),
            font: FONT_NAME,
            size: FONT_SIZE_12,
            italics: true,
          }),
        ],
      })
    );

    for (const q of exam.part4.questions) {
      paragraphs.push(
        new Paragraph({
          spacing: { before: 80, after: 40 },
          children: [
            new TextRun({
              text: `Câu ${q.questionNumber} (${q.points} điểm): `,
              font: FONT_NAME,
              size: FONT_SIZE_13,
              bold: true,
            }),
            new TextRun({ text: fixVietnameseText(q.questionText || ''), font: FONT_NAME, size: FONT_SIZE_13 }),
          ],
        })
      );

      if (isQuestionWithDiagram(q, subject)) {
        const imgPara = await createSimilarImageParagraph({
          imageSvg: q.imageSvg,
          imageUrl: q.imageUrl,
          questionText: q.questionText,
          imageDescription: q.imageDescription || `Hình vẽ câu ${q.questionNumber}`,
          subject,
          grade,
          questionNumber: q.questionNumber,
        });
        if (imgPara) paragraphs.push(imgPara);
      }
    }
  }

  // End of exam mark
  paragraphs.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 160, after: 200 },
      children: [
        new TextRun({
          text: '-------------------------- HẾT --------------------------',
          font: FONT_NAME,
          size: FONT_SIZE_12,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 240 },
      children: [
        new TextRun({
          text: '(Cán bộ coi thi không giải thích gì thêm)',
          font: FONT_NAME,
          size: FONT_SIZE_11,
          italics: true,
        }),
      ],
    })
  );

  // ==========================================
  // ĐÁP ÁN & THANG ĐIỂM CHI TIẾT (BAREM CHẤM)
  // ==========================================
  paragraphs.push(
    new Paragraph({
      pageBreakBefore: true,
      alignment: AlignmentType.CENTER,
      spacing: { before: 120, after: 40 },
      children: [
        new TextRun({
          text: fixVietnameseText(`ĐÁP ÁN VÀ THANG ĐIỂM CHI TIẾT - MÃ ĐỀ ${code}`),
          font: FONT_NAME,
          size: FONT_SIZE_14,
          bold: true,
          color: '1E3A8A',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: fixVietnameseText(`MÔN: ${subject.toUpperCase()} - KHỐI ${grade} (Năm học: ${year})`),
          font: FONT_NAME,
          size: FONT_SIZE_12,
          bold: true,
        }),
      ],
    })
  );

  // Thang điểm tổng quan (Score scale summary box)
  if (exam.scoreScale) {
    const scale = exam.scoreScale;
    const scaleRows = [
      new TableRow({
        children: [
          createBorderedCell('Phần thi', true, 25),
          createBorderedCell('Định dạng câu hỏi', true, 35),
          createBorderedCell('Điểm tối đa', true, 20),
          createBorderedCell('Tỷ lệ %', true, 20),
        ],
      }),
    ];

    if (scale.part1Score !== undefined) {
      scaleRows.push(
        new TableRow({
          children: [
            createBorderedCell('Phần I', false, 25),
            createBorderedCell('Trắc nghiệm nhiều lựa chọn (4 chọn 1)', false, 35, FONT_SIZE_12, AlignmentType.LEFT),
            createBorderedCell(`${scale.part1Score} điểm`, false, 20),
            createBorderedCell(`${Math.round((scale.part1Score / (scale.totalScore || 10)) * 100)}%`, false, 20),
          ],
        })
      );
    }
    if (scale.part2Score !== undefined) {
      scaleRows.push(
        new TableRow({
          children: [
            createBorderedCell('Phần II', false, 25),
            createBorderedCell('Trắc nghiệm Đúng - Sai (4 ý)', false, 35, FONT_SIZE_12, AlignmentType.LEFT),
            createBorderedCell(`${scale.part2Score} điểm`, false, 20),
            createBorderedCell(`${Math.round((scale.part2Score / (scale.totalScore || 10)) * 100)}%`, false, 20),
          ],
        })
      );
    }
    if (scale.part3Score !== undefined) {
      scaleRows.push(
        new TableRow({
          children: [
            createBorderedCell('Phần III', false, 25),
            createBorderedCell('Trắc nghiệm Trả lời ngắn', false, 35, FONT_SIZE_12, AlignmentType.LEFT),
            createBorderedCell(`${scale.part3Score} điểm`, false, 20),
            createBorderedCell(`${Math.round((scale.part3Score / (scale.totalScore || 10)) * 100)}%`, false, 20),
          ],
        })
      );
    }
    if (scale.part4Score !== undefined) {
      scaleRows.push(
        new TableRow({
          children: [
            createBorderedCell('Phần IV', false, 25),
            createBorderedCell('Tự luận & Bài tập vận dụng', false, 35, FONT_SIZE_12, AlignmentType.LEFT),
            createBorderedCell(`${scale.part4Score} điểm`, false, 20),
            createBorderedCell(`${Math.round((scale.part4Score / (scale.totalScore || 10)) * 100)}%`, false, 20),
          ],
        })
      );
    }
    scaleRows.push(
      new TableRow({
        children: [
          createBorderedCell('TỔNG CỘNG', true, 60),
          createBorderedCell(`${scale.totalScore || 10.0} điểm`, true, 20),
          createBorderedCell('100%', true, 20),
        ],
      })
    );

    paragraphs.push(
      new Paragraph({
        spacing: { before: 80, after: 40 },
        children: [
          new TextRun({ text: '1. BẢNG TỔNG QUAN PHÂN BỔ THANG ĐIỂM:', font: FONT_NAME, size: FONT_SIZE_13, bold: true }),
        ],
      })
    );
    (paragraphs as any).push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: thinBorder,
        rows: scaleRows,
      })
    );
  }

  // Bảng đáp án Phần I chuẩn 10 cột (BẢNG ĐÁP ÁN)
  if (exam.part1 && exam.part1.questions && exam.part1.questions.length > 0) {
    paragraphs.push(
      new Paragraph({
        spacing: { before: 140, after: 60 },
        children: [
          new TextRun({ text: '2. ĐÁP ÁN PHẦN I (TRẮC NGHIỆM NHIỀU LỰA CHỌN):', font: FONT_NAME, size: FONT_SIZE_13, bold: true, color: '1E3A8A' }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 60, after: 80 },
        children: [
          new TextRun({ text: 'BẢNG ĐÁP ÁN', font: FONT_NAME, size: FONT_SIZE_14, bold: true, color: '800000' }),
        ],
      })
    );

    const questions = exam.part1.questions;
    const gridRowCount = Math.max(1, Math.ceil(questions.length / 10));
    const gridRows: TableRow[] = [];
    for (let r = 0; r < gridRowCount; r++) {
      const cells: TableCell[] = [];
      for (let c = 0; c < 10; c++) {
        const q = questions[r * 10 + c];
        cells.push(
          createBorderedCell(
            q ? `${q.questionNumber}.${q.correctAnswer}` : '',
            false,
            10,
            FONT_SIZE_13,
            AlignmentType.CENTER
          )
        );
      }
      gridRows.push(new TableRow({ children: cells }));
    }

    (paragraphs as any).push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: thinBorder,
        rows: gridRows,
      })
    );
    paragraphs.push(new Paragraph({ spacing: { after: 60 }, children: [] }));
  }

  // Bảng đáp án Phần II
  if (exam.part2 && exam.part2.questions && exam.part2.questions.length > 0) {
    paragraphs.push(
      new Paragraph({
        spacing: { before: 140, after: 40 },
        children: [
          new TextRun({ text: '3. ĐÁP ÁN PHẦN II (TRẮC NGHIỆM ĐÚNG - SAI):', font: FONT_NAME, size: FONT_SIZE_13, bold: true, color: '1E3A8A' }),
        ],
      }),
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: '* Thang điểm chấm theo quy chuẩn Bộ GD&ĐT: Đúng 1 ý được 0,1đ; đúng 2 ý được 0,25đ; đúng 3 ý được 0,5đ; đúng cả 4 ý được 1,0đ.',
            font: FONT_NAME,
            size: FONT_SIZE_11,
            italics: true,
          }),
        ],
      })
    );

    const tfRows = [
      new TableRow({
        children: [
          createBorderedCell('Câu hỏi', true, 16),
          createBorderedCell('Lệnh hỏi a)', true, 21),
          createBorderedCell('Lệnh hỏi b)', true, 21),
          createBorderedCell('Lệnh hỏi c)', true, 21),
          createBorderedCell('Lệnh hỏi d)', true, 21),
        ],
      }),
    ];

    for (const q of exam.part2.questions) {
      const itemMap: Record<string, boolean> = {};
      (q.items || []).forEach((it) => {
        itemMap[it.label] = it.isCorrect;
      });

      tfRows.push(
        new TableRow({
          children: [
            createBorderedCell(`Câu ${q.questionNumber}`, true, 16),
            createBorderedCell(itemMap['a'] ? 'ĐÚNG' : 'SAI', false, 21),
            createBorderedCell(itemMap['b'] ? 'ĐÚNG' : 'SAI', false, 21),
            createBorderedCell(itemMap['c'] ? 'ĐÚNG' : 'SAI', false, 21),
            createBorderedCell(itemMap['d'] ? 'ĐÚNG' : 'SAI', false, 21),
          ],
        })
      );
    }

    (paragraphs as any).push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: thinBorder,
        rows: tfRows,
      })
    );
  }

  // Bảng đáp án Phần III
  if (exam.part3 && exam.part3.questions && exam.part3.questions.length > 0) {
    paragraphs.push(
      new Paragraph({
        spacing: { before: 140, after: 40 },
        children: [
          new TextRun({ text: '4. ĐÁP ÁN PHẦN III (TRẢ LỜI NGẮN):', font: FONT_NAME, size: FONT_SIZE_13, bold: true, color: '1E3A8A' }),
        ],
      })
    );

    const saRows = [
      new TableRow({
        children: [
          createBorderedCell('Câu hỏi', true, 20),
          createBorderedCell('Đáp án số / Kết quả', true, 30),
          createBorderedCell('Hướng dẫn giải vắn tắt', true, 50),
        ],
      }),
    ];

    for (const q of exam.part3.questions) {
      saRows.push(
        new TableRow({
          children: [
            createBorderedCell(`Câu ${q.questionNumber}`, true, 20),
            createBorderedCell(q.correctAnswer, false, 30, FONT_SIZE_13, AlignmentType.CENTER),
            createBorderedCell(q.explanation || 'Áp dụng công thức và tính toán', false, 50, FONT_SIZE_12, AlignmentType.LEFT),
          ],
        })
      );
    }

    (paragraphs as any).push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: thinBorder,
        rows: saRows,
      })
    );
  }

  // Barem chi tiết Phần IV: Tự luận
  if (exam.part4 && exam.part4.questions && exam.part4.questions.length > 0) {
    paragraphs.push(
      new Paragraph({
        spacing: { before: 140, after: 40 },
        children: [
          new TextRun({ text: '5. HƯỚNG DẪN CHẤM VÀ BAREM ĐIỂM PHẦN IV (TỰ LUẬN):', font: FONT_NAME, size: FONT_SIZE_13, bold: true, color: '1E3A8A' }),
        ],
      })
    );

    const essayRows: TableRow[] = [
      new TableRow({
        tableHeader: true,
        children: [
          createBorderedCell('Số câu', true, 15, FONT_SIZE_12, AlignmentType.CENTER),
          createBorderedCell('Nội dung', true, 70, FONT_SIZE_12, AlignmentType.LEFT),
          createBorderedCell('Điểm', true, 15, FONT_SIZE_12, AlignmentType.CENTER),
        ],
      }),
    ];

    for (const q of exam.part4.questions) {
      let ansImgParagraphs: any[] = [];
      if (isAnswerWithDiagram(q, subject) || q.answerImageUrl || (q.answerImageSvg && q.answerImageSvg.includes('<svg'))) {
        try {
          const ansImg = await resolveQuestionImagePngBuffer({
            imageSvg: q.answerImageSvg,
            imageUrl: q.answerImageUrl,
            questionText: `${q.questionText || ''} ${q.detailedSolution || ''} ${(q.guideSteps || []).map((s) => s.stepText).join(' ')}`,
            imageDescription: q.answerImageDescription || q.imageDescription || `Hình vẽ Đáp án Câu ${q.questionNumber}`,
            subject,
            grade,
            maxWidth: 380,
          });
          if (ansImg && ansImg.data && ansImg.data.length > 0) {
            const ratio = Math.min(1, 380 / Math.max(1, ansImg.width), 260 / Math.max(1, ansImg.height));
            ansImgParagraphs.push(
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 60, after: 30 },
                children: [
                  new ImageRun({
                    type: 'png',
                    data: ansImg.data,
                    transformation: {
                      width: Math.max(1, Math.round(ansImg.width * ratio)),
                      height: Math.max(1, Math.round(ansImg.height * ratio)),
                    },
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 60 },
                children: [
                  new TextRun({
                    text: fixVietnameseText(`(${q.answerImageDescription || `Hình vẽ Đáp án Câu ${q.questionNumber}`})`),
                    font: FONT_NAME,
                    size: FONT_SIZE_11,
                    italics: true,
                    color: '047857',
                  }),
                ],
              })
            );
          }
        } catch (e) {
          console.warn(`Could not render answer image for Essay Q${q.questionNumber}:`, e);
        }
      }

      const steps =
        q.guideSteps && q.guideSteps.length > 0
          ? q.guideSteps
          : [{ stepText: q.detailedSolution || 'Trình bày lời giải chi tiết', points: q.points }];
      const joinedStepsText = steps.map((st) => (st.stepText || '').trim()).join('\n');
      const showDistinctSol = Boolean(
        q.detailedSolution &&
          q.detailedSolution.trim() &&
          q.guideSteps &&
          q.guideSteps.length > 0 &&
          q.detailedSolution.trim() !== joinedStepsText.trim()
      );

      steps.forEach((step, sIdx) => {
        const isFirstStep = sIdx === 0;
        const isLastStep = sIdx === steps.length - 1;
        const cells: any[] = [];
        if (isFirstStep) {
          cells.push(
            new TableCell({
              width: { size: 15, type: WidthType.PERCENTAGE },
              rowSpan: steps.length,
              verticalAlign: VerticalAlign.TOP,
              margins: { top: 60, bottom: 60, left: 80, right: 80 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({ text: `Câu ${q.questionNumber}`, font: FONT_NAME, size: FONT_SIZE_12, bold: true }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({ text: `(${q.points}đ)`, font: FONT_NAME, size: FONT_SIZE_11, italics: true }),
                  ],
                }),
              ],
            })
          );
        }

        const contentChildren: any[] = [];
        if (isFirstStep && showDistinctSol) {
          contentChildren.push(
            new Paragraph({
              spacing: { before: 20, after: 40 },
              children: [
                new TextRun({ text: 'Lời giải chi tiết: ', font: FONT_NAME, size: FONT_SIZE_12, bold: true }),
                new TextRun({ text: fixVietnameseText(q.detailedSolution || ''), font: FONT_NAME, size: FONT_SIZE_12 }),
              ],
            })
          );
        }
        (step.stepText || '').split('\n').filter((l) => l.trim().length > 0).forEach((line) => {
          contentChildren.push(
            new Paragraph({
              spacing: { before: 20, after: 20 },
              children: [new TextRun({ text: fixVietnameseText(line.trim()), font: FONT_NAME, size: FONT_SIZE_12 })],
            })
          );
        });
        if (isLastStep && ansImgParagraphs.length > 0) {
          contentChildren.push(...ansImgParagraphs);
        }
        if (contentChildren.length === 0) {
          contentChildren.push(new Paragraph({ children: [] }));
        }

        cells.push(
          new TableCell({
            width: { size: 70, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.TOP,
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
            children: contentChildren,
          }),
          createBorderedCell(`${step.points}đ`, true, 15, FONT_SIZE_12, AlignmentType.CENTER)
        );
        essayRows.push(new TableRow({ children: cells }));
      });
    }

    (paragraphs as any).push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: thinBorder,
        rows: essayRows,
      })
    );
  }

  // Official Signature Block at bottom
  paragraphs.push(
    new Paragraph({
      spacing: { before: 200, after: 40 },
      children: [],
    })
  );

  const sigTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: noBorder,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 33, type: WidthType.PERCENTAGE },
            borders: noBorder,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: 'TỔ TRƯỞNG CHUYÊN MÔN', font: FONT_NAME, size: FONT_SIZE_12, bold: true }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: '(Ký và ghi rõ họ tên)', font: FONT_NAME, size: FONT_SIZE_11, italics: true }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 34, type: WidthType.PERCENTAGE },
            borders: noBorder,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: 'NGƯỜI RA ĐỀ', font: FONT_NAME, size: FONT_SIZE_12, bold: true }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: '(Ký và ghi rõ họ tên)', font: FONT_NAME, size: FONT_SIZE_11, italics: true }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 33, type: WidthType.PERCENTAGE },
            borders: noBorder,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: 'DUYỆT BAN GIÁM HIỆU', font: FONT_NAME, size: FONT_SIZE_12, bold: true }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: '(Ký và đóng dấu)', font: FONT_NAME, size: FONT_SIZE_11, italics: true }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
  (paragraphs as any).push(sigTable);

  return paragraphs;
}

/**
 * Tải file Word (.docx) cho 1 mã đề tương tự duy nhất
 */
export async function exportSingleSimilarExamToWord(exam: GeneratedExamPaper) {
  const paragraphs = await buildSimilarExamParagraphs(exam, true);

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1134, // 2.0 cm
              bottom: 1134,
              left: 1417, // 2.5 cm
              right: 1134, // 2.0 cm
            },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: fixVietnameseText(`${exam.schoolName || 'TRƯỜNG THPT'} - ĐỀ THI TƯƠNG TỰ MÃ ${exam.examCode}`),
                    font: FONT_NAME,
                    size: 18,
                    color: '94A3B8',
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
                  new TextRun({ text: 'Trang ', font: FONT_NAME, size: 20 }),
                  new TextRun({ children: [PageNumber.CURRENT], font: FONT_NAME, size: 20 }),
                  new TextRun({ text: ' / ', font: FONT_NAME, size: 20 }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT_NAME, size: 20 }),
                ],
              }),
            ],
          }),
        },
        children: paragraphs,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const safeSubject = (exam.subject || 'MonHoc').replace(/\s+/g, '_');
  const safeGrade = (exam.grade || '12').replace(/\s+/g, '');
  const fileName = `De_Thi_Tuong_Tu_${safeSubject}_Lop${safeGrade}_Ma_${exam.examCode}.docx`;
  saveAs(blob, fileName);
}

/**
 * Tải file Word (.docx) trọn bộ tất cả các mã đề tương tự
 */
export async function exportAllSimilarExamsToWord(
  exams: GeneratedExamPaper[],
  originalAnalysis?: OriginalExamAnalysis
) {
  if (!exams || exams.length === 0) return;

  const allParagraphs: Paragraph[] = [];

  // Trang bìa dossier tổng hợp
  const firstExam = exams[0];
  const subject = firstExam.subject || 'Toán học';
  const grade = firstExam.grade || '12';
  const school = firstExam.schoolName || 'TRƯỜNG THPT';
  const year = firstExam.academicYear || '2024 - 2025';

  allParagraphs.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 60 },
      children: [
        new TextRun({ text: fixVietnameseText(school.toUpperCase()), font: FONT_NAME, size: FONT_SIZE_13, bold: true }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 240 },
      children: [
        new TextRun({
          text: 'HỒ SƠ BỘ ĐỀ THI TƯƠNG TỰ BẰNG TRÍ TUỆ NHÂN TẠO (AI)',
          font: FONT_NAME,
          size: 32, // 16pt
          bold: true,
          color: '1E3A8A',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: fixVietnameseText(`MÔN HỌC: ${subject.toUpperCase()} - KHỐI LỚP: ${grade}`),
          font: FONT_NAME,
          size: FONT_SIZE_14,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: `Số lượng mã đề được xây dựng: ${exams.length} mã đề (${exams.map((e) => 'Mã ' + e.examCode).join(', ')})`,
          font: FONT_NAME,
          size: FONT_SIZE_12,
          italics: true,
        }),
      ],
    })
  );

  // Phân tích đề gốc nếu có
  if (originalAnalysis) {
    allParagraphs.push(
      new Paragraph({
        spacing: { before: 120, after: 60 },
        children: [
          new TextRun({ text: 'I. KẾT QUẢ PHÂN TÍCH ĐỀ GỐC ĐẦU VÀO:', font: FONT_NAME, size: FONT_SIZE_13, bold: true, color: '1E3A8A' }),
        ],
      }),
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({ text: `• Tệp đề gốc: `, font: FONT_NAME, size: FONT_SIZE_12, bold: true }),
          new TextRun({ text: originalAnalysis.fileName || 'Tài liệu đề thi gốc', font: FONT_NAME, size: FONT_SIZE_12 }),
        ],
      }),
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({ text: `• Tóm tắt cấu trúc: `, font: FONT_NAME, size: FONT_SIZE_12, bold: true }),
          new TextRun({ text: fixVietnameseText(originalAnalysis.summary || ''), font: FONT_NAME, size: FONT_SIZE_12 }),
        ],
      }),
      new Paragraph({
        spacing: { after: 120 },
        children: [
          new TextRun({ text: `• Tổng số câu: `, font: FONT_NAME, size: FONT_SIZE_12, bold: true }),
          new TextRun({
            text: `${originalAnalysis.totalEstimatedQuestions} câu (Phần I: ${originalAnalysis.partCounts.part1MC} câu; Phần II: ${originalAnalysis.partCounts.part2TF} câu; Phần III: ${originalAnalysis.partCounts.part3SA} câu; Phần IV: ${originalAnalysis.partCounts.part4Essay} câu)`,
            font: FONT_NAME,
            size: FONT_SIZE_12,
          }),
        ],
      })
    );
  }

  // Lần lượt thêm từng mã đề
  for (let idx = 0; idx < exams.length; idx++) {
    const ex = exams[idx];
    const examPars = await buildSimilarExamParagraphs(ex, false);

    // Page break trước mỗi mã đề
    allParagraphs.push(new Paragraph({ pageBreakBefore: true, children: [] }));
    allParagraphs.push(...examPars);
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1134,
              bottom: 1134,
              left: 1417,
              right: 1134,
            },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: fixVietnameseText(`${school} - TRỌN BỘ ${exams.length} MÃ ĐỀ THI TƯƠNG TỰ`),
                    font: FONT_NAME,
                    size: 18,
                    color: '94A3B8',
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
                  new TextRun({ text: 'Trang ', font: FONT_NAME, size: 20 }),
                  new TextRun({ children: [PageNumber.CURRENT], font: FONT_NAME, size: 20 }),
                  new TextRun({ text: ' / ', font: FONT_NAME, size: 20 }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT_NAME, size: 20 }),
                ],
              }),
            ],
          }),
        },
        children: allParagraphs,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const safeSubject = (firstExam.subject || 'MonHoc').replace(/\s+/g, '_');
  const safeGrade = (firstExam.grade || '12').replace(/\s+/g, '');
  const fileName = `Tron_Bo_${exams.length}_De_Thi_Tuong_Tu_${safeSubject}_Lop${safeGrade}.docx`;
  saveAs(blob, fileName);
}
