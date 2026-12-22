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
import { GeneratedExamPaper, FullExamPlan } from '../types';
import { sanitizeAndFixSvg, serializeSvgForXml, fixVietnameseText, generateSvgForQuestion, isQuestionWithDiagram, isAnswerWithDiagram } from './vietnameseHelper';
import { buildMatrixAndSpecParagraphs } from './exportWord';

/**
 * Tạo hình ảnh PNG dự phòng bằng canvas nếu SVG bị lỗi tải
 */
function createFallbackDiagramPng(
  maxWidth = 400,
  caption = 'Hình vẽ minh họa',
  subject = ''
): { data: Uint8Array; width: number; height: number } {
  const targetW = Math.min(maxWidth, 400);
  const targetH = 240;
  const canvas = document.createElement('canvas');
  const scale = 2;
  canvas.width = targetW * scale;
  canvas.height = targetH * scale;

  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);

    // Vẽ lưới toạ độ và đồ thị toán/lý chuẩn mực đi qua giao điểm tọa độ (2, 4)
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    for (let x = 60; x <= targetW - 40; x += 35) {
      ctx.beginPath();
      ctx.moveTo(x, 30);
      ctx.lineTo(x, 200);
      ctx.stroke();
    }
    for (let y = 50; y <= 200; y += 30) {
      ctx.beginPath();
      ctx.moveTo(60, y);
      ctx.lineTo(targetW - 40, y);
      ctx.stroke();
    }

    // Trục hoành Ox / t(s)
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(45, 200);
    ctx.lineTo(targetW - 30, 200);
    ctx.stroke();

    // Mũi tên trục hoành
    ctx.beginPath();
    ctx.moveTo(targetW - 30, 196);
    ctx.lineTo(targetW - 20, 200);
    ctx.lineTo(targetW - 30, 204);
    ctx.fillStyle = '#1e293b';
    ctx.fill();

    // Trục tung Oy / s(m)
    ctx.beginPath();
    ctx.moveTo(60, 215);
    ctx.lineTo(60, 25);
    ctx.stroke();

    // Mũi tên trục tung
    ctx.beginPath();
    ctx.moveTo(56, 25);
    ctx.lineTo(60, 15);
    ctx.lineTo(64, 25);
    ctx.fill();

    // Gốc O và nhãn trục
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 13px "Times New Roman", serif';
    ctx.fillText('O', 45, 215);

    const isMotion = /quãng|tốc|vận|chuyển/i.test(`${caption} ${subject}`);
    const xLabel = isMotion ? 't (s)' : 'x';
    const yLabel = isMotion ? 's (m)' : 'y';
    ctx.fillText(xLabel, targetW - 25, 215);
    ctx.fillText(yLabel, 40, 25);

    // Các mốc số trục hoành: 2 (tại 130), 4 (tại 200), 6 (tại 270)
    ctx.font = '12px "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.fillText('2', 130, 216);
    ctx.fillText('4', 200, 216);
    ctx.fillText('6', 270, 216);

    // Các mốc số trục tung: 2 (tại 160), 4 (tại 120), 8 (tại 40)
    ctx.textAlign = 'right';
    ctx.fillText('2', 50, 164);
    ctx.fillText('4', 50, 124);
    ctx.fillText('8', 50, 44);

    // Nét đứt gióng tọa độ cho điểm A(2, 4) tại (130, 120)
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(130, 200);
    ctx.lineTo(130, 120);
    ctx.lineTo(60, 120);
    ctx.stroke();

    // Nét đứt gióng tọa độ cho điểm B(4, 8) tại (200, 40)
    ctx.beginPath();
    ctx.moveTo(200, 200);
    ctx.lineTo(200, 40);
    ctx.lineTo(60, 40);
    ctx.stroke();
    ctx.setLineDash([]);

    // Đường đồ thị màu xanh đi QUA CHÍNH XÁC giao điểm A(130, 120) và B(200, 40)
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(60, 200);
    ctx.lineTo(130, 120);
    ctx.lineTo(200, 40);
    ctx.lineTo(targetW - 60, 40);
    ctx.stroke();

    // Chấm tròn điểm A(2, 4) và B(4, 8)
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(130, 120, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(200, 40, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.font = 'bold 12px "Times New Roman", serif';
    ctx.fillText('A(2, 4)', 130, 110);
    ctx.fillText('B(4, 8)', 200, 30);
  }

  const pngDataUrl = canvas.toDataURL('image/png');
  const base64Data = pngDataUrl.split(',')[1] || '';
  const binaryStr = atob(base64Data);
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return { data: bytes, width: targetW, height: targetH };
}

/**
/**
 * Chuyển đổi mã SVG thành PNG Uint8Array trong trình duyệt để nhúng vào file Word .docx.
 * KHÔNG BAO GIỜ thay bằng hình vẽ giả mạo (ví dụ đồ thị A(2,4)) nếu SVG rỗng hoặc lỗi.
 */
const EMPTY_PNG = { data: new Uint8Array(0), width: 0, height: 0 };

function decodeDataUrlText(dataUrl: string): string {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return '';
    const meta = dataUrl.slice(0, commaIdx).toLowerCase();
    const body = dataUrl.slice(commaIdx + 1);
    if (meta.includes(';base64')) {
      const bin = atob(body);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder('utf-8').decode(bytes);
    }
    return decodeURIComponent(body);
  } catch {
    return '';
  }
}

