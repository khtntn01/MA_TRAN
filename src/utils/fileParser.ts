import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import { LearningObjectives } from '../types';
import { safeApiCall } from './apiHelper';

export interface ParsedCurriculumItem {
  id?: string;
  topicName: string;
  unitName: string;
  allocatedScore?: number;
  learningObjectives: LearningObjectives;
}

/**
 * Trích xuất danh sách Chủ đề, Bài học và Yêu cầu cần đạt từ file Excel (.xlsx, .xls)
 */
export async function parseExcelCurriculum(file: File): Promise<ParsedCurriculumItem[]> {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];
  const rows: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

  if (!rows || rows.length === 0) {
    throw new Error('File Excel rỗng, không có dữ liệu');
  }

  // Tìm dòng tiêu đề (header)
  let headerIndex = -1;
  let topicCol = -1;
  let unitCol = -1;
  let scoreCol = -1;
  let yccdCol = -1;
  let recCol = -1;
  let compCol = -1;
  let appCol = -1;

  for (let r = 0; r < Math.min(15, rows.length); r++) {
    const row = rows[r];
    if (!row || !Array.isArray(row)) continue;

    for (let c = 0; c < row.length; c++) {
      const cellVal = String(row[c] || '').toLowerCase().trim();
      if (!cellVal) continue;

      if (cellVal.includes('chủ đề') || cellVal.includes('chương') || cellVal.includes('mạch nội dung')) {
        topicCol = c;
      }
      if (
        cellVal.includes('nội dung') ||
        cellVal.includes('bài học') ||
        cellVal.includes('tên bài') ||
        cellVal.includes('đơn vị kiến thức') ||
        cellVal.includes('bài')
      ) {
        unitCol = c;
      }
      if (cellVal.includes('điểm') || cellVal.includes('số điểm') || cellVal.includes('thang điểm')) {
        scoreCol = c;
      }
      if (cellVal.includes('yêu cầu cần đạt') || cellVal.includes('yccd') || cellVal.includes('mục tiêu')) {
        yccdCol = c;
      }
      if (cellVal.includes('nhận biết') || cellVal === 'biết' || cellVal.includes('mức 1')) {
        recCol = c;
      }
      if (cellVal.includes('thông hiểu') || cellVal === 'hiểu' || cellVal.includes('mức 2')) {
        compCol = c;
      }
      if (cellVal.includes('vận dụng') || cellVal === 'vd' || cellVal.includes('mức 3') || cellVal.includes('vdc')) {
        appCol = c;
      }
    }

    if (unitCol !== -1 || (topicCol !== -1 && yccdCol !== -1)) {
      headerIndex = r;
      break;
    }
  }

  // Nếu không tìm thấy cột rõ ràng, giả định:
  // Cột 0: TT/STT, Cột 1: Chủ đề, Cột 2: Nội dung, Cột 3: YCCĐ hoặc Nhận biết...
  if (headerIndex === -1) {
    headerIndex = 0;
    topicCol = 1;
    unitCol = 2;
    yccdCol = 3;
  } else {
    if (topicCol === -1) topicCol = 1;
    if (unitCol === -1) unitCol = topicCol === 1 ? 2 : 1;
  }

  const items: ParsedCurriculumItem[] = [];
  let currentTopic = 'Chủ đề kiến thức';

  for (let r = headerIndex + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || !Array.isArray(row) || row.every((c) => c === undefined || c === null || String(c).trim() === '')) {
      continue;
    }

    const rawTopic = topicCol !== -1 && row[topicCol] !== undefined ? String(row[topicCol]).trim() : '';
    const rawUnit = unitCol !== -1 && row[unitCol] !== undefined ? String(row[unitCol]).trim() : '';

    if (rawTopic) {
      currentTopic = rawTopic;
    }

    // Bỏ qua nếu dòng là dòng tiêu đề phụ lặp lại hoặc dòng tổng
    if (rawUnit.toLowerCase().includes('tổng cộng') || rawUnit.toLowerCase().includes('tổng số')) {
      continue;
    }

    const unitName = rawUnit || (rawTopic && !unitCol ? rawTopic : '');
    if (!unitName) continue;

    // Trích xuất điểm nếu có
    let allocatedScore: number | undefined = undefined;
    if (scoreCol !== -1 && row[scoreCol] !== undefined) {
      const parsed = parseFloat(String(row[scoreCol]).replace(',', '.'));
      if (!isNaN(parsed) && parsed > 0) {
        allocatedScore = parsed;
      }
    }

    // Trích xuất YCCĐ
    let recognition = '';
    let comprehension = '';
    let application = '';

    if (recCol !== -1 || compCol !== -1 || appCol !== -1) {
      recognition = recCol !== -1 && row[recCol] ? formatBulletPoints(String(row[recCol])) : '';
      comprehension = compCol !== -1 && row[compCol] ? formatBulletPoints(String(row[compCol])) : '';
      application = appCol !== -1 && row[appCol] ? formatBulletPoints(String(row[appCol])) : '';
    } else if (yccdCol !== -1 && row[yccdCol]) {
      const splitObjs = splitUnifiedObjectives(String(row[yccdCol]));
      recognition = splitObjs.recognition;
      comprehension = splitObjs.comprehension;
      application = splitObjs.application;
    }

    items.push({
      topicName: currentTopic,
      unitName,
      allocatedScore,
      learningObjectives: {
        recognition: recognition || `- Nhận biết các kiến thức cốt lõi của ${unitName}.`,
        comprehension: comprehension || `- Hiểu và mô tả được bản chất, tính chất của ${unitName}.`,
        application: application || `- Vận dụng kiến thức ${unitName} để giải quyết bài tập và tình huống thực tiễn.`,
      },
    });
  }

  return items;
}

