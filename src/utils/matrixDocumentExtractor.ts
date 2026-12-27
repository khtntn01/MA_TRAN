import type * as XLSXTypes from 'xlsx';
import {
  UploadedDocItem,
  UploadedMatrixAnalysis,
  UploadedMatrixRow,
  MatrixExamGenerationConfig,
  GeneratedExamPaper,
} from '../types';

export interface ExtractedHtmlImage {
  id: string;
  mimeType: string;
  base64Data: string;
  dataUrl: string;
}

/**
 * Làm sạch HTML xuất từ Mammoth (.docx), giữ nguyên toàn bộ ảnh nhúng (<img src="data:image/...">) và bảng biểu,
 * đồng thời trích xuất danh sách ảnh + văn bản có đánh dấu [HÌNH ẢNH ĐỀ GỐC #k] đúng vị trí câu hỏi.
 */
export function extractImagesFromHtmlAndConvertMarkers(rawHtml: string): {
  sanitizedHtml: string;
  images: ExtractedHtmlImage[];
  textWithMarkers: string;
} {
  if (!rawHtml) {
    return { sanitizedHtml: '', images: [], textWithMarkers: '' };
  }

  // Loại bỏ script/iframe/event handler độc hại
  let cleanHtml = rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, '');

  const images: ExtractedHtmlImage[] = [];
  let imgCounter = 0;

  // Chuẩn hóa từng thẻ <img> nhúng data URI và ghi nhận ảnh theo thứ tự xuất hiện
  cleanHtml = cleanHtml.replace(/<img\b([^>]*)>/gi, (_full, attrs: string) => {
    const srcMatch = attrs.match(/\bsrc\s*=\s*(['"])(data:(image\/[a-zA-Z0-9.+-]+);base64,([^'"]+))\1/i);
    if (!srcMatch) {
      return '';
    }
    imgCounter += 1;
    const dataUrl = srcMatch[2];
    const mimeType = srcMatch[3].toLowerCase();
    const base64Data = srcMatch[4];
    const id = `orig_img_${imgCounter}`;
    if (images.length < 24) {
      images.push({ id, mimeType, base64Data, dataUrl });
    }
    return `<img src="${dataUrl}" alt="Hình ảnh đề gốc #${imgCounter}" data-orig-img-id="${id}" style="max-width:100%;height:auto;max-height:320px;margin:8px auto;display:block;border:1px solid #cbd5e1;border-radius:6px;padding:4px;background:#fff;" />`;
  });

  // Tạo văn bản thuần có đánh dấu đúng vị trí từng hình ảnh để AI không bị mất ngữ cảnh hình
  let markIdx = 0;
  let text = cleanHtml
    .replace(/<img\b[^>]*>/gi, () => {
      markIdx += 1;
      return `\n[HÌNH ẢNH ĐỀ GỐC #${markIdx}]\n`;
    })
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(?:p|div|tr|li|h[1-6]|table)\s*>/gi, '\n')
    .replace(/<\/\s*(?:td|th)\s*>/gi, ' | ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    sanitizedHtml: cleanHtml,
    images,
    textWithMarkers: text,
  };
}

import { uploadTextbookBinaryToServer } from './textbookExtractor';

const MAX_PDF_SIZE_BYTES = 300 * 1024 * 1024; // 300MB (PDF > 14MB tự động trích xuất văn bản để tránh lỗi JSON)

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Không thể đọc dữ liệu file'));
    reader.readAsDataURL(file);
  });
}

