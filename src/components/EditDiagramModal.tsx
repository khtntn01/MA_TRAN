import React, { useState, useEffect } from 'react';
import {
  X,
  Check,
  Eye,
  Code2,
  Sliders,
  RotateCcw,
  Sparkles,
  Info,
  Layers,
  Send,
  Loader2,
  Activity,
  Zap,
  HelpCircle,
  Lightbulb,
  Type,
  Trash2,
  Plus,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Image as ImageIcon,
  Globe,
  Search,
  Wand2,
} from 'lucide-react';
import { sanitizeAndFixSvg, fixVietnameseText, generateSvgForQuestion } from '../utils/vietnameseHelper';
import { safeApiCall } from '../utils/apiHelper';
import { searchWikimediaCommonsImages, WebImageSearchResult } from '../utils/diagramRepairAndWebImage';

interface EditDiagramModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (newSvg: string, newCaption: string, newImageUrl?: string) => void;
  questionNumber?: number;
  initialSvg?: string;
  initialImageUrl?: string;
  initialCaption?: string;
  questionText?: string;
  subject?: string;
  grade?: string;
}

type DiagramCategory = 'math_oxy' | 'physics_motion' | 'circuit' | 'lens' | 'geometry';

interface SvgTextItem {
  id: string;
  text: string;
  x: number;
  y: number;
  fontSize?: string;
  fontWeight?: string;
}

// Helper: Phân tích danh sách các thẻ <text> trong SVG
function parseSvgTexts(svg: string): SvgTextItem[] {
  if (!svg) return [];
  const items: SvgTextItem[] = [];
  const textRegex = /<text\s+([^>]*?)>([\s\S]*?)<\/text>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = textRegex.exec(svg)) !== null) {
    const attrs = match[1];
    const content = match[2].trim();

    const xMatch = attrs.match(/\bx\s*=\s*["']([^"']+)["']/i);
    const yMatch = attrs.match(/\by\s*=\s*["']([^"']+)["']/i);
    const fontMatch = attrs.match(/\bfont-size\s*=\s*["']([^"']+)["']/i);
    const weightMatch = attrs.match(/\bfont-weight\s*=\s*["']([^"']+)["']/i);

    const x = xMatch ? parseFloat(xMatch[1]) : 0;
    const y = yMatch ? parseFloat(yMatch[1]) : 0;

    items.push({
      id: `txt_${idx++}`,
      text: content,
      x: isNaN(x) ? 0 : x,
      y: isNaN(y) ? 0 : y,
      fontSize: fontMatch ? fontMatch[1] : undefined,
      fontWeight: weightMatch ? weightMatch[1] : undefined,
    });
  }
  return items;
}

// Helper: Cập nhật text hoặc toạ độ text trong SVG
function updateSvgText(svg: string, textId: string, newText: string, newX?: number, newY?: number): string {
  const textRegex = /<text\s+([^>]*?)>([\s\S]*?)<\/text>/gi;
  let idx = 0;
  return svg.replace(textRegex, (fullMatch, attrs, content) => {
    const currentId = `txt_${idx++}`;
    if (currentId !== textId) return fullMatch;

    let updatedAttrs = attrs;
    if (newX !== undefined) {
      if (/\bx\s*=\s*["'][^"']+["']/i.test(updatedAttrs)) {
        updatedAttrs = updatedAttrs.replace(/\bx\s*=\s*["'][^"']+["']/i, `x="${newX}"`);
      } else {
        updatedAttrs = `${updatedAttrs} x="${newX}"`;
      }
    }
    if (newY !== undefined) {
      if (/\by\s*=\s*["'][^"']+["']/i.test(updatedAttrs)) {
        updatedAttrs = updatedAttrs.replace(/\by\s*=\s*["'][^"']+["']/i, `y="${newY}"`);
      } else {
        updatedAttrs = `${updatedAttrs} y="${newY}"`;
      }
    }
    return `<text ${updatedAttrs}>${newText}</text>`;
  });
}

// Helper: Xóa 1 thẻ <text> khỏi SVG
function deleteSvgText(svg: string, textId: string): string {
  const textRegex = /<text\s+([^>]*?)>([\s\S]*?)<\/text>/gi;
  let idx = 0;
  return svg.replace(textRegex, (fullMatch) => {
    const currentId = `txt_${idx++}`;
    if (currentId === textId) return '';
    return fullMatch;
  });
}

// Helper: Thêm 1 thẻ <text> mới vào SVG
function addSvgText(svg: string, text: string, x: number, y: number): string {
  const newElement = `  <text x="${x}" y="${y}" font-family="'Times New Roman', serif" font-size="13" font-weight="bold" fill="#1e293b">${text}</text>\n`;
  if (svg.includes('</svg>')) {
    return svg.replace('</svg>', `${newElement}</svg>`);
  }
  return `${svg}\n${newElement}`;
}