/**
 * Trích xuất danh sách Chủ đề, Bài học và Yêu cầu cần đạt từ file Word (.docx)
 */
export async function parseWordCurriculum(file: File): Promise<ParsedCurriculumItem[]> {
  const arrayBuffer = await file.arrayBuffer();
  const { value: rawText } = await mammoth.extractRawText({ arrayBuffer });

  if (!rawText || rawText.trim().length === 0) {
    throw new Error('File Word rỗng hoặc không đọc được nội dung văn bản');
  }

  // Thử dùng API AI trên server trước nếu có thể để phân tích chuẩn xác ngữ nghĩa
  try {
    const apiRes = await safeApiCall('/api/parse-curriculum-file', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        fileText: rawText.slice(0, 30000), // Giới hạn kích thước an toàn
      }),
    });
    if (apiRes.ok && apiRes.data?.success && Array.isArray(apiRes.data?.data) && apiRes.data.data.length > 0) {
      return apiRes.data.data;
    }
  } catch (err) {
    console.warn('Lỗi phân tích AI, chuyển sang giải thuật phân tích cấu trúc cục bộ:', err);
  }

  // Thuật toán phân tích regex cục bộ cho file Word
  return parseRawTextToCurriculum(rawText);
}

/**
 * Phân tích văn bản thô theo cấu trúc Chương/Chủ đề/Bài học/Yêu cầu cần đạt
 */