function cleanCellText(text: string): string {
  return (text || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s*\n+\s*/g, ' / ')
    .replace(/\|/g, '/')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Chuyển HTML từ mammoth (.docx) thành văn bản giữ nguyên cấu trúc bảng Markdown
 * để AI đọc chính xác từng ô của bảng Ma trận và Bản đặc tả.
 */
function convertDocxHtmlToStructuredData(html: string): { text: string; tables: string[][][] } {
  if (typeof DOMParser === 'undefined') {
    return {
      text: html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
      tables: [],
    };
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const lines: string[] = [];
  const tables: string[][][] = [];

  const processTable = (tableEl: Element, tableIdx: number) => {
    lines.push(`\n[BẢNG ${tableIdx}]`);
    const rows = Array.from(tableEl.querySelectorAll('tr'));
    const tableGrid: string[][] = [];
    for (const tr of rows) {
      const cells = Array.from(tr.children).filter(
        (el) => el.tagName === 'TD' || el.tagName === 'TH'
      );
      if (cells.length === 0) continue;
      const renderedCells: string[] = [];
      const plainCells: string[] = [];
      for (const cell of cells) {
        const text = cleanCellText(cell.textContent || '');
        const colspan = parseInt(cell.getAttribute('colspan') || '1', 10);
        const rowspan = parseInt(cell.getAttribute('rowspan') || '1', 10);
        let label = text;
        if (colspan > 1) label = `${text} (gộp ${colspan} cột)`.trim();
        if (rowspan > 1) label = `${label} (gộp ${rowspan} hàng)`.trim();
        renderedCells.push(label);
        plainCells.push(text);
      }
      if (renderedCells.some((c) => c.length > 0)) {
        lines.push(`| ${renderedCells.join(' | ')} |`);
        tableGrid.push(plainCells);
      }
    }
    if (tableGrid.length > 0) {
      tables.push(tableGrid);
    }
    lines.push(`[/BẢNG ${tableIdx}]\n`);
  };

  let tableCount = 0;
  const walk = (node: Element) => {
    for (const child of Array.from(node.children)) {
      const tag = child.tagName;
      if (tag === 'TABLE') {
        tableCount += 1;
        processTable(child, tableCount);
      } else if (tag === 'P' || /^H[1-6]$/.test(tag) || tag === 'LI') {
        const txt = cleanCellText(child.textContent || '');
        if (txt) {
          lines.push(tag === 'LI' ? `- ${txt}` : txt);
        }
      } else {
        walk(child);
      }
    }
  };

  if (doc.body) {
    walk(doc.body);
  }

  return {
    text: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(),
    tables,
  };
}

/**
 * Chuyển các sheet Excel (.xlsx/.xls) thành bảng văn bản chuẩn để AI đọc chính xác.
 */
function convertWorkbookToStructuredData(
  workbook: XLSXTypes.WorkBook,
  XLSX: typeof XLSXTypes
): { text: string; tables: string[][][] } {
  const sections: string[] = [];
  const tables: string[][][] = [];

  workbook.SheetNames.forEach((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) return;
    const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: '' });
    if (!rows || rows.length === 0) return;

    // Xác định số cột thực sự có dữ liệu
    let maxCol = 0;
    rows.forEach((r) => {
      if (!Array.isArray(r)) return;
      for (let i = r.length - 1; i >= 0; i--) {
        if (String(r[i] ?? '').trim() !== '') {
          maxCol = Math.max(maxCol, i + 1);
          break;
        }
      }
    });
    if (maxCol === 0) return;

    const tableLines: string[] = [`[SHEET: ${sheetName}]`];
    const tableGrid: string[][] = [];
    rows.forEach((r) => {
      if (!Array.isArray(r)) return;
      const sliced = r.slice(0, maxCol).map((c) => cleanCellText(String(c ?? '')));
      if (sliced.some((c) => c.length > 0)) {
        tableLines.push(`| ${sliced.join(' | ')} |`);
        tableGrid.push(sliced);
      }
    });
    tableLines.push(`[/SHEET: ${sheetName}]`);
    sections.push(tableLines.join('\n'));
    if (tableGrid.length > 0) {
      tables.push(tableGrid);
    }
  });

  return {
    text: sections.join('\n\n').trim(),
    tables,
  };
}

/**
 * Trích xuất nội dung từ 1 file người dùng tải lên (.docx, .xlsx, .xls, .pdf, .txt)
 */