export async function svgToPngBuffer(
  svgStr: string,
  maxWidth = 420,
  _caption = '',
  _subject = ''
): Promise<{ data: Uint8Array; width: number; height: number }> {
  if (typeof window === 'undefined') {
    return EMPTY_PNG;
  }

  const fixedSvg = serializeSvgForXml(svgStr) || sanitizeAndFixSvg(svgStr);
  if (!fixedSvg || fixedSvg.trim().length < 20) {
    return EMPTY_PNG;
  }

  return new Promise((resolve) => {
    let resolved = false;

    // Safety timeout: tối đa 3.5s để bảo đảm hoàn tất chuyển đổi SVG -> PNG
    const timer = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        resolve(EMPTY_PNG);
      }
    }, 3500);

    try {
      const clean = fixedSvg;

      // Trích xuất kích thước viewBox
      let vbWidth = 400;
      let vbHeight = 240;
      const vbMatch = clean.match(/viewBox\s*=\s*["']\s*([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s*["']/i);
      if (vbMatch) {
        vbWidth = Math.max(100, Math.round(parseFloat(vbMatch[3]) || 400));
        vbHeight = Math.max(60, Math.round(parseFloat(vbMatch[4]) || 240));
      }

      const targetW = Math.min(maxWidth, Math.max(260, vbWidth));
      const targetH = Math.round((targetW * vbHeight) / vbWidth);

      const renderImageOnCanvas = (loadedImg: HTMLImageElement) => {
        if (resolved) return;
        resolved = true;
        clearTimeout(timer);

        try {
          const canvas = document.createElement('canvas');
          const scale = 2; // Độ phân giải 2x cho bản in Word sắc nét
          canvas.width = targetW * scale;
          canvas.height = targetH * scale;

          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(EMPTY_PNG);
            return;
          }

          // Nền trắng tinh để in Word chuẩn
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(loadedImg, 0, 0, canvas.width, canvas.height);

          const pngDataUrl = canvas.toDataURL('image/png');
          const base64Data = pngDataUrl.split(',')[1];
          if (!base64Data) {
            resolve(EMPTY_PNG);
            return;
          }

          const binaryStr = atob(base64Data);
          const len = binaryStr.length;
          const bytes = new Uint8Array(len);
          for (let i = 0; i < len; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
          }

          resolve({
            data: bytes,
            width: targetW,
            height: targetH,
          });
        } catch (err) {
          console.warn('Canvas render SVG error:', err);
          resolve(EMPTY_PNG);
        }
      };

      const finishFail = () => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timer);
          resolve(EMPTY_PNG);
        }
      };

      const tryBlobLoad = (svgContent: string, onFail: () => void) => {
        try {
          const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
          const blobUrl = URL.createObjectURL(blob);
          const backupImg = new Image();
          backupImg.onload = () => {
            URL.revokeObjectURL(blobUrl);
            renderImageOnCanvas(backupImg);
          };
          backupImg.onerror = () => {
            URL.revokeObjectURL(blobUrl);
            onFail();
          };
          backupImg.src = blobUrl;
        } catch {
          onFail();
        }
      };

      // Cách 1: Dùng data URI với SVG đã chuẩn hóa XML strict -> Cách 2: Blob URL -> Cách 3: Gỡ <style> phòng lỗi CSS trong XML
      const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(clean)}`;
      const img = new Image();

      img.onload = () => {
        renderImageOnCanvas(img);
      };

      img.onerror = () => {
        tryBlobLoad(clean, () => {
          const strippedStyle = clean.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
          if (strippedStyle !== clean) {
            tryBlobLoad(strippedStyle, finishFail);
          } else {
            finishFail();
          }
        });
      };

      img.src = dataUri;
    } catch {
      if (!resolved) {
        resolved = true;
        clearTimeout(timer);
        resolve(EMPTY_PNG);
      }
    }
  });
}

/**
 * Tải ảnh URL (ví dụ Wikimedia Commons / Data URL) và chuyển thành PNG Uint8Array để nhúng vào Word.
 * Tự động chuyển đổi URL ảnh SVG qua svgToPngBuffer và dùng proxy backend nếu trình duyệt bị chặn CORS.
 */
export async function imageUrlToPngBuffer(
  url: string,
  maxWidth = 400
): Promise<{ data: Uint8Array; width: number; height: number } | null> {
  if (typeof window === 'undefined') return null;
  const cleanUrl = (url || '').trim();
  if (!cleanUrl) return null;

  // Nếu là Data URI dạng SVG -> render trực tiếp qua bộ xử lý XML SVG an toàn
  if (/^data:image\/svg\+xml/i.test(cleanUrl)) {
    const decodedSvg = decodeDataUrlText(cleanUrl);
    if (decodedSvg && decodedSvg.includes('<svg')) {
      const svgPng = await svgToPngBuffer(decodedSvg, maxWidth);
      if (svgPng.data.length > 0) return svgPng;
    }
    return null;
  }

  const loadViaImageSrc = (src: string, useCrossOrigin: boolean): Promise<{ data: Uint8Array; width: number; height: number } | null> =>
    new Promise((resolve) => {
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          resolve(null);
        }
      }, 6000);

      const img = new Image();
      if (useCrossOrigin) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try {
          const natW = img.naturalWidth || 400;
          const natH = img.naturalHeight || 260;
          const targetW = Math.min(maxWidth, Math.max(180, natW));
          const targetH = Math.max(80, Math.round((targetW * natH) / Math.max(1, natW)));
          const canvas = document.createElement('canvas');
          const scale = 2;
          canvas.width = targetW * scale;
          canvas.height = targetH * scale;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const base64Data = canvas.toDataURL('image/png').split(',')[1];
          if (!base64Data) {
            resolve(null);
            return;
          }
          const binaryStr = atob(base64Data);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
          }
          resolve({ data: bytes, width: targetW, height: targetH });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve(null);
        }
      };
      img.src = src;
    });

  try {
    if (cleanUrl.startsWith('data:')) {
      return await loadViaImageSrc(cleanUrl, false);
    }

    // 1. Thử fetch trực tiếp từ trình duyệt
    try {
      const resp = await fetch(cleanUrl);
      if (resp.ok) {
        const ctype = (resp.headers.get('content-type') || '').toLowerCase();
        if (ctype.includes('svg') || /\.svg(?:\?|$)/i.test(cleanUrl)) {
          const svgText = await resp.text();
          if (svgText.includes('<svg')) {
            const svgPng = await svgToPngBuffer(svgText, maxWidth);
            if (svgPng.data.length > 0) return svgPng;
          }
        } else {
          const blob = await resp.blob();
          const objectUrl = URL.createObjectURL(blob);
          const resImg = await loadViaImageSrc(objectUrl, false);
          URL.revokeObjectURL(objectUrl);
          if (resImg) return resImg;
        }
      }
    } catch {
      // Fallback sang proxy hoặc tải ảnh crossOrigin bên dưới
    }

    // 2. Thử tải qua proxy backend để vượt CORS của host ảnh ngoài
    if (/^https?:\/\//i.test(cleanUrl)) {
      try {
        const proxyResp = await fetch(`/api/proxy-image-base64?url=${encodeURIComponent(cleanUrl)}`);
        if (proxyResp.ok) {
          const proxyJson = await proxyResp.json();
          const dataUrl = String(proxyJson?.dataUrl || '');
          if (dataUrl.startsWith('data:image/svg+xml')) {
            const svgText = decodeDataUrlText(dataUrl);
            if (svgText.includes('<svg')) {
              const svgPng = await svgToPngBuffer(svgText, maxWidth);
              if (svgPng.data.length > 0) return svgPng;
            }
          } else if (dataUrl.startsWith('data:image/')) {
            const resImg = await loadViaImageSrc(dataUrl, false);
            if (resImg) return resImg;
          }
        }
      } catch {
        // Bỏ qua nếu chạy môi trường static thuần không có backend proxy
      }
    }

    // 3. Thử lần cuối với Image crossOrigin='anonymous'
    return await loadViaImageSrc(cleanUrl, true);
  } catch {
    return null;
  }
}

/**
 * Resolve ảnh câu hỏi / đáp án (ưu tiên imageUrl, tiếp đến imageSvg, sau cùng generateSvgForQuestion)
 * và trả về PNG buffer hợp lệ hoặc null nếu không có hình phù hợp.
 */
export async function resolveQuestionImagePngBuffer(opts: {
  imageSvg?: string;
  imageUrl?: string;
  questionText?: string;
  imageDescription?: string;
  subject?: string;
  grade?: string;
  maxWidth?: number;
}): Promise<{ data: Uint8Array; width: number; height: number } | null> {
  const maxWidth = opts.maxWidth ?? 400;
  if (opts.imageUrl && opts.imageUrl.trim()) {
    const urlImg = await imageUrlToPngBuffer(opts.imageUrl, maxWidth);
    if (urlImg && urlImg.data && urlImg.data.length > 0) {
      return urlImg;
    }
  }

  let targetSvg = (opts.imageSvg || '').trim();
  if (!targetSvg || targetSvg.length < 20 || !targetSvg.includes('<svg')) {
    targetSvg = generateSvgForQuestion(
      opts.questionText || '',
      opts.imageDescription || '',
      opts.subject || '',
      opts.grade || ''
    );
  }
  if (!targetSvg || targetSvg.trim().length < 20 || !targetSvg.includes('<svg')) {
    return null;
  }

  const svgImg = await svgToPngBuffer(targetSvg, maxWidth, opts.imageDescription || '', opts.subject || '');
  if (!svgImg || !svgImg.data || svgImg.data.length === 0) return null;
  return svgImg;
}

/**
 * Tạo bảng gộp chung 3 cột (Số câu | Nội dung | Điểm) cho Lời giải chi tiết & Hướng dẫn chấm Tự luận
 */
async function buildUnifiedEssaySolutionWordTable(
  questions: any[],
  subject: string,
  grade: string,
  createImgParas: (
    hasImg?: boolean,
    svg?: string,
    desc?: string,
    qNum?: number,
    qText?: string,
    subj?: string,
    imgUrl?: string
  ) => Promise<Paragraph[]>
): Promise<Table> {
  const FONT = 'Times New Roman';
  const SIZE_14 = 28;
  const SIZE_13 = 26;
  const SIZE_12 = 24;

  const headerRow = new TableRow({
    tableHeader: true,
    children: [
      new TableCell({
        width: { size: 15, type: WidthType.PERCENTAGE },
        shading: { fill: 'F1F5F9' },
        verticalAlign: VerticalAlign.CENTER,
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 60, after: 60 },
            children: [new TextRun({ text: 'Số câu', font: FONT, size: SIZE_13, bold: true })],
          }),
        ],
      }),
      new TableCell({
        width: { size: 70, type: WidthType.PERCENTAGE },
        shading: { fill: 'F1F5F9' },
        verticalAlign: VerticalAlign.CENTER,
        children: [
          new Paragraph({
            alignment: AlignmentType.LEFT,
            spacing: { before: 60, after: 60 },
            children: [new TextRun({ text: 'Nội dung', font: FONT, size: SIZE_13, bold: true })],
          }),
        ],
      }),
      new TableCell({
        width: { size: 15, type: WidthType.PERCENTAGE },
        shading: { fill: 'F1F5F9' },
        verticalAlign: VerticalAlign.CENTER,
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 60, after: 60 },
            children: [new TextRun({ text: 'Điểm', font: FONT, size: SIZE_13, bold: true })],
          }),
        ],
      }),
    ],
  });

  const rows: TableRow[] = [headerRow];

  for (const q of questions) {
    let ansImgParas: Paragraph[] = [];
    if (isAnswerWithDiagram(q, subject) || q.answerImageUrl || (q.answerImageSvg && q.answerImageSvg.includes('<svg'))) {
      const rawAnsSvg =
        q.answerImageSvg && q.answerImageSvg.includes('<svg')
          ? q.answerImageSvg
          : generateSvgForQuestion(
              `${q.questionText || ''} ${q.detailedSolution || ''} ${(q.guideSteps || []).map((s: any) => s.stepText).join(' ')}`,
              q.answerImageDescription || q.imageDescription || '',
              subject || '',
              grade || ''
            );
      ansImgParas = await createImgParas(
        true,
        rawAnsSvg,
        q.answerImageDescription || `Hình vẽ Đáp án Câu ${q.questionNumber}`,
        q.questionNumber,
        q.questionText,
        subject,
        q.answerImageUrl || ''
      );
    }

    const steps =
      Array.isArray(q.guideSteps) && q.guideSteps.length > 0
        ? q.guideSteps
        : [
            {
              stepText: q.detailedSolution || 'Lời giải chi tiết theo các bước chuẩn mực giáo khoa.',
              points: q.points,
            },
          ];
    const joinedStepsText = steps.map((st: any) => String(st.stepText || '').trim()).join('\n');
    const showDistinctSol = Boolean(
      q.detailedSolution &&
        String(q.detailedSolution).trim().length > 0 &&
        Array.isArray(q.guideSteps) &&
        q.guideSteps.length > 0 &&
        String(q.detailedSolution).trim() !== joinedStepsText.trim()
    );

    steps.forEach((step: any, stepIdx: number) => {
      const isFirst = stepIdx === 0;
      const isLast = stepIdx === steps.length - 1;
      const cells: TableCell[] = [];

      if (isFirst) {
        cells.push(
          new TableCell({
            width: { size: 15, type: WidthType.PERCENTAGE },
            rowSpan: steps.length,
            verticalAlign: VerticalAlign.TOP,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 50, after: 20 },
                children: [new TextRun({ text: `Câu ${q.questionNumber}`, font: FONT, size: SIZE_13, bold: true })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 10, after: 40 },
                children: [
                  new TextRun({
                    text: `(${String(q.points).replace('.', ',')}đ)`,
                    font: FONT,
                    size: SIZE_12,
                    italics: true,
                  }),
                ],
              }),
            ],
          })
        );
      }

      const contentChildren: Paragraph[] = [];
      if (isFirst && showDistinctSol) {
        contentChildren.push(
          new Paragraph({
            spacing: { before: 40, after: 30 },
            children: [new TextRun({ text: 'Lời giải chi tiết:', font: FONT, size: SIZE_13, bold: true, color: '047857' })],
          })
        );
        String(q.detailedSolution)
          .split('\n')
          .filter((l) => l.trim().length > 0)
          .forEach((line) => {
            contentChildren.push(
              new Paragraph({
                spacing: { before: 20, after: 20 },
                children: [new TextRun({ text: fixVietnameseText(line.trim()), font: FONT, size: SIZE_14 })],
              })
            );
          });
      }

      String(step.stepText || '')
        .split('\n')
        .filter((l) => l.trim().length > 0)
        .forEach((line) => {
          contentChildren.push(
            new Paragraph({
              spacing: { before: 30, after: 30 },
              children: [new TextRun({ text: fixVietnameseText(line.trim()), font: FONT, size: SIZE_14 })],
            })
          );
        });

      if (isLast && ansImgParas.length > 0) {
        contentChildren.push(...ansImgParas);
      }
      if (contentChildren.length === 0) {
        contentChildren.push(new Paragraph({ children: [] }));
      }

      cells.push(
        new TableCell({
          width: { size: 70, type: WidthType.PERCENTAGE },
          verticalAlign: VerticalAlign.TOP,
          children: contentChildren,
        }),
        new TableCell({
          width: { size: 15, type: WidthType.PERCENTAGE },
          verticalAlign: VerticalAlign.TOP,
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 50, after: 50 },
              children: [
                new TextRun({
                  text: `${String(step.points).replace('.', ',')} đ`,
                  font: FONT,
                  size: SIZE_14,
                  bold: true,
                }),
              ],
            }),
          ],
        })
      );

      rows.push(new TableRow({ children: cells }));
    });
  }

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows,
  });
}

/**
 * Xuất đề thi và Hướng dẫn chấm chi tiết ra file Microsoft Word (.docx)
 * Tuân thủ tiêu chuẩn:
 * - Font Times New Roman toàn bộ văn bản
 * - Cỡ chữ chuẩn 14 pt (tương ứng size: 28 trong định dạng docx)
 * - Hiển thị chuẩn tiếng Việt Unicode có dấu
 * - Nhúng hình vẽ chính xác nếu đề bài có hình vẽ
 * - Hướng dẫn chấm & Thang điểm Phần IV (Tự luận) có lời giải chi tiết từng bước
 */
export async function exportExamPaperToWord(rawExam: GeneratedExamPaper, plan?: FullExamPlan) {
  // Đồng bộ thông tin trường, phòng/sở, môn học, lớp, thời gian làm bài chuẩn xác 100% từ plan đang hiển thị
  const exam: GeneratedExamPaper = {
    ...rawExam,
    departmentName: plan?.titleInfo.departmentName || rawExam.departmentName || 'SỞ GIÁO DỤC VÀ ĐÀO TẠO',
    schoolName: plan?.titleInfo.schoolName || rawExam.schoolName || 'TRƯỜNG THPT',
    title: plan?.titleInfo.examTitle || rawExam.title || 'ĐỀ KIỂM TRA ĐỊNH KÌ',
    subject: plan?.titleInfo.subject || rawExam.subject || 'Toán học',
    grade: plan?.titleInfo.grade || rawExam.grade || '12',
    durationMinutes: plan?.titleInfo.durationMinutes || rawExam.durationMinutes || 90,
    academicYear: plan?.titleInfo.academicYear || rawExam.academicYear || '2024 - 2025',
  };

  const primaryColor = '1E3A8A';
  const FONT_NAME = 'Times New Roman';
  const FONT_SIZE_14 = 28; // 14 pt trong docx
  const FONT_SIZE_13 = 26; // 13 pt trong docx
  const FONT_SIZE_12 = 24; // 12 pt trong docx
  const FONT_SIZE_11 = 22; // 11 pt trong docx

  // Helper tạo ô bảng có viền chuẩn
  const createBorderedCell = (
    text: string,
    isHeader = false,
    widthPercent = 20,
    fontSize = FONT_SIZE_13,
    align: any = AlignmentType.CENTER
  ) => {
    return new TableCell({
      width: { size: widthPercent, type: WidthType.PERCENTAGE },
      children: [
        new Paragraph({
          alignment: align,
          spacing: { before: 60, after: 60 },
          children: [
            new TextRun({
              text,
              font: FONT_NAME,
              size: fontSize,
              bold: isHeader,
            }),
          ],
        }),
      ],
      shading: isHeader ? { fill: 'F1F5F9' } : undefined,
    });
  };

  const questionReallyNeedsDiagram = (q: {
    hasImage?: boolean;
    imageSvg?: string;
    imageUrl?: string;
    imageDescription?: string;
    questionText?: string;
    contextText?: string;
    items?: Array<{ label?: string; text?: string }>;
  }): boolean => {
    return isQuestionWithDiagram(q, exam.subject);
  };

  // Helper nhúng hình vẽ hoặc ảnh URL nếu câu hỏi có hình
  const createQuestionImageParagraphs = async (
    _hasImage?: boolean,
    imageSvg?: string,
    imageDescription?: string,
    questionNumber?: number,
    questionText = '',
    subject = '',
    imageUrl = ''
  ): Promise<Paragraph[]> => {
    const caption = fixVietnameseText(
      imageDescription || (questionNumber ? `Hình vẽ / Đồ thị Câu ${questionNumber}` : 'Hình vẽ minh họa')
    );

    const imgData = await resolveQuestionImagePngBuffer({
      imageSvg,
      imageUrl,
      questionText,
      imageDescription,
      subject: subject || exam.subject,
      grade: exam.grade,
      maxWidth: 400,
    });
    if (!imgData || !imgData.data || imgData.data.length === 0) return [];

    const maxBoxW = 360;
    const maxBoxH = 260;
    const ratio = Math.min(1, maxBoxW / Math.max(1, imgData.width), maxBoxH / Math.max(1, imgData.height));
    const drawW = Math.max(1, Math.round(imgData.width * ratio));
    const drawH = Math.max(1, Math.round(imgData.height * ratio));

    return [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 100, after: 30 },
        children: [
          new ImageRun({
            type: 'png',
            data: imgData.data,
            transformation: {
              width: drawW,
              height: drawH,
            },
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 20, after: 70 },
        children: [
          new TextRun({
            text: `(Hình: ${caption})`,
            font: FONT_NAME,
            size: FONT_SIZE_12,
            italics: true,
            color: '334155',
          }),
        ],
      }),
    ];
  };

  // 1. Header Table (Thông tin cơ quan quản lý, trường học & kỳ kiểm tra)
  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.NONE },
      bottom: { style: BorderStyle.NONE },
      left: { style: BorderStyle.NONE },
      right: { style: BorderStyle.NONE },
      insideHorizontal: { style: BorderStyle.NONE },
      insideVertical: { style: BorderStyle.NONE },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 45, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: (exam.departmentName || 'ỦY BAN NHÂN DÂN').toUpperCase(),
                    font: FONT_NAME,
                    size: FONT_SIZE_13,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: (exam.schoolName || 'TRƯỜNG TH & THCS').toUpperCase(),
                    font: FONT_NAME,
                    size: FONT_SIZE_14,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: '---------------------',
                    font: FONT_NAME,
                    size: FONT_SIZE_12,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 55, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: (exam.title || 'KIỂM TRA ĐỊNH KÌ').toUpperCase(),
                    font: FONT_NAME,
                    size: FONT_SIZE_14,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `Môn: ${exam.subject} - Khối lớp: ${exam.grade}`,
                    font: FONT_NAME,
                    size: FONT_SIZE_14,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `Thời gian làm bài: ${exam.durationMinutes} phút (Không kể phát đề)`,
                    font: FONT_NAME,
                    size: FONT_SIZE_13,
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

  // 2. Khung thông tin học sinh & Mã đề thi
  const studentInfoTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
      bottom: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
      left: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
      right: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 75, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                spacing: { before: 50, after: 40 },
                children: [
                  new TextRun({
                    text: 'Họ và tên thí sinh: ................................................................ Lớp: .....................',
                    font: FONT_NAME,
                    size: FONT_SIZE_14,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 40, after: 50 },
                children: [
                  new TextRun({
                    text: 'Số báo danh: ..................................................................... Phòng thi: .................',
                    font: FONT_NAME,
                    size: FONT_SIZE_14,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40, after: 20 },
                children: [
                  new TextRun({
                    text: 'MÃ ĐỀ THI',
                    font: FONT_NAME,
                    size: FONT_SIZE_13,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 20, after: 40 },
                children: [
                  new TextRun({
                    text: exam.examCode || '101',
                    font: FONT_NAME,
                    size: 32,
                    bold: true,
                    color: primaryColor,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const examParagraphs: any[] = [
    headerTable,
    new Paragraph({ spacing: { before: 100, after: 100 }, children: [] }),
    studentInfoTable,
    new Paragraph({ spacing: { before: 140, after: 140 }, children: [] }),
  ];

  // ==========================================
  // PHẦN I: TRẮC NGHIỆM NHIỀU LỰA CHỌN (Font cỡ 14)
  // ==========================================
  if (exam.part1 && exam.part1.questions && exam.part1.questions.length > 0) {
    examParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: exam.part1.title || 'PHẦN I. CÂU TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
          }),
        ],
        spacing: { before: 180, after: 60 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text:
              exam.part1.instructions ||
              'Thí sinh trả lời từ câu 1 đến câu hết phần I. Mỗi câu hỏi thí sinh chỉ chọn một phương án đúng nhất.',
            font: FONT_NAME,
            size: FONT_SIZE_13,
            italics: true,
          }),
        ],
        spacing: { after: 120 },
      })
    );

    for (const q of exam.part1.questions) {
      examParagraphs.push(
        new Paragraph({
          children: [
            new TextRun({ text: `Câu ${q.questionNumber}: `, font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
            new TextRun({ text: q.questionText, font: FONT_NAME, size: FONT_SIZE_14 }),
          ],
          spacing: { before: 90, after: 40 },
        })
      );

      // Nếu có hình vẽ minh họa, nhúng trực tiếp dưới câu hỏi
      const hasImg1 = questionReallyNeedsDiagram(q);
      if (hasImg1) {
        const imgParas = await createQuestionImageParagraphs(
          true,
          q.imageSvg,
          q.imageDescription,
          q.questionNumber,
          q.questionText,
          exam.subject,
          q.imageUrl || ''
        );
        examParagraphs.push(...imgParas);
      }

      // Các phương án A, B, C, D (Cỡ 14)
      const optA = (q.optionA || '').replace(/^[A-D]\.\s*/i, '').trim();
      const optB = (q.optionB || '').replace(/^[A-D]\.\s*/i, '').trim();
      const optC = (q.optionC || '').replace(/^[A-D]\.\s*/i, '').trim();
      const optD = (q.optionD || '').replace(/^[A-D]\.\s*/i, '').trim();

      examParagraphs.push(
        new Paragraph({
          children: [
            new TextRun({ text: 'A. ', font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
            new TextRun({ text: `${optA}        `, font: FONT_NAME, size: FONT_SIZE_14 }),
            new TextRun({ text: 'B. ', font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
            new TextRun({ text: `${optB}`, font: FONT_NAME, size: FONT_SIZE_14 }),
          ],
          spacing: { after: 30 },
          indent: { left: 360 },
        }),
        new Paragraph({
          children: [
            new TextRun({ text: 'C. ', font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
            new TextRun({ text: `${optC}        `, font: FONT_NAME, size: FONT_SIZE_14 }),
            new TextRun({ text: 'D. ', font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
            new TextRun({ text: `${optD}`, font: FONT_NAME, size: FONT_SIZE_14 }),
          ],
          spacing: { after: 90 },
          indent: { left: 360 },
        })
      );
    }
  }

  // ==========================================
  // PHẦN II: TRẮC NGHIỆM ĐÚNG - SAI (Font cỡ 14)
  // ==========================================
  if (exam.part2 && exam.part2.questions && exam.part2.questions.length > 0) {
    examParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: exam.part2.title || 'PHẦN II. CÂU TRẮC NGHIỆM ĐÚNG - SAI',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
          }),
        ],
        spacing: { before: 200, after: 60 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text:
              exam.part2.instructions ||
              'Thí sinh trả lời từ câu 1 đến câu hết phần II. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn Đúng hoặc Sai.',
            font: FONT_NAME,
            size: FONT_SIZE_13,
            italics: true,
          }),
        ],
        spacing: { after: 120 },
      })
    );

    for (const q of exam.part2.questions) {
      examParagraphs.push(
        new Paragraph({
          children: [
            new TextRun({ text: `Câu ${q.questionNumber}: `, font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
            new TextRun({ text: q.contextText, font: FONT_NAME, size: FONT_SIZE_14 }),
          ],
          spacing: { before: 90, after: 40 },
        })
      );

      const hasImg2 = questionReallyNeedsDiagram(q);
      if (hasImg2) {
        const fullContext = `${q.contextText || ''} ${(q.items || []).map((i) => i.text || '').join(' ')}`;
        const imgParas = await createQuestionImageParagraphs(
          true,
          q.imageSvg,
          q.imageDescription,
          q.questionNumber,
          fullContext,
          exam.subject,
          q.imageUrl || ''
        );
        examParagraphs.push(...imgParas);
      }

      q.items.forEach((sub) => {
        const itemText = (sub.text || '').replace(/^[a-d]\)\s*/i, '').trim();
        examParagraphs.push(
          new Paragraph({
            children: [
              new TextRun({ text: `${sub.label}) `, font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
              new TextRun({ text: itemText, font: FONT_NAME, size: FONT_SIZE_14 }),
            ],
            spacing: { after: 30 },
            indent: { left: 360 },
          })
        );
      });
    }
  }

  // ==========================================
  // PHẦN III: TRẮC NGHIỆM TRẢ LỜI NGẮN (Font cỡ 14)
  // ==========================================
  if (exam.part3 && exam.part3.questions && exam.part3.questions.length > 0) {
    examParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: exam.part3.title || 'PHẦN III. CÂU TRẮC NGHIỆM TRẢ LỜI NGẮN',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
          }),
        ],
        spacing: { before: 200, after: 60 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text:
              exam.part3.instructions ||
              'Thí sinh trả lời từ câu 1 đến câu hết phần III. Thí sinh điền kết quả vào ô tương ứng.',
            font: FONT_NAME,
            size: FONT_SIZE_13,
            italics: true,
          }),
        ],
        spacing: { after: 120 },
      })
    );

    for (const q of exam.part3.questions) {
      examParagraphs.push(
        new Paragraph({
          children: [
            new TextRun({ text: `Câu ${q.questionNumber}: `, font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
            new TextRun({ text: q.questionText, font: FONT_NAME, size: FONT_SIZE_14 }),
          ],
          spacing: { before: 90, after: 40 },
        })
      );

      const hasImg3 = questionReallyNeedsDiagram(q);
      if (hasImg3) {
        const imgParas = await createQuestionImageParagraphs(
          true,
          q.imageSvg,
          q.imageDescription,
          q.questionNumber,
          q.questionText,
          exam.subject,
          q.imageUrl || ''
        );
        examParagraphs.push(...imgParas);
      }
    }
  }

  // ==========================================
  // PHẦN IV: TỰ LUẬN (Font cỡ 14)
  // ==========================================
  if (exam.part4 && exam.part4.questions && exam.part4.questions.length > 0) {
    examParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: exam.part4.title || 'PHẦN IV. CÂU HỎI TỰ LUẬN',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
          }),
        ],
        spacing: { before: 200, after: 60 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: exam.part4.instructions || 'Thí sinh trình bày chi tiết lời giải vào tờ giấy thi.',
            font: FONT_NAME,
            size: FONT_SIZE_13,
            italics: true,
          }),
        ],
        spacing: { after: 120 },
      })
    );

    for (const q of exam.part4.questions) {
      examParagraphs.push(
        new Paragraph({
          children: [
            new TextRun({ text: `Câu ${q.questionNumber} `, font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
            new TextRun({
              text: `(${q.points.toString().replace('.', ',')} điểm): `,
              font: FONT_NAME,
              size: FONT_SIZE_14,
              bold: true,
            }),
            new TextRun({ text: q.questionText, font: FONT_NAME, size: FONT_SIZE_14 }),
          ],
          spacing: { before: 100, after: 60 },
        })
      );

      const hasImg4 = questionReallyNeedsDiagram(q);
      if (hasImg4) {
        const imgParas = await createQuestionImageParagraphs(
          true,
          q.imageSvg,
          q.imageDescription,
          q.questionNumber,
          q.questionText,
          exam.subject,
          q.imageUrl || ''
        );
        examParagraphs.push(...imgParas);
      }
    }
  }

  // Chân đề thi
  examParagraphs.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: '-------------------------- HẾT --------------------------',
          font: FONT_NAME,
          size: FONT_SIZE_14,
          bold: true,
        }),
      ],
      spacing: { before: 260, after: 80 },
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: '(Cán bộ coi thi không giải thích gì thêm)',
          font: FONT_NAME,
          size: FONT_SIZE_13,
          italics: true,
        }),
      ],
      spacing: { after: 300 },
    })
  );

  // ==========================================
  // PHẦN TIẾP THEO: ĐÁP ÁN & HƯỚNG DẪN CHẤM CHI TIẾT (Đánh số trang riêng)
  // ==========================================
  const answerKeyParagraphs: any[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: `ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM CHI TIẾT - MÃ ĐỀ ${exam.examCode}`,
          font: FONT_NAME,
          size: 30, // 15 pt đậm
          bold: true,
          color: primaryColor,
        }),
      ],
      spacing: { before: 120, after: 140 },
    }),
  ];

  // 1. Đáp án Phần I (Trắc nghiệm nhiều lựa chọn)
  if (exam.part1 && exam.part1.questions.length > 0) {
    answerKeyParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'I. ĐÁP ÁN PHẦN I (TRẮC NGHIỆM NHIỀU LỰA CHỌN)',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
          }),
        ],
        spacing: { before: 120, after: 80 },
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: 'BẢNG ĐÁP ÁN',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
            color: '800000',
          }),
        ],
        spacing: { before: 80, after: 100 },
      })
    );

    const gridRowCount = Math.max(1, Math.ceil(exam.part1.questions.length / 10));
    const gridRows: TableRow[] = [];
    for (let r = 0; r < gridRowCount; r++) {
      const cells: TableCell[] = [];
      for (let c = 0; c < 10; c++) {
        const q = exam.part1.questions[r * 10 + c];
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

    answerKeyParagraphs.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: gridRows,
      }),
      new Paragraph({ spacing: { after: 120 }, children: [] })
    );

    const mcRows: TableRow[] = [
      new TableRow({
        children: [
          createBorderedCell('Câu', true, 10, FONT_SIZE_13),
          createBorderedCell('Đáp án', true, 12, FONT_SIZE_13),
          createBorderedCell('Hướng dẫn giải thích chi tiết', true, 78, FONT_SIZE_13, AlignmentType.LEFT),
        ],
      }),
    ];

    exam.part1.questions.forEach((q) => {
      mcRows.push(
        new TableRow({
          children: [
            createBorderedCell(`${q.questionNumber}`, false, 10, FONT_SIZE_14),
            createBorderedCell(`${q.correctAnswer}`, true, 12, FONT_SIZE_14),
            new TableCell({
              width: { size: 78, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  spacing: { before: 50, after: 50 },
                  children: [
                    new TextRun({
                      text: q.explanation || 'Đáp án đúng theo chuẩn SGK GDPT 2018.',
                      font: FONT_NAME,
                      size: FONT_SIZE_13,
                    }),
                  ],
                }),
              ],
            }),
          ],
        })
      );
    });

    answerKeyParagraphs.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: mcRows,
      }),
      new Paragraph({ spacing: { after: 150 }, children: [] })
    );
  }

  // 2. Đáp án Phần II (Đúng - Sai)
  if (exam.part2 && exam.part2.questions.length > 0) {
    answerKeyParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'II. ĐÁP ÁN PHẦN II (TRẮC NGHIỆM ĐÚNG - SAI)',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
          }),
        ],
        spacing: { before: 120, after: 60 },
      })
    );

    const tfRows: TableRow[] = [
      new TableRow({
        children: [
          createBorderedCell('Câu', true, 8, FONT_SIZE_13),
          createBorderedCell('Ý', true, 8, FONT_SIZE_13),
          createBorderedCell('Đáp án', true, 14, FONT_SIZE_13),
          createBorderedCell('Hướng dẫn giải thích', true, 70, FONT_SIZE_13, AlignmentType.LEFT),
        ],
      }),
    ];

    exam.part2.questions.forEach((q) => {
      q.items.forEach((sub, subIdx) => {
        tfRows.push(
          new TableRow({
            children: [
              createBorderedCell(subIdx === 0 ? `${q.questionNumber}` : '', false, 8, FONT_SIZE_14),
              createBorderedCell(`${sub.label})`, false, 8, FONT_SIZE_14),
              createBorderedCell(sub.isCorrect ? 'ĐÚNG' : 'SAI', true, 14, FONT_SIZE_14),
              new TableCell({
                width: { size: 70, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({
                    spacing: { before: 50, after: 50 },
                    children: [
                      new TextRun({
                        text: sub.explanation || (sub.isCorrect ? 'Khẳng định chính xác.' : 'Khẳng định sai kiến thức.'),
                        font: FONT_NAME,
                        size: FONT_SIZE_13,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          })
        );
      });
    });

    answerKeyParagraphs.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: tfRows,
      }),
      new Paragraph({ spacing: { after: 150 }, children: [] })
    );
  }

  // 3. Đáp án Phần III (Trả lời ngắn)
  if (exam.part3 && exam.part3.questions.length > 0) {
    answerKeyParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'III. ĐÁP ÁN PHẦN III (TRẢ LỜI NGẮN)',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
          }),
        ],
        spacing: { before: 120, after: 60 },
      })
    );

    const saRows: TableRow[] = [
      new TableRow({
        children: [
          createBorderedCell('Câu', true, 10, FONT_SIZE_13),
          createBorderedCell('Đáp án chuẩn', true, 22, FONT_SIZE_13),
          createBorderedCell('Hướng dẫn giải chi tiết', true, 68, FONT_SIZE_13, AlignmentType.LEFT),
        ],
      }),
    ];

    exam.part3.questions.forEach((q) => {
      saRows.push(
        new TableRow({
          children: [
            createBorderedCell(`${q.questionNumber}`, false, 10, FONT_SIZE_14),
            createBorderedCell(`${q.correctAnswer}`, true, 22, FONT_SIZE_14),
            new TableCell({
              width: { size: 68, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  spacing: { before: 50, after: 50 },
                  children: [
                    new TextRun({
                      text: q.explanation || '',
                      font: FONT_NAME,
                      size: FONT_SIZE_13,
                    }),
                  ],
                }),
              ],
            }),
          ],
        })
      );
    });

    answerKeyParagraphs.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: saRows,
      }),
      new Paragraph({ spacing: { after: 150 }, children: [] })
    );
  }

  // 4. LỜI GIẢI CHI TIẾT & HƯỚNG DẪN CHẤM PHẦN TỰ LUẬN (BẢNG GỘP CHUNG 3 CỘT)
  if (exam.part4 && exam.part4.questions && exam.part4.questions.length > 0) {
    answerKeyParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'IV. LỜI GIẢI CHI TIẾT & HƯỚNG DẪN CHẤM PHẦN TỰ LUẬN',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
          }),
        ],
        spacing: { before: 140, after: 80 },
      }),
      await buildUnifiedEssaySolutionWordTable(
        exam.part4.questions,
        exam.subject || '',
        exam.grade || '',
        createQuestionImageParagraphs
      ),
      new Paragraph({ spacing: { after: 140 }, children: [] })
    );
  }

  // Document Assembly (Khổ giấy A4, lề chuẩn văn bản giáo dục: Trên/Dưới 2cm, Trái 2.5cm, Phải 2cm)
  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: FONT_NAME,
            size: FONT_SIZE_14,
          },
        },
      },
    },
    sections: [
      // PHẦN 1: ĐỀ KIỂM TRA (Đánh số trang riêng từ Trang 1)
      {
        properties: {
          page: {
            pageNumbers: {
              start: 1,
            },
            margin: {
              top: 1134, // ~2cm
              bottom: 1134,
              left: 1417, // ~2.5cm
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
                    text: `Mã đề: ${exam.examCode} - Môn: ${exam.subject} ${exam.grade}`,
                    font: FONT_NAME,
                    size: FONT_SIZE_11,
                    italics: true,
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
                  new TextRun({ text: 'Trang ', font: FONT_NAME, size: FONT_SIZE_12 }),
                  new TextRun({ children: [PageNumber.CURRENT], font: FONT_NAME, size: FONT_SIZE_12 }),
                  new TextRun({ text: ' / ', font: FONT_NAME, size: FONT_SIZE_12 }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES_IN_SECTION], font: FONT_NAME, size: FONT_SIZE_12 }),
                ],
              }),
            ],
          }),
        },
        children: examParagraphs,
      },
      // PHẦN 2: ĐÁP ÁN & HƯỚNG DẪN CHẤM CHI TIẾT (Đánh số trang riêng từ Trang 1)
      {
        properties: {
          page: {
            pageNumbers: {
              start: 1,
            },
            margin: {
              top: 1134, // ~2cm
              bottom: 1134,
              left: 1417, // ~2.5cm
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
                    text: `HƯỚNG DẪN CHẤM & ĐÁP ÁN - MÃ ĐỀ: ${exam.examCode}`,
                    font: FONT_NAME,
                    size: FONT_SIZE_11,
                    italics: true,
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
                  new TextRun({ text: 'Trang ', font: FONT_NAME, size: FONT_SIZE_12 }),
                  new TextRun({ children: [PageNumber.CURRENT], font: FONT_NAME, size: FONT_SIZE_12 }),
                  new TextRun({ text: ' / ', font: FONT_NAME, size: FONT_SIZE_12 }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES_IN_SECTION], font: FONT_NAME, size: FONT_SIZE_12 }),
                ],
              }),
            ],
          }),
        },
        children: answerKeyParagraphs,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const cleanSubject = (exam.subject || 'MonHoc').replace(/[^a-zA-Z0-9\p{L}]/gu, '_');
  const cleanGrade = (exam.grade || '').replace(/[^a-zA-Z0-9\p{L}]/gu, '_');
  saveAs(blob, `De_Kiem_Tra_${cleanSubject}_${cleanGrade ? `Lop${cleanGrade}_` : ''}MaDe_${exam.examCode}.docx`);
}

/**
 * Xuất trọn bộ Hồ sơ Đề kiểm tra định kì chuẩn Công văn 7991/BGDĐT-GDTrH:
 * Bao gồm:
 * 1. Phụ lục 1: Ma trận đề kiểm tra
 * 2. Phụ lục 2: Bản đặc tả đề kiểm tra
 * 3. Đề kiểm tra chính thức (Mã đề đang chọn, đầy đủ câu hỏi và hình vẽ)
 * 4. Đáp án và hướng dẫn chấm chi tiết
 */
export async function exportFullExamDossierToWord(plan: FullExamPlan, rawExam: GeneratedExamPaper) {
  const exam: GeneratedExamPaper = {
    ...rawExam,
    departmentName: plan.titleInfo.departmentName || rawExam.departmentName || 'SỞ GIÁO DỤC VÀ ĐÀO TẠO',
    schoolName: plan.titleInfo.schoolName || rawExam.schoolName || 'TRƯỜNG THPT',
    title: plan.titleInfo.examTitle || rawExam.title || 'ĐỀ KIỂM TRA ĐỊNH KÌ',
    subject: plan.titleInfo.subject || rawExam.subject || 'Toán học',
    grade: plan.titleInfo.grade || rawExam.grade || '12',
    durationMinutes: plan.titleInfo.durationMinutes || rawExam.durationMinutes || 90,
    academicYear: plan.titleInfo.academicYear || rawExam.academicYear || '2024 - 2025',
  };

  const matrixAndSpecChildren = buildMatrixAndSpecParagraphs(plan);

  const primaryColor = '1E3A8A';
  const FONT_NAME = 'Times New Roman';
  const FONT_SIZE_14 = 28;
  const FONT_SIZE_13 = 26;
  const FONT_SIZE_12 = 24;
  const FONT_SIZE_11 = 22;

  const createBorderedCell = (
    text: string,
    isHeader = false,
    widthPercent = 20,
    fontSize = FONT_SIZE_13,
    align: any = AlignmentType.CENTER
  ) => {
    return new TableCell({
      width: { size: widthPercent, type: WidthType.PERCENTAGE },
      children: [
        new Paragraph({
          alignment: align,
          spacing: { before: 60, after: 60 },
          children: [
            new TextRun({
              text,
              font: FONT_NAME,
              size: fontSize,
              bold: isHeader,
            }),
          ],
        }),
      ],
      shading: isHeader ? { fill: 'F1F5F9' } : undefined,
    });
  };

  const createQuestionImageParagraphs = async (
    _hasImage?: boolean,
    imageSvg?: string,
    imageDescription?: string,
    questionNumber?: number,
    questionText = '',
    subject = '',
    imageUrl = ''
  ): Promise<Paragraph[]> => {
    const caption = fixVietnameseText(
      imageDescription || (questionNumber ? `Hình vẽ / Đồ thị Câu ${questionNumber}` : 'Hình vẽ minh họa')
    );

    const imgData = await resolveQuestionImagePngBuffer({
      imageSvg,
      imageUrl,
      questionText,
      imageDescription,
      subject: subject || exam.subject,
      grade: exam.grade,
      maxWidth: 400,
    });
    if (!imgData || !imgData.data || imgData.data.length === 0) return [];

    const maxBoxW = 360;
    const maxBoxH = 260;
    const ratio = Math.min(1, maxBoxW / Math.max(1, imgData.width), maxBoxH / Math.max(1, imgData.height));
    const drawW = Math.max(1, Math.round(imgData.width * ratio));
    const drawH = Math.max(1, Math.round(imgData.height * ratio));

    return [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 100, after: 30 },
        children: [
          new ImageRun({
            type: 'png',
            data: imgData.data,
            transformation: {
              width: drawW,
              height: drawH,
            },
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 20, after: 70 },
        children: [
          new TextRun({
            text: `(Hình: ${caption})`,
            font: FONT_NAME,
            size: FONT_SIZE_12,
            italics: true,
            color: '334155',
          }),
        ],
      }),
    ];
  };

  // Header Table
  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.NONE },
      bottom: { style: BorderStyle.NONE },
      left: { style: BorderStyle.NONE },
      right: { style: BorderStyle.NONE },
      insideHorizontal: { style: BorderStyle.NONE },
      insideVertical: { style: BorderStyle.NONE },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 45, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: (exam.departmentName || 'ỦY BAN NHÂN DÂN').toUpperCase(),
                    font: FONT_NAME,
                    size: FONT_SIZE_13,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: (exam.schoolName || 'TRƯỜNG TH & THCS').toUpperCase(),
                    font: FONT_NAME,
                    size: FONT_SIZE_14,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: '---------------------',
                    font: FONT_NAME,
                    size: FONT_SIZE_12,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 55, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: (exam.title || 'KIỂM TRA ĐỊNH KÌ').toUpperCase(),
                    font: FONT_NAME,
                    size: FONT_SIZE_14,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `Môn: ${exam.subject} - Khối lớp: ${exam.grade}`,
                    font: FONT_NAME,
                    size: FONT_SIZE_14,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `Thời gian làm bài: ${exam.durationMinutes} phút (Không kể phát đề)`,
                    font: FONT_NAME,
                    size: FONT_SIZE_13,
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

  // Khung học sinh
  const studentInfoTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
      bottom: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
      left: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
      right: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 75, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                spacing: { before: 50, after: 40 },
                children: [
                  new TextRun({
                    text: 'Họ và tên thí sinh: ................................................................ Lớp: .....................',
                    font: FONT_NAME,
                    size: FONT_SIZE_14,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 40, after: 50 },
                children: [
                  new TextRun({
                    text: 'Số báo danh: ..................................................................... Phòng thi: .................',
                    font: FONT_NAME,
                    size: FONT_SIZE_14,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40, after: 20 },
                children: [
                  new TextRun({
                    text: 'MÃ ĐỀ THI',
                    font: FONT_NAME,
                    size: FONT_SIZE_13,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 20, after: 40 },
                children: [
                  new TextRun({
                    text: exam.examCode || '101',
                    font: FONT_NAME,
                    size: 32,
                    bold: true,
                    color: primaryColor,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const examParagraphs: any[] = [
    headerTable,
    new Paragraph({ spacing: { before: 100, after: 100 }, children: [] }),
    studentInfoTable,
    new Paragraph({ spacing: { before: 140, after: 140 }, children: [] }),
  ];

  // Phần I
  if (exam.part1 && exam.part1.questions && exam.part1.questions.length > 0) {
    examParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: exam.part1.title || 'PHẦN I. CÂU TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
          }),
        ],
        spacing: { before: 180, after: 60 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text:
              exam.part1.instructions ||
              'Thí sinh trả lời từ câu 1 đến câu hết phần I. Mỗi câu hỏi thí sinh chỉ chọn một phương án đúng nhất.',
            font: FONT_NAME,
            size: FONT_SIZE_13,
            italics: true,
          }),
        ],
        spacing: { after: 120 },
      })
    );

    for (const q of exam.part1.questions) {
      examParagraphs.push(
        new Paragraph({
          children: [
            new TextRun({ text: `Câu ${q.questionNumber}: `, font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
            new TextRun({ text: q.questionText, font: FONT_NAME, size: FONT_SIZE_14 }),
          ],
          spacing: { before: 90, after: 40 },
        })
      );

      const hasImg = isQuestionWithDiagram(q, exam.subject);
      if (hasImg) {
        const imgParas = await createQuestionImageParagraphs(
          true,
          q.imageSvg,
          q.imageDescription,
          q.questionNumber,
          q.questionText,
          exam.subject,
          q.imageUrl || ''
        );
        examParagraphs.push(...imgParas);
      }

      const optA = (q.optionA || '').replace(/^[A-D]\.\s*/i, '').trim();
      const optB = (q.optionB || '').replace(/^[A-D]\.\s*/i, '').trim();
      const optC = (q.optionC || '').replace(/^[A-D]\.\s*/i, '').trim();
      const optD = (q.optionD || '').replace(/^[A-D]\.\s*/i, '').trim();

      examParagraphs.push(
        new Paragraph({
          children: [
            new TextRun({ text: 'A. ', font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
            new TextRun({ text: `${optA}        `, font: FONT_NAME, size: FONT_SIZE_14 }),
            new TextRun({ text: 'B. ', font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
            new TextRun({ text: `${optB}`, font: FONT_NAME, size: FONT_SIZE_14 }),
          ],
          spacing: { after: 30 },
          indent: { left: 360 },
        }),
        new Paragraph({
          children: [
            new TextRun({ text: 'C. ', font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
            new TextRun({ text: `${optC}        `, font: FONT_NAME, size: FONT_SIZE_14 }),
            new TextRun({ text: 'D. ', font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
            new TextRun({ text: `${optD}`, font: FONT_NAME, size: FONT_SIZE_14 }),
          ],
          spacing: { after: 90 },
          indent: { left: 360 },
        })
      );
    }
  }

  // Phần II
  if (exam.part2 && exam.part2.questions && exam.part2.questions.length > 0) {
    examParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: exam.part2.title || 'PHẦN II. CÂU TRẮC NGHIỆM ĐÚNG - SAI',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
          }),
        ],
        spacing: { before: 200, after: 60 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text:
              exam.part2.instructions ||
              'Thí sinh trả lời từ câu 1 đến câu hết phần II. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn Đúng hoặc Sai.',
            font: FONT_NAME,
            size: FONT_SIZE_13,
            italics: true,
          }),
        ],
        spacing: { after: 120 },
      })
    );

    for (const q of exam.part2.questions) {
      examParagraphs.push(
        new Paragraph({
          children: [
            new TextRun({ text: `Câu ${q.questionNumber}: `, font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
            new TextRun({ text: q.contextText, font: FONT_NAME, size: FONT_SIZE_14 }),
          ],
          spacing: { before: 90, after: 40 },
        })
      );

      const hasImg = isQuestionWithDiagram(q, exam.subject);
      if (hasImg) {
        const fullContext = `${q.contextText || ''} ${(q.items || []).map((i) => i.text || '').join(' ')}`;
        const imgParas = await createQuestionImageParagraphs(
          true,
          q.imageSvg,
          q.imageDescription,
          q.questionNumber,
          fullContext,
          exam.subject,
          q.imageUrl || ''
        );
        examParagraphs.push(...imgParas);
      }

      q.items.forEach((sub) => {
        const itemText = (sub.text || '').replace(/^[a-d]\)\s*/i, '').trim();
        examParagraphs.push(
          new Paragraph({
            children: [
              new TextRun({ text: `${sub.label}) `, font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
              new TextRun({ text: itemText, font: FONT_NAME, size: FONT_SIZE_14 }),
            ],
            spacing: { after: 30 },
            indent: { left: 360 },
          })
        );
      });
    }
  }

  // Phần III
  if (exam.part3 && exam.part3.questions && exam.part3.questions.length > 0) {
    examParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: exam.part3.title || 'PHẦN III. CÂU TRẮC NGHIỆM TRẢ LỜI NGẮN',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
          }),
        ],
        spacing: { before: 200, after: 60 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text:
              exam.part3.instructions ||
              'Thí sinh trả lời từ câu 1 đến câu hết phần III. Thí sinh điền kết quả vào ô tương ứng.',
            font: FONT_NAME,
            size: FONT_SIZE_13,
            italics: true,
          }),
        ],
        spacing: { after: 120 },
      })
    );

    for (const q of exam.part3.questions) {
      examParagraphs.push(
        new Paragraph({
          children: [
            new TextRun({ text: `Câu ${q.questionNumber}: `, font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
            new TextRun({ text: q.questionText, font: FONT_NAME, size: FONT_SIZE_14 }),
          ],
          spacing: { before: 90, after: 40 },
        })
      );

      const hasImg = isQuestionWithDiagram(q, exam.subject);
      if (hasImg) {
        const imgParas = await createQuestionImageParagraphs(
          true,
          q.imageSvg,
          q.imageDescription,
          q.questionNumber,
          q.questionText,
          exam.subject,
          q.imageUrl || ''
        );
        examParagraphs.push(...imgParas);
      }
    }
  }

  // Phần IV
  if (exam.part4 && exam.part4.questions && exam.part4.questions.length > 0) {
    examParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: exam.part4.title || 'PHẦN IV. CÂU HỎI TỰ LUẬN',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
          }),
        ],
        spacing: { before: 200, after: 60 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: exam.part4.instructions || 'Thí sinh trình bày chi tiết lời giải vào tờ giấy thi.',
            font: FONT_NAME,
            size: FONT_SIZE_13,
            italics: true,
          }),
        ],
        spacing: { after: 120 },
      })
    );

    for (const q of exam.part4.questions) {
      examParagraphs.push(
        new Paragraph({
          children: [
            new TextRun({ text: `Câu ${q.questionNumber} `, font: FONT_NAME, size: FONT_SIZE_14, bold: true }),
            new TextRun({
              text: `(${q.points.toString().replace('.', ',')} điểm): `,
              font: FONT_NAME,
              size: FONT_SIZE_14,
              bold: true,
            }),
            new TextRun({ text: q.questionText, font: FONT_NAME, size: FONT_SIZE_14 }),
          ],
          spacing: { before: 100, after: 60 },
        })
      );

      const hasImg = isQuestionWithDiagram(q, exam.subject);
      if (hasImg) {
        const imgParas = await createQuestionImageParagraphs(
          true,
          q.imageSvg,
          q.imageDescription,
          q.questionNumber,
          q.questionText,
          exam.subject,
          q.imageUrl || ''
        );
        examParagraphs.push(...imgParas);
      }
    }
  }

  examParagraphs.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: '-------------------------- HẾT --------------------------',
          font: FONT_NAME,
          size: FONT_SIZE_14,
          bold: true,
        }),
      ],
      spacing: { before: 260, after: 80 },
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: '(Cán bộ coi thi không giải thích gì thêm)',
          font: FONT_NAME,
          size: FONT_SIZE_13,
          italics: true,
        }),
      ],
      spacing: { after: 300 },
    })
  );

  // Đáp án
  const answerKeyParagraphs: any[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: `ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM CHI TIẾT - MÃ ĐỀ ${exam.examCode}`,
          font: FONT_NAME,
          size: 30,
          bold: true,
          color: primaryColor,
        }),
      ],
      spacing: { before: 120, after: 140 },
    }),
  ];

  if (exam.part1 && exam.part1.questions.length > 0) {
    answerKeyParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'I. ĐÁP ÁN PHẦN I (TRẮC NGHIỆM NHIỀU LỰA CHỌN)',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
          }),
        ],
        spacing: { before: 120, after: 80 },
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: 'BẢNG ĐÁP ÁN',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
            color: '800000',
          }),
        ],
        spacing: { before: 80, after: 100 },
      })
    );

    const gridRowCount = Math.max(1, Math.ceil(exam.part1.questions.length / 10));
    const gridRows: TableRow[] = [];
    for (let r = 0; r < gridRowCount; r++) {
      const cells: TableCell[] = [];
      for (let c = 0; c < 10; c++) {
        const q = exam.part1.questions[r * 10 + c];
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

    answerKeyParagraphs.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: gridRows,
      }),
      new Paragraph({ spacing: { after: 120 }, children: [] })
    );

    const mcRows: TableRow[] = [
      new TableRow({
        children: [
          createBorderedCell('Câu', true, 10, FONT_SIZE_13),
          createBorderedCell('Đáp án', true, 12, FONT_SIZE_13),
          createBorderedCell('Hướng dẫn giải thích chi tiết', true, 78, FONT_SIZE_13, AlignmentType.LEFT),
        ],
      }),
    ];

    exam.part1.questions.forEach((q) => {
      mcRows.push(
        new TableRow({
          children: [
            createBorderedCell(`${q.questionNumber}`, false, 10, FONT_SIZE_14),
            createBorderedCell(`${q.correctAnswer}`, true, 12, FONT_SIZE_14),
            new TableCell({
              width: { size: 78, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  spacing: { before: 50, after: 50 },
                  children: [
                    new TextRun({
                      text: q.explanation || 'Đáp án đúng theo chuẩn SGK GDPT 2018.',
                      font: FONT_NAME,
                      size: FONT_SIZE_13,
                    }),
                  ],
                }),
              ],
            }),
          ],
        })
      );
    });

    answerKeyParagraphs.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: mcRows,
      }),
      new Paragraph({ spacing: { after: 150 }, children: [] })
    );
  }

  if (exam.part2 && exam.part2.questions.length > 0) {
    answerKeyParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'II. ĐÁP ÁN PHẦN II (TRẮC NGHIỆM ĐÚNG - SAI)',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
          }),
        ],
        spacing: { before: 120, after: 60 },
      })
    );

    const tfRows: TableRow[] = [
      new TableRow({
        children: [
          createBorderedCell('Câu', true, 8, FONT_SIZE_13),
          createBorderedCell('Ý', true, 8, FONT_SIZE_13),
          createBorderedCell('Đáp án', true, 14, FONT_SIZE_13),
          createBorderedCell('Hướng dẫn giải thích', true, 70, FONT_SIZE_13, AlignmentType.LEFT),
        ],
      }),
    ];

    exam.part2.questions.forEach((q) => {
      q.items.forEach((sub, subIdx) => {
        tfRows.push(
          new TableRow({
            children: [
              createBorderedCell(subIdx === 0 ? `${q.questionNumber}` : '', false, 8, FONT_SIZE_14),
              createBorderedCell(`${sub.label})`, false, 8, FONT_SIZE_14),
              createBorderedCell(sub.isCorrect ? 'ĐÚNG' : 'SAI', true, 14, FONT_SIZE_14),
              new TableCell({
                width: { size: 70, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({
                    spacing: { before: 50, after: 50 },
                    children: [
                      new TextRun({
                        text: sub.explanation || (sub.isCorrect ? 'Khẳng định chính xác.' : 'Khẳng định sai kiến thức.'),
                        font: FONT_NAME,
                        size: FONT_SIZE_13,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          })
        );
      });
    });

    answerKeyParagraphs.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: tfRows,
      }),
      new Paragraph({ spacing: { after: 150 }, children: [] })
    );
  }

  if (exam.part3 && exam.part3.questions.length > 0) {
    answerKeyParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'III. ĐÁP ÁN PHẦN III (TRẢ LỜI NGẮN)',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
          }),
        ],
        spacing: { before: 120, after: 60 },
      })
    );

    const saRows: TableRow[] = [
      new TableRow({
        children: [
          createBorderedCell('Câu', true, 10, FONT_SIZE_13),
          createBorderedCell('Đáp án chuẩn', true, 22, FONT_SIZE_13),
          createBorderedCell('Hướng dẫn giải chi tiết', true, 68, FONT_SIZE_13, AlignmentType.LEFT),
        ],
      }),
    ];

    exam.part3.questions.forEach((q) => {
      saRows.push(
        new TableRow({
          children: [
            createBorderedCell(`${q.questionNumber}`, false, 10, FONT_SIZE_14),
            createBorderedCell(`${q.correctAnswer}`, true, 22, FONT_SIZE_14),
            new TableCell({
              width: { size: 68, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  spacing: { before: 50, after: 50 },
                  children: [
                    new TextRun({
                      text: q.explanation || '',
                      font: FONT_NAME,
                      size: FONT_SIZE_13,
                    }),
                  ],
                }),
              ],
            }),
          ],
        })
      );
    });

    answerKeyParagraphs.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: saRows,
      }),
      new Paragraph({ spacing: { after: 150 }, children: [] })
    );
  }

  if (exam.part4 && exam.part4.questions && exam.part4.questions.length > 0) {
    answerKeyParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'IV. LỜI GIẢI CHI TIẾT & HƯỚNG DẪN CHẤM PHẦN TỰ LUẬN',
            font: FONT_NAME,
            size: FONT_SIZE_14,
            bold: true,
          }),
        ],
        spacing: { before: 140, after: 80 },
      }),
      await buildUnifiedEssaySolutionWordTable(
        exam.part4.questions,
        exam.subject || '',
        exam.grade || '',
        createQuestionImageParagraphs
      ),
      new Paragraph({ spacing: { after: 140 }, children: [] })
    );
  }

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: FONT_NAME,
            size: FONT_SIZE_14,
          },
        },
      },
    },
    sections: [
      // 1. Phụ lục 1 & 2: Ma trận & Bản đặc tả
      {
        properties: {
          page: {
            margin: {
              top: 720,
              right: 720,
              bottom: 720,
              left: 720,
            },
          },
        },
        children: matrixAndSpecChildren,
      },
      // 2. Đề thi
      {
        properties: {
          page: {
            pageNumbers: { start: 1 },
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
                    text: `Mã đề: ${exam.examCode} - Môn: ${exam.subject} ${exam.grade}`,
                    font: FONT_NAME,
                    size: FONT_SIZE_11,
                    italics: true,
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
                  new TextRun({ text: 'Trang ', font: FONT_NAME, size: FONT_SIZE_12 }),
                  new TextRun({ children: [PageNumber.CURRENT], font: FONT_NAME, size: FONT_SIZE_12 }),
                  new TextRun({ text: ' / ', font: FONT_NAME, size: FONT_SIZE_12 }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES_IN_SECTION], font: FONT_NAME, size: FONT_SIZE_12 }),
                ],
              }),
            ],
          }),
        },
        children: examParagraphs,
      },
      // 3. Đáp án & Hướng dẫn chấm
      {
        properties: {
          page: {
            pageNumbers: { start: 1 },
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
                    text: `HƯỚNG DẪN CHẤM & ĐÁP ÁN - MÃ ĐỀ: ${exam.examCode}`,
                    font: FONT_NAME,
                    size: FONT_SIZE_11,
                    italics: true,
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
                  new TextRun({ text: 'Trang ', font: FONT_NAME, size: FONT_SIZE_12 }),
                  new TextRun({ children: [PageNumber.CURRENT], font: FONT_NAME, size: FONT_SIZE_12 }),
                  new TextRun({ text: ' / ', font: FONT_NAME, size: FONT_SIZE_12 }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES_IN_SECTION], font: FONT_NAME, size: FONT_SIZE_12 }),
                ],
              }),
            ],
          }),
        },
        children: answerKeyParagraphs,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const cleanSubject = (exam.subject || 'MonHoc').replace(/[^a-zA-Z0-9\p{L}]/gu, '_');
  const cleanGrade = (exam.grade || '').replace(/[^a-zA-Z0-9\p{L}]/gu, '_');
  saveAs(blob, `Ho_So_De_Kiem_Tra_Tron_Bo_CV7991_${cleanSubject}_${cleanGrade ? `Lop${cleanGrade}_` : ''}MaDe_${exam.examCode}.docx`);
}