export function parseRawTextToCurriculum(text: string): ParsedCurriculumItem[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const items: ParsedCurriculumItem[] = [];

  let currentTopic = 'Chủ đề kiến thức';
  let currentUnit = '';
  let currentRec: string[] = [];
  let currentComp: string[] = [];
  let currentApp: string[] = [];
  let currentLevel: 'rec' | 'comp' | 'app' | 'none' = 'none';

  const flushCurrentUnit = () => {
    if (currentUnit) {
      items.push({
        topicName: currentTopic,
        unitName: currentUnit,
        learningObjectives: {
          recognition:
            currentRec.length > 0
              ? currentRec.join('\n')
              : `- Nhận biết các khái niệm, quy tắc cơ bản của ${currentUnit}.`,
          comprehension:
            currentComp.length > 0
              ? currentComp.join('\n')
              : `- Hiểu và giải thích được nội dung kiến thức ${currentUnit}.`,
          application:
            currentApp.length > 0
              ? currentApp.join('\n')
              : `- Vận dụng kiến thức ${currentUnit} để giải quyết bài toán thực tế.`,
        },
      });
      currentUnit = '';
      currentRec = [];
      currentComp = [];
      currentApp = [];
      currentLevel = 'none';
    }
  };

  for (const line of lines) {
    const lower = line.toLowerCase();

    // 1. Dòng Chủ đề / Chương
    if (
      /^(chương|chủ đề|phần|mạch nội dung)\s*(\d+|[ivxldcm]+)[\s.:-]/i.test(line) ||
      /^chủ đề\s*:/i.test(line)
    ) {
      flushCurrentUnit();
      currentTopic = line.replace(/^chủ đề\s*:\s*/i, '').trim();
      continue;
    }

    // 2. Dòng Bài / Nội dung kiến thức
    if (
      /^(bài|nội dung|bài học|tiết|mục)\s*(\d+|[ivxldcm]+)[\s.:-]/i.test(line) ||
      /^nội dung\s*:\s*/i.test(line)
    ) {
      flushCurrentUnit();
      currentUnit = line.replace(/^(bài|nội dung|bài học|tiết|mục)\s*(\d+|[ivxldcm]+)[\s.:-]*\s*/i, '').trim();
      continue;
    }

    // 3. Đánh dấu Mức độ nhận thức
    if (lower.includes('nhận biết') || lower.startsWith('biết:')) {
      currentLevel = 'rec';
      const clean = line.replace(/.*(nhận biết|biết)\s*[:：-]\s*/i, '').trim();
      if (clean) currentRec.push(clean.startsWith('-') ? clean : `- ${clean}`);
      continue;
    }
    if (lower.includes('thông hiểu') || lower.startsWith('hiểu:')) {
      currentLevel = 'comp';
      const clean = line.replace(/.*(thông hiểu|hiểu)\s*[:：-]\s*/i, '').trim();
      if (clean) currentComp.push(clean.startsWith('-') ? clean : `- ${clean}`);
      continue;
    }
    if (lower.includes('vận dụng') || lower.startsWith('vận dụng:')) {
      currentLevel = 'app';
      const clean = line.replace(/.*(vận dụng cao|vận dụng)\s*[:：-]\s*/i, '').trim();
      if (clean) currentApp.push(clean.startsWith('-') ? clean : `- ${clean}`);
      continue;
    }

    // 4. Nếu đang ở trong một mức độ nhận thức
    if (currentLevel !== 'none' && currentUnit) {
      const clean = line.startsWith('-') ? line : `- ${line}`;
      if (currentLevel === 'rec') currentRec.push(clean);
      else if (currentLevel === 'comp') currentComp.push(clean);
      else if (currentLevel === 'app') currentApp.push(clean);
      continue;
    }

    // 5. Nếu chưa có bài học mà dòng ngắn có vẻ là tên bài học
    if (!currentUnit && line.length < 90 && !line.startsWith('-') && !line.startsWith('*')) {
      currentUnit = line;
    }
  }

  flushCurrentUnit();

  // Fallback nếu không bóc tách được dòng nào
  if (items.length === 0) {
    items.push({
      topicName: currentTopic,
      unitName: 'Nội dung trích xuất từ văn bản',
      learningObjectives: {
        recognition: '- Nhận biết các nội dung cốt lõi từ văn bản tài liệu.',
        comprehension: '- Hiểu rõ và giải thích các nguyên lí, quy luật đã học.',
        application: '- Vận dụng kiến thức vào thực hành và bài kiểm tra.',
      },
    });
  }

  return items;
}

/**
 * Chuẩn hóa các gạch đầu dòng trong chuỗi
 */
function formatBulletPoints(text: string): string {
  if (!text) return '';
  return text
    .split(/\r?\n|;/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (s.startsWith('-') || s.startsWith('•') || s.startsWith('+') ? s.replace(/^[•+]\s*/, '- ') : `- ${s}`))
    .join('\n');
}

/**
 * Tách một chuỗi YCCĐ gộp chung thành 3 mức độ Nhận biết, Thông hiểu, Vận dụng
 */
function splitUnifiedObjectives(raw: string): LearningObjectives {
  const lines = raw.split(/\r?\n|;/).map((s) => s.trim()).filter(Boolean);
  const rec: string[] = [];
  const comp: string[] = [];
  const app: string[] = [];

  let cur: 'rec' | 'comp' | 'app' = 'rec';

  for (const line of lines) {
    const l = line.toLowerCase();
    if (l.includes('nhận biết') || l.includes('biết:')) {
      cur = 'rec';
    } else if (l.includes('thông hiểu') || l.includes('hiểu:')) {
      cur = 'comp';
    } else if (l.includes('vận dụng') || l.includes('vd:')) {
      cur = 'app';
    } else {
      const formatted = line.startsWith('-') ? line : `- ${line}`;
      if (cur === 'rec') rec.push(formatted);
      else if (cur === 'comp') comp.push(formatted);
      else app.push(formatted);
    }
  }

  return {
    recognition: rec.join('\n') || '- Nhận biết được các kiến thức cốt lõi.',
    comprehension: comp.join('\n') || '- Hiểu và giải thích được các tính chất, quy luật.',
    application: app.join('\n') || '- Vận dụng kiến thức giải quyết bài tập và tình huống.',
  };
}