export async function extractDocumentForAI(file: File): Promise<UploadedDocItem> {
  const id = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const lower = file.name.toLowerCase();

  let fileType: UploadedDocItem['fileType'] = 'txt';
  if (lower.endsWith('.docx')) fileType = 'docx';
  else if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) fileType = 'xlsx';
  else if (lower.endsWith('.pdf')) fileType = 'pdf';
  else if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.csv')) fileType = 'txt';
  else {
    return {
      id,
      fileName: file.name,
      fileType: 'txt',
      fileSize: file.size,
      status: 'error',
      errorMessage: 'Định dạng chưa hỗ trợ. Vui lòng chọn .docx, .xlsx, .xls, .pdf hoặc .txt.',
    };
  }

  try {
    if (fileType === 'docx') {
      const mammothMod = (await import('mammoth')).default;
      const arrayBuffer = await file.arrayBuffer();
      let structured = '';
      let previewTables: string[][][] = [];
      try {
        const htmlRes = await mammothMod.convertToHtml({ arrayBuffer });
        const parsedDoc = convertDocxHtmlToStructuredData(htmlRes.value || '');
        structured = parsedDoc.text;
        previewTables = parsedDoc.tables;
      } catch (_) {
        // Fallback to raw text
      }
      if (!structured || structured.length < 20) {
        const rawRes = await mammothMod.extractRawText({ arrayBuffer });
        structured = (rawRes.value || '').trim();
      }
      if (!structured) {
        throw new Error('File Word không có nội dung văn bản đọc được.');
      }
      return {
        id,
        fileName: file.name,
        fileType,
        fileSize: file.size,
        extractedText: structured,
        previewTables,
        status: 'ready',
      };
    }

    if (fileType === 'xlsx') {
      const XLSX = await import('xlsx');
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const parsedBook = convertWorkbookToStructuredData(workbook, XLSX);
      if (!parsedBook.text) {
        throw new Error('File Excel rỗng, không có dữ liệu.');
      }
      return {
        id,
        fileName: file.name,
        fileType,
        fileSize: file.size,
        extractedText: parsedBook.text,
        previewTables: parsedBook.tables,
        status: 'ready',
      };
    }

    if (fileType === 'pdf') {
      if (file.size > MAX_PDF_SIZE_BYTES) {
        throw new Error('File PDF vượt quá giới hạn 300MB. Vui lòng tách bớt chương hoặc gắn link tài liệu.');
      }
      if (file.size <= 14 * 1024 * 1024) {
        const base64Data = await readFileAsBase64(file);
        return {
          id,
          fileName: file.name,
          fileType,
          fileSize: file.size,
          base64Data,
          status: 'ready',
        };
      }
      // File PDF dung lượng lớn (> 14MB - tới 300MB): trích xuất văn bản trực tiếp (browser pdfjs-dist -> fallback server binary)
      let extractedText = '';
      try {
        const { extractPdfTextInBrowser } = await import('./pdfClientExtractor');
        const browserParsed = await extractPdfTextInBrowser(file, undefined, 60000);
        extractedText = (browserParsed.text || '').trim();
      } catch (err) {
        console.warn('Menu 4 large PDF browser extraction warning:', err);
      }
      if (extractedText.length < 100) {
        const binRes = await uploadTextbookBinaryToServer(file);
        if (binRes?.extractedText) {
          extractedText = binRes.extractedText.trim();
        }
      }
      if (!extractedText) {
        throw new Error('File PDF lớn (>14MB) không có lớp chữ văn bản (PDF scan ảnh). Vui lòng nén/tách <= 14MB hoặc dán link/text tài liệu.');
      }
      return {
        id,
        fileName: file.name,
        fileType,
        fileSize: file.size,
        extractedText,
        status: 'ready',
      };
    }

    // txt / csv / md
    const text = (await file.text()).trim();
    if (!text) {
      throw new Error('File văn bản rỗng.');
    }
    return {
      id,
      fileName: file.name,
      fileType,
      fileSize: file.size,
      extractedText: text,
      status: 'ready',
    };
  } catch (err: any) {
    return {
      id,
      fileName: file.name,
      fileType,
      fileSize: file.size,
      status: 'error',
      errorMessage: err?.message || 'Không thể đọc file này.',
    };
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Chuẩn hóa & đồng bộ lại tổng số câu, số điểm từ danh sách hàng của Ma trận đã bóc tách.
 */
export function recalculateUploadedMatrixTotals(
  analysis: UploadedMatrixAnalysis
): UploadedMatrixAnalysis {
  const rows = Array.isArray(analysis.rows) ? analysis.rows : [];
  let mcTotalQuestions = 0;
  let tfTotalSubItems = 0;
  let tfExplicitQuestions = 0;
  let saTotalQuestions = 0;
  let esTotalQuestions = 0;
  let explicitEssayPointsSum = 0;
  let rowsWithEssayPoints = 0;

  for (const row of rows) {
    const mcSum =
      Math.max(0, Number(row.mc?.rec || 0)) +
      Math.max(0, Number(row.mc?.comp || 0)) +
      Math.max(0, Number(row.mc?.app || 0)) +
      Math.max(0, Number(row.mc?.adv || 0));
    mcTotalQuestions += mcSum;

    const tfSum =
      Math.max(0, Number(row.tf?.rec || 0)) +
      Math.max(0, Number(row.tf?.comp || 0)) +
      Math.max(0, Number(row.tf?.app || 0)) +
      Math.max(0, Number(row.tf?.adv || 0));
    tfTotalSubItems += tfSum;
    if (row.tf?.questionCount && row.tf.questionCount > 0) {
      tfExplicitQuestions += Number(row.tf.questionCount);
    }

    const saSum =
      Math.max(0, Number(row.sa?.rec || 0)) +
      Math.max(0, Number(row.sa?.comp || 0)) +
      Math.max(0, Number(row.sa?.app || 0)) +
      Math.max(0, Number(row.sa?.adv || 0));
    saTotalQuestions += saSum;

    const esSum =
      Math.max(0, Number(row.es?.rec || 0)) +
      Math.max(0, Number(row.es?.comp || 0)) +
      Math.max(0, Number(row.es?.app || 0)) +
      Math.max(0, Number(row.es?.adv || 0));
    esTotalQuestions += esSum;
    if (esSum > 0 && Number(row.es?.points || 0) > 0) {
      explicitEssayPointsSum += Number(row.es.points);
      rowsWithEssayPoints += 1;
    }
  }

  const prev = analysis.scoreStructure || ({} as any);
  const tfCountsAsSubItems =
    prev.tfCountsAsSubItems !== undefined
      ? Boolean(prev.tfCountsAsSubItems)
      : tfTotalSubItems >= 4 &&
        (prev.tfTotalQuestions
          ? tfTotalSubItems >= prev.tfTotalQuestions * 2
          : analysis.matrixFormat === 'cv7991');

  let tfTotalQuestions = 0;
  if (tfTotalSubItems > 0) {
    if (tfExplicitQuestions > 0) {
      tfTotalQuestions = tfExplicitQuestions;
    } else if (tfCountsAsSubItems) {
      tfTotalQuestions = Math.max(1, Math.round(tfTotalSubItems / 4));
    } else {
      tfTotalQuestions = tfTotalSubItems;
    }
  }

  // Bảo toàn đúng đơn vị điểm của ma trận gốc; chỉ suy từ tổng điểm phần hoặc mặc định khi chưa có
  const pointPerMC =
    mcTotalQuestions > 0
      ? Number(prev.pointPerMC) > 0
        ? Number(prev.pointPerMC)
        : Number(prev.mcTotalScore) > 0
        ? Number((Number(prev.mcTotalScore) / mcTotalQuestions).toFixed(4))
        : 0.25
      : 0;
  const pointPerTF =
    tfTotalQuestions > 0
      ? Number(prev.pointPerTF) > 0
        ? Number(prev.pointPerTF)
        : Number(prev.tfTotalScore) > 0
        ? Number((Number(prev.tfTotalScore) / tfTotalQuestions).toFixed(4))
        : 1.0
      : 0;
  const pointPerSA =
    saTotalQuestions > 0
      ? Number(prev.pointPerSA) > 0
        ? Number(prev.pointPerSA)
        : Number(prev.saTotalScore) > 0
        ? Number((Number(prev.saTotalScore) / saTotalQuestions).toFixed(4))
        : 0.5
      : 0;

  const mcTotalScore = mcTotalQuestions === 0 ? 0 : Number((mcTotalQuestions * pointPerMC).toFixed(2));
  const tfTotalScore = tfTotalQuestions === 0 ? 0 : Number((tfTotalQuestions * pointPerTF).toFixed(2));
  const saTotalScore = saTotalQuestions === 0 ? 0 : Number((saTotalQuestions * pointPerSA).toFixed(2));
  const esTotalScore =
    esTotalQuestions === 0
      ? 0
      : rowsWithEssayPoints > 0 && explicitEssayPointsSum > 0
      ? Number(explicitEssayPointsSum.toFixed(2))
      : Number(prev.esTotalScore) > 0
      ? Number(prev.esTotalScore)
      : Number(Math.max(0, (Number(prev.totalScore) || 10) - mcTotalScore - tfTotalScore - saTotalScore).toFixed(2));

  const computedTotal = Number((mcTotalScore + tfTotalScore + saTotalScore + esTotalScore).toFixed(2));

  return {
    ...analysis,
    scoreStructure: {
      ...prev,
      mcTotalQuestions,
      mcTotalScore,
      pointPerMC,
      tfTotalQuestions,
      tfTotalSubItems: tfCountsAsSubItems ? tfTotalSubItems : tfTotalQuestions * 4,
      tfTotalScore,
      pointPerTF,
      saTotalQuestions,
      saTotalScore,
      pointPerSA,
      esTotalQuestions,
      esTotalScore,
      totalScore: computedTotal > 0 ? computedTotal : Number(prev.totalScore) || 10.0,
      tfCountsAsSubItems,
    },
  };
}

export interface QuestionSlotSpec {
  slotNumber: number;
  part: 'part1' | 'part2' | 'part3' | 'part4';
  topicName: string;
  unitName: string;
  level: string;
  objectives: string;
  points: number;
}

export interface MatrixSlotBlueprint {
  hasMC: boolean;
  hasTF: boolean;
  hasSA: boolean;
  hasES: boolean;
  expectedMC: number;
  expectedTF: number;
  expectedSA: number;
  expectedES: number;
  mcScore: number;
  tfScore: number;
  saScore: number;
  esScore: number;
  totalScore: number;
  mcSlots: QuestionSlotSpec[];
  tfSlots: Array<{
    slotNumber: number;
    topics: string[];
    units: string[];
    subItemLevels: string[];
    objectives: string;
    points: number;
  }>;
  saSlots: QuestionSlotSpec[];
  esSlots: QuestionSlotSpec[];
  blueprintPromptText: string;
}

/**
 * Xây dựng bản đồ từng câu hỏi cụ thể (Slot-by-Slot Blueprint) từ Ma trận đã phân tích
 * để ép AI ra đề TUYỆT ĐỐI BÁM THEO MA TRẬN từng câu, từng chủ đề, từng mức độ.
 */
export function buildMatrixSlotBlueprint(
  rawAnalysis: UploadedMatrixAnalysis
): MatrixSlotBlueprint {
  const analysis = recalculateUploadedMatrixTotals(rawAnalysis);
  const ss = analysis.scoreStructure;
  const rows = analysis.rows || [];

  const mcSlots: QuestionSlotSpec[] = [];
  const saSlots: QuestionSlotSpec[] = [];
  const esSlots: QuestionSlotSpec[] = [];

  const tfSubItemQueue: Array<{
    topicName: string;
    unitName: string;
    level: string;
    objectives: string;
  }> = [];

  const levelMeta: Array<{
    key: 'rec' | 'comp' | 'app' | 'adv';
    label: string;
    objKey: 'recognition' | 'comprehension' | 'application' | 'advanced';
  }> = [
    { key: 'rec', label: 'Nhận biết', objKey: 'recognition' },
    { key: 'comp', label: 'Thông hiểu', objKey: 'comprehension' },
    { key: 'app', label: 'Vận dụng', objKey: 'application' },
    { key: 'adv', label: 'Vận dụng cao', objKey: 'advanced' },
  ];

  // 1. Collect MC, SA, ES slots and TF queue
  let totalEsCountFromRows = 0;
  rows.forEach((r) => {
    totalEsCountFromRows +=
      Number(r.es?.rec || 0) +
      Number(r.es?.comp || 0) +
      Number(r.es?.app || 0) +
      Number(r.es?.adv || 0);
  });

  rows.forEach((row) => {
    const rowEsCount =
      Number(row.es?.rec || 0) +
      Number(row.es?.comp || 0) +
      Number(row.es?.app || 0) +
      Number(row.es?.adv || 0);
    const rowEsTotalPts =
      Number(row.es?.points || 0) > 0
        ? Number(row.es.points)
        : totalEsCountFromRows > 0
        ? Number(((ss.esTotalScore / totalEsCountFromRows) * rowEsCount).toFixed(2))
        : 0;
    const perRowEsPoint = rowEsCount > 0 ? Number((rowEsTotalPts / rowEsCount).toFixed(2)) : 1.0;

    for (const lm of levelMeta) {
      const objText =
        row.learningObjectives?.[lm.objKey] ||
        row.learningObjectives?.recognition ||
        `Kiến thức ${row.unitName}`;

      const mcCount = Math.max(0, Number(row.mc?.[lm.key] || 0));
      for (let i = 0; i < mcCount; i++) {
        mcSlots.push({
          slotNumber: mcSlots.length + 1,
          part: 'part1',
          topicName: row.topicName,
          unitName: row.unitName,
          level: lm.label,
          objectives: objText,
          points: ss.pointPerMC || 0.25,
        });
      }

      const tfCount = Math.max(0, Number(row.tf?.[lm.key] || 0));
      const multiplier = ss.tfCountsAsSubItems === false ? 4 : 1;
      for (let i = 0; i < tfCount * multiplier; i++) {
        tfSubItemQueue.push({
          topicName: row.topicName,
          unitName: row.unitName,
          level: lm.label,
          objectives: objText,
        });
      }

      const saCount = Math.max(0, Number(row.sa?.[lm.key] || 0));
      for (let i = 0; i < saCount; i++) {
        saSlots.push({
          slotNumber: saSlots.length + 1,
          part: 'part3',
          topicName: row.topicName,
          unitName: row.unitName,
          level: lm.label,
          objectives: objText,
          points: ss.pointPerSA || 0.5,
        });
      }

      const esCount = Math.max(0, Number(row.es?.[lm.key] || 0));
      for (let i = 0; i < esCount; i++) {
        esSlots.push({
          slotNumber: esSlots.length + 1,
          part: 'part4',
          topicName: row.topicName,
          unitName: row.unitName,
          level: lm.label,
          objectives: objText,
          points: perRowEsPoint,
        });
      }
    }
  });

  // Group TF sub-items into 4-item questions
  const tfSlots: MatrixSlotBlueprint['tfSlots'] = [];
  if (tfSubItemQueue.length > 0) {
    const targetQCount = Math.max(1, ss.tfTotalQuestions || Math.round(tfSubItemQueue.length / 4));
    for (let qIdx = 0; qIdx < targetQCount; qIdx++) {
      const slice = tfSubItemQueue.slice(qIdx * 4, qIdx * 4 + 4);
      while (slice.length < 4 && tfSubItemQueue.length > 0) {
        slice.push(tfSubItemQueue[tfSubItemQueue.length - 1]);
      }
      const topics = Array.from(new Set(slice.map((s) => s.topicName)));
      const units = Array.from(new Set(slice.map((s) => s.unitName)));
      const subItemLevels = slice.map((s, idx) => `${String.fromCharCode(97 + idx)}) ${s.level} (${s.unitName})`);
      const objectives = Array.from(new Set(slice.map((s) => s.objectives))).join(' | ');
      tfSlots.push({
        slotNumber: qIdx + 1,
        topics,
        units,
        subItemLevels,
        objectives,
        points: ss.pointPerTF || 1.0,
      });
    }
  }

  const hasMC = mcSlots.length > 0;
  const hasTF = tfSlots.length > 0;
  const hasSA = saSlots.length > 0;
  const hasES = esSlots.length > 0;

  const lines: string[] = [];
  lines.push(`=== BẢNG PHÂN BỔ BẮT BUỘC TỪNG CÂU HỎI THEO MA TRẬN (TUYỆT ĐỐI KHÔNG SAI LỆCH) ===`);
  if (hasMC) {
    lines.push(`\n[PHẦN I - TRẮC NGHIỆM NHIỀU LỰA CHỌN: ĐÚNG ${mcSlots.length} CÂU | Tổng ${ss.mcTotalScore} điểm (${ss.pointPerMC}đ/câu)]`);
    mcSlots.forEach((s) => {
      lines.push(
        `- Câu ${s.slotNumber}: Chủ đề "${s.topicName}" | Bài/Đơn vị KT: "${s.unitName}" | Mức độ: ${s.level} | YCCĐ: ${cleanCellText(s.objectives).slice(0, 220)}`
      );
    });
  } else {
    lines.push(`\n[PHẦN I - TRẮC NGHIỆM NHIỀU LỰA CHỌN: 0 CÂU -> KHÔNG TẠO PHẦN I]`);
  }

  if (hasTF) {
    lines.push(`\n[PHẦN II - TRẮC NGHIỆM ĐÚNG/SAI: ĐÚNG ${tfSlots.length} CÂU (mỗi câu 4 ý a,b,c,d) | Tổng ${ss.tfTotalScore} điểm (${ss.pointPerTF}đ/câu)]`);
    tfSlots.forEach((s) => {
      lines.push(
        `- Câu ${s.slotNumber}: Chủ đề "${s.topics.join(', ')}" | Bài: "${s.units.join(', ')}" | Phân bổ ý: ${s.subItemLevels.join('; ')} | YCCĐ: ${cleanCellText(s.objectives).slice(0, 240)}`
      );
    });
  } else {
    lines.push(`\n[PHẦN II - TRẮC NGHIỆM ĐÚNG/SAI: 0 CÂU -> KHÔNG TẠO PHẦN II]`);
  }

  if (hasSA) {
    lines.push(`\n[PHẦN III - TRẮC NGHIỆM TRẢ LỜI NGẮN: ĐÚNG ${saSlots.length} CÂU | Tổng ${ss.saTotalScore} điểm (${ss.pointPerSA}đ/câu)]`);
    saSlots.forEach((s) => {
      lines.push(
        `- Câu ${s.slotNumber}: Chủ đề "${s.topicName}" | Bài/Đơn vị KT: "${s.unitName}" | Mức độ: ${s.level} | YCCĐ: ${cleanCellText(s.objectives).slice(0, 220)}`
      );
    });
  } else {
    lines.push(`\n[PHẦN III - TRẮC NGHIỆM TRẢ LỜI NGẮN: 0 CÂU -> KHÔNG TẠO PHẦN III]`);
  }

  if (hasES) {
    lines.push(`\n[PHẦN IV - TỰ LUẬN: ĐÚNG ${esSlots.length} CÂU | Tổng ${ss.esTotalScore} điểm]`);
    esSlots.forEach((s) => {
      lines.push(
        `- Câu ${s.slotNumber} (${s.points} điểm): Chủ đề "${s.topicName}" | Bài/Đơn vị KT: "${s.unitName}" | Mức độ: ${s.level} | YCCĐ: ${cleanCellText(s.objectives).slice(0, 240)}`
      );
    });
  } else {
    lines.push(`\n[PHẦN IV - TỰ LUẬN: 0 CÂU -> KHÔNG TẠO PHẦN IV]`);
  }

  return {
    hasMC,
    hasTF,
    hasSA,
    hasES,
    expectedMC: mcSlots.length,
    expectedTF: tfSlots.length,
    expectedSA: saSlots.length,
    expectedES: esSlots.length,
    mcScore: ss.mcTotalScore,
    tfScore: ss.tfTotalScore,
    saScore: ss.saTotalScore,
    esScore: ss.esTotalScore,
    totalScore: ss.totalScore,
    mcSlots,
    tfSlots,
    saSlots,
    esSlots,
    blueprintPromptText: lines.join('\n'),
  };
}

export interface MatrixComplianceReport {
  isExactMatch: boolean;
  items: Array<{
    label: string;
    expected: string;
    actual: string;
    matched: boolean;
  }>;
}

/**
 * Chuẩn hóa đề thi sau khi AI trả về để đảm bảo khớp tuyệt đối với ma trận và metadata cấu hình.
 */
export function enforceUploadedMatrixCompliance(
  exam: GeneratedExamPaper,
  analysis: UploadedMatrixAnalysis,
  config: MatrixExamGenerationConfig
): GeneratedExamPaper {
  const blueprint = buildMatrixSlotBlueprint(analysis);
  const result: GeneratedExamPaper = {
    ...exam,
    departmentName: config.departmentName || exam.departmentName || 'SỞ GIÁO DỤC VÀ ĐÀO TẠO',
    schoolName: config.schoolName || exam.schoolName || 'TRƯỜNG THCS / THPT',
    title: config.examTitle || exam.title || 'ĐỀ KIỂM TRA ĐỊNH KÌ',
    subject: config.subject || exam.subject || 'Khoa học tự nhiên',
    grade: config.grade || exam.grade || '9',
    academicYear: config.academicYear || exam.academicYear || '2026 - 2027',
    durationMinutes: config.durationMinutes || exam.durationMinutes || 90,
    scoreScale: {
      part1Score: blueprint.hasMC ? blueprint.mcScore : 0,
      part2Score: blueprint.hasTF ? blueprint.tfScore : 0,
      part3Score: blueprint.hasSA ? blueprint.saScore : 0,
      part4Score: blueprint.hasES ? blueprint.esScore : 0,
      totalScore: config.totalScore || blueprint.totalScore || 10.0,
    },
  };

  const activePartsCount =
    (blueprint.hasMC ? 1 : 0) +
    (blueprint.hasTF ? 1 : 0) +
    (blueprint.hasSA ? 1 : 0) +
    (blueprint.hasES ? 1 : 0);
  const romanNumerals = ['I', 'II', 'III', 'IV'];
  let romanCursor = 0;
  const nextPartRoman = () => (activePartsCount === 1 ? '' : `PHẦN ${romanNumerals[romanCursor++] || 'IV'}. `);
  const customTitles = analysis.detectedPartTitles || {};

  if (!blueprint.hasMC) {
    delete result.part1;
  } else if (result.part1?.questions) {
    const pPrefix = nextPartRoman();
    const trimmed = result.part1.questions.slice(0, blueprint.expectedMC).map((q, idx) => {
      const slot = blueprint.mcSlots[idx];
      return {
        ...q,
        questionNumber: idx + 1,
        topic: q.topic || slot?.unitName || slot?.topicName,
        level: q.level || slot?.level,
      };
    });
    result.part1 = {
      ...result.part1,
      title:
        customTitles.part1Title ||
        result.part1.title ||
        `${pPrefix}TRẮC NGHIỆM KHÁCH QUAN`,
      questions: trimmed,
    };
  }

  if (!blueprint.hasTF) {
    delete result.part2;
  } else if (result.part2?.questions) {
    const pPrefix = nextPartRoman();
    const trimmed = result.part2.questions.slice(0, blueprint.expectedTF).map((q, idx) => {
      const slot = blueprint.tfSlots[idx];
      return {
        ...q,
        questionNumber: idx + 1,
        topic: q.topic || slot?.units.join(', ') || slot?.topics.join(', '),
      };
    });
    result.part2 = {
      ...result.part2,
      title:
        customTitles.part2Title ||
        result.part2.title ||
        `${pPrefix}TRẮC NGHIỆM ĐÚNG - SAI`,
      questions: trimmed,
    };
  }

  if (!blueprint.hasSA) {
    delete result.part3;
  } else if (result.part3?.questions) {
    const pPrefix = nextPartRoman();
    const trimmed = result.part3.questions.slice(0, blueprint.expectedSA).map((q, idx) => {
      const slot = blueprint.saSlots[idx];
      return {
        ...q,
        questionNumber: idx + 1,
        topic: q.topic || slot?.unitName || slot?.topicName,
        level: q.level || slot?.level,
      };
    });
    result.part3 = {
      ...result.part3,
      title:
        customTitles.part3Title ||
        result.part3.title ||
        `${pPrefix}TRẮC NGHIỆM TRẢ LỜI NGẮN`,
      questions: trimmed,
    };
  }

  if (!blueprint.hasES) {
    delete result.part4;
  } else if (result.part4?.questions) {
    const pPrefix = nextPartRoman();
    const trimmed = result.part4.questions.slice(0, blueprint.expectedES).map((q, idx) => {
      const slot = blueprint.esSlots[idx];
      return {
        ...q,
        questionNumber: idx + 1,
        points: Number(q.points) > 0 ? Number(q.points) : slot?.points || 1.0,
        topic: q.topic || slot?.unitName || slot?.topicName,
        level: q.level || slot?.level,
      };
    });
    result.part4 = {
      ...result.part4,
      title:
        customTitles.part4Title ||
        result.part4.title ||
        `${pPrefix}TỰ LUẬN`,
      questions: trimmed,
    };
  }

  return result;
}

export function computeMatrixComplianceReport(
  exam: GeneratedExamPaper,
  analysis: UploadedMatrixAnalysis
): MatrixComplianceReport {
  const blueprint = buildMatrixSlotBlueprint(analysis);
  const actualMC = exam.part1?.questions?.length || 0;
  const actualTF = exam.part2?.questions?.length || 0;
  const actualSA = exam.part3?.questions?.length || 0;
  const actualES = exam.part4?.questions?.length || 0;
  const actualESPoints = Number(
    (exam.part4?.questions || []).reduce((acc, q) => acc + (Number(q.points) || 0), 0).toFixed(2)
  );

  const items: MatrixComplianceReport['items'] = [];
  const nextLabel = (base: string) => {
    const roman = ['I', 'II', 'III', 'IV'][items.length] || 'IV';
    return `Phần ${roman} (${base})`;
  };
  if (blueprint.hasMC || actualMC > 0) {
    items.push({
      label: nextLabel('TN Nhiều lựa chọn'),
      expected: `${blueprint.expectedMC} câu (${blueprint.mcScore}đ)`,
      actual: `${actualMC} câu`,
      matched: actualMC === blueprint.expectedMC,
    });
  }
  if (blueprint.hasTF || actualTF > 0) {
    items.push({
      label: nextLabel('TN Đúng - Sai'),
      expected: `${blueprint.expectedTF} câu (${blueprint.tfScore}đ)`,
      actual: `${actualTF} câu`,
      matched: actualTF === blueprint.expectedTF,
    });
  }
  if (blueprint.hasSA || actualSA > 0) {
    items.push({
      label: nextLabel('Trả lời ngắn'),
      expected: `${blueprint.expectedSA} câu (${blueprint.saScore}đ)`,
      actual: `${actualSA} câu`,
      matched: actualSA === blueprint.expectedSA,
    });
  }
  if (blueprint.hasES || actualES > 0) {
    items.push({
      label: nextLabel('Tự luận'),
      expected: `${blueprint.expectedES} câu (${blueprint.esScore}đ)`,
      actual: `${actualES} câu (${actualESPoints}đ)`,
      matched: actualES === blueprint.expectedES,
    });
  }

  return {
    isExactMatch: items.length > 0 && items.every((it) => it.matched),
    items,
  };
}
