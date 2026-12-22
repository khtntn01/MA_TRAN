/**
 * Tiện ích chuẩn hóa tiếng Việt Unicode và khắc phục lỗi đồ thị / hình vẽ SVG
 */

/**
 * Chuẩn hóa Unicode NFC và sửa triệt để các lỗi văng dấu / dấu tách rời (NFD hoặc ký tự phụ như ` ´)
 */
export function fixVietnameseText(str: string): string {
  if (!str) return '';
  let s = str.normalize('NFC');

  // Khắc phục các từ hay bị mô hình ngôn ngữ phân rã dấu
  const specificWords: [RegExp, (m: string) => string][] = [
    [/gô[´'`\u00B4\u02CA]c/gi, (m: string) => (m[0] === 'G' ? 'Gốc' : 'gốc')],
    [/kế[´'`\u00B4\u02CA]t/gi, (m: string) => (m[0] === 'K' ? 'Kết' : 'kết')],
    [/xuấ[´'`\u00B4\u02CA]t/gi, (m: string) => (m[0] === 'X' ? 'Xuất' : 'xuất')],
    [/tiế[´'`\u00B4\u02CA]p/gi, (m: string) => (m[0] === 'T' ? 'Tiếp' : 'tiếp')],
    [/biế[´'`\u00B4\u02CA]t/gi, (m: string) => (m[0] === 'B' ? 'Biết' : 'biết')],
    [/thuộ[´'`\u00B4\u02CA]c/gi, (m: string) => (m[0] === 'T' ? 'Thuộc' : 'thuộc')],
    [/vậ[´'`\u00B4\u02CA]t/gi, (m: string) => (m[0] === 'V' ? 'Vật' : 'vật')],
    [/thẳ[´'`\u00B4\u02CA]ng/gi, (m: string) => (m[0] === 'T' ? 'Thẳng' : 'thẳng')],
    [/quã[´'`\u00B4\u02CA]ng/gi, (m: string) => (m[0] === 'Q' ? 'Quãng' : 'quãng')],
    [/đườ[´'`\u00B4\u02CA]ng/gi, (m: string) => (m[0] === 'Đ' ? 'Đường' : 'đường')],
    [/thờ[´'`\u00B4\u02CA]i/gi, (m: string) => (m[0] === 'T' ? 'Thời' : 'thời')],
    [/điể[´'`\u00B4\u02CA]m/gi, (m: string) => (m[0] === 'Đ' ? 'Điểm' : 'điểm')],
    [/thự[´'`\u00B4\u02CA]c/gi, (m: string) => (m[0] === 'T' ? 'Thực' : 'thực')],
    [/trụ[´'`\u00B4\u02CA]c/gi, (m: string) => (m[0] === 'T' ? 'Trục' : 'trục')],
    [/hoà[´'`\u00B4\u02CA]nh/gi, (m: string) => (m[0] === 'H' ? 'Hoành' : 'hoành')],
    [/đứ[´'`\u00B4\u02CA]ng/gi, (m: string) => (m[0] === 'Đ' ? 'Đứng' : 'đứng')],
    [/nghiệ[´'`\u00B4\u02CA]m/gi, (m: string) => (m[0] === 'N' ? 'Nghiệm' : 'nghiệm')],
    [/phươ[´'`\u00B4\u02CA]ng/gi, (m: string) => (m[0] === 'P' ? 'Phương' : 'phương')],
    [/chuyể[´'`\u00B4\u02CA]n/gi, (m: string) => (m[0] === 'C' ? 'Chuyển' : 'chuyển')],
    [/độ[´'`\u00B4\u02CA]ng/gi, (m: string) => (m[0] === 'Đ' ? 'Động' : 'động')],
  ];

  for (const [pattern, rep] of specificWords) {
    s = s.replace(pattern, rep as any);
  }

  // Khử các dấu huyền / sắc độc lập văng ra sau từ hoặc giữa các ký tự
  s = s.replace(/Đồ[`\u0060]/g, 'Đồ');
  s = s.replace(/đồ[`\u0060]/g, 'đồ');
  s = s.replace(/([a-zA-Z\u00C0-\u024F\u1EA0-\u1EF9])[`´\u00B4\u02CA\u02CB](?=[a-zA-Z\u00C0-\u024F\u1EA0-\u1EF9\s,.)\-;:])/g, '$1');
  s = s.replace(/([a-zA-Z\u00C0-\u024F\u1EA0-\u1EF9])[`\u0060]/g, '$1');

  return s.normalize('NFC');
}

/**
 * Xử lý mã SVG:
 * 1. Khắc phục triệt để lỗi đồ thị bị ngược giá trị trên trục tung (giá trị 0 ở trên đỉnh, giá trị lớn ở dưới đáy)
 * 2. Khắc phục lỗi lộn ngược chữ và số khi mô hình dùng transform scale(1, -1)
 * 3. Đảm bảo toàn bộ chữ (tên trục, tên điểm, số liệu) hiển thị đúng font Times New Roman và chuẩn tiếng Việt
 */
const SVG_HTML_NAMED_ENTITIES: Record<string, string> = {
  deg: '°',
  nbsp: ' ',
  times: '×',
  divide: '÷',
  minus: '−',
  plusmn: '±',
  le: '≤',
  ge: '≥',
  ne: '≠',
  approx: '≈',
  infin: '∞',
  rarr: '→',
  larr: '←',
  harr: '↔',
  uarr: '↑',
  darr: '↓',
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  Delta: 'Δ',
  theta: 'θ',
  lambda: 'λ',
  mu: 'μ',
  pi: 'π',
  phi: 'φ',
  omega: 'ω',
  Omega: 'Ω',
  rho: 'ρ',
  sigma: 'σ',
  radic: '√',
  sup2: '²',
  sup3: '³',
  perp: '⊥',
  ang: '∠',
  middot: '·',
  bull: '•',
  hellip: '…',
  ndash: '–',
  mdash: '—',
};

function decodeSvgHtmlNamedEntities(input: string): string {
  return input.replace(/&([a-zA-Z0-9]+);/g, (full, name) => {
    if (name === 'amp' || name === 'lt' || name === 'gt' || name === 'quot' || name === 'apos') {
      return full;
    }
    return Object.prototype.hasOwnProperty.call(SVG_HTML_NAMED_ENTITIES, name)
      ? SVG_HTML_NAMED_ENTITIES[name]
      : full;
  });
}

export function sanitizeAndFixSvg(svgStr: string): string {
  if (!svgStr) return '';
  let clean = svgStr.trim();

  // 1. Loại bỏ các khối code markdown (```xml ... ``` hoặc ```svg ... ```) nếu có
  clean = clean.replace(/^```(?:xml|svg)?\s*/i, '').replace(/\s*```$/i, '').trim();

  const start = clean.indexOf('<svg');
  if (start === -1) {
    return '';
  }
  clean = clean.substring(start);

  const end = clean.lastIndexOf('</svg>');
  if (end === -1) {
    clean = clean + '\n</svg>';
  } else {
    clean = clean.substring(0, end + 6);
  }

  // Chuyển đổi các thực thể HTML sang Unicode chuẩn và loại bỏ thẻ HTML rác gây lỗi XML parser
  clean = decodeSvgHtmlNamedEntities(clean)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/br>/gi, ' ')
    .replace(/<hr\s*\/?>/gi, '');

  // Tránh tainted canvas khi render SVG sang PNG bằng cách gỡ external URL bên trong <svg>
  clean = clean
    .replace(/@import\s+[^;]+;/gi, '')
    .replace(/\burl\(\s*["']?https?:\/\/[^)]+["']?\s*\)/gi, 'none');

  // Chuẩn hóa viewBox nếu mô hình dùng dấu phẩy thay vì dấu cách
  clean = clean.replace(
    /viewBox\s*=\s*["']\s*([\d.-]+)\s*[,\s]\s*([\d.-]+)\s*[,\s]\s*([\d.-]+)\s*[,\s]\s*([\d.-]+)\s*["']/i,
    'viewBox="$1 $2 $3 $4"'
  );

  // Trích xuất kích thước viewBox để luôn đảm bảo thẻ <svg> có width và height rõ ràng (tránh lỗi 0-sized canvas khi xuất Word)
  let vbWidth = 420;
  let vbHeight = 260;
  const vbMatch = clean.match(/viewBox\s*=\s*["']\s*([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s*["']/i);
  if (vbMatch) {
    vbWidth = Math.max(100, Math.round(parseFloat(vbMatch[3]) || 420));
    vbHeight = Math.max(60, Math.round(parseFloat(vbMatch[4]) || 260));
  }

  const usesXlink = /\bxlink:/i.test(clean);

  // 1. Chuẩn hóa thẻ gốc <svg> để TUYỆT ĐỐI KHÔNG BỊ TRÙNG LẶP thuộc tính width/height/xmlns (gây lỗi XML parser khi xuất file Word)
  clean = clean.replace(/<svg\b([^>]*)>/i, (_m, attrs) => {
    let a = attrs;
    // Gỡ bỏ mọi width, height cũ (kể cả dạng % hay auto) để thay bằng số pixel cố định
    a = a.replace(/\bwidth\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
    a = a.replace(/\bheight\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
    if (!/\bviewBox\s*=/i.test(a)) {
      a += ` viewBox="0 0 ${vbWidth} ${vbHeight}"`;
    }
    if (!/\bxmlns\s*=/i.test(a)) {
      a += ' xmlns="http://www.w3.org/2000/svg"';
    }
    if (usesXlink && !/\bxmlns:xlink\s*=/i.test(a)) {
      a += ' xmlns:xlink="http://www.w3.org/1999/xlink"';
    }
    return `<svg width="${vbWidth}" height="${vbHeight}" ${a.trim()}>`;
  });

  // 2. Chuẩn hóa tiếng Việt NFC cho toàn bộ nội dung text trong SVG
  clean = fixVietnameseText(clean);

  // 3. Thoát ký tự & và < bên trong nội dung thẻ <text>, <tspan> và các thuộc tính để XML parser không bao giờ gãy
  clean = clean.replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;');
  clean = clean.replace(/<(text|tspan|title|desc)\b([^>]*)>([\s\S]*?)<\/\1>/gi, (_match, tag, attrs, content) => {
    const safeContent = String(content).replace(/<(?!\/?(?:tspan|text|style|title|desc)\b)/gi, '&lt;');
    return `<${tag}${attrs}>${safeContent}</${tag}>`;
  });

  // 4. Chèn style nhúng trực tiếp vào SVG để bảo đảm mọi viewer/canvas/Word đều nhận font Times New Roman
  const styleBlock = `<style>
    text, tspan {
      font-family: Times New Roman, Tinos, Noto Serif, Times, serif !important;
    }
  </style>`;
  if (!clean.includes('<style>')) {
    clean = clean.replace(/<svg\b([^>]*)>/i, `<svg$1>${styleBlock}`);
  }

  // 5. Khắc phục triệt để lỗi đồ thị bị ngược giá trị trên trục tung (Y-axis inverted values):
  // Khi mô hình nhầm lẫn toạ độ SVG (y=0 ở trên cùng) với toạ độ toán học, nó xếp các số tăng dần theo chiều y tăng dần
  try {
    const textRegex = /<text\b([^>]*)>([\s\S]*?)<\/text>/gi;
    interface TextItem {
      full: string;
      attrs: string;
      content: string;
      x: number;
      y: number;
      numVal: number;
    }

    const matches: TextItem[] = [];
    let match: RegExpExecArray | null;

    while ((match = textRegex.exec(clean)) !== null) {
      const attrs = match[1];
      const content = match[2].trim();
      const xMatch = attrs.match(/\bx\s*=\s*["']([\d.-]+)["']/i);
      const yMatch = attrs.match(/\by\s*=\s*["']([\d.-]+)["']/i);

      if (xMatch && yMatch) {
        const x = parseFloat(xMatch[1]);
        const y = parseFloat(yMatch[1]);
        const parsedNum = parseFloat(content.replace(',', '.'));
        if (!isNaN(parsedNum) && isFinite(parsedNum) && !content.includes('<')) {
          matches.push({
            full: match[0],
            attrs,
            content,
            x,
            y,
            numVal: parsedNum,
          });
        }
      }
    }

    // Nhóm các nhãn số thuần túy thuộc cùng 1 cột trục tung (x < 95, các nhãn lệch x <= 14px)
    const leftSideNumbers = matches.filter((m) => m.x < 95 && /^-?\d+(?:[.,]\d+)?$/.test(m.content));
    if (leftSideNumbers.length >= 3) {
      // Tìm cột X có nhiều nhãn nhất (trục tung)
      let axisCol: TextItem[] = [];
      for (const anchor of leftSideNumbers) {
        const col = leftSideNumbers.filter((m) => Math.abs(m.x - anchor.x) <= 14);
        if (col.length > axisCol.length) axisCol = col;
      }

      if (axisCol.length >= 3) {
        axisCol.sort((a, b) => a.y - b.y);
        // Nếu các mốc số trên trục tung tăng dần từ trên xuống dưới (y nhỏ -> số nhỏ, y lớn -> số lớn) => BỊ NGƯỢC
        let isInverted = true;
        for (let i = 0; i < axisCol.length - 1; i++) {
          if (axisCol[i].numVal >= axisCol[i + 1].numVal) {
            isInverted = false;
            break;
          }
        }
        if (isInverted) {
          const reversedValues = [...axisCol.map((m) => m.content)].reverse();
          axisCol.forEach((item, idx) => {
            const newVal = reversedValues[idx];
            clean = clean.replace(item.full, `<text${item.attrs}>${newVal}</text>`);
          });
        }
      }
    }
  } catch (err) {
    console.warn('Could not auto-correct inverted axis values:', err);
  }

  // 6. Khắc phục trường hợp dùng transform="scale(1, -1)" làm lộn ngược chữ và số
  const hasInvertedY = /scale\s*\(\s*1\s*,\s*-1\s*\)|scaleY\s*\(\s*-1\s*\)/i.test(clean);
  if (hasInvertedY) {
    clean = clean.replace(/<text\b([^>]*)>/gi, (_m, attrs) => {
      let newAttrs = attrs;
      if (!newAttrs.includes('scaleY(-1)') && !newAttrs.includes('scale(1, -1)')) {
        if (newAttrs.includes('style="')) {
          newAttrs = newAttrs.replace(
            'style="',
            'style="transform-box: fill-box; transform-origin: center; transform: scaleY(-1); '
          );
        } else {
          newAttrs += ' style="transform-box: fill-box; transform-origin: center; transform: scaleY(-1);"';
        }
      }
      return `<text${newAttrs}>`;
    });
  }

  // 7. Đảm bảo toàn bộ thẻ <text> có font-family Times New Roman chuẩn (xử lý an toàn cả dấu nháy đơn bên trong dấu nháy kép)
  clean = clean.replace(/<text\b([^>]*)>/gi, (_m, attrs) => {
    let newAttrs = attrs;
    if (/\bfont-family\s*=/i.test(newAttrs)) {
      newAttrs = newAttrs.replace(/\bfont-family\s*=\s*(?:"[^"]*"|'[^']*')/i, 'font-family="Times New Roman, Tinos, serif"');
    } else {
      newAttrs += ' font-family="Times New Roman, Tinos, serif"';
    }
    return `<text${newAttrs}>`;
  });

  return clean;
}

/**
 * Chuẩn hóa SVG thành chuỗi XML hợp lệ 100% để nạp vào Image('image/svg+xml') khi xuất Word .docx.
 * Nếu chuỗi SVG có lỗi cú pháp XML (do AI sinh theo kiểu HTML5 như thiếu dấu đóng thẻ, trùng thuộc tính),
 * tự động chuyển qua trình phân tích HTML5 + XMLSerializer trong trình duyệt để xuất XML chuẩn.
 */
export function serializeSvgForXml(svgStr: string): string {
  const clean = sanitizeAndFixSvg(svgStr);
  if (!clean) return '';
  if (typeof DOMParser === 'undefined' || typeof document === 'undefined' || typeof XMLSerializer === 'undefined') {
    return clean;
  }

  try {
    const xmlDoc = new DOMParser().parseFromString(clean, 'image/svg+xml');
    const hasParserError = xmlDoc.getElementsByTagName('parsererror').length > 0;
    const rootTag = xmlDoc.documentElement?.tagName?.toLowerCase();
    if (!hasParserError && rootTag === 'svg') {
      return new XMLSerializer().serializeToString(xmlDoc.documentElement);
    }
  } catch {
    // Fallback sang HTML5 parser bên dưới
  }

  try {
    const container = document.createElement('div');
    container.innerHTML = clean;
    const svgEl = container.querySelector('svg');
    if (svgEl) {
      if (!svgEl.getAttribute('xmlns')) {
        svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      }
      if (/\bxlink:/i.test(svgEl.innerHTML) && !svgEl.getAttribute('xmlns:xlink')) {
        svgEl.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
      }
      if (!svgEl.getAttribute('width') || !svgEl.getAttribute('height')) {
        svgEl.setAttribute('width', '420');
        svgEl.setAttribute('height', '260');
      }
      return new XMLSerializer().serializeToString(svgEl);
    }
  } catch {
    // Fallback giữ nguyên chuỗi đã làm sạch
  }

  return clean;
}

/**
 * Hoán vị ngẫu nhiên và phân phối cân bằng đáp án đúng (A, B, C, D) cho danh sách câu hỏi trắc nghiệm.
 * Đảm bảo đáp án đúng được phân bố đều (~25% mỗi phương án A, B, C, D) và hoàn toàn ngẫu nhiên,
 * tuyệt đối không tập trung vào một phương án (như toàn A hoặc toàn B).
 */
export function randomizeAndBalanceMCOptions<
  Q extends {
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctAnswer: 'A' | 'B' | 'C' | 'D';
    explanation?: string;
  }
>(questions: Q[]): Q[] {
  if (!Array.isArray(questions) || questions.length === 0) return questions;

  const keys: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];

  // Tạo danh sách các vị trí đáp án đúng mục tiêu cân bằng theo từng cụm 4 câu và xáo trộn ngẫu nhiên
  const targetKeys: Array<'A' | 'B' | 'C' | 'D'> = [];
  const numBlocks = Math.ceil(questions.length / 4);
  for (let b = 0; b < numBlocks; b++) {
    const block: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];
    for (let i = block.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [block[i], block[j]] = [block[j], block[i]];
    }
    if (targetKeys.length > 0 && block[0] === targetKeys[targetKeys.length - 1]) {
      const swapIdx = 1 + Math.floor(Math.random() * 3);
      [block[0], block[swapIdx]] = [block[swapIdx], block[0]];
    }
    targetKeys.push(...block);
  }

  const stripOptionPrefix = (txt: string): string => {
    if (!txt) return '';
    return txt.trim().replace(/^[A-D][\.\)\:\-]\s+/i, '').trim();
  };

  return questions.map((q, idx) => {
    if (!q || typeof q !== 'object') return q;

    const rawA = stripOptionPrefix(q.optionA || '');
    const rawB = stripOptionPrefix(q.optionB || '');
    const rawC = stripOptionPrefix(q.optionC || '');
    const rawD = stripOptionPrefix(q.optionD || '');

    // Kiểm tra xem có phương án nào phụ thuộc vị trí cố định như "Cả A, B, C đều đúng", "Tất cả đều đúng", "Cả A và B" không
    const combinedText = `${rawA} | ${rawB} | ${rawC} | ${rawD}`;
    const hasPositionalReference =
      /\b(?:cả\s*(?:hai|ba|2|3)?\s*(?:phương\s*án|đáp\s*án|ý)?\s*[A-D]|tất\s*cả\s*(?:các\s*)?(?:phương\s*án|đáp\s*án|ý)?\s*(?:trên|đều)|[A-D]\s*và\s*[A-D]\s*đều)/i.test(
        combinedText
      );

    const origKey: 'A' | 'B' | 'C' | 'D' = keys.includes(q.correctAnswer as any)
      ? (q.correctAnswer as 'A' | 'B' | 'C' | 'D')
      : 'A';

    if (hasPositionalReference) {
      return {
        ...q,
        optionA: rawA,
        optionB: rawB,
        optionC: rawC,
        optionD: rawD,
        correctAnswer: origKey,
      };
    }

    const optionMap: Record<'A' | 'B' | 'C' | 'D', string> = {
      A: rawA,
      B: rawB,
      C: rawC,
      D: rawD,
    };

    const correctText = optionMap[origKey];
    const distractors = keys.filter((k) => k !== origKey).map((k) => optionMap[k]);

    // Xáo trộn ngẫu nhiên 3 phương án nhiễu
    for (let i = distractors.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [distractors[i], distractors[j]] = [distractors[j], distractors[i]];
    }

    const targetKey = targetKeys[idx] || keys[idx % 4];
    const newOptions: Record<'A' | 'B' | 'C' | 'D', string> = {
      A: '',
      B: '',
      C: '',
      D: '',
    };

    newOptions[targetKey] = correctText;
    let dIdx = 0;
    for (const k of keys) {
      if (k !== targetKey) {
        newOptions[k] = distractors[dIdx++] ?? '';
      }
    }

    // Nếu phần giải thích (explanation) có nhắc đến kiểu "Đáp án A" hoặc "Chọn A", cập nhật theo phương án mới
    let updatedExplanation = q.explanation;
    if (updatedExplanation && origKey !== targetKey) {
      updatedExplanation = updatedExplanation.replace(
        new RegExp(
          `\\b(Đáp\\s*án(?:\\s*đúng)?(?:\\s*là)?\\s*:?\\s*|Chọn\\s+(?:phương\\s*án\\s+|đáp\\s*án\\s+)?|Phương\\s*án\\s+)${origKey}\\b`,
          'gi'
        ),
        `$1${targetKey}`
      );
    }

    return {
      ...q,
      optionA: newOptions.A,
      optionB: newOptions.B,
      optionC: newOptions.C,
      optionD: newOptions.D,
      correctAnswer: targetKey,
      ...(updatedExplanation !== undefined ? { explanation: updatedExplanation } : {}),
    };
  });
}

/**
 * Đệ quy chuẩn hóa tiếng Việt cho tất cả chuỗi văn bản trong đối tượng đề thi
 * và tự động phân bổ ngẫu nhiên đều các đáp án trắc nghiệm A, B, C, D.
 */
export function sanitizeExamObject<T>(obj: T): T {
  if (obj === null || obj === undefined) return obj;

  if (typeof obj === 'string') {
    return fixVietnameseText(obj) as unknown as T;
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => sanitizeExamObject(item)) as unknown as T;
  }

  if (typeof obj === 'object') {
    const res: any = {};
    for (const key of Object.keys(obj)) {
      const val = (obj as any)[key];
      if ((key === 'imageSvg' || key === 'answerImageSvg') && typeof val === 'string') {
        res[key] = sanitizeAndFixSvg(val);
      } else if (key === 'multipleChoiceQuestions' && Array.isArray(val)) {
        const sanitizedList = val.map((item) => sanitizeExamObject(item));
        res[key] = randomizeAndBalanceMCOptions(sanitizedList);
      } else if (key === 'part1' && val && typeof val === 'object' && Array.isArray(val.questions)) {
        const sanitizedPart1: any = sanitizeExamObject(val);
        sanitizedPart1.questions = randomizeAndBalanceMCOptions(sanitizedPart1.questions);
        res[key] = sanitizedPart1;
      } else {
        res[key] = sanitizeExamObject(val);
      }
    }
    return res;
  }

  return obj;
}

/**
 * Kiểm tra câu hỏi có chứa hoặc cần gắn hình ảnh / đồ thị hay không
 */
export function isQuestionWithDiagram(
  q: {
    hasImage?: boolean;
    imageSvg?: string;
    imageUrl?: string;
    imageDescription?: string;
    questionText?: string;
    contextText?: string;
    items?: Array<{ label?: string; text?: string }>;
  },
  subject = ''
): boolean {
  if (!!q.imageUrl && q.imageUrl.trim().length > 5) {
    return true;
  }
  if (!!q.imageSvg && q.imageSvg.trim().length > 25 && q.imageSvg.includes('<svg')) {
    return true;
  }

  // Đối với các môn xã hội (Ngữ văn, Tiếng Anh, Ngoại ngữ, GDCD), không tự động bật hình nếu không có SVG/URL rõ ràng
  const subLower = (subject || '').toLowerCase();
  const isNonVisualSubject =
    subLower.includes('ngữ văn') ||
    subLower.includes('văn') ||
    subLower.includes('tiếng anh') ||
    subLower.includes('ngoại ngữ') ||
    subLower.includes('công dân') ||
    subLower.includes('gdcd');

  if (isNonVisualSubject) {
    return false;
  }

  if (q.hasImage === true) {
    return true;
  }

  const itemsText = Array.isArray(q.items) ? q.items.map((i) => i.text || '').join(' ') : '';
  const text = `${q.questionText || ''} ${q.contextText || ''} ${q.imageDescription || ''} ${itemsText}`.toLowerCase();

  // Loại bỏ các trường hợp "hình ảnh" trong văn học hoặc ẩn dụ
  const cleanForCheck = text.replace(
    /hình\s*(?:ảnh\s*(?:thơ|so\s*sánh|người|quê\s*hương|nhân\s*vật|cuộc\s*sống|thi\s*liêng|trong\s*bài)|tượng|thức|dáng|thành)/gi,
    ''
  );

  // Chỉ tự động bật hình khi câu hỏi có tham chiếu RÕ RÀNG đến hình vẽ/đồ thị/sơ đồ đi kèm
  const hasExplicitVisualReference =
    /(?:như\s*hình\b|hình\s*(?:vẽ\s*)?(?:bên|dưới|sau|trên|minh\s*họa|\d+\b)|quan\s*sát\s*(?:hình|đồ\s*thị|sơ\s*đồ|biểu\s*đồ|mẫu)|dựa\s*vào\s*(?:hình|đồ\s*thị|sơ\s*đồ|biểu\s*đồ|bảng\s*biến\s*thiên)|cho\s*(?:hình\s*vẽ|đồ\s*thị|sơ\s*đồ|mạch\s*điện|bảng\s*biến\s*thiên|bảng\s*xét\s*dấu)\s*(?:như|bên|sau|dưới)|(?:đồ\s*thị|sơ\s*đồ|biểu\s*đồ|bảng\s*biến\s*thiên|bảng\s*xét\s*dấu|mô\s*hình)\s*(?:bên|dưới|sau|trên|như\s*hình))/i.test(
      cleanForCheck
    );

  return hasExplicitVisualReference;
}

/**
 * Kiểm tra xem phần Đáp án / Hướng dẫn giải chi tiết của câu hỏi tự luận có cần hiển thị hình vẽ (như hình chiếu, sơ đồ mạch điện, đồ thị, tia sáng, biểu diễn lực...) hay không
 */
export function isAnswerWithDiagram(
  q: {
    questionText?: string;
    detailedSolution?: string;
    answerImageSvg?: string;
    answerImageUrl?: string;
    answerImageDescription?: string;
    imageSvg?: string;
    guideSteps?: Array<{ stepText?: string; answerImageSvg?: string }>;
  },
  subject = ''
): boolean {
  if (!!q.answerImageUrl && q.answerImageUrl.trim().length > 5) {
    return true;
  }
  if (!!q.answerImageSvg && q.answerImageSvg.trim().length > 25 && q.answerImageSvg.includes('<svg')) {
    return true;
  }
  if (Array.isArray(q.guideSteps) && q.guideSteps.some((s) => !!s.answerImageSvg && s.answerImageSvg.includes('<svg'))) {
    return true;
  }

  const subLower = (subject || '').toLowerCase();
  const isNonVisualSubject =
    subLower.includes('ngữ văn') ||
    subLower.includes('văn') ||
    subLower.includes('tiếng anh') ||
    subLower.includes('ngoại ngữ') ||
    subLower.includes('công dân') ||
    subLower.includes('gdcd');

  if (isNonVisualSubject) {
    return false;
  }

  const stepsText = Array.isArray(q.guideSteps) ? q.guideSteps.map((s) => s.stepText || '').join(' ') : '';
  const combined = `${q.questionText || ''} ${q.detailedSolution || ''} ${q.answerImageDescription || ''} ${stepsText}`.toLowerCase();

  return (
    /(?:vẽ\s*(?:các\s*|3\s*|ba\s*)?hình\s*chiếu|hình\s*chiếu\s*(?:đứng|bằng|cạnh|vuông\s*góc)|vẽ\s*(?:lại\s*)?sơ\s*đồ|hoàn\s*thành\s*sơ\s*đồ|vẽ\s*(?:lại\s*)?mạch\s*điện|mắc\s*mạch\s*điện|thiết\s*kế\s*mạch\s*điện|sơ\s*đồ\s*nguyên\s*lí|vẽ\s*đồ\s*thị|vẽ\s*parabol|vẽ\s*đường\s*thẳng\s*\(d\)|vẽ\s*\(p\)|vẽ\s*biểu\s*đồ|lập\s*biểu\s*đồ|vẽ\s*ảnh|dựng\s*ảnh|xác\s*định\s*vị\s*trí\s*ảnh|vẽ\s*(?:tiếp\s*)?tia\s*(?:sáng|tới|ló|phản\s*xạ|khúc\s*xạ)|vẽ\s*đường\s*truyền|biểu\s*diễn\s*(?:các\s*|vectơ\s*)?lực|vẽ\s*(?:các\s*)?(?:vectơ\s*)?lực|phân\s*tích\s*lực|vẽ\s*mô\s*hình\s*(?:vỏ\s*)?nguyên\s*tử|sơ\s*đồ\s*cấu\s*tạo\s*nguyên\s*tử|vẽ\s*hình(?:\s*(?:chóp|lăng\s*trụ|tam\s*giác|tròn|bình\s*hành|thoi|thang|vuông|chữ\s*nhật|minh\s*họa))?|dựng\s*hình|vẽ\s*đường\s*cao|vẽ\s*tiếp\s*tuyến|biểu\s*diễn\s*(?:trên\s*trục\s*số|trên\s*hệ\s*trục|miền\s*nghiệm)|lập\s*bảng\s*biến\s*thiên|vẽ\s*bảng\s*biến\s*thiên|lập\s*bảng\s*xét\s*dấu)/i.test(
      combined
    )
  );
}

/**
 * Tự động tạo mã SVG đồ thị / sơ đồ / hình vẽ chuẩn mẫu PHÙ HỢP CHÍNH XÁC VỚI MÔN HỌC VÀ KHỐI LỚP
 * TUYỆT ĐỐI KHÔNG LẪN LỘN GIỮA CÁC MÔN HỌC (Sinh học không ra đồ thị Toán, Hóa học không ra mạch điện...)
 */
export function generateSvgForQuestion(
  questionText = '',
  topic = '',
  subject = '',
  grade: string | number = ''
): string {
  const combined = `${questionText} ${topic} ${subject}`.toLowerCase();
  const subLower = (subject || '').toLowerCase();
  const gradeStr = String(grade || '').trim();

  // 0.1. BẢN VẼ KĨ THUẬT - HÌNH CHIẾU VUÔNG GÓC (Chỉ kích hoạt cho đúng môn Công nghệ / Mĩ thuật hoặc câu hỏi nhắc rõ hình chiếu đứng/bằng/cạnh)
  const isTechOrArtSubject = subLower.includes('công nghệ') || subLower.includes('mĩ thuật') || subLower.includes('kĩ thuật') || subLower.includes('kỹ thuật');
  if (
    combined.includes('hình chiếu đứng') ||
    combined.includes('hình chiếu bằng') ||
    combined.includes('hình chiếu cạnh') ||
    combined.includes('chiếu đứng') ||
    combined.includes('chiếu bằng') ||
    combined.includes('chiếu cạnh') ||
    combined.includes('bản vẽ kĩ thuật') ||
    combined.includes('bản vẽ kỹ thuật') ||
    combined.includes('vật thể giá chữ l') ||
    combined.includes('khối chữ l') ||
    (isTechOrArtSubject && combined.includes('hình chiếu'))
  ) {
    return `<svg width="450" height="280" viewBox="0 0 450 280" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <defs>
    <marker id="dim-arr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
      <path d="M 0 2 L 8 5 L 0 8 z" fill="#2563eb"/>
    </marker>
  </defs>
  <style>
    text { font-family: 'Times New Roman', 'Tinos', serif; fill: #0f172a; }
    .visible { stroke: #0f172a; stroke-width: 2.2; fill: #f8fafc; stroke-linejoin: round; }
    .edge { stroke: #0f172a; stroke-width: 2; fill: none; }
    .hidden-line { stroke: #475569; stroke-width: 1.5; stroke-dasharray: 5,4; fill: none; }
    .center-line { stroke: #dc2626; stroke-width: 1.2; stroke-dasharray: 12,3,2,3; fill: none; }
    .proj-line { stroke: #94a3b8; stroke-width: 1; stroke-dasharray: 3,3; fill: none; }
    .dim-line { stroke: #2563eb; stroke-width: 1.2; fill: none; }
  </style>

  <rect x="10" y="8" width="430" height="264" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="225" y="27" font-size="13" font-weight="bold" fill="#1e293b" text-anchor="middle">BẢN VẼ CÁC HÌNH CHIẾU VUÔNG GÓC (ĐỨNG - BẰNG - CẠNH)</text>

  <!-- 1. HÌNH CHIẾU ĐỨNG (Góc trên bên trái: x=60..170, y=50..135) - Khối chữ L có rãnh -->
  <polygon points="60,50 100,50 100,100 170,100 170,135 60,135" class="visible"/>
  <!-- Nét đứt lỗ/rãnh trên hình chiếu đứng -->
  <line x1="125" y1="100" x2="125" y2="135" class="hidden-line"/>
  <line x1="145" y1="100" x2="145" y2="135" class="hidden-line"/>
  <line x1="135" y1="94" x2="135" y2="141" class="center-line"/>
  <text x="115" y="152" font-size="11" font-weight="bold" fill="#1e3a8a" text-anchor="middle">Hình chiếu đứng</text>

  <!-- Kích thước Hình chiếu đứng -->
  <line x1="60" y1="50" x2="40" y2="50" class="proj-line"/>
  <line x1="60" y1="135" x2="40" y2="135" class="proj-line"/>
  <line x1="45" y1="53" x2="45" y2="132" class="dim-line" marker-start="url(#dim-arr)" marker-end="url(#dim-arr)"/>
  <text x="38" y="96" font-size="11" font-weight="bold" fill="#2563eb" text-anchor="end">50</text>

  <line x1="60" y1="38" x2="100" y2="38" class="dim-line" marker-start="url(#dim-arr)" marker-end="url(#dim-arr)"/>
  <text x="80" y="35" font-size="10" font-weight="bold" fill="#2563eb" text-anchor="middle">25</text>

  <!-- 2. HÌNH CHIẾU BẰNG (Góc dưới bên trái, thẳng hàng dọc với HC Đứng: x=60..170, y=175..240) -->
  <rect x="60" y="175" width="110" height="65" class="visible"/>
  <!-- Cạnh thấy bậc chữ L nhìn từ trên xuống -->
  <line x1="100" y1="175" x2="100" y2="240" class="edge"/>
  <!-- Lỗ tròn/rãnh nhìn từ trên xuống -->
  <circle cx="135" cy="207.5" r="10" fill="#ffffff" stroke="#0f172a" stroke-width="1.8"/>
  <line x1="120" y1="207.5" x2="150" y2="207.5" class="center-line"/>
  <line x1="135" y1="192.5" x2="135" y2="222.5" class="center-line"/>
  <text x="115" y="257" font-size="11" font-weight="bold" fill="#1e3a8a" text-anchor="middle">Hình chiếu bằng</text>

  <!-- Kích thước chiều dài 70 trên HC Bằng -->
  <line x1="60" y1="244" x2="170" y2="244" class="dim-line" marker-start="url(#dim-arr)" marker-end="url(#dim-arr)"/>
  <text x="115" y="268" font-size="10" font-weight="bold" fill="#2563eb" text-anchor="middle">(Chiều dài: 70, Rộng: 40, Cao: 50)</text>

  <!-- 3. HÌNH CHIẾU CẠNH (Góc trên bên phải, thẳng hàng ngang với HC Đứng: x=260..325, y=50..135) -->
  <rect x="260" y="50" width="65" height="85" class="visible"/>
  <!-- Cạnh thấy của bậc ngang ở y=100 -->
  <line x1="260" y1="100" x2="325" y2="100" class="edge"/>
  <!-- Nét đứt của lỗ tròn trên HC Cạnh -->
  <line x1="282.5" y1="100" x2="282.5" y2="135" class="hidden-line"/>
  <line x1="302.5" y1="100" x2="302.5" y2="135" class="hidden-line"/>
  <line x1="292.5" y1="94" x2="292.5" y2="141" class="center-line"/>
  <text x="292.5" y="152" font-size="11" font-weight="bold" fill="#1e3a8a" text-anchor="middle">Hình chiếu cạnh</text>

  <!-- Kích thước chiều rộng 40 trên HC Cạnh -->
  <line x1="260" y1="38" x2="325" y2="38" class="dim-line" marker-start="url(#dim-arr)" marker-end="url(#dim-arr)"/>
  <text x="292.5" y="35" font-size="10" font-weight="bold" fill="#2563eb" text-anchor="middle">40</text>

  <!-- Đường gióng liên hệ giữa 3 hình chiếu -->
  <line x1="60" y1="135" x2="60" y2="175" class="proj-line"/>
  <line x1="100" y1="135" x2="100" y2="175" class="proj-line"/>
  <line x1="170" y1="135" x2="170" y2="175" class="proj-line"/>
  <line x1="100" y1="50" x2="260" y2="50" class="proj-line"/>
  <line x1="170" y1="100" x2="260" y2="100" class="proj-line"/>
  <line x1="170" y1="135" x2="260" y2="135" class="proj-line"/>

  <!-- Đường phân giác 45 độ gióng từ HC Bằng sang HC Cạnh -->
  <line x1="215" y1="155" x2="340" y2="260" stroke="#94a3b8" stroke-width="1" stroke-dasharray="4,2"/>
  <line x1="170" y1="175" x2="260" y2="175" class="proj-line"/>
  <line x1="260" y1="135" x2="260" y2="175" class="proj-line"/>
  <line x1="170" y1="240" x2="325" y2="240" class="proj-line"/>
  <line x1="325" y1="135" x2="325" y2="240" class="proj-line"/>

  <!-- Chú thích quy ước nét vẽ bên phải dưới -->
  <rect x="342" y="55" width="90" height="90" rx="4" fill="#f8fafc" stroke="#cbd5e1"/>
  <text x="387" y="72" font-size="10" font-weight="bold" text-anchor="middle">Chú giải nét vẽ:</text>
  <line x1="350" y1="86" x2="375" y2="86" class="edge"/>
  <text x="380" y="89" font-size="9">Nét liền đậm</text>
  <line x1="350" y1="106" x2="375" y2="106" class="hidden-line"/>
  <text x="380" y="109" font-size="9">Nét đứt (khuất)</text>
  <line x1="350" y1="126" x2="375" y2="126" class="center-line"/>
  <text x="380" y="129" font-size="9">Đường tâm</text>
</svg>`;
  }

  // 0.2. BIỂU DIỄN LỰC / VECTƠ LỰC (KHTN 6, Vật lí 8, 10) - phân tích đúng tên lực, độ lớn & tỉ xích thực tế
  if (
    combined.includes('biểu diễn lực') ||
    combined.includes('vectơ lực') ||
    combined.includes('tỉ xích') ||
    (combined.includes('trọng lực') && (combined.includes('vẽ') || combined.includes('biểu diễn'))) ||
    combined.includes('vẽ lực')
  ) {
    const scaleMatch = questionText.match(/tỉ\s*xích[^.\n]{0,40}?(\d+(?:[.,]\d+)?)\s*N\b/i);
    const weightMatch = questionText.match(/(?:trọng\s*(?:lực|lượng)|P)\s*(?:là|bằng|=|có\s*độ\s*lớn)?\s*(\d+(?:[.,]\d+)?)\s*N\b/i);
    const pullMatch = questionText.match(/(?:lực\s*(?:kéo|đẩy|căng|tác\s*dụng)|F(?:_?\w+)?)\s*(?:là|bằng|=|có\s*độ\s*lớn)?\s*(\d+(?:[.,]\d+)?)\s*N\b/i);
    const pVal = weightMatch ? parseFloat(weightMatch[1].replace(',', '.')) : 0;
    const fVal = pullMatch ? parseFloat(pullMatch[1].replace(',', '.')) : 0;
    const scaleVal = scaleMatch
      ? parseFloat(scaleMatch[1].replace(',', '.'))
      : pVal > 0 && pVal % 10 === 0
      ? Math.max(5, Math.round(pVal / 3 / 5) * 5 || 10)
      : fVal > 0 && fVal % 5 === 0
      ? Math.max(5, Math.round(fVal / 3 / 5) * 5 || 10)
      : 10;

    const showPull = fVal > 0 || /kéo|đẩy|nằm\s*ngang|lực\s*f/i.test(questionText);
    const showWeight = pVal > 0 || !showPull || /trọng\s*lực|trọng\s*lượng|hướng\s*xuống|\bP\b/i.test(questionText);
    const pullLeft = /sang\s*trái|từ\s*phải\s*sang\s*trái/i.test(questionText);
    const fTicks = showPull ? Math.min(4, Math.max(1, Math.round((fVal || scaleVal * 2) / scaleVal))) : 0;
    const pTicks = showWeight ? Math.min(4, Math.max(1, Math.round((pVal || scaleVal * 2) / scaleVal))) : 0;
    const segPx = 28;

    const renderForceLine = (x1: number, y1: number, dx: number, dy: number, ticks: number, color: string, marker: string) => {
      const x2 = x1 + dx * ticks * segPx;
      const y2 = y1 + dy * ticks * segPx;
      let tickMarks = '';
      for (let i = 1; i < ticks; i++) {
        const mx = x1 + dx * i * segPx;
        const my = y1 + dy * i * segPx;
        if (dx !== 0) {
          tickMarks += `<line x1="${mx}" y1="${my - 4}" x2="${mx}" y2="${my + 4}" stroke="${color}" stroke-width="1.6"/>`;
        } else {
          tickMarks += `<line x1="${mx - 4}" y1="${my}" x2="${mx + 4}" y2="${my}" stroke="${color}" stroke-width="1.6"/>`;
        }
      }
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="2.5" marker-end="url(#${marker})"/>${tickMarks}`;
    };

    const fLabel = fVal > 0 ? `F = ${fVal} N` : 'F';
    const pLabel = pVal > 0 ? `P = ${pVal} N` : 'P';
    const fEndX = 190 + (pullLeft ? -1 : 1) * fTicks * segPx;
    const pEndY = 105 + pTicks * segPx;

    return `<svg width="420" height="240" viewBox="0 0 420 240" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <defs>
    <marker id="force-red" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="#dc2626"/>
    </marker>
    <marker id="force-blue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="#2563eb"/>
    </marker>
  </defs>
  <rect x="12" y="10" width="396" height="220" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="210" y="32" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" fill="#0f172a" text-anchor="middle">BIỂU DIỄN CÁC LỰC TÁC DỤNG LÊN VẬT</text>
  <line x1="45" y1="135" x2="365" y2="135" stroke="#334155" stroke-width="2.4"/>
  <line x1="70" y1="135" x2="60" y2="147" stroke="#64748b" stroke-width="1.2"/>
  <line x1="115" y1="135" x2="105" y2="147" stroke="#64748b" stroke-width="1.2"/>
  <line x1="255" y1="135" x2="245" y2="147" stroke="#64748b" stroke-width="1.2"/>
  <line x1="305" y1="135" x2="295" y2="147" stroke="#64748b" stroke-width="1.2"/>
  <rect x="150" y="75" width="80" height="60" rx="4" fill="#e2e8f0" stroke="#1e293b" stroke-width="2"/>
  <circle cx="190" cy="105" r="3.5" fill="#0f172a"/>
  <text x="176" y="101" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" fill="#0f172a">G</text>
  ${showPull ? renderForceLine(190, 105, pullLeft ? -1 : 1, 0, fTicks, '#2563eb', 'force-blue') : ''}
  ${showPull ? `<text x="${pullLeft ? fEndX - 6 : fEndX + 8}" y="101" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" fill="#2563eb" text-anchor="${pullLeft ? 'end' : 'start'}">${fLabel}</text>` : ''}
  ${showWeight ? renderForceLine(190, 105, 0, 1, pTicks, '#dc2626', 'force-red') : ''}
  ${showWeight ? `<text x="200" y="${Math.min(222, pEndY + 4)}" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" fill="#dc2626">${pLabel}</text>` : ''}
  <rect x="285" y="160" width="110" height="54" rx="4" fill="#f8fafc" stroke="#cbd5e1"/>
  <text x="340" y="177" font-family="Times New Roman, Tinos, serif" font-size="11" font-weight="bold" text-anchor="middle" fill="#0f172a">Tỉ xích:</text>
  <line x1="296" y1="196" x2="${296 + segPx}" y2="196" stroke="#0f172a" stroke-width="2"/>
  <line x1="296" y1="191" x2="296" y2="201" stroke="#0f172a" stroke-width="1.5"/>
  <line x1="${296 + segPx}" y1="191" x2="${296 + segPx}" y2="201" stroke="#0f172a" stroke-width="1.5"/>
  <text x="${296 + segPx + 8}" y="200" font-family="Times New Roman, Tinos, serif" font-size="11" font-weight="bold" fill="#0f172a">${scaleVal} N</text>
</svg>`;
  }

  // 0.3. PHẢN XẠ ÁNH SÁNG QUA GƯƠNG PHẲNG (KHTN 7) - tính đúng góc tới i & góc phản xạ i' từ đề bài
  if (
    combined.includes('gương phẳng') ||
    combined.includes('tia phản xạ') ||
    combined.includes('định luật phản xạ') ||
    combined.includes('góc phản xạ')
  ) {
    let incAngle = 45;
    const gHopMatch = questionText.match(/hợp\s*với\s*(?:mặt\s*)?gương[^0-9]{0,20}(\d{1,2})\s*(?:°|độ|deg)/i);
    const gToiMatch = questionText.match(/(?:góc\s*tới|góc\s*phản\s*xạ|góc\s*SIN|góc\s*NIR)[^0-9]{0,18}(\d{1,2})\s*(?:°|độ|deg)/i);
    const anyAngleMatch = questionText.match(/(\d{1,2})\s*(?:°|độ)/i);
    if (gHopMatch) {
      const a = parseInt(gHopMatch[1], 10);
      if (a > 0 && a < 90) incAngle = 90 - a;
    } else if (gToiMatch) {
      const a = parseInt(gToiMatch[1], 10);
      if (a > 0 && a < 90) incAngle = a;
    } else if (anyAngleMatch) {
      const a = parseInt(anyAngleMatch[1], 10);
      if (a > 0 && a < 90) incAngle = a;
    }
    const rad = (incAngle * Math.PI) / 180;
    const rayLen = 118;
    const dx = Math.round(Math.sin(rad) * rayLen);
    const dy = Math.round(Math.cos(rad) * rayLen);
    const sx = 210 - dx;
    const sy = 175 - dy;
    const rx = 210 + dx;
    const ry = 175 - dy;
    const arcR = 36;
    const ax1 = (210 - Math.sin(rad) * arcR).toFixed(1);
    const ay1 = (175 - Math.cos(rad) * arcR).toFixed(1);
    const ax2 = (210 + Math.sin(rad) * arcR).toFixed(1);
    const ay2 = ay1;

    return `<svg width="420" height="235" viewBox="0 0 420 235" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <defs>
    <marker id="ray-arr" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="#dc2626"/>
    </marker>
  </defs>
  <rect x="12" y="10" width="396" height="215" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="210" y="32" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" fill="#0f172a" text-anchor="middle">PHẢN XẠ ÁNH SÁNG QUA GƯƠNG PHẲNG (i = i' = ${incAngle}°)</text>
  <line x1="65" y1="175" x2="355" y2="175" stroke="#0f172a" stroke-width="2.5"/>
  <line x1="85" y1="175" x2="77" y2="185" stroke="#64748b" stroke-width="1.2"/>
  <line x1="125" y1="175" x2="117" y2="185" stroke="#64748b" stroke-width="1.2"/>
  <line x1="165" y1="175" x2="157" y2="185" stroke="#64748b" stroke-width="1.2"/>
  <line x1="210" y1="175" x2="202" y2="185" stroke="#64748b" stroke-width="1.2"/>
  <line x1="255" y1="175" x2="247" y2="185" stroke="#64748b" stroke-width="1.2"/>
  <line x1="295" y1="175" x2="287" y2="185" stroke="#64748b" stroke-width="1.2"/>
  <line x1="335" y1="175" x2="327" y2="185" stroke="#64748b" stroke-width="1.2"/>
  <text x="364" y="179" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" fill="#0f172a">G</text>
  <line x1="210" y1="175" x2="210" y2="52" stroke="#475569" stroke-width="1.5" stroke-dasharray="5,4"/>
  <text x="210" y="47" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" text-anchor="middle" fill="#0f172a">N</text>
  <text x="210" y="198" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" text-anchor="middle" fill="#0f172a">I</text>
  <line x1="${sx}" y1="${sy}" x2="210" y2="175" stroke="#dc2626" stroke-width="2.2" marker-mid="url(#ray-arr)"/>
  <line x1="210" y1="175" x2="${rx}" y2="${ry}" stroke="#dc2626" stroke-width="2.2" marker-end="url(#ray-arr)"/>
  <text x="${sx - 10}" y="${sy - 3}" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" fill="#dc2626">S</text>
  <text x="${rx + 8}" y="${ry - 3}" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" fill="#dc2626">R</text>
  <path d="M ${ax1} ${ay1} A ${arcR} ${arcR} 0 0 1 210 139" fill="none" stroke="#2563eb" stroke-width="1.6"/>
  <path d="M 210 139 A ${arcR} ${arcR} 0 0 1 ${ax2} ${ay2}" fill="none" stroke="#16a34a" stroke-width="1.6"/>
  <text x="184" y="132" font-family="Times New Roman, Tinos, serif" font-size="11" font-weight="bold" fill="#2563eb" text-anchor="end">${incAngle}°</text>
  <text x="236" y="132" font-family="Times New Roman, Tinos, serif" font-size="11" font-weight="bold" fill="#16a34a" text-anchor="start">${incAngle}°</text>
</svg>`;
  }

  // 0. Phân loại phân môn môn học
  const isBio =
    subLower.includes('sinh') ||
    subLower.includes('sinh học') ||
    combined.includes('quang hợp') ||
    combined.includes('tế bào') ||
    combined.includes('hô hấp tế bào') ||
    combined.includes('di truyền') ||
    combined.includes('lục lạp') ||
    combined.includes('trao đổi chất') ||
    combined.includes('chuỗi thức ăn');

  const isChem =
    subLower.includes('hóa') ||
    subLower.includes('hoá') ||
    combined.includes('nguyên tử') ||
    combined.includes('nguyên tố') ||
    combined.includes('bảng tuần hoàn') ||
    combined.includes('phân tử') ||
    combined.includes('phản ứng hóa học') ||
    combined.includes('oxit') ||
    combined.includes('axit') ||
    combined.includes('bazo');

  const isPhys =
    subLower.includes('vật lí') ||
    subLower.includes('vật lý') ||
    subLower.includes('lí') ||
    combined.includes('mạch điện') ||
    combined.includes('quãng đường') ||
    combined.includes('tốc độ') ||
    combined.includes('thấu kính') ||
    combined.includes('điện trở') ||
    combined.includes('quang học');

  const isGeo =
    subLower.includes('địa') ||
    subLower.includes('địa lí') ||
    subLower.includes('địa lý') ||
    combined.includes('biểu đồ cột') ||
    combined.includes('biểu đồ tròn') ||
    combined.includes('cơ cấu kinh tế') ||
    combined.includes('dân số') ||
    combined.includes('khí hậu');

  const isHistory =
    subLower.includes('sử') ||
    subLower.includes('lịch sử') ||
    combined.includes('trục thời gian') ||
    combined.includes('niên biểu');

  const isMath =
    subLower.includes('toán') ||
    subLower.includes('đại số') ||
    subLower.includes('hình học') ||
    subLower.includes('giải tích');

  const isLiteratureOrLang =
    subLower.includes('văn') ||
    subLower.includes('tiếng anh') ||
    subLower.includes('ngoại ngữ') ||
    subLower.includes('công dân') ||
    subLower.includes('gdcd');

  // Nếu là môn không yêu cầu hình vẽ kỹ thuật (Ngữ văn, Tiếng Anh, GDCD), TUYỆT ĐỐI không sinh đồ thị
  if (isLiteratureOrLang && !isMath && !isPhys && !isBio && !isChem && !isGeo && !isHistory) {
    return '';
  }

  // ==========================================
  // 1. MÔN SINH HỌC & KHTN (PHẦN SINH HỌC)
  // ==========================================
  if (isBio) {
    // 1.1. QUÁ TRÌNH QUANG HỢP Ở THỰC VẬT (KHTN 7, Sinh học 11)
    if (
      combined.includes('quang hợp') ||
      combined.includes('lục lạp') ||
      combined.includes('diệp lục') ||
      combined.includes('lá cây')
    ) {
      return `<svg width="430" height="260" viewBox="0 0 430 260" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <defs>
    <marker id="arr-green" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="#16a34a"/>
    </marker>
    <marker id="arr-orange" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="#ea580c"/>
    </marker>
    <marker id="arr-blue" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="#0284c7"/>
    </marker>
  </defs>
  <style>
    text { font-family: 'Times New Roman', 'Tinos', serif; fill: #0f172a; }
  </style>

  <!-- Khung tiêu đề sơ đồ -->
  <rect x="15" y="10" width="400" height="240" rx="8" fill="#f0fdf4" stroke="#86efac" stroke-width="1.5"/>
  <text x="215" y="32" font-size="14" font-weight="bold" fill="#166534" text-anchor="middle">SƠ ĐỒ QUÁ TRÌNH QUANG HỢP Ở THỰC VẬT</text>

  <!-- Mặt trời & Ánh sáng -->
  <circle cx="70" cy="75" r="22" fill="#fde047" stroke="#eab308" stroke-width="2"/>
  <text x="70" y="80" font-size="11" font-weight="bold" text-anchor="middle" fill="#854d0e">Mặt trời</text>
  <line x1="95" y1="85" x2="160" y2="120" stroke="#eab308" stroke-width="2.2" stroke-dasharray="4,3" marker-end="url(#arr-orange)"/>
  <text x="135" y="95" font-size="11" font-weight="bold" fill="#ea580c">Ánh sáng</text>

  <!-- Lá cây trung tâm (Lục lạp) -->
  <path d="M 160 140 C 160 90, 240 90, 270 140 C 270 190, 190 190, 160 140 Z" fill="#86efac" stroke="#16a34a" stroke-width="2.5"/>
  <text x="215" y="138" font-size="13" font-weight="bold" fill="#14532d" text-anchor="middle">Lá cây (Lục lạp)</text>
  <text x="215" y="154" font-size="11" fill="#166534" text-anchor="middle">Chất diệp lục</text>

  <!-- Chất tham gia bên trái: Nước và CO2 -->
  <rect x="30" y="130" width="90" height="30" rx="4" fill="#ffffff" stroke="#0284c7" stroke-width="1.5"/>
  <text x="75" y="150" font-size="12" font-weight="bold" fill="#0369a1" text-anchor="middle">Khí CO₂</text>
  <line x1="120" y1="145" x2="160" y2="145" stroke="#0284c7" stroke-width="2" marker-end="url(#arr-blue)"/>

  <rect x="30" y="185" width="90" height="30" rx="4" fill="#ffffff" stroke="#0284c7" stroke-width="1.5"/>
  <text x="75" y="205" font-size="12" font-weight="bold" fill="#0369a1" text-anchor="middle">Nước (H₂O)</text>
  <line x1="120" y1="195" x2="175" y2="165" stroke="#0284c7" stroke-width="2" marker-end="url(#arr-blue)"/>

  <!-- Sản phẩm tạo thành bên phải: Glucose và O2 -->
  <line x1="265" y1="135" x2="310" y2="115" stroke="#16a34a" stroke-width="2" marker-end="url(#arr-green)"/>
  <rect x="310" y="100" width="100" height="30" rx="4" fill="#ffffff" stroke="#16a34a" stroke-width="1.5"/>
  <text x="360" y="120" font-size="12" font-weight="bold" fill="#15803d" text-anchor="middle">Khí Oxygen (O₂)</text>

  <line x1="265" y1="155" x2="310" y2="175" stroke="#16a34a" stroke-width="2" marker-end="url(#arr-green)"/>
  <rect x="310" y="160" width="100" height="30" rx="4" fill="#ffffff" stroke="#16a34a" stroke-width="1.5"/>
  <text x="360" y="180" font-size="12" font-weight="bold" fill="#15803d" text-anchor="middle">Glucose (Hữu cơ)</text>

  <!-- Chú thích phương trình bên dưới -->
  <rect x="25" y="222" width="380" height="22" rx="3" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
  <text x="215" y="238" font-size="11" font-weight="bold" fill="#334155" text-anchor="middle">CO₂ + H₂O + Năng lượng ánh sáng ➔ Glucose + O₂</text>
</svg>`;
    }

    // 1.2. CẤU TẠO TẾ BÀO THỰC VẬT (chỉ khi đúng ngữ cảnh cấu tạo tế bào thực vật / bào quan, không áp cho tế bào động vật/vi khuẩn/ADN)
    if (
      (combined.includes('cấu tạo tế bào') || combined.includes('tế bào thực vật') || combined.includes('bào quan')) &&
      !combined.includes('động vật') &&
      !combined.includes('vi khuẩn') &&
      !combined.includes('nhân sơ') &&
      !combined.includes('adn') &&
      !combined.includes('dna')
    ) {
      return `<svg width="430" height="260" viewBox="0 0 430 260" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <style>
    text { font-family: 'Times New Roman', 'Tinos', serif; fill: #0f172a; font-size: 12px; }
    .pointer { stroke: #334155; stroke-width: 1.3; }
  </style>

  <rect x="15" y="10" width="400" height="240" rx="8" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>
  <text x="215" y="32" font-size="14" font-weight="bold" fill="#0f172a" text-anchor="middle">SƠ ĐỒ CẤU TẠO TẾ BÀO THỰC VẬT</text>

  <!-- Thành tế bào và Màng sinh chất -->
  <polygon points="120,55 270,55 310,135 270,215 120,215 80,135" fill="#ecfdf5" stroke="#10b981" stroke-width="4"/>
  <polygon points="124,62 266,62 302,135 266,208 124,208 88,135" fill="#f0fdf4" stroke="#059669" stroke-width="1.8"/>

  <!-- Không bào trung tâm lớn -->
  <path d="M 140 100 Q 180 80 230 110 Q 240 160 190 170 Q 140 160 140 100 Z" fill="#e0f2fe" stroke="#38bdf8" stroke-width="1.5"/>
  <text x="185" y="135" font-size="11" fill="#0284c7" text-anchor="middle" font-weight="bold">Không bào</text>

  <!-- Nhân tế bào -->
  <circle cx="245" cy="165" r="22" fill="#fed7aa" stroke="#f97316" stroke-width="2"/>
  <circle cx="245" cy="165" r="9" fill="#ea580c"/>
  <text x="245" y="169" font-size="10" fill="#ffffff" text-anchor="middle" font-weight="bold">Nhân</text>

  <!-- Lục lạp (Chấm xanh lá) -->
  <ellipse cx="120" cy="160" rx="14" ry="9" fill="#86efac" stroke="#16a34a" stroke-width="1.5"/>
  <ellipse cx="145" cy="75" rx="14" ry="9" fill="#86efac" stroke="#16a34a" stroke-width="1.5"/>

  <!-- Ti thể (Bào quan năng lượng) -->
  <ellipse cx="240" cy="85" rx="12" ry="7" fill="#fecaca" stroke="#dc2626" stroke-width="1.5"/>

  <!-- Đường chỉ dẫn chú thích -->
  <!-- 1. Thành tế bào -->
  <line x1="75" y1="80" x2="105" y2="70" class="pointer"/>
  <text x="70" y="85" text-anchor="end" font-weight="bold">1. Thành tế bào</text>

  <!-- 2. Màng sinh chất -->
  <line x1="75" y1="110" x2="95" y2="105" class="pointer"/>
  <text x="70" y="115" text-anchor="end" font-weight="bold">2. Màng sinh chất</text>

  <!-- 3. Lục lạp -->
  <line x1="75" y1="165" x2="110" y2="160" class="pointer"/>
  <text x="70" y="170" text-anchor="end" font-weight="bold" fill="#15803d">3. Lục lạp</text>

  <!-- 4. Ti thể -->
  <line x1="315" y1="80" x2="252" y2="85" class="pointer"/>
  <text x="320" y="85" font-weight="bold" fill="#b91c1c">4. Ti thể</text>

  <!-- 5. Nhân tế bào -->
  <line x1="315" y1="165" x2="267" y2="165" class="pointer"/>
  <text x="320" y="170" font-weight="bold" fill="#c2410c">5. Nhân tế bào</text>

  <!-- 6. Tế bào chất -->
  <line x1="315" y1="125" x2="265" y2="125" class="pointer"/>
  <text x="320" y="130" font-weight="bold">6. Tế bào chất</text>
</svg>`;
    }

    // 1.3. HÔ HẤP TẾ BÀO HOẶC CHUỖI THỨC ĂN (chỉ khi nhắc đúng chuỗi/lưới thức ăn)
    if (
      combined.includes('chuỗi thức ăn') ||
      combined.includes('lưới thức ăn') ||
      combined.includes('bậc dinh dưỡng') ||
      combined.includes('sinh vật sản xuất')
    ) {
      return `<svg width="430" height="240" viewBox="0 0 430 240" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <defs>
    <marker id="arr-chain" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="#16a34a"/>
    </marker>
  </defs>
  <style>
    text { font-family: 'Times New Roman', 'Tinos', serif; fill: #0f172a; }
  </style>
  <rect x="15" y="10" width="400" height="220" rx="8" fill="#f0fdf4" stroke="#86efac" stroke-width="1.5"/>
  <text x="215" y="32" font-size="14" font-weight="bold" fill="#166534" text-anchor="middle">SƠ ĐỒ CHUỖI THỨC ĂN TRONG HỆ SINH THÁI</text>

  <!-- 1. Sinh vật sản xuất -->
  <rect x="30" y="75" width="80" height="65" rx="6" fill="#dcfce7" stroke="#22c55e" stroke-width="1.8"/>
  <text x="70" y="100" font-size="12" font-weight="bold" fill="#15803d" text-anchor="middle">Cây cỏ</text>
  <text x="70" y="125" font-size="10" fill="#166534" text-anchor="middle">(SV sản xuất)</text>

  <line x1="115" y1="105" x2="135" y2="105" stroke="#16a34a" stroke-width="2.5" marker-end="url(#arr-chain)"/>

  <!-- 2. SV Tiêu thụ bậc 1 -->
  <rect x="140" y="75" width="80" height="65" rx="6" fill="#fef9c3" stroke="#eab308" stroke-width="1.8"/>
  <text x="180" y="100" font-size="12" font-weight="bold" fill="#854d0e" text-anchor="middle">Châu chấu</text>
  <text x="180" y="125" font-size="10" fill="#a16207" text-anchor="middle">(SV tiêu thụ 1)</text>

  <line x1="225" y1="105" x2="245" y2="105" stroke="#16a34a" stroke-width="2.5" marker-end="url(#arr-chain)"/>

  <!-- 3. SV Tiêu thụ bậc 2 -->
  <rect x="250" y="75" width="75" height="65" rx="6" fill="#fed7aa" stroke="#f97316" stroke-width="1.8"/>
  <text x="287" y="100" font-size="12" font-weight="bold" fill="#9a3412" text-anchor="middle">Ếch đồng</text>
  <text x="287" y="125" font-size="10" fill="#c2410c" text-anchor="middle">(SV tiêu thụ 2)</text>

  <line x1="330" y1="105" x2="345" y2="105" stroke="#16a34a" stroke-width="2.5" marker-end="url(#arr-chain)"/>

  <!-- 4. SV Tiêu thụ bậc 3 -->
  <rect x="350" y="75" width="55" height="65" rx="6" fill="#fee2e2" stroke="#ef4444" stroke-width="1.8"/>
  <text x="377" y="100" font-size="12" font-weight="bold" fill="#991b1b" text-anchor="middle">Rắn</text>
  <text x="377" y="125" font-size="10" fill="#b91c1c" text-anchor="middle">(Bậc 3)</text>

  <!-- Mũi tên năng lượng -->
  <rect x="30" y="165" width="375" height="45" rx="4" fill="#ffffff" stroke="#cbd5e1"/>
  <text x="217" y="185" font-size="11" font-weight="bold" fill="#0f172a" text-anchor="middle">Quy luật dòng năng lượng: Giảm dần qua các bậc dinh dưỡng</text>
  <text x="217" y="200" font-size="10" fill="#64748b" text-anchor="middle">Khoảng 90% năng lượng bị thất thoát qua nhiệt và hô hấp</text>
</svg>`;
    }
    return '';
  }

  // ==========================================
  // 2. MÔN HÓA HỌC & KHTN (PHẦN HÓA HỌC) - PHÂN TÍCH ĐÚNG NGUYÊN TỐ TRONG CÂU HỎI
  // ==========================================
  if (isChem) {
    const ELEMENTS_1_20 = [
      { z: 1, sym: 'H', name: 'Hydrogen', mass: '1,008', n: 0, aliases: ['hydrogen', 'hiđro', 'hidro'] },
      { z: 2, sym: 'He', name: 'Helium', mass: '4,003', n: 2, aliases: ['helium', 'heli'] },
      { z: 3, sym: 'Li', name: 'Lithium', mass: '6,941', n: 4, aliases: ['lithium', 'liti'] },
      { z: 4, sym: 'Be', name: 'Beryllium', mass: '9,012', n: 5, aliases: ['beryllium', 'beri'] },
      { z: 5, sym: 'B', name: 'Boron', mass: '10,81', n: 6, aliases: ['boron', 'bo'] },
      { z: 6, sym: 'C', name: 'Carbon', mass: '12,01', n: 6, aliases: ['carbon', 'cacbon'] },
      { z: 7, sym: 'N', name: 'Nitrogen', mass: '14,01', n: 7, aliases: ['nitrogen', 'nitơ', 'nito'] },
      { z: 8, sym: 'O', name: 'Oxygen', mass: '16,00', n: 8, aliases: ['oxygen', 'oxi'] },
      { z: 9, sym: 'F', name: 'Fluorine', mass: '19,00', n: 10, aliases: ['fluorine', 'flo'] },
      { z: 10, sym: 'Ne', name: 'Neon', mass: '20,18', n: 10, aliases: ['neon'] },
      { z: 11, sym: 'Na', name: 'Sodium', mass: '22,99', n: 12, aliases: ['sodium', 'natri'] },
      { z: 12, sym: 'Mg', name: 'Magnesium', mass: '24,31', n: 12, aliases: ['magnesium', 'magie'] },
      { z: 13, sym: 'Al', name: 'Aluminium', mass: '26,98', n: 14, aliases: ['aluminium', 'aluminum', 'nhôm', 'nhom'] },
      { z: 14, sym: 'Si', name: 'Silicon', mass: '28,09', n: 14, aliases: ['silicon', 'silic'] },
      { z: 15, sym: 'P', name: 'Phosphorus', mass: '30,97', n: 16, aliases: ['phosphorus', 'photpho', 'phốt pho'] },
      { z: 16, sym: 'S', name: 'Sulfur', mass: '32,07', n: 16, aliases: ['sulfur', 'lưu huỳnh', 'luu huynh'] },
      { z: 17, sym: 'Cl', name: 'Chlorine', mass: '35,45', n: 18, aliases: ['chlorine', 'clo'] },
      { z: 18, sym: 'Ar', name: 'Argon', mass: '39,95', n: 22, aliases: ['argon'] },
      { z: 19, sym: 'K', name: 'Potassium', mass: '39,10', n: 20, aliases: ['potassium', 'kali'] },
      { z: 20, sym: 'Ca', name: 'Calcium', mass: '40,08', n: 20, aliases: ['calcium', 'canxi'] },
    ];

    const rawText = `${questionText} ${topic}`;
    let el = ELEMENTS_1_20[5]; // default Carbon only if nothing detected
    let matchedEl = false;
    const zMatch = rawText.match(/\b(?:Z|số\s*hiệu(?:\s*nguyên\s*tử)?|điện\s*tích\s*hạt\s*nhân|số\s*proton|số\s*electron)\s*[=:]\s*\+?(\d{1,2})\b/i);
    if (zMatch) {
      const zVal = parseInt(zMatch[1], 10);
      const found = ELEMENTS_1_20.find((item) => item.z === zVal);
      if (found) {
        el = found;
        matchedEl = true;
      }
    }
    if (!matchedEl) {
      for (const item of ELEMENTS_1_20) {
        if (item.aliases.some((al) => new RegExp(`\\b${al}\\b`, 'i').test(rawText))) {
          el = item;
          matchedEl = true;
          break;
        }
      }
    }
    if (!matchedEl) {
      for (const item of ELEMENTS_1_20) {
        if (item.sym.length >= 2 && new RegExp(`\\b${item.sym}\\b`).test(rawText)) {
          el = item;
          matchedEl = true;
          break;
        }
      }
    }

    // 2.1. Ô NGUYÊN TỐ TRONG BẢNG TUẦN HOÀN
    if (
      combined.includes('ô nguyên tố') ||
      combined.includes('bảng tuần hoàn') ||
      combined.includes('số hiệu nguyên tử') ||
      combined.includes('nguyên tử khối')
    ) {
      return `<svg width="420" height="240" viewBox="0 0 420 240" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <style>
    text { font-family: 'Times New Roman', 'Tinos', serif; fill: #0f172a; }
  </style>
  <rect x="20" y="15" width="380" height="210" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="210" y="35" font-size="14" font-weight="bold" fill="#1e293b" text-anchor="middle">Ô NGUYÊN TỐ ${el.name.toUpperCase()} (${el.sym})</text>
  <rect x="140" y="50" width="140" height="150" rx="8" fill="#eff6ff" stroke="#2563eb" stroke-width="2.5"/>
  <text x="155" y="75" font-size="20" font-weight="bold" fill="#1d4ed8">${el.z}</text>
  <text x="210" y="125" font-size="44" font-weight="bold" fill="#1e3a8a" text-anchor="middle">${el.sym}</text>
  <text x="210" y="155" font-size="15" font-weight="bold" fill="#1e40af" text-anchor="middle">${el.name.toUpperCase()}</text>
  <text x="210" y="180" font-size="13" font-weight="bold" fill="#475569" text-anchor="middle">${el.mass}</text>
  <line x1="285" y1="70" x2="330" y2="70" stroke="#64748b" stroke-width="1.2"/>
  <text x="335" y="74" font-size="11" font-weight="bold">Số hiệu (Z = ${el.z})</text>
  <line x1="285" y1="110" x2="330" y2="110" stroke="#64748b" stroke-width="1.2"/>
  <text x="335" y="114" font-size="11" font-weight="bold">Kí hiệu hóa học</text>
  <line x1="285" y1="150" x2="330" y2="150" stroke="#64748b" stroke-width="1.2"/>
  <text x="335" y="154" font-size="11" font-weight="bold">Tên nguyên tố</text>
  <line x1="285" y1="180" x2="330" y2="180" stroke="#64748b" stroke-width="1.2"/>
  <text x="335" y="184" font-size="11" font-weight="bold">Khối lượng (amu)</text>
</svg>`;
    }

    // 2.2. MÔ HÌNH NGUYÊN TỬ RUTHERFORD - BOHR (Vẽ đúng số lớp & số electron của nguyên tố!)
    if (
      combined.includes('nguyên tử') ||
      combined.includes('electron') ||
      combined.includes('proton') ||
      combined.includes('hạt nhân')
    ) {
      const shells: number[] = [];
      let rem = el.z;
      const caps = [2, 8, 8, 2];
      for (const cap of caps) {
        if (rem <= 0) break;
        const put = Math.min(rem, cap);
        shells.push(put);
        rem -= put;
      }
      const radii = [40, 58, 76, 92];
      const cx = 210;
      const cy = 132;
      const shellCircles = shells
        .map((_, idx) => `<circle cx="${cx}" cy="${cy}" r="${radii[idx]}" fill="none" stroke="#94a3b8" stroke-width="1.4" stroke-dasharray="3,3"/>`)
        .join('\n  ');
      const electronDots = shells
        .map((cnt, sIdx) => {
          const r = radii[sIdx];
          return Array.from({ length: cnt }, (_, eIdx) => {
            const angle = (2 * Math.PI * eIdx) / cnt - Math.PI / 2;
            const ex = (cx + r * Math.cos(angle)).toFixed(1);
            const ey = (cy + r * Math.sin(angle)).toFixed(1);
            return `<circle cx="${ex}" cy="${ey}" r="4.5" fill="#2563eb"/>`;
          }).join('\n  ');
        })
        .join('\n  ');

      return `<svg width="420" height="250" viewBox="0 0 420 250" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <style>
    text { font-family: 'Times New Roman', 'Tinos', serif; fill: #0f172a; }
  </style>
  <rect x="15" y="10" width="390" height="230" rx="8" fill="#fcfcfc" stroke="#e2e8f0" stroke-width="1.5"/>
  <text x="210" y="30" font-size="13" font-weight="bold" fill="#0f172a" text-anchor="middle">MÔ HÌNH NGUYÊN TỬ ${el.name.toUpperCase()} (${el.sym}, Z = ${el.z})</text>
  ${shellCircles}
  <circle cx="${cx}" cy="${cy}" r="20" fill="#fee2e2" stroke="#ef4444" stroke-width="2"/>
  <text x="${cx}" y="${cy - 2}" font-size="11" font-weight="bold" fill="#991b1b" text-anchor="middle">${el.z}p⁺</text>
  <text x="${cx}" y="${cy + 11}" font-size="10" font-weight="bold" fill="#991b1b" text-anchor="middle">${el.n}n</text>
  ${electronDots}
  <rect x="22" y="55" width="82" height="40" rx="4" fill="#ffffff" stroke="#cbd5e1"/>
  <text x="63" y="73" font-size="10" font-weight="bold" fill="#991b1b" text-anchor="middle">Hạt nhân</text>
  <text x="63" y="87" font-size="10" fill="#475569" text-anchor="middle">(${el.z}p⁺, ${el.n}n)</text>
  <rect x="316" y="55" width="82" height="40" rx="4" fill="#ffffff" stroke="#cbd5e1"/>
  <text x="357" y="73" font-size="10" font-weight="bold" fill="#1d4ed8" text-anchor="middle">Vỏ: ${shells.join('-')}</text>
  <text x="357" y="87" font-size="10" fill="#475569" text-anchor="middle">Tổng ${el.z}e⁻</text>
</svg>`;
    }

    // 2.3. BỘ DỤNG CỤ THÍ NGHIỆM HÓA HỌC (chỉ khi câu hỏi nhắc thí nghiệm/đun nóng/bình/ống nghiệm)
    if (combined.includes('thí nghiệm') || combined.includes('đèn cồn') || combined.includes('ống nghiệm') || combined.includes('bình')) {
      return `<svg width="420" height="240" viewBox="0 0 420 240" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <style>
    text { font-family: 'Times New Roman', 'Tinos', serif; fill: #0f172a; font-size: 12px; }
  </style>
  <rect x="20" y="15" width="380" height="210" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="210" y="35" font-size="14" font-weight="bold" fill="#0f172a" text-anchor="middle">SƠ ĐỒ BỘ DỤNG CỤ THÍ NGHIỆM ĐUN NÓNG DUNG DỊCH</text>

  <!-- Giá đỡ sắt -->
  <line x1="70" y1="200" x2="160" y2="200" stroke="#334155" stroke-width="4"/>
  <line x1="110" y1="200" x2="110" y2="50" stroke="#334155" stroke-width="3"/>

  <!-- Vòng kẹp giá đỡ -->
  <line x1="110" y1="120" x2="200" y2="120" stroke="#475569" stroke-width="2.5"/>

  <!-- Đèn cồn -->
  <rect x="180" y="165" width="40" height="30" rx="4" fill="#e2e8f0" stroke="#475569" stroke-width="2"/>
  <line x1="200" y1="165" x2="200" y2="155" stroke="#94a3b8" stroke-width="3"/>
  <!-- Ngọn lửa -->
  <path d="M 200 155 Q 192 145 200 135 Q 208 145 200 155 Z" fill="#f97316" stroke="#ea580c" stroke-width="1"/>

  <!-- Bình tam giác erlenmeyer -->
  <polygon points="190,80 210,80 235,140 165,140" fill="#e0f2fe" stroke="#0284c7" stroke-width="2"/>
  <!-- Dung dịch trong bình -->
  <polygon points="175,140 225,140 220,120 180,120" fill="#38bdf8" opacity="0.6"/>

  <!-- Chú thích -->
  <line x1="230" y1="100" x2="280" y2="90" stroke="#64748b"/>
  <text x="285" y="93" font-weight="bold">Bình tam giác</text>

  <line x1="225" y1="130" x2="280" y2="130" stroke="#64748b"/>
  <text x="285" y="133" font-weight="bold">Dung dịch thí nghiệm</text>

  <line x1="225" y1="180" x2="280" y2="180" stroke="#64748b"/>
  <text x="285" y="183" font-weight="bold">Đèn cồn</text>
</svg>`;
    }
    return '';
  }

  // ==========================================
  // 3. MÔN ĐỊA LÍ (CHỈ VẼ BIỂU ĐỒ KHI CÓ YÊU CẦU RÕ RÀNG & DỮ LIỆU PHÙ HỢP)
  // ==========================================
  if (isGeo) {
    if (
      (combined.includes('biểu đồ tròn') || (combined.includes('biểu đồ') && combined.includes('cơ cấu'))) &&
      (combined.includes('nông') || combined.includes('dịch vụ') || combined.includes('công nghiệp'))
    ) {
      return `<svg width="420" height="240" viewBox="0 0 420 240" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <style>
    text { font-family: 'Times New Roman', 'Tinos', serif; fill: #0f172a; }
  </style>
  <rect x="20" y="15" width="380" height="210" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="210" y="35" font-size="13" font-weight="bold" fill="#0f172a" text-anchor="middle">BIỂU ĐỒ CƠ CẤU CÁC NGÀNH KINH TẾ (%)</text>
  <path d="M 150 130 L 150 65 A 65 65 0 0 1 198 87 Z" fill="#22c55e" stroke="#ffffff" stroke-width="2"/>
  <text x="175" y="80" font-size="11" font-weight="bold" fill="#14532d">15%</text>
  <path d="M 150 130 L 198 87 A 65 65 0 0 1 130 193 Z" fill="#3b82f6" stroke="#ffffff" stroke-width="2"/>
  <text x="180" y="150" font-size="11" font-weight="bold" fill="#1e3a8a">35%</text>
  <path d="M 150 130 L 130 193 A 65 65 0 0 1 150 65 Z" fill="#f59e0b" stroke="#ffffff" stroke-width="2"/>
  <text x="105" y="130" font-size="11" font-weight="bold" fill="#78350f">50%</text>
  <rect x="245" y="70" width="16" height="16" rx="2" fill="#22c55e"/>
  <text x="270" y="83" font-size="11" font-weight="bold">Nông - Lâm - Thủy sản</text>
  <rect x="245" y="110" width="16" height="16" rx="2" fill="#3b82f6"/>
  <text x="270" y="123" font-size="11" font-weight="bold">Công nghiệp - Xây dựng</text>
  <rect x="245" y="150" width="16" height="16" rx="2" fill="#f59e0b"/>
  <text x="270" y="163" font-size="11" font-weight="bold">Dịch vụ</text>
</svg>`;
    }

    if (
      combined.includes('biểu đồ cột') &&
      combined.includes('lương thực') &&
      combined.includes('2010')
    ) {
      return `<svg width="420" height="240" viewBox="0 0 420 240" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <style>
    text { font-family: 'Times New Roman', 'Tinos', serif; fill: #0f172a; }
  </style>
  <rect x="20" y="15" width="380" height="210" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="210" y="35" font-size="13" font-weight="bold" fill="#0f172a" text-anchor="middle">BIỂU ĐỒ SẢN LƯỢNG LƯƠNG THỰC GIAI ĐOẠN 2010 – 2024 (Triệu tấn)</text>
  <line x1="60" y1="190" x2="60" y2="55" stroke="#334155" stroke-width="1.8"/>
  <text x="50" y="55" font-size="11" font-weight="bold" text-anchor="end">Triệu tấn</text>
  <line x1="60" y1="190" x2="380" y2="190" stroke="#334155" stroke-width="1.8"/>
  <text x="385" y="194" font-size="11" font-weight="bold">Năm</text>
  <rect x="85" y="145" width="40" height="45" fill="#3b82f6" rx="2"/>
  <text x="105" y="138" font-size="11" font-weight="bold" text-anchor="middle">35,0</text>
  <text x="105" y="205" font-size="11" font-weight="bold" text-anchor="middle">2010</text>
  <rect x="160" y="125" width="40" height="65" fill="#3b82f6" rx="2"/>
  <text x="180" y="118" font-size="11" font-weight="bold" text-anchor="middle">41,2</text>
  <text x="180" y="205" font-size="11" font-weight="bold" text-anchor="middle">2015</text>
  <rect x="235" y="105" width="40" height="85" fill="#3b82f6" rx="2"/>
  <text x="255" y="98" font-size="11" font-weight="bold" text-anchor="middle">45,0</text>
  <text x="255" y="205" font-size="11" font-weight="bold" text-anchor="middle">2020</text>
  <rect x="310" y="90" width="40" height="100" fill="#2563eb" rx="2"/>
  <text x="330" y="83" font-size="11" font-weight="bold" text-anchor="middle">48,2</text>
  <text x="330" y="205" font-size="11" font-weight="bold" text-anchor="middle">2024</text>
</svg>`;
    }

    // Các câu Địa lí khác cần dữ liệu thực từ AI / tìm ảnh Wikimedia thay vì ép biểu đồ mẫu
    return '';
  }

  // ==========================================
  // 4. MÔN LỊCH SỬ (CHỈ VẼ TRỤC THỜI GIAN KHI ĐƯỢC NHẮC TRỰC TIẾP)
  // ==========================================
  if (
    isHistory &&
    (combined.includes('trục thời gian') || combined.includes('niên biểu'))
  ) {
    const years = Array.from(new Set(questionText.match(/\b(1\d{3}|20\d{2}|[5-9]\d{2})\b/g) || [])).slice(0, 4);
    if (years.length >= 2) {
      const xs = years.map((_, i) => Math.round(70 + (i * 280) / Math.max(1, years.length - 1)));
      const nodes = years
        .map(
          (yr, i) => `
  <circle cx="${xs[i]}" cy="115" r="6" fill="#b91c1c"/>
  <text x="${xs[i]}" y="96" font-size="14" font-weight="bold" fill="#b91c1c" text-anchor="middle">${yr}</text>`
        )
        .join('');
      return `<svg width="420" height="210" viewBox="0 0 420 210" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <defs>
    <marker id="arr-hist" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="#b91c1c"/>
    </marker>
  </defs>
  <style>
    text { font-family: 'Times New Roman', 'Tinos', serif; fill: #0f172a; }
  </style>
  <rect x="20" y="15" width="380" height="180" rx="8" fill="#fffbeb" stroke="#fde68a" stroke-width="1.5"/>
  <text x="210" y="38" font-size="14" font-weight="bold" fill="#92400e" text-anchor="middle">TRỤC THỜI GIAN CÁC MỐC LỊCH SỬ</text>
  <line x1="40" y1="115" x2="375" y2="115" stroke="#b91c1c" stroke-width="3" marker-end="url(#arr-hist)"/>${nodes}
</svg>`;
    }
    return '';
  }

  // ==========================================
  // 5. MÔN VẬT LÍ & KHTN (PHẦN VẬT LÍ)
  // ==========================================
  if (isPhys || (!isMath && (combined.includes('mạch điện') || combined.includes('quãng đường') || combined.includes('thấu kính')))) {
    // 5.1. SƠ ĐỒ MẠCH ĐIỆN (Phân biệt Nối tiếp vs Song song, Bóng đèn vs Điện trở)
    if (
      combined.includes('mạch điện') ||
      combined.includes('điện trở') ||
      combined.includes('ampe kế') ||
      combined.includes('vôn kế') ||
      combined.includes('khóa k') ||
      combined.includes('nguồn điện') ||
      combined.includes('dòng điện')
    ) {
      const isParallel = combined.includes('song song');
      const hasLamp = combined.includes('bóng đèn') || combined.includes('đèn');
      const hasVoltmeter = combined.includes('vôn kế');
      const comp1 = hasLamp ? 'Đ₁' : 'R₁';
      const comp2 = hasLamp ? 'Đ₂' : 'R₂';

      if (isParallel) {
        return `<svg width="420" height="240" viewBox="0 0 420 240" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <style>
    text { font-family: 'Times New Roman', 'Tinos', serif; font-size: 14px; fill: #1e293b; font-weight: bold; }
    .wire { stroke: #0f172a; stroke-width: 2.2; fill: none; }
    .component { fill: #ffffff; stroke: #0f172a; stroke-width: 2; }
  </style>
  <path d="M 60 115 L 60 50 L 360 50 L 360 115" class="wire"/>
  <path d="M 60 115 L 60 125 L 360 125 L 360 115" class="wire"/>
  <path d="M 35 115 L 60 115 M 360 115 L 385 115 L 385 195 L 35 195 L 35 115" class="wire"/>
  <rect x="175" y="183" width="40" height="24" fill="#ffffff"/>
  <line x1="188" y1="178" x2="188" y2="212" class="wire"/>
  <line x1="202" y1="186" x2="202" y2="204" stroke="#0f172a" stroke-width="3.5"/>
  <text x="173" y="200" text-anchor="end">(+)</text>
  <text x="215" y="200">(-)</text>
  <rect x="275" y="187" width="40" height="16" fill="#ffffff"/>
  <circle cx="280" cy="195" r="2.5" fill="#0f172a"/>
  <circle cx="310" cy="195" r="2.5" fill="#0f172a"/>
  <line x1="280" y1="195" x2="306" y2="182" class="wire"/>
  <text x="295" y="177" text-anchor="middle">K</text>
  <rect x="170" y="38" width="75" height="24" class="component"/>
  <text x="207" y="55" text-anchor="middle">${comp1}</text>
  <rect x="170" y="113" width="75" height="24" class="component"/>
  <text x="207" y="130" text-anchor="middle">${comp2}</text>
  <circle cx="105" cy="195" r="14" class="component"/>
  <text x="105" y="200" text-anchor="middle">A</text>
  ${hasVoltmeter ? '<circle cx="325" cy="87" r="14" class="component"/><text x="325" y="92" text-anchor="middle">V</text>' : ''}
</svg>`;
      }

      return `<svg width="420" height="230" viewBox="0 0 420 230" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <style>
    text { font-family: 'Times New Roman', 'Tinos', serif; font-size: 14px; fill: #1e293b; font-weight: bold; }
    .wire { stroke: #0f172a; stroke-width: 2.2; fill: none; }
    .component { fill: #ffffff; stroke: #0f172a; stroke-width: 2; }
  </style>
  <path d="M 50 155 L 50 60 L 370 60 L 370 155 L 50 155" class="wire"/>
  <rect x="175" y="145" width="40" height="20" fill="#ffffff"/>
  <line x1="188" y1="140" x2="188" y2="170" class="wire"/>
  <line x1="202" y1="147" x2="202" y2="163" stroke="#0f172a" stroke-width="3.5"/>
  <text x="173" y="160" text-anchor="end">(+)</text>
  <text x="215" y="160">(-)</text>
  <rect x="270" y="147" width="45" height="16" fill="#ffffff"/>
  <circle cx="275" cy="155" r="2.5" fill="#0f172a"/>
  <circle cx="305" cy="155" r="2.5" fill="#0f172a"/>
  <line x1="275" y1="155" x2="300" y2="141" class="wire"/>
  <text x="288" y="135" text-anchor="middle">K</text>
  <rect x="100" y="48" width="65" height="24" class="component"/>
  <text x="132" y="65" text-anchor="middle">${comp1}</text>
  <rect x="220" y="48" width="65" height="24" class="component"/>
  <text x="252" y="65" text-anchor="middle">${comp2}</text>
  <circle cx="370" cy="108" r="14" class="component"/>
  <text x="370" y="113" text-anchor="middle">A</text>
  ${hasVoltmeter ? '<path d="M 100 60 L 100 22 L 165 22 L 165 60" class="wire"/><circle cx="132" cy="22" r="12" class="component"/><text x="132" y="27" text-anchor="middle">V</text>' : ''}
</svg>`;
    }

    // 5.2. QUANG HỌC - THẤU KÍNH (Tính chính xác d, f -> vị trí, chiều, độ lớn ảnh A'B')
    if (
      combined.includes('thấu kính') ||
      combined.includes('quang tâm') ||
      combined.includes('tiêu điểm') ||
      combined.includes('tiêu cự') ||
      combined.includes('vật sáng') ||
      combined.includes('ảnh thật') ||
      combined.includes('ảnh ảo') ||
      combined.includes('tia sáng')
    ) {
      const isDiverging = combined.includes('phân kì') || combined.includes('phân kỳ');
      const fM = questionText.match(/(?:tiêu\s*cự|f)\s*[=:]\s*(\d+(?:[.,]\d+)?)\s*cm/i);
      const dM = questionText.match(/(?:cách\s*thấu\s*kính|OA\s*=|\bd\s*=)\s*(\d+(?:[.,]\d+)?)\s*cm/i);
      const fVal = fM ? Math.max(1, parseFloat(fM[1].replace(',', '.'))) : 12;
      const dVal = dM ? Math.max(1, parseFloat(dM[1].replace(',', '.'))) : isDiverging ? 18 : 20;

      const ox = 215;
      const oy = 135;
      const hObj = 42;
      const rawDp = isDiverging ? -(dVal * fVal) / (dVal + fVal) : Math.abs(dVal - fVal) < 0.01 ? fVal * 4 : (dVal * fVal) / (dVal - fVal);
      const maxDist = Math.max(dVal, fVal, Math.min(3 * fVal, Math.abs(rawDp)), 1);
      const scale = 155 / maxDist;
      const fPx = Math.max(36, Math.min(110, Math.round(fVal * scale)));
      const dPx = Math.max(32, Math.min(165, Math.round(dVal * scale)));
      const ax = ox - dPx;
      const by = oy - hObj;

      if (isDiverging) {
        const dpPx = Math.max(18, Math.round((dPx * fPx) / (dPx + fPx)));
        const hImg = Math.max(12, Math.round((hObj * dpPx) / dPx));
        const apx = ox - dpPx;
        const bpy = oy - hImg;
        return `<svg width="430" height="250" viewBox="0 0 430 250" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <defs>
    <marker id="arr-dv" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 2 L 6 5 L 0 8 z" fill="#dc2626"/>
    </marker>
  </defs>
  <line x1="25" y1="${oy}" x2="405" y2="${oy}" stroke="#1e293b" stroke-width="1.8"/>
  <text x="410" y="${oy + 4}" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold">Δ</text>
  <line x1="${ox}" y1="30" x2="${ox}" y2="230" stroke="#0284c7" stroke-width="2.5"/>
  <path d="M ${ox - 5} 30 L ${ox} 40 L ${ox + 5} 30 M ${ox - 5} 230 L ${ox} 220 L ${ox + 5} 230" fill="none" stroke="#0284c7" stroke-width="2"/>
  <circle cx="${ox}" cy="${oy}" r="3" fill="#1e293b"/><text x="${ox + 6}" y="${oy + 15}" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold">O</text>
  <circle cx="${ox - fPx}" cy="${oy}" r="3" fill="#1e293b"/><text x="${ox - fPx}" y="${oy + 18}" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" text-anchor="middle">F</text>
  <circle cx="${ox + fPx}" cy="${oy}" r="3" fill="#1e293b"/><text x="${ox + fPx}" y="${oy + 18}" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" text-anchor="middle">F'</text>
  <line x1="${ax}" y1="${oy}" x2="${ax}" y2="${by}" stroke="#1e293b" stroke-width="2.5"/>
  <polygon points="${ax - 4},${by + 5} ${ax},${by - 4} ${ax + 4},${by + 5}" fill="#1e293b"/>
  <text x="${ax - 6}" y="${oy + 16}" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" text-anchor="middle">A</text>
  <text x="${ax - 6}" y="${by - 6}" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" text-anchor="middle">B</text>
  <line x1="${ax}" y1="${by}" x2="${ox}" y2="${by}" stroke="#dc2626" stroke-width="1.8" marker-mid="url(#arr-dv)"/>
  <line x1="${ox - fPx}" y1="${oy}" x2="${ox}" y2="${by}" stroke="#dc2626" stroke-width="1.3" stroke-dasharray="4,3"/>
  <line x1="${ox}" y1="${by}" x2="365" y2="${Math.round(by - ((365 - ox) * (oy - by)) / fPx)}" stroke="#dc2626" stroke-width="1.8" marker-mid="url(#arr-dv)"/>
  <line x1="${ax}" y1="${by}" x2="${ox + 110}" y2="${Math.round(by + ((ox + 110 - ax) * (oy - by)) / dPx)}" stroke="#dc2626" stroke-width="1.8"/>
  <line x1="${apx}" y1="${oy}" x2="${apx}" y2="${bpy}" stroke="#16a34a" stroke-width="2.3" stroke-dasharray="4,3"/>
  <text x="${apx}" y="${oy + 16}" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" fill="#16a34a" text-anchor="middle">A'</text>
  <text x="${apx}" y="${bpy - 6}" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" fill="#16a34a" text-anchor="middle">B'</text>
</svg>`;
      }

      // Thấu kính hội tụ
      const isVirtual = dVal < fVal;
      if (isVirtual) {
        const dpPx = Math.min(155, Math.max(dPx + 35, Math.round((dPx * fPx) / Math.max(10, fPx - dPx))));
        const apx = ox - dpPx;
        const hImg = Math.min(95, Math.round((hObj * dpPx) / dPx));
        const bpy = oy - hImg;
        return `<svg width="430" height="250" viewBox="0 0 430 250" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <defs>
    <marker id="arr-cv-v" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 2 L 6 5 L 0 8 z" fill="#dc2626"/>
    </marker>
  </defs>
  <line x1="25" y1="${oy + 20}" x2="405" y2="${oy + 20}" stroke="#1e293b" stroke-width="1.8"/>
  <text x="410" y="${oy + 24}" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold">Δ</text>
  <line x1="${ox}" y1="30" x2="${ox}" y2="230" stroke="#0284c7" stroke-width="2.5"/>
  <path d="M ${ox - 5} 38 L ${ox} 28 L ${ox + 5} 38 M ${ox - 5} 222 L ${ox} 232 L ${ox + 5} 222" fill="none" stroke="#0284c7" stroke-width="2"/>
  <circle cx="${ox}" cy="${oy + 20}" r="3" fill="#1e293b"/><text x="${ox + 6}" y="${oy + 35}" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold">O</text>
  <circle cx="${ox - fPx}" cy="${oy + 20}" r="3" fill="#1e293b"/><text x="${ox - fPx}" y="${oy + 38}" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" text-anchor="middle">F</text>
  <circle cx="${ox + fPx}" cy="${oy + 20}" r="3" fill="#1e293b"/><text x="${ox + fPx}" y="${oy + 38}" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" text-anchor="middle">F'</text>
  <line x1="${ax}" y1="${oy + 20}" x2="${ax}" y2="${by + 20}" stroke="#1e293b" stroke-width="2.4"/>
  <text x="${ax}" y="${oy + 36}" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" text-anchor="middle">A</text>
  <text x="${ax}" y="${by + 12}" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" text-anchor="middle">B</text>
  <line x1="${ax}" y1="${by + 20}" x2="${ox}" y2="${by + 20}" stroke="#dc2626" stroke-width="1.8" marker-mid="url(#arr-cv-v)"/>
  <line x1="${ox}" y1="${by + 20}" x2="${ox + fPx}" y2="${oy + 20}" stroke="#dc2626" stroke-width="1.8" marker-end="url(#arr-cv-v)"/>
  <line x1="${ax}" y1="${by + 20}" x2="${ox + 70}" y2="${Math.round(by + 20 + ((ox + 70 - ax) * (oy - by)) / dPx)}" stroke="#dc2626" stroke-width="1.8"/>
  <line x1="${ox}" y1="${by + 20}" x2="${apx}" y2="${bpy + 20}" stroke="#dc2626" stroke-width="1.3" stroke-dasharray="4,3"/>
  <line x1="${ax}" y1="${by + 20}" x2="${apx}" y2="${bpy + 20}" stroke="#dc2626" stroke-width="1.3" stroke-dasharray="4,3"/>
  <line x1="${apx}" y1="${oy + 20}" x2="${apx}" y2="${bpy + 20}" stroke="#16a34a" stroke-width="2.4" stroke-dasharray="4,3"/>
  <text x="${apx - 6}" y="${oy + 36}" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" fill="#16a34a" text-anchor="middle">A'</text>
  <text x="${apx - 6}" y="${bpy + 12}" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" fill="#16a34a" text-anchor="middle">B'</text>
</svg>`;
      }

      const dpPx = Math.max(40, Math.min(165, Math.round((dPx * fPx) / Math.max(8, dPx - fPx))));
      const apx = ox + dpPx;
      const hImg = Math.max(20, Math.min(90, Math.round((hObj * dpPx) / dPx)));
      const bpy = oy + hImg;
      return `<svg width="430" height="250" viewBox="0 0 430 250" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <defs>
    <marker id="arrow-ray" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 2 L 6 5 L 0 8 z" fill="#dc2626"/>
    </marker>
  </defs>
  <line x1="25" y1="${oy}" x2="405" y2="${oy}" stroke="#1e293b" stroke-width="1.8"/>
  <text x="410" y="${oy + 4}" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold">Δ</text>
  <line x1="${ox}" y1="25" x2="${ox}" y2="230" stroke="#0284c7" stroke-width="2.5"/>
  <path d="M ${ox - 5} 33 L ${ox} 23 L ${ox + 5} 33 M ${ox - 5} 222 L ${ox} 232 L ${ox + 5} 222" fill="none" stroke="#0284c7" stroke-width="2"/>
  <text x="${ox + 6}" y="${oy + 15}" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold">O</text>
  <circle cx="${ox}" cy="${oy}" r="3" fill="#1e293b"/>
  <circle cx="${ox - fPx}" cy="${oy}" r="3" fill="#1e293b"/><text x="${ox - fPx}" y="${oy + 18}" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" text-anchor="middle">F</text>
  <circle cx="${ox + fPx}" cy="${oy}" r="3" fill="#1e293b"/><text x="${ox + fPx}" y="${oy + 18}" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" text-anchor="middle">F'</text>
  <line x1="${ax}" y1="${oy}" x2="${ax}" y2="${by}" stroke="#1e293b" stroke-width="2.5"/>
  <polygon points="${ax - 4},${by + 5} ${ax},${by - 4} ${ax + 4},${by + 5}" fill="#1e293b"/>
  <text x="${ax - 6}" y="${oy + 16}" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" text-anchor="middle">A</text>
  <text x="${ax - 6}" y="${by - 6}" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" text-anchor="middle">B</text>
  <line x1="${ax}" y1="${by}" x2="${ox}" y2="${by}" stroke="#dc2626" stroke-width="1.8" marker-mid="url(#arrow-ray)"/>
  <line x1="${ox}" y1="${by}" x2="${apx}" y2="${bpy}" stroke="#dc2626" stroke-width="1.8" marker-mid="url(#arrow-ray)"/>
  <line x1="${ax}" y1="${by}" x2="${apx}" y2="${bpy}" stroke="#dc2626" stroke-width="1.8"/>
  <line x1="${apx}" y1="${oy}" x2="${apx}" y2="${bpy}" stroke="#16a34a" stroke-width="2.5"/>
  <polygon points="${apx - 4},${bpy - 5} ${apx},${bpy + 4} ${apx + 4},${bpy - 5}" fill="#16a34a"/>
  <text x="${apx + 6}" y="${oy - 5}" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" fill="#16a34a">A'</text>
  <text x="${apx + 6}" y="${bpy + 8}" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" fill="#16a34a">B'</text>
</svg>`;
    }

    // 5.3. ĐỒ THỊ CHUYỂN ĐỘNG: Trích xuất tọa độ (t, s) hoặc từng chặng chuyển động thực tế từ câu hỏi!
    if (
      combined.includes('đồ thị') ||
      combined.includes('quãng đường') ||
      combined.includes('s-t') ||
      combined.includes('s - t') ||
      combined.includes('v-t') ||
      combined.includes('v - t')
    ) {
      const isVelocity = combined.includes('vận tốc') || combined.includes('v - t') || combined.includes('v-t');
      const hasKm = /\d+(?:[.,]\d+)?\s*km(?=$|[\s,.;:!?()\-/])/i.test(questionText);
      const hasHour = /\d+(?:[.,]\d+)?\s*(?:giờ|h)(?=$|[\s,.;:!?()\-/])/i.test(questionText);
      const hasMin = /\d+(?:[.,]\d+)?\s*(?:phút|min)(?=$|[\s,.;:!?()\-/])/i.test(questionText);
      const tUnit = hasHour ? 'h' : hasMin ? 'phút' : 's';
      const sUnit = hasKm ? 'km' : 'm';
      const xAxisLabel = `t (${tUnit})`;
      const yAxisLabel = isVelocity ? (hasKm && hasHour ? 'v (km/h)' : 'v (m/s)') : `s (${sUnit})`;

      const pts: Array<{ label: string; x: number; y: number }> = [];
      const coordRegex = /([A-Z])?\s*\(\s*(\d+(?:[.,]\d+)?)\s*[;,]\s*(\d+(?:[.,]\d+)?)\s*\)/g;
      let cm: RegExpExecArray | null;
      while ((cm = coordRegex.exec(`${questionText} ${topic}`)) !== null) {
        const xv = parseFloat(cm[2].replace(',', '.'));
        const yv = parseFloat(cm[3].replace(',', '.'));
        if (!isNaN(xv) && !isNaN(yv) && xv >= 0 && yv >= 0) {
          pts.push({ label: cm[1] || '', x: xv, y: yv });
        }
      }

      // Thử đọc dạng cặp t = ... s = ... hoặc dạng bảng giá trị t | s trong văn bản
      if (pts.length === 0 && !isVelocity) {
        const pairRegex = /t\s*[=:]\s*(\d+(?:[.,]\d+)?)\s*(?:giờ|h|phút|min|giây|s)?[^0-9]{1,20}?s\s*[=:]\s*(\d+(?:[.,]\d+)?)/gi;
        let pm: RegExpExecArray | null;
        while ((pm = pairRegex.exec(questionText)) !== null) {
          const xv = parseFloat(pm[1].replace(',', '.'));
          const yv = parseFloat(pm[2].replace(',', '.'));
          if (!isNaN(xv) && !isNaN(yv) && xv >= 0 && yv >= 0 && !(xv === 0 && yv === 0)) {
            pts.push({ label: '', x: xv, y: yv });
          }
        }
      }

      // Nếu không viết dạng cặp ngoặc (t; s) mà viết theo chặng lời văn ("2 giờ đầu đi được 30 km, dừng lại nghỉ 1 giờ, rồi đi tiếp 20 km trong 1 giờ" hoặc kèm vận tốc)
      if (pts.length === 0 && !isVelocity) {
        const clauses = questionText
          .split(/(?:[,;.]|\bsau đó\b|\brồi\b|\btiếp theo\b|\btiếp tục đi\b|\btiếp tục\b)/i)
          .map((c) => c.trim())
          .filter(Boolean);
        let curT = 0;
        let curS = 0;
        for (const cl of clauses) {
          const tMatch = cl.match(/(\d+(?:[.,]\d+)?)\s*(?:giờ|h|phút|min|giây|s)(?=$|[\s,.;:!?()\-])/i);
          const vMatch = cl.match(/(\d+(?:[.,]\d+)?)\s*(?:km\/h|m\/s|m\/phút)/i);
          const sMatch = cl.match(/(\d+(?:[.,]\d+)?)\s*(?:km|m)(?=$|[\s,.;:!?()\-])/i);
          const isRest = /(?:nghỉ|dừng|đứng\s*yên)/i.test(cl);
          if (tMatch && (sMatch || vMatch || isRest)) {
            const dt = parseFloat(tMatch[1].replace(',', '.'));
            const ds = isRest
              ? 0
              : sMatch
              ? parseFloat(sMatch[1].replace(',', '.'))
              : vMatch
              ? parseFloat(vMatch[1].replace(',', '.')) * dt
              : 0;
            if (!isNaN(dt) && dt > 0) {
              curT = Number((curT + dt).toFixed(2));
              curS = Number((curS + ds).toFixed(2));
              pts.push({ label: '', x: curT, y: curS });
            }
          }
        }
      }

      if (pts.length === 0) return '';
      const plotPts = pts.slice(0, 5);
      const maxX = Math.max(1, ...plotPts.map((p) => p.x));
      const maxY = Math.max(1, ...plotPts.map((p) => p.y));
      const ox = 62;
      const oy = 212;
      const plotW = 290;
      const plotH = 160;
      const mapX = (v: number) => Math.round(ox + (v / maxX) * plotW);
      const mapY = (v: number) => Math.round(oy - (v / maxY) * plotH);
      const pathD = `M ${ox} ${oy} ` + plotPts.map((p) => `L ${mapX(p.x)} ${mapY(p.y)}`).join(' ');

      const seenX = new Set<number>([0]);
      const seenY = new Set<number>([0]);
      const gridAndLabels = plotPts
        .map((p, idx) => {
          const px = mapX(p.x);
          const py = mapY(p.y);
          const lbl = p.label ? `${p.label}(${p.x}; ${p.y})` : `(${p.x}; ${p.y})`;
          const xTick = !seenX.has(p.x)
            ? `<line x1="${px}" y1="${oy - 3}" x2="${px}" y2="${oy + 3}" stroke="#1e293b" stroke-width="1.5"/>
  <text x="${px}" y="${oy + 18}" text-anchor="middle" font-weight="bold">${p.x}</text>`
            : '';
          const yTick = !seenY.has(p.y)
            ? `<line x1="${ox - 3}" y1="${py}" x2="${ox + 3}" y2="${py}" stroke="#1e293b" stroke-width="1.5"/>
  <text x="${ox - 9}" y="${py + 4}" text-anchor="end" font-weight="bold">${p.y}</text>`
            : '';
          seenX.add(p.x);
          seenY.add(p.y);
          return `
  <line x1="${px}" y1="${oy}" x2="${px}" y2="${py}" class="grid"/>
  <line x1="${ox}" y1="${py}" x2="${px}" y2="${py}" class="grid"/>
  ${xTick}
  ${yTick}
  <circle cx="${px}" cy="${py}" r="4.5" class="point"/>
  <text x="${px}" y="${py - 10}" text-anchor="middle" font-weight="bold" font-size="11">${lbl || `P${idx + 1}`}</text>`;
        })
        .join('');

      return `<svg width="440" height="265" viewBox="0 0 440 265" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <defs>
    <marker id="arrow-st" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="#1e293b"/>
    </marker>
  </defs>
  <style>
    text { font-family: 'Times New Roman', 'Tinos', serif; font-size: 13px; fill: #1e293b; }
    .axis { stroke: #1e293b; stroke-width: 1.8; fill: none; }
    .grid { stroke: #94a3b8; stroke-width: 1.2; stroke-dasharray: 4,4; }
    .graph-line { stroke: #2563eb; stroke-width: 2.6; fill: none; stroke-linecap: round; stroke-linejoin: round; }
    .point { fill: #dc2626; stroke: #ffffff; stroke-width: 1.5; }
  </style>
  <line x1="48" y1="${oy}" x2="395" y2="${oy}" class="axis" marker-end="url(#arrow-st)"/>
  <text x="402" y="${oy + 4}" font-weight="bold">${xAxisLabel}</text>
  <line x1="${ox}" y1="225" x2="${ox}" y2="22" class="axis" marker-end="url(#arrow-st)"/>
  <text x="42" y="18" font-weight="bold">${yAxisLabel}</text>
  <text x="${ox - 12}" y="${oy + 16}" font-weight="bold">O</text>
  <path d="${pathD}" class="graph-line"/>
  <circle cx="${ox}" cy="${oy}" r="3.5" class="point"/>
  ${gridAndLabels}
</svg>`;
    }

    return '';
  }

  // ==========================================
  // 6. MÔN TOÁN HỌC (HÌNH HỌC, ĐỒ THỊ, BẢNG BIẾN THIÊN) - PHÂN TÍCH ĐÚNG TÊN ĐỈNH & DỮ KIỆN
  // ==========================================

  // 6.1. BẢNG BIẾN THIÊN (Chỉ vẽ khi trích xuất được nghiệm thực tế; không ép mẫu -1 và 2 sai dữ kiện đề!)
  if (
    combined.includes('bảng biến thiên') ||
    combined.includes('bảng xét dấu') ||
    combined.includes('chiều biến thiên')
  ) {
    const critMatches = Array.from(
      questionText.matchAll(/\bx\s*=\s*(-?\d+(?:[.,]\d+)?)\b/gi)
    ).map((m) => parseFloat(m[1].replace(',', '.')));
    const uniqueRoots = Array.from(new Set(critMatches)).sort((a, b) => a - b);
    if (uniqueRoots.length !== 2) {
      return '';
    }
    const [r1, r2] = uniqueRoots;
    return `<svg width="430" height="230" viewBox="0 0 430 230" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <defs>
    <marker id="arr-bbt" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="#2563eb"/>
    </marker>
  </defs>
  <rect x="25" y="20" width="380" height="185" rx="4" stroke="#334155" stroke-width="1.5" fill="#ffffff"/>
  <line x1="25" y1="65" x2="405" y2="65" stroke="#334155" stroke-width="1.5"/>
  <line x1="25" y1="110" x2="405" y2="110" stroke="#334155" stroke-width="1.5"/>
  <line x1="85" y1="20" x2="85" y2="205" stroke="#334155" stroke-width="1.5"/>
  <text x="55" y="48" font-family="Times New Roman, Tinos, serif" font-size="16" font-style="italic" font-weight="bold" text-anchor="middle" fill="#0f172a">x</text>
  <text x="55" y="93" font-family="Times New Roman, Tinos, serif" font-size="16" font-style="italic" font-weight="bold" text-anchor="middle" fill="#0f172a">y'</text>
  <text x="55" y="162" font-family="Times New Roman, Tinos, serif" font-size="16" font-style="italic" font-weight="bold" text-anchor="middle" fill="#0f172a">y</text>
  <text x="110" y="48" font-family="Times New Roman, Tinos, serif" font-size="14" text-anchor="middle" fill="#0f172a">-∞</text>
  <text x="190" y="48" font-family="Times New Roman, Tinos, serif" font-size="14" font-weight="bold" text-anchor="middle" fill="#0f172a">${r1}</text>
  <text x="290" y="48" font-family="Times New Roman, Tinos, serif" font-size="14" font-weight="bold" text-anchor="middle" fill="#0f172a">${r2}</text>
  <text x="375" y="48" font-family="Times New Roman, Tinos, serif" font-size="14" text-anchor="middle" fill="#0f172a">+∞</text>
  <text x="145" y="93" font-family="Times New Roman, Tinos, serif" font-size="16" font-weight="bold" text-anchor="middle" fill="#16a34a">+</text>
  <text x="190" y="93" font-family="Times New Roman, Tinos, serif" font-size="14" text-anchor="middle" fill="#0f172a">0</text>
  <text x="240" y="93" font-family="Times New Roman, Tinos, serif" font-size="16" font-weight="bold" text-anchor="middle" fill="#dc2626">-</text>
  <text x="290" y="93" font-family="Times New Roman, Tinos, serif" font-size="14" text-anchor="middle" fill="#0f172a">0</text>
  <text x="335" y="93" font-family="Times New Roman, Tinos, serif" font-size="16" font-weight="bold" text-anchor="middle" fill="#16a34a">+</text>
  <text x="105" y="190" font-family="Times New Roman, Tinos, serif" font-size="13" text-anchor="middle" fill="#0f172a">-∞</text>
  <line x1="115" y1="180" x2="180" y2="135" stroke="#2563eb" stroke-width="2" marker-end="url(#arr-bbt)"/>
  <text x="190" y="130" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" text-anchor="middle" fill="#2563eb">y(${r1})</text>
  <line x1="200" y1="135" x2="280" y2="180" stroke="#2563eb" stroke-width="2" marker-end="url(#arr-bbt)"/>
  <text x="290" y="195" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" text-anchor="middle" fill="#dc2626">y(${r2})</text>
  <line x1="300" y1="180" x2="365" y2="135" stroke="#2563eb" stroke-width="2" marker-end="url(#arr-bbt)"/>
  <text x="380" y="130" font-family="Times New Roman, Tinos, serif" font-size="13" text-anchor="middle" fill="#0f172a">+∞</text>
</svg>`;
  }

  // 6.2. HÌNH HỌC KHÔNG GIAN (Phân biệt S.ABCD vs S.ABC & trích xuất tên đỉnh thực tế)
  if (
    combined.includes('hình chóp') ||
    combined.includes('s.abc') ||
    combined.includes('lăng trụ') ||
    combined.includes('thể tích khối')
  ) {
    const quadMatch = questionText.match(/\b([A-Z])\.([A-Z]{4})\b/);
    if (quadMatch) {
      const top = quadMatch[1];
      const base = quadMatch[2];
      return `<svg width="400" height="250" viewBox="0 0 400 250" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <style>
    text { font-family: 'Times New Roman', 'Tinos', serif; font-size: 14px; font-weight: bold; fill: #0f172a; }
    .solid { stroke: #0f172a; stroke-width: 1.8; fill: none; stroke-linecap: round; }
    .dashed { stroke: #64748b; stroke-width: 1.5; stroke-dasharray: 4,4; fill: none; }
  </style>
  <line x1="120" y1="35" x2="120" y2="160" class="solid"/>
  <line x1="120" y1="35" x2="70" y2="215" class="solid"/>
  <line x1="120" y1="35" x2="260" y2="215" class="solid"/>
  <line x1="120" y1="35" x2="320" y2="160" class="solid"/>
  <line x1="70" y1="215" x2="260" y2="215" class="solid"/>
  <line x1="260" y1="215" x2="320" y2="160" class="solid"/>
  <line x1="120" y1="160" x2="70" y2="215" class="dashed"/>
  <line x1="120" y1="160" x2="320" y2="160" class="dashed"/>
  <polyline points="120,148 132,148 132,160" class="dashed" stroke="#dc2626"/>
  <text x="120" y="25" text-anchor="middle">${top}</text>
  <text x="106" y="158">${base[0]}</text>
  <text x="55" y="223">${base[1]}</text>
  <text x="266" y="226">${base[2]}</text>
  <text x="328" y="165">${base[3]}</text>
</svg>`;
    }

    const triMatch = questionText.match(/\b([A-Z])\.([A-Z]{3})\b/);
    const top = triMatch ? triMatch[1] : 'S';
    const base = triMatch ? triMatch[2] : 'ABC';
    return `<svg width="400" height="250" viewBox="0 0 400 250" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <style>
    text { font-family: 'Times New Roman', 'Tinos', serif; font-size: 14px; font-weight: bold; fill: #0f172a; }
    .solid { stroke: #0f172a; stroke-width: 1.8; fill: none; stroke-linecap: round; }
    .dashed { stroke: #64748b; stroke-width: 1.5; stroke-dasharray: 4,4; fill: none; }
  </style>
  <line x1="200" y1="30" x2="80" y2="180" class="solid"/>
  <line x1="200" y1="30" x2="210" y2="220" class="solid"/>
  <line x1="200" y1="30" x2="320" y2="180" class="solid"/>
  <line x1="80" y1="180" x2="210" y2="220" class="solid"/>
  <line x1="210" y1="220" x2="320" y2="180" class="solid"/>
  <line x1="80" y1="180" x2="320" y2="180" class="dashed"/>
  <line x1="200" y1="30" x2="200" y2="180" class="dashed" stroke="#dc2626" stroke-width="1.8"/>
  <polyline points="200,172 208,172 208,180" class="dashed" stroke="#dc2626"/>
  <text x="197" y="22" text-anchor="middle">${top}</text>
  <text x="65" y="185">${base[0]}</text>
  <text x="210" y="238" text-anchor="middle">${base[1]}</text>
  <text x="328" y="185">${base[2]}</text>
  <text x="205" y="196" fill="#dc2626">H</text>
</svg>`;
  }

  // 6.3. HÌNH HỌC PHẲNG: Trích xuất đúng tên tâm đường tròn, bán kính & đỉnh tam giác vuông/thường
  if (combined.includes('đường tròn') || combined.includes('hình tròn')) {
    const centerMatch = questionText.match(/tâm\s+([A-Z])\b|\(\s*([A-Z])\s*[;,]\s*[Rr0-9]/i);
    const centerName = (centerMatch?.[1] || centerMatch?.[2] || 'O').toUpperCase();
    const rMatch = questionText.match(/(?:bán\s*kính|R\s*=)\s*(\d+(?:[.,]\d+)?\s*(?:cm|dm|m)?)/i);
    const rLabel = rMatch ? `R = ${rMatch[1].trim()}` : 'R';
    return `<svg width="360" height="240" viewBox="0 0 360 240" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <circle cx="180" cy="120" r="80" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
  <circle cx="180" cy="120" r="3" fill="#dc2626"/>
  <line x1="180" y1="120" x2="260" y2="120" stroke="#2563eb" stroke-width="1.8"/>
  <text x="172" y="114" font-family="Times New Roman, Tinos, serif" font-size="14" font-weight="bold" fill="#dc2626">${centerName}</text>
  <text x="220" y="112" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" text-anchor="middle" fill="#2563eb">${rLabel}</text>
</svg>`;
  }

  if (
    combined.includes('tam giác') ||
    combined.includes('đường cao') ||
    combined.includes('góc vuông') ||
    combined.includes('pytago')
  ) {
    const triNameMatch = questionText.match(/tam\s*giác\s*(?:vuông\s*|cân\s*|đều\s*)?([A-Z]{3})\b/i);
    const v = triNameMatch ? triNameMatch[1].toUpperCase() : 'ABC';
    const altMatch = questionText.match(/đường\s*cao\s*([A-Z])([A-Z])\b/i);
    const foot = altMatch ? altMatch[2].toUpperCase() : 'H';
    const rightAtMatch = questionText.match(/vuông\s*(?:cân\s*)?tại\s*([A-Z])\b/i);
    if (rightAtMatch) {
      const rVtx = rightAtMatch[1].toUpperCase();
      const others = v.split('').filter((ch) => ch !== rVtx);
      const topV = others[0] || v[1] || 'B';
      const rightV = others[1] || v[2] || 'C';
      return `<svg width="400" height="240" viewBox="0 0 400 240" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <polygon points="100,45 100,195 310,195" stroke="#0f172a" stroke-width="2" fill="#f8fafc"/>
  <polyline points="100,181 114,181 114,195" stroke="#dc2626" stroke-width="1.6" fill="none"/>
  <text x="86" y="198" font-family="Times New Roman, Tinos, serif" font-size="14" font-weight="bold" fill="#0f172a">${rVtx}</text>
  <text x="96" y="37" font-family="Times New Roman, Tinos, serif" font-size="14" font-weight="bold" fill="#0f172a">${topV}</text>
  <text x="318" y="200" font-family="Times New Roman, Tinos, serif" font-size="14" font-weight="bold" fill="#0f172a">${rightV}</text>
</svg>`;
    }
    return `<svg width="400" height="240" viewBox="0 0 400 240" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <polygon points="180,40 60,200 340,200" stroke="#0f172a" stroke-width="2" fill="#f8fafc"/>
  <line x1="180" y1="40" x2="180" y2="200" stroke="#dc2626" stroke-width="1.8" stroke-dasharray="4,3"/>
  <polyline points="180,188 192,188 192,200" stroke="#dc2626" stroke-width="1.5" fill="none"/>
  <text x="180" y="30" text-anchor="middle" font-family="Times New Roman, Tinos, serif" font-size="14" font-weight="bold" fill="#0f172a">${v[0]}</text>
  <text x="45" y="210" font-family="Times New Roman, Tinos, serif" font-size="14" font-weight="bold" fill="#0f172a">${v[1]}</text>
  <text x="345" y="210" font-family="Times New Roman, Tinos, serif" font-size="14" font-weight="bold" fill="#0f172a">${v[2]}</text>
  <text x="180" y="220" text-anchor="middle" font-family="Times New Roman, Tinos, serif" font-size="14" font-weight="bold" fill="#dc2626">${foot}</text>
</svg>`;
  }

  // 6.4. ĐỒ THỊ TOÁN HỌC OXY (Vẽ đúng các điểm tọa độ trích từ đề bài, hỗ trợ nhiều điểm)
  if (combined.includes('đồ thị') || combined.includes('oxy') || combined.includes('tọa độ') || combined.includes('toạ độ')) {
    const ptMatches = Array.from(questionText.matchAll(/([A-Z])?\s*\(\s*(-?\d+(?:[.,]\d+)?)\s*[;,]\s*(-?\d+(?:[.,]\d+)?)\s*\)/g))
      .map((m) => ({
        name: m[1] || '',
        x: parseFloat(m[2].replace(',', '.')),
        y: parseFloat(m[3].replace(',', '.')),
      }))
      .filter((p) => !isNaN(p.x) && !isNaN(p.y))
      .slice(0, 4);
    if (ptMatches.length === 0) return '';
    const hasNeg = ptMatches.some((p) => p.x < 0 || p.y < 0);
    const ox = hasNeg ? 210 : 75;
    const oy = hasNeg ? 130 : 195;
    const maxAbsX = Math.max(1, ...ptMatches.map((p) => Math.abs(p.x)));
    const maxAbsY = Math.max(1, ...ptMatches.map((p) => Math.abs(p.y)));
    const scaleX = (hasNeg ? 140 : 270) / maxAbsX;
    const scaleY = (hasNeg ? 90 : 145) / maxAbsY;
    const mapped = ptMatches
      .map((p) => ({
        ...p,
        gx: Math.round(ox + p.x * scaleX),
        gy: Math.round(oy - p.y * scaleY),
      }))
      .sort((a, b) => a.gx - b.gx);
    const linePath = mapped.length >= 2
      ? `<polyline points="${mapped.map((p) => `${p.gx},${p.gy}`).join(' ')}" stroke="#2563eb" stroke-width="2.4" fill="none"/>`
      : `<line x1="${ox}" y1="${oy}" x2="${mapped[0].gx}" y2="${mapped[0].gy}" stroke="#2563eb" stroke-width="2.4"/>`;
    const pointsSvg = mapped
      .map((p, idx) => {
        const lbl = p.name ? `${p.name}(${p.x}; ${p.y})` : `(${p.x}; ${p.y})`;
        return `
  <line x1="${p.gx}" y1="${oy}" x2="${p.gx}" y2="${p.gy}" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4,4"/>
  <line x1="${ox}" y1="${p.gy}" x2="${p.gx}" y2="${p.gy}" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4,4"/>
  <text x="${p.gx}" y="${oy + 15}" text-anchor="middle" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" fill="#1e293b">${p.x}</text>
  <text x="${ox - 8}" y="${p.gy + 4}" text-anchor="end" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" fill="#1e293b">${p.y}</text>
  <circle cx="${p.gx}" cy="${p.gy}" r="4.5" fill="#dc2626" stroke="#ffffff" stroke-width="1.5"/>
  <text x="${p.gx}" y="${p.gy - 10 + (idx % 2 === 1 ? -4 : 0)}" text-anchor="middle" font-family="Times New Roman, Tinos, serif" font-size="12" font-weight="bold" fill="#1e293b">${lbl}</text>`;
      })
      .join('');

    return `<svg width="420" height="250" viewBox="0 0 420 250" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <defs>
    <marker id="arrow2" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="#1e293b"/>
    </marker>
  </defs>
  <line x1="35" y1="${oy}" x2="385" y2="${oy}" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow2)"/>
  <text x="392" y="${oy + 4}" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" fill="#1e293b">x</text>
  <line x1="${ox}" y1="225" x2="${ox}" y2="20" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow2)"/>
  <text x="${ox - 12}" y="22" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" fill="#1e293b">y</text>
  <text x="${ox - 12}" y="${oy + 15}" font-family="Times New Roman, Tinos, serif" font-size="13" font-weight="bold" fill="#1e293b">O</text>
  ${linePath}
  ${pointsSvg}
</svg>`;
  }

  // Không ép vẽ đồ thị A(2, 4) sai lệch cho những câu hỏi cần hình thực tế hoặc chưa xác định
  return '';
}

/**
 * Làm sạch "Yêu cầu cần đạt":
 * 1. Loại bỏ triệt để các mã kí hiệu tham chiếu CT GDPT như (8.1.1.1e; 8.1.1.1f), (8.1.1.3a; 8.1.1.3b), [8.1.2a]
 * 2. Xuống dòng rõ ràng sau mỗi yêu cầu cần đạt với dấu gạch đầu dòng '-'
 */
export function cleanLearningObjectives(text: string): string {
  if (!text) return '';

  // 1. Loại bỏ các mã kí hiệu dạng (8.1.1.1e; 8.1.1.1f), [8.1.1.1a] hoặc mã câu hỏi (C1, C2, C3), (Câu 1, Câu 2)
  let cleaned = text
    .replace(/\s*[\(\[]\s*(?:C|Câu\s*)\d+(?:\s*[,;\-–]\s*(?:C|Câu\s*)?\d+)*\s*[\)\]]/gi, '')
    .replace(/^(?:Nhận biết|Thông hiểu|Vận dụng cao|Vận dụng)\s*:\s*(?:[\(\[][^)\]]*[\)\]])?\s*/gim, '')
    .replace(/\s*[\(\[]\s*(\d+(\.\d+)+[a-z]?(\s*[,;]\s*\d+(\.\d+)+[a-z]?)*)\s*[\)\]]/gi, '')
    .replace(/\s*[\(\[]\s*[a-z0-9]+(\.[a-z0-9]+){2,}\s*[\)\]]/gi, '')
    .replace(/\s*[\(\[]\s*\d+\.\d+.*?\s*[\)\]]/gi, '');

  // 2. Loại bỏ các câu dẫn thừa kiểu "Nhận biết, nêu được các kiến thức trọng tâm theo yêu cầu cần đạt:", "Vận dụng cao giải quyết tình huống thực tiễn về:"
  cleaned = cleaned
    .replace(
      /(?:^|\n)\s*[-•+*]?\s*(?:Nhận biết,\s*nêu được các kiến thức trọng tâm theo yêu cầu cần đạt|Nhận biết,\s*nêu được kiến thức cốt lõi|Hiểu,\s*giải thích và phân tích được các nội dung theo yêu cầu cần đạt|Vận dụng giải bài tập và xử lí tình huống thực tế theo yêu cầu cần đạt|Vận dụng cao giải quyết tình huống thực tiễn về)\s*:\s*/gi,
      '\n- '
    )
    .replace(
      /(?:^|\n)\s*[-•+*]?\s*(?:Nhận biết|Thông hiểu|Hiểu|Vận dụng cao|Vận dụng)[^:\n]{0,90}theo yêu cầu cần đạt\s*:\s*/gi,
      '\n- '
    );

  // 3. Tách từng dòng hoặc câu yêu cầu thành các dòng riêng biệt
  const lines = cleaned.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const resultLines: string[] = [];

  for (const line of lines) {
    // Nếu trong 1 dòng có nhiều dấu gạch đầu dòng hoặc câu hoàn chỉnh tiếp nối
    const subItems = line.split(/(?<=[.;])\s*(?=[-•+*]|\b[A-ZÀ-Ỹ])/);
    for (let item of subItems) {
      item = item.trim();
      if (!item) continue;
      // Chuẩn hóa gạch đầu dòng và bỏ câu dẫn nếu còn sót ở đầu mỗi ý
      item = item
        .replace(/^[-•+*]\s*/, '')
        .replace(
          /^(?:Nhận biết,\s*nêu được các kiến thức trọng tâm theo yêu cầu cần đạt|Nhận biết,\s*nêu được kiến thức cốt lõi|Hiểu,\s*giải thích và phân tích được các nội dung theo yêu cầu cần đạt|Vận dụng giải bài tập và xử lí tình huống thực tế theo yêu cầu cần đạt|Vận dụng cao giải quyết tình huống thực tiễn về)\s*:\s*/i,
          ''
        )
        .replace(/^(?:Nhận biết|Thông hiểu|Hiểu|Vận dụng cao|Vận dụng)[^:\n]{0,90}theo yêu cầu cần đạt\s*:\s*/i, '')
        .trim();
      if (item) {
        const capitalized = item.charAt(0).toUpperCase() + item.slice(1);
        resultLines.push(`- ${capitalized}`);
      }
    }
  }

  return resultLines.join('\n');
}