// Helper: Sinh gợi ý yêu cầu nhanh AI thông minh bám sát ĐÚNG câu hỏi, số liệu và loại hình
function getDynamicSuggestions(
  questionNumber?: number,
  questionText = '',
  subject = '',
  caption = '',
  currentSvg = ''
): string[] {
  const combined = `${questionText} ${caption} ${subject} ${currentSvg}`.toLowerCase();
  const qNumStr = questionNumber ? `Câu ${questionNumber}` : 'câu hỏi';

  // Trích xuất số liệu / điểm toạ độ / đơn vị từ câu hỏi
  const coordMatches = questionText.match(/\((-?\d+(?:[.,]\d+)?)[;,]\s*(-?\d+(?:[.,]\d+)?)\)/g) || [];
  const unitMatches = questionText.match(/\b\d+(?:[.,]\d+)?\s*(?:m\/s²?|km\/h|cm|m|s|giây|phút|giờ|Hz|rad\/s|V|A|mA|Ω|ôm|kg|N|J|W)\b/gi) || [];
  const pointMatches = questionText.match(/\b(?:S\.ABCD|S\.ABC|ABC\.A'B'C'|ABCD|ABC)\b/g) || [];

  const foundDataStr = [
    coordMatches.length > 0 ? `toạ độ ${coordMatches.slice(0, 2).join(', ')}` : '',
    unitMatches.length > 0 ? `dữ kiện ${unitMatches.slice(0, 2).join(', ')}` : '',
    pointMatches.length > 0 ? `hình ${pointMatches[0]}` : '',
  ].filter(Boolean).join(', ');

  // 1. Nếu là đồ thị chuyển động / vật lí
  if (
    combined.includes('chuyển động') ||
    combined.includes('v-t') ||
    combined.includes('s-t') ||
    combined.includes('độ dịch chuyển') ||
    combined.includes('quãng đường') ||
    combined.includes('vận tốc') ||
    combined.includes('gia tốc')
  ) {
    const dataPart = foundDataStr ? ` theo ${foundDataStr}` : ' đi qua mốc toạ độ (2, 4) và (4, 8)';
    return [
      `Vẽ đồ thị chuyển động cho ${qNumStr}${dataPart}, có đường gióng nét đứt chuẩn xác`,
      `Đổi nhãn trục hoành thành t (s) và trục tung thành v (m/s) cho ${qNumStr}`,
      `Vẽ đồ thị quãng đường s-t cho ${qNumStr} gồm 2 giai đoạn: chuyển động thẳng đều và đứng yên`,
      `Thêm đường nét đứt gióng từ các mốc toạ độ vuông góc vào hai trục cho ${qNumStr}`,
      `Vẽ lại đồ thị sắc nét chuẩn mực giáo khoa bám sát 100% dữ kiện ${qNumStr}`,
    ];
  }

  // 2. Nếu là dao động điều hoà / sóng
  if (
    combined.includes('dao động') ||
    combined.includes('điều hòa') ||
    combined.includes('chu kì') ||
    combined.includes('biên độ') ||
    combined.includes('sóng')
  ) {
    return [
      `Vẽ đồ thị dao động điều hòa li độ x-t hình sin cho ${qNumStr} có biên độ và chu kì đúng đề bài`,
      `Đánh dấu rõ vị trí cân bằng O và các điểm cực đại biên độ A, -A cho ${qNumStr}`,
      `Vẽ sóng cơ hình sin truyền theo trục Ox, đánh dấu rõ bước sóng λ cho ${qNumStr}`,
      `Thêm các đường gióng nét đứt tại các thời điểm đặc biệt t = T/4, T/2 của ${qNumStr}`,
      `Vẽ lại hình ảnh với độ tương phản cao, phông chữ chuẩn giáo dục cho ${qNumStr}`,
    ];
  }

  // 3. Nếu là sơ đồ mạch điện
  if (
    combined.includes('mạch điện') ||
    combined.includes('điện trở') ||
    combined.includes('ampe') ||
    combined.includes('vôn') ||
    combined.includes('khoá k') ||
    combined.includes('nguồn điện')
  ) {
    return [
      `Vẽ sơ đồ mạch điện chuẩn cho ${qNumStr} gồm nguồn điện, khoá K đóng và các điện trở theo đề bài`,
      `Vẽ mạch điện gồm hai điện trở song song, có vôn kế và ampe kế đo mạch cho ${qNumStr}`,
      `Đánh dấu rõ cực dương (+), cực âm (-) của nguồn và chiều dòng điện cho ${qNumStr}`,
      `Thêm bóng đèn Đ và biến trở con chạy nối tiếp vào mạch điện của ${qNumStr}`,
      `Vẽ sơ đồ mạch điện rõ nét chuẩn mực vật lí cho ${qNumStr}`,
    ];
  }

  // 4. Nếu là thấu kính / quang học
  if (
    combined.includes('thấu kính') ||
    combined.includes('tiêu cự') ||
    combined.includes('quang tâm') ||
    combined.includes('vật sáng') ||
    combined.includes('ảnh thật') ||
    combined.includes('ảnh ảo')
  ) {
    return [
      `Vẽ thấu kính hội tụ, quang tâm O, tiêu cự f và vật sáng AB cho ảnh thật A'B' cho ${qNumStr}`,
      `Vẽ đường truyền của 2 tia sáng đặc biệt qua quang tâm O và song song trục chính cho ${qNumStr}`,
      `Vẽ thấu kính phân kì, vật sáng AB đặt trước thấu kính cho ảnh ảo A'B' cho ${qNumStr}`,
      `Đánh dấu đầy đủ tên các điểm: O, F, F', vật AB và ảnh A'B' cho ${qNumStr}`,
      `Vẽ hình quang học sắc nét, các tia sáng có mũi tên chỉ chiều truyền cho ${qNumStr}`,
    ];
  }

  // 5. Nếu là hình học không gian
  if (
    combined.includes('hình chóp') ||
    combined.includes('lăng trụ') ||
    combined.includes('thể tích') ||
    combined.includes('khối chóp') ||
    combined.includes('tam giác') ||
    combined.includes('hình thang')
  ) {
    const shapeLabel = pointMatches[0] || 'S.ABC';
    return [
      `Vẽ hình chóp ${shapeLabel} cho ${qNumStr} có đường cao SH nét đứt vuông góc mặt đáy`,
      `Vẽ hình lăng trụ đứng có các cạnh khuất nét đứt chuẩn xác cho ${qNumStr}`,
      `Thêm ký hiệu góc vuông tại chân đường cao và các đỉnh của đáy cho ${qNumStr}`,
      `Đánh dấu đầy đủ tên các đỉnh chữ in hoa A, B, C, S rõ ràng cho ${qNumStr}`,
      `Vẽ hình không gian chuẩn xác, tỉ lệ trực quan cho ${qNumStr}`,
    ];
  }

  // 6. Nếu là đồ thị hàm số Oxy / Toán
  if (
    combined.includes('parabol') ||
    combined.includes('hàm số') ||
    combined.includes('toạ độ') ||
    combined.includes('trục oxy') ||
    combined.includes('giao điểm') ||
    combined.includes('đường thẳng')
  ) {
    const ptLabel = coordMatches[0] ? `điểm ${coordMatches[0]}` : 'điểm A(2, 4)';
    return [
      `Vẽ đồ thị hàm số đi qua gốc O và ${ptLabel} có đường gióng nét đứt cho ${qNumStr}`,
      `Vẽ Parabol y = ax² đỉnh tại gốc O và đi qua ${ptLabel} cho ${qNumStr}`,
      `Thêm các vạch chia số liệu 1, 2, 3 trên Ox và Oy có mũi tên trục cho ${qNumStr}`,
      `Làm nổi bật giao điểm của đồ thị và đường thẳng cắt trục cho ${qNumStr}`,
      `Vẽ đồ thị toạ độ Oxy sắc nét chuẩn mực giáo khoa cho ${qNumStr}`,
    ];
  }

  // Gợi ý chung bám sát nội dung câu hỏi
  const shortQuestion = questionText ? questionText.slice(0, 50).trim() + '...' : '';
  return [
    `Vẽ hình minh họa chuẩn xác đúng theo dữ kiện ${qNumStr}: "${shortQuestion}"`,
    `Vẽ hình ảnh rõ nét, đánh dấu các điểm và số liệu trọng tâm của ${qNumStr}`,
    `Thêm các đường gióng nét đứt và nhãn số liệu theo đúng câu hỏi ${qNumStr}`,
    `Vẽ sơ đồ khoa học sắc nét, các đường nét rõ ràng chuẩn mực giáo dục cho ${qNumStr}`,
  ];
}

export const EditDiagramModal: React.FC<EditDiagramModalProps> = ({
  isOpen,
  onClose,
  onSave,
  questionNumber,
  initialSvg,
  initialImageUrl,
  initialCaption,
  questionText = '',
  subject = '',
  grade = '',
}) => {
  const [activeTab, setActiveTab] = useState<'tools' | 'ai' | 'web_search' | 'code'>('tools');
  const [svgContent, setSvgContent] = useState<string>('');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [caption, setCaption] = useState<string>('');
  const [diagramCategory, setDiagramCategory] = useState<DiagramCategory>('math_oxy');

  // Web image search state
  const [webQuery, setWebQuery] = useState<string>('');
  const [webResults, setWebResults] = useState<WebImageSearchResult[]>([]);
  const [isSearchingWeb, setIsSearchingWeb] = useState<boolean>(false);
  const [webSearchError, setWebSearchError] = useState<string | null>(null);
  const [webQueryUsed, setWebQueryUsed] = useState<string>('');

  // Sub-tab in Tools: 'params' vs 'text_editor'
  const [toolsSubTab, setToolsSubTab] = useState<'params' | 'text_editor'>('params');

  // Text Elements parsed from SVG
  const [parsedTexts, setParsedTexts] = useState<SvgTextItem[]>([]);
  const [newTextVal, setNewTextVal] = useState<string>('');
  const [newTextX, setNewTextX] = useState<number>(200);
  const [newTextY, setNewTextY] = useState<number>(120);

  // AI Generation state
  const [aiPrompt, setAiPrompt] = useState<string>('');
  const [isAiGenerating, setIsAiGenerating] = useState<boolean>(false);
  const [isGoogleImgGenerating, setIsGoogleImgGenerating] = useState<boolean>(false);
  const [aiStatusNote, setAiStatusNote] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Specialized Tool Parameters
  // 1. Math Oxy params
  const [mathCurveType, setMathCurveType] = useState<'linear' | 'parabola' | 'sine'>('linear');
  const [pointX, setPointX] = useState<number>(2);
  const [pointY, setPointY] = useState<number>(4);
  const [xLabel, setXLabel] = useState<string>('x');
  const [yLabel, setYLabel] = useState<string>('y');

  // 2. Physics Motion params
  const [motionType, setMotionType] = useState<'s-t' | 'v-t'>('s-t');
  const [t1, setT1] = useState<number>(2);
  const [val1, setVal1] = useState<number>(4);
  const [t2, setT2] = useState<number>(4);
  const [val2, setVal2] = useState<number>(8);
  const [hasRestPhase, setHasRestPhase] = useState<boolean>(true);

  // 3. Electric Circuit params
  const [circuitType, setCircuitType] = useState<'series' | 'parallel'>('parallel');
  const [hasAmmeter, setHasAmmeter] = useState<boolean>(true);
  const [switchState, setSwitchState] = useState<'closed' | 'open'>('closed');
  const [r1Label, setR1Label] = useState<string>('R₁');
  const [r2Label, setR2Label] = useState<string>('R₂');

  // 4. Optics Lens params
  const [lensType, setLensType] = useState<'converging' | 'diverging'>('converging');
  const [objectHeight, setObjectHeight] = useState<number>(40);

  // 5. Geometry 3D params
  const [peakName, setPeakName] = useState<string>('S');
  const [showAltitude, setShowAltitude] = useState<boolean>(true);

  // Dynamic AI Suggestions tailored strictly to this question
  const dynamicSuggestions = getDynamicSuggestions(questionNumber, questionText, subject, initialCaption, initialSvg);

  // Lifecycle on modal open
  useEffect(() => {
    if (isOpen) {
      if (initialImageUrl && initialImageUrl.trim().length > 5) {
        setImageUrl(initialImageUrl.trim());
        setSvgContent('');
        setCaption(initialCaption || (questionNumber ? `Hình ảnh Câu ${questionNumber}` : 'Hình ảnh minh họa'));
      } else if (initialSvg && initialSvg.trim().length > 25 && initialSvg.includes('<svg')) {
        setImageUrl('');
        setSvgContent(initialSvg);
        setCaption(initialCaption || (questionNumber ? `Hình vẽ Câu ${questionNumber}` : 'Hình vẽ minh họa'));
      } else {
        setImageUrl('');
        setSvgContent('');
        setCaption(initialCaption || (questionNumber ? `Hình vẽ Câu ${questionNumber}` : ''));
      }
      setWebQuery(initialCaption || '');
      setWebResults([]);
      setWebSearchError(null);
      setAiStatusNote(null);
      setAiError(null);

      // Nhận diện loại hình phù hợp với nội dung câu hỏi
      const combined = `${questionText} ${initialCaption || ''} ${subject}`.toLowerCase();
      if (combined.includes('mạch điện') || combined.includes('điện trở') || combined.includes('ampe')) {
        setDiagramCategory('circuit');
      } else if (combined.includes('thấu kính') || combined.includes('quang tâm') || combined.includes('tiêu cự')) {
        setDiagramCategory('lens');
      } else if (combined.includes('hình chóp') || combined.includes('lăng trụ') || combined.includes('thể tích')) {
        setDiagramCategory('geometry');
      } else if (combined.includes('chuyển động') || combined.includes('v-t') || combined.includes('s-t') || combined.includes('vận tốc')) {
        setDiagramCategory('physics_motion');
        setXLabel('t (s)');
        setYLabel(combined.includes('vận tốc') ? 'v (m/s)' : 's (m)');
      } else {
        setDiagramCategory('math_oxy');
      }
    }
  }, [isOpen, initialSvg, initialCaption, questionText, questionNumber, subject]);

  // Cập nhật parsedTexts mỗi khi svgContent thay đổi
  useEffect(() => {
    if (svgContent) {
      setParsedTexts(parseSvgTexts(svgContent));
    } else {
      setParsedTexts([]);
    }
  }, [svgContent]);

  if (!isOpen) return null;

  // --- SVG BUILDERS ---
  const buildMathOxySvg = () => {
    const origX = 70;
    const origY = 190;
    const unitX = 65;
    const unitY = 30;
    const px = pointX;
    const py = pointY;
    const pixelPointX = origX + px * unitX;
    const pixelPointY = origY - py * unitY;

    if (mathCurveType === 'linear') {
      const slope = (pixelPointY - origY) / (pixelPointX - origX);
      const targetEndX = Math.min(380, pixelPointX + 40);
      const targetEndY = origY + slope * (targetEndX - origX);

      return `<svg width="420" height="250" viewBox="0 0 420 250" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <defs>
    <marker id="arrow-oxy" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="#1e293b"/>
    </marker>
  </defs>
  <line x1="45" y1="${origY}" x2="385" y2="${origY}" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow-oxy)"/>
  <text x="390" y="${origY + 4}" font-family="'Times New Roman', serif" font-size="13" font-weight="bold" fill="#1e293b">${xLabel}</text>
  <line x1="${origX}" y1="215" x2="${origX}" y2="25" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow-oxy)"/>
  <text x="${origX - 15}" y="22" font-family="'Times New Roman', serif" font-size="13" font-weight="bold" fill="#1e293b">${yLabel}</text>
  <text x="${origX - 14}" y="${origY + 15}" font-family="'Times New Roman', serif" font-size="13" font-weight="bold" fill="#1e293b">O</text>
  <line x1="${pixelPointX}" y1="${origY}" x2="${pixelPointX}" y2="${pixelPointY}" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4,4"/>
  <line x1="${origX}" y1="${pixelPointY}" x2="${pixelPointX}" y2="${pixelPointY}" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4,4"/>
  <line x1="${pixelPointX}" y1="${origY}" x2="${pixelPointX}" y2="${origY - 4}" stroke="#1e293b" stroke-width="1.5"/>
  <text x="${pixelPointX}" y="${origY + 16}" text-anchor="middle" font-family="'Times New Roman', serif" font-size="13" font-weight="bold" fill="#1e293b">${px}</text>
  <line x1="${origX}" y1="${pixelPointY}" x2="${origX + 4}" y2="${pixelPointY}" stroke="#1e293b" stroke-width="1.5"/>
  <text x="${origX - 8}" y="${pixelPointY + 4}" text-anchor="end" font-family="'Times New Roman', serif" font-size="13" font-weight="bold" fill="#1e293b">${py}</text>
  <line x1="${origX}" y1="${origY}" x2="${targetEndX.toFixed(1)}" y2="${targetEndY.toFixed(1)}" stroke="#2563eb" stroke-width="2.6" stroke-linecap="round"/>
  <circle cx="${pixelPointX}" cy="${pixelPointY}" r="4.5" fill="#dc2626" stroke="#ffffff" stroke-width="1.5"/>
  <text x="${pixelPointX}" y="${pixelPointY - 10}" text-anchor="middle" font-family="'Times New Roman', serif" font-size="13" font-weight="bold" fill="#1e293b">A(${px}, ${py})</text>
</svg>`;
    } else if (mathCurveType === 'parabola') {
      const centerX = 210;
      const centerY = 190;
      const ptPx = centerX + px * 35;
      const ptPy = centerY - py * 25;
      const ptPxLeft = centerX - px * 35;

      return `<svg width="420" height="250" viewBox="0 0 420 250" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <defs>
    <marker id="arrow-para" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="#1e293b"/>
    </marker>
  </defs>
  <line x1="30" y1="${centerY}" x2="390" y2="${centerY}" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow-para)"/>
  <text x="395" y="${centerY + 4}" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">${xLabel}</text>
  <line x1="${centerX}" y1="215" x2="${centerX}" y2="25" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow-para)"/>
  <text x="${centerX - 15}" y="22" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">${yLabel}</text>
  <text x="${centerX - 14}" y="${centerY + 15}" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">O</text>
  <line x1="${ptPx}" y1="${centerY}" x2="${ptPx}" y2="${ptPy}" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4,4"/>
  <line x1="${centerX}" y1="${ptPy}" x2="${ptPx}" y2="${ptPy}" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4,4"/>
  <line x1="${ptPxLeft}" y1="${centerY}" x2="${ptPxLeft}" y2="${ptPy}" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4,4"/>
  <line x1="${ptPxLeft}" y1="${ptPy}" x2="${centerX}" y2="${ptPy}" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4,4"/>
  <text x="${ptPx}" y="${centerY + 16}" text-anchor="middle" font-family="'Times New Roman', serif" font-size="12" font-weight="bold">${px}</text>
  <text x="${ptPxLeft}" y="${centerY + 16}" text-anchor="middle" font-family="'Times New Roman', serif" font-size="12" font-weight="bold">-${px}</text>
  <text x="${centerX - 8}" y="${ptPy + 4}" text-anchor="end" font-family="'Times New Roman', serif" font-size="12" font-weight="bold">${py}</text>
  <path d="M 120 40 Q ${centerX} ${centerY + 20} 300 40" stroke="#2563eb" stroke-width="2.6" fill="none"/>
  <circle cx="${ptPx}" cy="${ptPy}" r="4.5" fill="#dc2626" stroke="#ffffff" stroke-width="1.5"/>
  <circle cx="${ptPxLeft}" cy="${ptPy}" r="4.5" fill="#dc2626" stroke="#ffffff" stroke-width="1.5"/>
  <text x="${ptPx}" y="${ptPy - 8}" text-anchor="middle" font-family="'Times New Roman', serif" font-size="12" font-weight="bold">A(${px}, ${py})</text>
</svg>`;
    } else {
      return `<svg width="420" height="250" viewBox="0 0 420 250" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <defs>
    <marker id="arrow-sin" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="#1e293b"/>
    </marker>
  </defs>
  <line x1="30" y1="130" x2="390" y2="130" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow-sin)"/>
  <text x="395" y="134" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">t (s)</text>
  <line x1="60" y1="220" x2="60" y2="25" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow-sin)"/>
  <text x="45" y="22" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">x (cm)</text>
  <text x="46" y="145" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">O</text>
  <line x1="55" y1="70" x2="380" y2="70" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3,3"/>
  <line x1="55" y1="190" x2="380" y2="190" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3,3"/>
  <text x="50" y="74" text-anchor="end" font-family="'Times New Roman', serif" font-size="12" font-weight="bold">${py}</text>
  <text x="50" y="194" text-anchor="end" font-family="'Times New Roman', serif" font-size="12" font-weight="bold">-${py}</text>
  <path d="M 60 130 Q 110 40 160 130 T 260 130 T 360 130" stroke="#2563eb" stroke-width="2.6" fill="none"/>
  <circle cx="110" cy="70" r="4" fill="#dc2626"/>
  <text x="110" y="58" text-anchor="middle" font-family="'Times New Roman', serif" font-size="12" font-weight="bold">A</text>
</svg>`;
    }
  };

  const buildPhysicsMotionSvg = () => {
    const yAxisText = motionType === 'v-t' ? 'v (m/s)' : 's (m)';
    const origX = 60;
    const origY = 200;
    const p1X = 135;
    const p1Y = 120;
    const p2X = 220;
    const p2Y = 50;
    const p3X = 350;

    return `<svg width="420" height="260" viewBox="0 0 420 260" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <defs>
    <marker id="arrow-mot" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="#1e293b"/>
    </marker>
  </defs>
  <line x1="45" y1="${origY}" x2="395" y2="${origY}" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow-mot)"/>
  <text x="400" y="${origY + 4}" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">t (s)</text>
  <line x1="${origX}" y1="215" x2="${origX}" y2="20" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow-mot)"/>
  <text x="45" y="20" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">${yAxisText}</text>
  <text x="48" y="215" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">O</text>
  <line x1="${p1X}" y1="${origY}" x2="${p1X}" y2="${p1Y}" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4,4"/>
  <line x1="${origX}" y1="${p1Y}" x2="${p1X}" y2="${p1Y}" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4,4"/>
  <text x="${p1X}" y="${origY + 16}" text-anchor="middle" font-family="'Times New Roman', serif" font-size="12" font-weight="bold">${t1}</text>
  <text x="50" y="${p1Y + 4}" text-anchor="end" font-family="'Times New Roman', serif" font-size="12" font-weight="bold">${val1}</text>
  <line x1="${p2X}" y1="${origY}" x2="${p2X}" y2="${p2Y}" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4,4"/>
  <line x1="${origX}" y1="${p2Y}" x2="${p2X}" y2="${p2Y}" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4,4"/>
  <text x="${p2X}" y="${origY + 16}" text-anchor="middle" font-family="'Times New Roman', serif" font-size="12" font-weight="bold">${t2}</text>
  <text x="50" y="${p2Y + 4}" text-anchor="end" font-family="'Times New Roman', serif" font-size="12" font-weight="bold">${val2}</text>
  <path d="M ${origX} ${origY} L ${p1X} ${p1Y} L ${p2X} ${p2Y} ${hasRestPhase ? `L ${p3X} ${p2Y}` : ''}" stroke="#2563eb" stroke-width="2.6" fill="none" stroke-linecap="round"/>
  <circle cx="${p1X}" cy="${p1Y}" r="4.5" fill="#dc2626" stroke="#ffffff" stroke-width="1.5"/>
  <text x="${p1X}" y="${p1Y - 10}" text-anchor="middle" font-family="'Times New Roman', serif" font-size="12" font-weight="bold">A(${t1}, ${val1})</text>
  <circle cx="${p2X}" cy="${p2Y}" r="4.5" fill="#dc2626" stroke="#ffffff" stroke-width="1.5"/>
  <text x="${p2X}" y="${p2Y - 10}" text-anchor="middle" font-family="'Times New Roman', serif" font-size="12" font-weight="bold">B(${t2}, ${val2})</text>
</svg>`;
  };

  const buildCircuitSvg = () => {
    return `<svg width="420" height="240" viewBox="0 0 420 240" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <path d="M 60 120 L 60 50 L 150 50 M 270 50 L 360 50 L 360 120 M 60 120 L 60 190 L 150 190 M 270 190 L 360 190 L 360 120" stroke="#1e293b" stroke-width="2" fill="none"/>
  <line x1="360" y1="120" x2="390" y2="120" stroke="#1e293b" stroke-width="2"/>
  <line x1="30" y1="120" x2="60" y2="120" stroke="#1e293b" stroke-width="2"/>
  <path d="M 30 120 L 30 220 L 170 220 M 210 220 L 390 220 L 390 120" stroke="#1e293b" stroke-width="2" fill="none"/>
  <line x1="180" y1="205" x2="180" y2="235" stroke="#1e293b" stroke-width="3"/>
  <line x1="195" y1="212" x2="195" y2="228" stroke="#1e293b" stroke-width="1.8"/>
  <text x="175" y="200" font-family="'Times New Roman', serif" font-size="12" font-weight="bold">+</text>
  <text x="200" y="200" font-family="'Times New Roman', serif" font-size="12" font-weight="bold">-</text>
  <text x="187" y="246" text-anchor="middle" font-family="'Times New Roman', serif" font-size="12">E, r</text>
  <circle cx="270" cy="220" r="3" fill="#1e293b"/>
  <circle cx="310" cy="220" r="3" fill="#1e293b"/>
  <line x1="270" y1="220" x2="${switchState === 'closed' ? '310' : '305'}" y2="${switchState === 'closed' ? '220' : '205'}" stroke="#1e293b" stroke-width="2.5"/>
  <text x="290" y="200" text-anchor="middle" font-family="'Times New Roman', serif" font-size="12" font-weight="bold">K</text>
  <rect x="160" y="38" width="80" height="24" fill="#ffffff" stroke="#1e293b" stroke-width="2"/>
  <text x="200" y="55" text-anchor="middle" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">${r1Label}</text>
  <rect x="160" y="178" width="80" height="24" fill="#ffffff" stroke="#1e293b" stroke-width="2"/>
  <text x="200" y="195" text-anchor="middle" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">${r2Label}</text>
  ${hasAmmeter ? `
  <circle cx="100" cy="50" r="14" fill="#ffffff" stroke="#1e293b" stroke-width="2"/>
  <text x="100" y="55" text-anchor="middle" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">A</text>
  ` : ''}
</svg>`;
  };

  const buildOpticsLensSvg = () => {
    return `<svg width="420" height="240" viewBox="0 0 420 240" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <line x1="30" y1="120" x2="390" y2="120" stroke="#1e293b" stroke-width="1.8"/>
  <text x="395" y="125" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">Δ</text>
  <line x1="210" y1="30" x2="210" y2="210" stroke="#0284c7" stroke-width="2.5"/>
  ${lensType === 'converging' ? `
  <path d="M 205 38 L 210 28 L 215 38" fill="none" stroke="#0284c7" stroke-width="2"/>
  <path d="M 205 202 L 210 212 L 215 202" fill="none" stroke="#0284c7" stroke-width="2"/>
  ` : `
  <path d="M 205 28 L 210 38 L 215 28" fill="none" stroke="#0284c7" stroke-width="2"/>
  <path d="M 205 212 L 210 202 L 215 212" fill="none" stroke="#0284c7" stroke-width="2"/>
  `}
  <circle cx="210" cy="120" r="3" fill="#1e293b"/>
  <text x="215" y="135" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">O</text>
  <circle cx="150" cy="120" r="3" fill="#1e293b"/>
  <text x="150" y="138" text-anchor="middle" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">F</text>
  <circle cx="270" cy="120" r="3" fill="#1e293b"/>
  <text x="270" y="138" text-anchor="middle" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">F'</text>
  <line x1="90" y1="120" x2="90" y2="${120 - objectHeight}" stroke="#1e293b" stroke-width="2.5"/>
  <polygon points="86,${123 - objectHeight} 90,${115 - objectHeight} 94,${123 - objectHeight}" fill="#1e293b"/>
  <text x="80" y="125" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">A</text>
  <text x="80" y="${115 - objectHeight}" font-family="'Times New Roman', serif" font-size="13" font-weight="bold">B</text>
  <line x1="90" y1="${120 - objectHeight}" x2="210" y2="${120 - objectHeight}" stroke="#dc2626" stroke-width="1.8"/>
  <line x1="210" y1="${120 - objectHeight}" x2="330" y2="${120 + objectHeight}" stroke="#dc2626" stroke-width="1.8"/>
  <line x1="90" y1="${120 - objectHeight}" x2="330" y2="${120 + objectHeight}" stroke="#dc2626" stroke-width="1.8"/>
  <line x1="330" y1="120" x2="330" y2="${120 + objectHeight}" stroke="#16a34a" stroke-width="2.5"/>
  <polygon points="326,${117 + objectHeight} 330,${125 + objectHeight} 334,${117 + objectHeight}" fill="#16a34a"/>
  <text x="335" y="125" font-family="'Times New Roman', serif" font-size="13" font-weight="bold" fill="#16a34a">A'</text>
  <text x="335" y="${135 + objectHeight}" font-family="'Times New Roman', serif" font-size="13" font-weight="bold" fill="#16a34a">B'</text>
</svg>`;
  };

  const buildGeometrySvg = () => {
    return `<svg width="400" height="250" viewBox="0 0 400 250" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">
  <line x1="200" y1="30" x2="80" y2="180" stroke="#0f172a" stroke-width="1.8"/>
  <line x1="200" y1="30" x2="210" y2="220" stroke="#0f172a" stroke-width="1.8"/>
  <line x1="200" y1="30" x2="320" y2="180" stroke="#0f172a" stroke-width="1.8"/>
  <line x1="80" y1="180" x2="210" y2="220" stroke="#0f172a" stroke-width="1.8"/>
  <line x1="210" y1="220" x2="320" y2="180" stroke="#0f172a" stroke-width="1.8"/>
  <line x1="80" y1="180" x2="320" y2="180" stroke="#64748b" stroke-width="1.5" stroke-dasharray="4,4"/>
  ${showAltitude ? `
  <line x1="200" y1="30" x2="200" y2="180" stroke="#dc2626" stroke-width="1.8" stroke-dasharray="4,4"/>
  <polyline points="200,172 208,172 208,180" fill="none" stroke="#dc2626" stroke-width="1.2"/>
  <text x="205" y="196" font-family="'Times New Roman', serif" font-size="13" font-weight="bold" fill="#dc2626">H</text>
  ` : ''}
  <text x="197" y="22" text-anchor="middle" font-family="'Times New Roman', serif" font-size="14" font-weight="bold">${peakName}</text>
  <text x="65" y="185" font-family="'Times New Roman', serif" font-size="14" font-weight="bold">A</text>
  <text x="210" y="238" text-anchor="middle" font-family="'Times New Roman', serif" font-size="14" font-weight="bold">B</text>
  <text x="328" y="185" font-family="'Times New Roman', serif" font-size="14" font-weight="bold">C</text>
</svg>`;
  };

  const handleApplyCurrentTool = () => {
    let generated = '';
    switch (diagramCategory) {
      case 'math_oxy':
        generated = buildMathOxySvg();
        break;
      case 'physics_motion':
        generated = buildPhysicsMotionSvg();
        break;
      case 'circuit':
        generated = buildCircuitSvg();
        break;
      case 'lens':
        generated = buildOpticsLensSvg();
        break;
      case 'geometry':
        generated = buildGeometrySvg();
        break;
      default:
        generated = buildMathOxySvg();
    }
    setSvgContent(generated);
  };

  // --- TEXT LABELS MANIPULATION HANDLERS ---
  const handleUpdateTextItem = (id: string, newText: string, newX?: number, newY?: number) => {
    const updated = updateSvgText(svgContent, id, newText, newX, newY);
    setSvgContent(updated);
  };

  const handleNudgeText = (id: string, currentX: number, currentY: number, dx: number, dy: number) => {
    const targetItem = parsedTexts.find((t) => t.id === id);
    if (!targetItem) return;
    const nextX = Math.round(currentX + dx);
    const nextY = Math.round(currentY + dy);
    const updated = updateSvgText(svgContent, id, targetItem.text, nextX, nextY);
    setSvgContent(updated);
  };

  const handleDeleteTextItem = (id: string) => {
    const updated = deleteSvgText(svgContent, id);
    setSvgContent(updated);
  };

  const handleAddNewText = () => {
    if (!newTextVal.trim()) return;
    // Nếu chưa có SVG thì tạo khung SVG cơ bản
    let base = svgContent;
    if (!base || !base.includes('<svg')) {
      base = `<svg width="420" height="250" viewBox="0 0 420 250" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff">\n</svg>`;
    }
    const updated = addSvgText(base, newTextVal.trim(), newTextX, newTextY);
    setSvgContent(updated);
    setNewTextVal('');
  };

  // --- AI REGENERATION HANDLER ---
  const handleAiRegenerate = async (promptToUse?: string) => {
    const finalPrompt = promptToUse || aiPrompt;
    if (!finalPrompt || finalPrompt.trim().length === 0) {
      setAiError('Vui lòng nhập mô tả hoặc yêu cầu hình vẽ bạn muốn AI tạo.');
      return;
    }

    setIsAiGenerating(true);
    setAiError(null);

    try {
      const apiRes = await safeApiCall('/api/regenerate-diagram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userPrompt: finalPrompt,
          questionText,
          subject,
          grade,
          currentSvg: svgContent,
          currentCaption: caption,
        }),
      });

      if (!apiRes.ok || !apiRes.data) {
        throw new Error(apiRes.error || 'Không thể tạo hình vẽ lúc này. Vui lòng thử lại.');
      }

      const result = apiRes.data;
      if (!result.success) {
        throw new Error(result.error || 'Không thể tạo hình vẽ lúc này.');
      }

      setImageUrl('');
      setAiStatusNote('Đã vẽ sơ đồ vector SVG chính xác từ AI.');
      setSvgContent(sanitizeAndFixSvg(result.imageSvg) || result.imageSvg);
      if (result.imageDescription) {
        setCaption(result.imageDescription);
      }
    } catch (err: any) {
      setAiError(err.message || 'Lỗi khi gọi AI vẽ lại hình.');
    } finally {
      setIsAiGenerating(false);
    }
  };

  // --- GOOGLE AI IMAGE GENERATION HANDLER (Gemini Image / Imagen + Wikimedia Fallback) ---
  const handleGenerateGoogleImage = async (promptToUse?: string) => {
    const finalPrompt = (promptToUse || aiPrompt || caption || questionText).trim();
    if (!finalPrompt) {
      setAiError('Vui lòng nhập mô tả hình ảnh hoặc câu hỏi cần tạo ảnh.');
      return;
    }

    setIsGoogleImgGenerating(true);
    setAiError(null);
    setAiStatusNote(null);

    try {
      const apiRes = await safeApiCall('/api/generate-question-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: finalPrompt,
          questionText,
          subject,
          grade,
          currentCaption: caption,
          preferFast: true,
        }),
      });

      if (!apiRes.ok || !apiRes.data?.success || !apiRes.data?.imageUrl) {
        throw new Error(apiRes.error || apiRes.data?.error || 'Không tạo được ảnh bằng Google AI Image.');
      }

      const result = apiRes.data;
      setSvgContent('');
      setImageUrl(result.imageUrl);
      if (Array.isArray(result.webResults) && result.webResults.length > 0) {
        setWebResults(result.webResults);
        if (result.queryUsed) setWebQueryUsed(result.queryUsed);
      }
      if (!caption) {
        setCaption(questionNumber ? `Hình ảnh minh họa Câu ${questionNumber}` : 'Hình ảnh minh họa');
      }
      if (result.mode === 'ai_image') {
        setAiStatusNote(`Đã tạo ảnh trực tiếp bằng Google AI Image (${result.modelUsed || 'Gemini Image'}).`);
      } else {
        setAiStatusNote(
          result.fallbackNote ||
            `Đã tự động lấy ảnh chính xác trên Wikimedia Commons (Từ khóa: ${result.queryUsed || ''}).`
        );
      }
    } catch (err: any) {
      setAiError(err?.message || 'Lỗi khi tạo ảnh bằng Google AI.');
    } finally {
      setIsGoogleImgGenerating(false);
    }
  };

  const handleSearchWebImages = async (customQuery?: string) => {
    const qToSearch = (customQuery !== undefined ? customQuery : webQuery).trim();
    setIsSearchingWeb(true);
    setWebSearchError(null);
    try {
      const apiRes = await safeApiCall('/api/search-educational-images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: qToSearch,
          questionText,
          subject,
        }),
      });
      if (apiRes.ok && apiRes.data?.success && Array.isArray(apiRes.data.data)) {
        setWebResults(apiRes.data.data);
        setWebQueryUsed(apiRes.data.queryUsed || qToSearch);
        if (apiRes.data.data.length === 0) {
          setWebSearchError('Không tìm thấy ảnh phù hợp trên Wikimedia Commons. Thầy/cô thử từ khóa tiếng Anh ngắn gọn hơn (VD: "plant cell", "circuit diagram").');
        }
        return;
      }
      // Fallback trực tiếp tới Wikimedia Commons API
      const direct = await searchWikimediaCommonsImages(qToSearch || questionText.slice(0, 80), 8);
      setWebResults(direct);
      setWebQueryUsed(qToSearch);
      if (direct.length === 0) {
        setWebSearchError('Không tìm thấy ảnh phù hợp. Hãy nhập từ khóa cụ thể hơn (nên dùng tiếng Anh khoa học).');
      }
    } catch (err: any) {
      setWebSearchError(err?.message || 'Lỗi khi tìm ảnh trên mạng.');
    } finally {
      setIsSearchingWeb(false);
    }
  };

  const handleSave = () => {
    if (imageUrl && imageUrl.trim().length > 5) {
      onSave('', caption, imageUrl.trim());
      onClose();
      return;
    }
    const cleaned = sanitizeAndFixSvg(svgContent);
    onSave(cleaned, caption, '');
    onClose();
  };

  const hasWebImage = !!imageUrl && imageUrl.trim().length > 5;
  const hasSvgImage = !hasWebImage && !!svgContent && svgContent.trim().length > 25 && svgContent.includes('<svg');
  const hasImage = hasWebImage || hasSvgImage;
  const safeRenderSvg = hasSvgImage ? sanitizeAndFixSvg(svgContent) : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-5xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col my-auto max-h-[94vh]">
        {/* Header - YÊU CẦU: Tiêu đề chỉ ghi tên câu mà người dùng đang sửa (ví dụ: Câu 5, Câu 6) */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600 text-white rounded-lg shadow-2xs font-bold text-sm">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-2xl font-black text-slate-900 tracking-wide font-sans">
                  Câu {questionNumber}
                </h2>
                <span
                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                    hasImage
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  {hasImage ? 'Đang có hình ảnh' : 'Chưa có hình ảnh'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 line-clamp-1 max-w-xl">
                {questionText || ''}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100/70 px-5 pt-2">
          <div className="flex gap-1">
            <button
              onClick={() => setActiveTab('tools')}
              className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 font-medium text-xs sm:text-sm border-b-2 transition-all cursor-pointer ${
                activeTab === 'tools'
                  ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sliders className="w-4 h-4" />
              Công cụ chỉnh sửa riêng
            </button>
            <button
              onClick={() => setActiveTab('ai')}
              className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 font-medium text-xs sm:text-sm border-b-2 transition-all cursor-pointer ${
                activeTab === 'ai'
                  ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-4 h-4 text-purple-600" />
              AI phân tích &amp; vẽ hình
            </button>
            <button
              onClick={() => setActiveTab('web_search')}
              className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 font-medium text-xs sm:text-sm border-b-2 transition-all cursor-pointer ${
                activeTab === 'web_search'
                  ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Globe className="w-4 h-4 text-emerald-600" />
              Tìm ảnh trên mạng
            </button>
            <button
              onClick={() => setActiveTab('code')}
              className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 font-medium text-xs sm:text-sm border-b-2 transition-all cursor-pointer ${
                activeTab === 'code'
                  ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Code2 className="w-4 h-4" />
              Mã nguồn SVG
            </button>
          </div>

          <div className="hidden sm:flex items-center text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full font-medium">
            Xuất file Word chuẩn 100% không lỗi
          </div>
        </div>

        {/* Main Content: 2-column layout */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Left Column: Interactive Controls */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Chú thích hình vẽ (Hiển thị dưới hình):
              </label>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-sans"
                placeholder={questionNumber ? `Hình vẽ Câu ${questionNumber}` : 'Hình vẽ minh họa'}
              />
            </div>

            {/* TAB 1: DEDICATED TOOLS PER DIAGRAM TYPE & TEXT MANAGER */}
            {activeTab === 'tools' && (
              <div className="space-y-3">
                {/* Switcher giữa: Công cụ theo loại hình VS Quản lý chữ/nhãn */}
                <div className="flex p-1 bg-slate-200/80 rounded-lg text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setToolsSubTab('params')}
                    className={`flex-1 py-1.5 rounded-md flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      toolsSubTab === 'params'
                        ? 'bg-white text-blue-700 shadow-2xs font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    Thông số theo loại hình
                  </button>
                  <button
                    type="button"
                    onClick={() => setToolsSubTab('text_editor')}
                    className={`flex-1 py-1.5 rounded-md flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      toolsSubTab === 'text_editor'
                        ? 'bg-white text-blue-700 shadow-2xs font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Type className="w-3.5 h-3.5" />
                    Chỉnh sửa chữ & nhãn trong hình ({parsedTexts.length})
                  </button>
                </div>

                {toolsSubTab === 'params' && (
                  <div className="space-y-3">
                    {/* Chọn loại hình vẽ */}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Loại hình vẽ:
                      </label>
                      <div className="grid grid-cols-3 gap-1.5 text-xs">
                        {[
                          { key: 'math_oxy', label: '📈 Đồ thị Oxy' },
                          { key: 'physics_motion', label: '🚗 Chuyển động s-t / v-t' },
                          { key: 'circuit', label: '⚡ Sơ đồ mạch điện' },
                          { key: 'lens', label: '🔍 Thấu kính quang học' },
                          { key: 'geometry', label: '📐 Hình không gian' },
                        ].map((cat) => (
                          <button
                            key={cat.key}
                            type="button"
                            onClick={() => {
                              setDiagramCategory(cat.key as DiagramCategory);
                            }}
                            className={`p-2 rounded-lg border text-left font-medium transition-all cursor-pointer truncate ${
                              diagramCategory === cat.key
                                ? 'bg-blue-50 border-blue-500 text-blue-900 font-bold ring-1 ring-blue-300'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Specific Tool Panel based on Category */}
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                      {/* CATEGORY 1: MATH OXY */}
                      {diagramCategory === 'math_oxy' && (
                        <div className="space-y-3">
                          <div className="font-bold text-xs text-blue-950 flex items-center justify-between">
                            <span>Công cụ chỉnh Đồ thị toạ độ Oxy:</span>
                            <span className="text-[11px] font-normal text-slate-500">Toán & KHTN</span>
                          </div>

                          <div>
                            <label className="block text-[11px] text-slate-600 mb-1">Dạng đồ thị:</label>
                            <div className="grid grid-cols-3 gap-2">
                              {[
                                { key: 'linear', label: 'Đường thẳng y = ax' },
                                { key: 'parabola', label: 'Parabol y = ax²' },
                                { key: 'sine', label: 'Hình Sin dao động' },
                              ].map((t) => (
                                <button
                                  key={t.key}
                                  type="button"
                                  onClick={() => setMathCurveType(t.key as any)}
                                  className={`py-1 text-xs rounded border transition-all cursor-pointer ${
                                    mathCurveType === t.key
                                      ? 'bg-blue-600 text-white font-semibold border-blue-600'
                                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                  }`}
                                >
                                  {t.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] text-slate-600 mb-1">Điểm đi qua X:</label>
                              <input
                                type="number"
                                step="0.5"
                                value={pointX}
                                onChange={(e) => setPointX(parseFloat(e.target.value) || 0)}
                                className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-slate-600 mb-1">Điểm đi qua Y:</label>
                              <input
                                type="number"
                                step="0.5"
                                value={pointY}
                                onChange={(e) => setPointY(parseFloat(e.target.value) || 0)}
                                className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 font-mono"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] text-slate-600 mb-1">Tên trục hoành:</label>
                              <input
                                type="text"
                                value={xLabel}
                                onChange={(e) => setXLabel(e.target.value)}
                                className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 font-times"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-slate-600 mb-1">Tên trục tung:</label>
                              <input
                                type="text"
                                value={yLabel}
                                onChange={(e) => setYLabel(e.target.value)}
                                className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 font-times"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* CATEGORY 2: PHYSICS MOTION */}
                      {diagramCategory === 'physics_motion' && (
                        <div className="space-y-3">
                          <div className="font-bold text-xs text-blue-950 flex items-center justify-between">
                            <span>Công cụ chỉnh Đồ thị Chuyển động:</span>
                            <span className="text-[11px] font-normal text-slate-500">Vật lí 10 & KHTN</span>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setMotionType('s-t')}
                              className={`py-1 text-xs rounded border transition-all cursor-pointer ${
                                motionType === 's-t'
                                  ? 'bg-blue-600 text-white font-semibold border-blue-600'
                                  : 'bg-white text-slate-700 border-slate-300'
                              }`}
                            >
                              Đồ thị Quãng đường s - t
                            </button>
                            <button
                              type="button"
                              onClick={() => setMotionType('v-t')}
                              className={`py-1 text-xs rounded border transition-all cursor-pointer ${
                                motionType === 'v-t'
                                  ? 'bg-blue-600 text-white font-semibold border-blue-600'
                                  : 'bg-white text-slate-700 border-slate-300'
                              }`}
                            >
                              Đồ thị Vận tốc v - t
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] text-slate-600 mb-1">Mốc 1 (t₁):</label>
                              <input
                                type="number"
                                value={t1}
                                onChange={(e) => setT1(parseFloat(e.target.value) || 0)}
                                className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-slate-600 mb-1">Giá trị tại t₁:</label>
                              <input
                                type="number"
                                value={val1}
                                onChange={(e) => setVal1(parseFloat(e.target.value) || 0)}
                                className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded font-mono"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] text-slate-600 mb-1">Mốc 2 (t₂):</label>
                              <input
                                type="number"
                                value={t2}
                                onChange={(e) => setT2(parseFloat(e.target.value) || 0)}
                                className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-slate-600 mb-1">Giá trị tại t₂:</label>
                              <input
                                type="number"
                                value={val2}
                                onChange={(e) => setVal2(parseFloat(e.target.value) || 0)}
                                className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded font-mono"
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pt-1">
                            <input
                              type="checkbox"
                              id="restPhaseCheck"
                              checked={hasRestPhase}
                              onChange={(e) => setHasRestPhase(e.target.checked)}
                              className="rounded text-blue-600"
                            />
                            <label htmlFor="restPhaseCheck" className="text-xs text-slate-700 cursor-pointer">
                              Thêm giai đoạn nằm ngang (vật đứng yên hoặc cđ đều)
                            </label>
                          </div>
                        </div>
                      )}

                      {/* CATEGORY 3: ELECTRIC CIRCUIT */}
                      {diagramCategory === 'circuit' && (
                        <div className="space-y-3">
                          <div className="font-bold text-xs text-blue-950 flex items-center justify-between">
                            <span>Công cụ chỉnh Sơ đồ Mạch điện:</span>
                            <span className="text-[11px] font-normal text-slate-500">Vật lí 9, 11</span>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] text-slate-600 mb-1">Tên điện trở 1:</label>
                              <input
                                type="text"
                                value={r1Label}
                                onChange={(e) => setR1Label(e.target.value)}
                                className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded font-times"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-slate-600 mb-1">Tên điện trở 2:</label>
                              <input
                                type="text"
                                value={r2Label}
                                onChange={(e) => setR2Label(e.target.value)}
                                className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded font-times"
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-4 pt-1">
                            <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={hasAmmeter}
                                onChange={(e) => setHasAmmeter(e.target.checked)}
                                className="rounded text-blue-600"
                              />
                              Ampe kế (A)
                            </label>
                            <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={switchState === 'closed'}
                                onChange={(e) => setSwitchState(e.target.checked ? 'closed' : 'open')}
                                className="rounded text-blue-600"
                              />
                              Khoá K đóng
                            </label>
                          </div>
                        </div>
                      )}

                      {/* CATEGORY 4: LENS */}
                      {diagramCategory === 'lens' && (
                        <div className="space-y-3">
                          <div className="font-bold text-xs text-blue-950 flex items-center justify-between">
                            <span>Công cụ chỉnh Thấu kính Quang học:</span>
                            <span className="text-[11px] font-normal text-slate-500">Quang học</span>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setLensType('converging')}
                              className={`py-1 text-xs rounded border cursor-pointer ${
                                lensType === 'converging'
                                  ? 'bg-blue-600 text-white font-semibold border-blue-600'
                                  : 'bg-white text-slate-700 border-slate-300'
                              }`}
                            >
                              Thấu kính hội tụ (TKHT)
                            </button>
                            <button
                              type="button"
                              onClick={() => setLensType('diverging')}
                              className={`py-1 text-xs rounded border cursor-pointer ${
                                lensType === 'diverging'
                                  ? 'bg-blue-600 text-white font-semibold border-blue-600'
                                  : 'bg-white text-slate-700 border-slate-300'
                              }`}
                            >
                              Thấu kính phân kì (TKPK)
                            </button>
                          </div>

                          <div>
                            <label className="block text-[11px] text-slate-600 mb-1">Chiều cao vật AB:</label>
                            <input
                              type="number"
                              value={objectHeight}
                              onChange={(e) => setObjectHeight(parseFloat(e.target.value) || 30)}
                              className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded font-mono"
                            />
                          </div>
                        </div>
                      )}

                      {/* CATEGORY 5: GEOMETRY */}
                      {diagramCategory === 'geometry' && (
                        <div className="space-y-3">
                          <div className="font-bold text-xs text-blue-950 flex items-center justify-between">
                            <span>Công cụ chỉnh Hình học không gian:</span>
                            <span className="text-[11px] font-normal text-slate-500">Hình học</span>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] text-slate-600 mb-1">Tên đỉnh chóp:</label>
                              <input
                                type="text"
                                value={peakName}
                                onChange={(e) => setPeakName(e.target.value)}
                                className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded font-times font-bold"
                              />
                            </div>
                            <div className="flex items-center pt-4">
                              <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={showAltitude}
                                  onChange={(e) => setShowAltitude(e.target.checked)}
                                  className="rounded text-blue-600"
                                />
                                Vẽ đường cao SH nét đứt
                              </label>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Nút Tạo lại hình theo thông số */}
                      <button
                        type="button"
                        onClick={handleApplyCurrentTool}
                        className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        Tạo & Cập nhật hình vẽ theo thông số trên
                      </button>
                    </div>
                  </div>
                )}

                {/* SUBTAB 2: CHỨC NĂNG THÊM BỚT & THAY ĐỔI VỊ TRÍ TEXT TRONG HÌNH */}
                {toolsSubTab === 'text_editor' && (
                  <div className="space-y-3">
                    <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-bold text-blue-950">
                        <span className="flex items-center gap-1.5">
                          <Type className="w-4 h-4 text-blue-600" />
                          Chỉnh sửa vị trí và nội dung chữ trong hình:
                        </span>
                        <span className="text-[11px] font-normal text-slate-500">
                          {parsedTexts.length} nhãn chữ
                        </span>
                      </div>

                      {parsedTexts.length === 0 ? (
                        <div className="text-center py-4 text-xs text-slate-500 bg-white rounded-lg border border-slate-200">
                          Chưa có chữ nào trong hình hoặc chưa có hình. Thầy/cô có thể thêm chữ mới bên dưới!
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                          {parsedTexts.map((item) => (
                            <div
                              key={item.id}
                              className="p-2 bg-white border border-slate-200 rounded-lg shadow-2xs flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-1.5 flex-1 min-w-[210px]">
                                <input
                                  type="text"
                                  value={item.text}
                                  onChange={(e) => handleUpdateTextItem(item.id, e.target.value)}
                                  className="w-24 px-2 py-1 text-xs border border-slate-300 rounded font-semibold text-slate-900 bg-slate-50"
                                  title="Chỉnh sửa nội dung chữ"
                                />
                                <div className="flex items-center gap-1 text-[11px] font-mono text-slate-500">
                                  <span>X:</span>
                                  <input
                                    type="number"
                                    value={Math.round(item.x)}
                                    onChange={(e) => handleUpdateTextItem(item.id, item.text, parseFloat(e.target.value) || 0, item.y)}
                                    className="w-12 px-1 py-0.5 text-[11px] border border-slate-200 rounded font-mono text-center bg-white"
                                    title="Nhập toạ độ X chính xác"
                                  />
                                  <span>Y:</span>
                                  <input
                                    type="number"
                                    value={Math.round(item.y)}
                                    onChange={(e) => handleUpdateTextItem(item.id, item.text, item.x, parseFloat(e.target.value) || 0)}
                                    className="w-12 px-1 py-0.5 text-[11px] border border-slate-200 rounded font-mono text-center bg-white"
                                    title="Nhập toạ độ Y chính xác"
                                  />
                                </div>
                              </div>

                              {/* Điều hướng dịch chuyển toạ độ 4 chiều */}
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleNudgeText(item.id, item.x, item.y, -5, 0)}
                                  className="p-1 text-slate-600 hover:text-blue-700 hover:bg-blue-50 border border-slate-200 rounded cursor-pointer"
                                  title="Sang trái 5px"
                                >
                                  <ArrowLeft className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleNudgeText(item.id, item.x, item.y, 5, 0)}
                                  className="p-1 text-slate-600 hover:text-blue-700 hover:bg-blue-50 border border-slate-200 rounded cursor-pointer"
                                  title="Sang phải 5px"
                                >
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleNudgeText(item.id, item.x, item.y, 0, -5)}
                                  className="p-1 text-slate-600 hover:text-blue-700 hover:bg-blue-50 border border-slate-200 rounded cursor-pointer"
                                  title="Lên trên 5px"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleNudgeText(item.id, item.x, item.y, 0, 5)}
                                  className="p-1 text-slate-600 hover:text-blue-700 hover:bg-blue-50 border border-slate-200 rounded cursor-pointer"
                                  title="Xuống dưới 5px"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTextItem(item.id)}
                                  className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 rounded ml-1 cursor-pointer"
                                  title="Xóa chữ này khỏi hình"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Thêm chữ / nhãn mới */}
                      <div className="pt-2 border-t border-blue-200 space-y-1.5">
                        <label className="block text-[11px] font-bold text-slate-700 flex items-center gap-1">
                          <Plus className="w-3.5 h-3.5 text-blue-600" />
                          Thêm chữ hoặc nhãn mới vào hình:
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={newTextVal}
                            onChange={(e) => setNewTextVal(e.target.value)}
                            placeholder="VD: A(2, 4), O, C, 12V..."
                            className="flex-1 px-2.5 py-1 text-xs border border-slate-300 rounded font-sans bg-white"
                          />
                          <div className="flex items-center gap-1">
                            <span className="text-[11px] text-slate-500 font-mono">X:</span>
                            <input
                              type="number"
                              value={newTextX}
                              onChange={(e) => setNewTextX(parseFloat(e.target.value) || 0)}
                              className="w-14 px-1.5 py-1 text-xs border border-slate-300 rounded font-mono bg-white"
                            />
                            <span className="text-[11px] text-slate-500 font-mono">Y:</span>
                            <input
                              type="number"
                              value={newTextY}
                              onChange={(e) => setNewTextY(parseFloat(e.target.value) || 0)}
                              className="w-14 px-1.5 py-1 text-xs border border-slate-300 rounded font-mono bg-white"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={handleAddNewText}
                            className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold shrink-0 cursor-pointer shadow-2xs"
                          >
                            + Thêm
                          </button>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-slate-500">
                          <span>Vị trí nhanh:</span>
                          <button
                            type="button"
                            onClick={() => { setNewTextX(70); setNewTextY(190); }}
                            className="px-1.5 py-0.5 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                          >
                            Gốc O (70, 190)
                          </button>
                          <button
                            type="button"
                            onClick={() => { setNewTextX(200); setNewTextY(70); }}
                            className="px-1.5 py-0.5 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                          >
                            Điểm A (200, 70)
                          </button>
                          <button
                            type="button"
                            onClick={() => { setNewTextX(380); setNewTextY(195); }}
                            className="px-1.5 py-0.5 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                          >
                            Trục Ox
                          </button>
                          <button
                            type="button"
                            onClick={() => { setNewTextX(60); setNewTextY(30); }}
                            className="px-1.5 py-0.5 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                          >
                            Trục Oy
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: AI REGENERATE WITH TAILORED DYNAMIC SUGGESTIONS */}
            {activeTab === 'ai' && (
              <div className="space-y-3">
                <div className="p-3.5 bg-purple-50 border border-purple-200 rounded-xl space-y-3">
                  <div className="flex items-center gap-2 text-purple-950 font-bold text-xs">
                    <Sparkles className="w-4 h-4 text-purple-600" />
                    <span>Yêu cầu AI vẽ lại hình đúng theo ý muốn của thầy/cô:</span>
                  </div>
                  <p className="text-[11px] text-purple-800 leading-relaxed">
                    AI đối chiếu trực tiếp dữ kiện <strong>Câu {questionNumber}</strong>. Mẹo: với <strong>Toán, đồ thị, hình học, mạch điện, quang học</strong> hãy dùng nút <strong>AI Vẽ Sơ Đồ SVG</strong> để nhanh hơn và chính xác tuyệt đối từng con số & tọa độ; dùng <strong>Tạo Ảnh Google AI</strong> (chế độ tốc độ cao 1K) cho ảnh minh họa sinh học, địa lí, lịch sử, vật thực tế.
                  </p>

                  <textarea
                    value={aiPrompt}
                    onChange={(e) => {
                      setAiPrompt(e.target.value);
                      setAiError(null);
                    }}
                    rows={4}
                    placeholder={`VD: Vẽ lại đồ thị cho Câu ${questionNumber || ''} đi qua điểm (2, 4) và (4, 8), có đường gióng nét đứt chuẩn xác...`}
                    className="w-full p-2.5 text-xs border border-purple-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 font-sans bg-white"
                  />

                  {aiError && (
                    <div className="p-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
                      {aiError}
                    </div>
                  )}

                  {aiStatusNote && (
                    <div className="p-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg">
                      {aiStatusNote}
                    </div>
                  )}

                  {/* Quick suggestion chips - YÊU CẦU: Phù hợp đúng hình, đúng nội dung câu đang chọn */}
                  <div>
                    <span className="block text-[11px] font-bold text-purple-950 mb-1.5 flex items-center gap-1">
                      <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                      Gợi ý yêu cầu nhanh cho Câu {questionNumber} (bấm 1 chạm để áp dụng):
                    </span>
                    <div className="flex flex-col gap-1.5">
                      {dynamicSuggestions.map((sug, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            setAiPrompt(sug);
                            handleAiRegenerate(sug);
                          }}
                          className="text-left px-2.5 py-1.5 bg-white hover:bg-purple-100 text-purple-900 border border-purple-200 rounded-lg text-xs transition-colors cursor-pointer flex items-center justify-between group shadow-2xs"
                        >
                          <span className="line-clamp-1">{sug}</span>
                          <Send className="w-3 h-3 text-purple-400 group-hover:text-purple-700 shrink-0 ml-1.5" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isAiGenerating || isGoogleImgGenerating}
                      onClick={() => handleAiRegenerate()}
                      className="w-full py-2.5 px-3 bg-purple-700 hover:bg-purple-800 disabled:bg-purple-300 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer"
                      title="Dành cho Toán, Đồ thị, Hình học, Mạch điện, Hóa học, Quang học"
                    >
                      {isAiGenerating ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Đang vẽ SVG...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          <span>AI Vẽ Sơ Đồ SVG</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isAiGenerating || isGoogleImgGenerating}
                      onClick={() => handleGenerateGoogleImage()}
                      className="w-full py-2.5 px-3 bg-indigo-700 hover:bg-indigo-800 disabled:bg-indigo-300 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer"
                      title="Dùng Google Gemini Image / Imagen (tự tìm Wikimedia nếu key hết quota ảnh)"
                    >
                      {isGoogleImgGenerating ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Đang tạo ảnh Google...</span>
                        </>
                      ) : (
                        <>
                          <Wand2 className="w-4 h-4" />
                          <span>Tạo Ảnh Google AI</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: TÌM ẢNH CHÍNH XÁC TRÊN MẠNG (WIKIMEDIA COMMONS) */}
            {activeTab === 'web_search' && (
              <div className="space-y-3 bg-emerald-50/40 p-3.5 rounded-xl border border-emerald-200">
                <div className="flex items-start gap-2 text-xs text-emerald-950">
                  <Globe className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    Hệ thống sử dụng AI phân tích câu hỏi để chuyển thành từ khóa khoa học và tìm ảnh minh họa / sơ đồ chính xác từ kho tư liệu giáo dục mở <strong>Wikimedia Commons</strong>.
                  </p>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={webQuery}
                    onChange={(e) => setWebQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearchWebImages()}
                    placeholder="Nhập từ khóa (hoặc để trống để AI tự trích từ câu hỏi)..."
                    className="flex-1 px-3 py-2 text-xs bg-white border border-emerald-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    disabled={isSearchingWeb}
                    onClick={() => handleSearchWebImages()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-lg cursor-pointer shrink-0"
                  >
                    {isSearchingWeb ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                    <span>Tìm ảnh</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={isSearchingWeb}
                  onClick={() => handleSearchWebImages('')}
                  className="w-full py-2 px-3 bg-white hover:bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span>AI tự phân tích nội dung Câu {questionNumber} &amp; tìm ảnh phù hợp nhất</span>
                </button>

                {webQueryUsed && (
                  <div className="text-[11px] text-slate-600">
                    Từ khóa tìm kiếm: <strong className="text-emerald-800">{webQueryUsed}</strong>
                  </div>
                )}

                {webSearchError && (
                  <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
                    {webSearchError}
                  </div>
                )}

                {webResults.length > 0 && (
                  <div className="grid grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
                    {webResults.map((img, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setImageUrl(img.thumbUrl);
                          setSvgContent('');
                          if (!caption) {
                            setCaption(img.title.replace(/\.[^.]+$/, '').replace(/_/g, ' '));
                          }
                        }}
                        className={`p-2 bg-white rounded-lg border text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
                          imageUrl === img.thumbUrl
                            ? 'border-emerald-600 ring-2 ring-emerald-300'
                            : 'border-slate-200 hover:border-emerald-400'
                        }`}
                      >
                        <div className="h-24 w-full bg-slate-50 rounded flex items-center justify-center overflow-hidden">
                          <img
                            src={img.thumbUrl}
                            alt={img.title}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                        <div className="text-[10px] font-semibold text-slate-700 line-clamp-2">
                          {img.title}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: RAW SVG CODE */}
            {activeTab === 'code' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700">
                    Mã nguồn SVG vector (Chuẩn XML độc lập):
                  </label>
                  <span className="text-[11px] text-slate-400">Tự động chuẩn hóa khi lưu</span>
                </div>
                <textarea
                  value={svgContent}
                  onChange={(e) => setSvgContent(e.target.value)}
                  rows={14}
                  className="w-full p-2.5 text-xs font-mono bg-slate-900 text-emerald-400 rounded-lg border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  spellCheck={false}
                  placeholder="<svg ...>...</svg>"
                />
              </div>
            )}
          </div>

          {/* Right Column: Live Real-Time Preview
              YÊU CẦU: Nếu câu chưa có hình ảnh thì để trống. Còn nếu có hình ảnh rồi thì hiển thị hình ảnh hiện tại đúng thực tế! */}
          <div className="flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-slate-500" />
                Xem trước hình ảnh thực tế (Câu {questionNumber}):
              </span>
              {hasImage ? (
                <span className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full font-medium">
                  Hình ảnh hiện tại
                </span>
              ) : (
                <span className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full font-medium">
                  Đang để trống (chưa có hình)
                </span>
              )}
            </div>

            <div className="flex-1 flex flex-col items-center justify-center p-4 bg-white border border-slate-300 rounded-xl shadow-inner min-h-[260px] max-h-[380px] overflow-hidden">
              {hasWebImage ? (
                <>
                  <img
                    src={imageUrl}
                    alt={caption || `Hình Câu ${questionNumber}`}
                    className="max-h-[270px] max-w-full object-contain rounded"
                  />
                  {caption && (
                    <div className="text-[13pt] italic text-slate-700 mt-2 font-times text-center">
                      (Hình: {fixVietnameseText(caption)})
                    </div>
                  )}
                </>
              ) : hasSvgImage ? (
                <>
                  <div
                    className="w-full flex items-center justify-center max-h-[280px] overflow-hidden"
                    dangerouslySetInnerHTML={{ __html: safeRenderSvg }}
                  />
                  {caption && (
                    <div className="text-[13pt] italic text-slate-700 mt-2 font-times text-center">
                      (Hình: {fixVietnameseText(caption)})
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center p-6 space-y-2 text-slate-400">
                  <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                    <ImageIcon className="w-6 h-6" />
                  </div>
                  <div className="font-bold text-slate-600 text-sm">
                    Câu {questionNumber} hiện chưa có hình ảnh
                  </div>
                  <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
                    Vùng xem trước đang để trống đúng thực tế. Thầy/cô hãy dùng công cụ bên trái hoặc yêu cầu AI vẽ lại để tạo hình mới.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-2.5 p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600 space-y-1">
              <div className="font-semibold text-slate-700">Trạng thái xuất bản Word:</div>
              <div>• Hình ảnh sẽ được xuất ra file Word độ phân giải cao, hiển thị hoàn hảo và không bị lỗi.</div>
              <div>• Toạ độ chữ và nét vẽ luôn được bảo toàn chính xác.</div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200 bg-slate-50">
          <button
            onClick={() => {
              setSvgContent('');
              setImageUrl('');
              setCaption('');
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-600 hover:text-slate-800 hover:bg-slate-200/50 rounded-lg transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Để trống hình ảnh
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              Hủy
            </button>
            <button
              onClick={handleSave}
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-all shadow-sm cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Lưu vào Câu {questionNumber}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
